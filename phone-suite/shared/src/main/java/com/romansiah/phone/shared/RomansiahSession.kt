package com.romansiah.phone.shared

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

data class CustomerCard(
    val name: String,
    val phone: String,
    val address: String?,
    val mapUrl: String?
)

class RomansiahSession(context: Context) {
    private val appContext = context.applicationContext
    private val prefs by lazy {
        val masterKey = MasterKey.Builder(appContext)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            appContext,
            "romansiah_phone_session",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }
    private val client = OkHttpClient.Builder()
        .connectTimeout(8, TimeUnit.SECONDS)
        .readTimeout(8, TimeUnit.SECONDS)
        .build()
    private val jsonType = "application/json; charset=utf-8".toMediaType()

    val isSignedIn: Boolean get() = !prefs.getString("access_token", null).isNullOrBlank()
    val employeeName: String get() = prefs.getString("employee_name", "").orEmpty()

    suspend fun signIn(username: String, password: String): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            require(BuildConfig.SUPABASE_PUBLISHABLE_KEY.isNotBlank()) {
                "إعداد مفتاح الاتصال الآمن بقاعدة البيانات غير مكتمل."
            }
            val clean = username.trim()
            val digits = clean.filter(Char::isDigit)
            val login = if (digits.length in 7..15 && digits.length == clean.length) digits else clean.lowercase()
            require(login.isNotBlank() && password.isNotBlank()) { "أدخل اسم المستخدم وكلمة المرور." }
            val body = JSONObject()
                .put("email", "$login@romansiah.app")
                .put("password", password)
                .toString()
                .toRequestBody(jsonType)
            val request = Request.Builder()
                .url("${BuildConfig.SUPABASE_URL}/auth/v1/token?grant_type=password")
                .header("apikey", BuildConfig.SUPABASE_PUBLISHABLE_KEY)
                .post(body)
                .build()
            client.newCall(request).execute().use { response ->
                val payload = JSONObject(response.body?.string().orEmpty())
                if (!response.isSuccessful) throw IllegalStateException("اسم المستخدم أو كلمة المرور غير صحيحة.")
                val access = payload.optString("access_token")
                val refresh = payload.optString("refresh_token")
                val userId = payload.optJSONObject("user")?.optString("id").orEmpty()
                if (access.isBlank() || userId.isBlank()) throw IllegalStateException("تعذر إنشاء جلسة الموظف.")
                val profileRequest = Request.Builder()
                    .url("${BuildConfig.SUPABASE_URL}/rest/v1/profiles?id=eq.${enc(userId)}&select=id,full_name,branch_id,is_active")
                    .header("apikey", BuildConfig.SUPABASE_PUBLISHABLE_KEY)
                    .header("Authorization", "Bearer $access")
                    .get().build()
                client.newCall(profileRequest).execute().use { profileResponse ->
                    val profiles = org.json.JSONArray(profileResponse.body?.string().orEmpty())
                    if (!profileResponse.isSuccessful || profiles.length() == 0) {
                        throw IllegalStateException("لم يتم العثور على ملف الموظف في النظام.")
                    }
                    val profile = profiles.getJSONObject(0)
                    if (!profile.optBoolean("is_active", true)) throw IllegalStateException("حساب الموظف غير مفعّل.")
                    val branch = profile.optString("branch_id")
                    if (branch.isBlank() || branch == "null") throw IllegalStateException("حساب الموظف غير مرتبط بفرع.")
                    prefs.edit()
                        .putString("access_token", access)
                        .putString("refresh_token", refresh)
                        .putString("user_id", userId)
                        .putString("branch_id", branch)
                        .putString("employee_name", profile.optString("full_name"))
                        .apply()
                    profile.optString("full_name")
                }
            }
        }
    }

    suspend fun findCustomer(rawPhone: String): CustomerCard? = withContext(Dispatchers.IO) {
        val token = prefs.getString("access_token", null) ?: return@withContext null
        val branch = prefs.getString("branch_id", null) ?: return@withContext null
        val phone = normalizePhone(rawPhone)
        if (phone.length < 7) return@withContext null
        runCatching {
            val url = "${BuildConfig.SUPABASE_URL}/rest/v1/customers?select=customer_name,phone,address,google_location_url&branch_id=eq.${enc(branch)}&phone=eq.${enc(phone)}&limit=1"
            val request = Request.Builder().url(url)
                .header("apikey", BuildConfig.SUPABASE_PUBLISHABLE_KEY)
                .header("Authorization", "Bearer $token")
                .get().build()
            client.newCall(request).execute().use { response ->
                if (!response.isSuccessful) return@use null
                val rows = org.json.JSONArray(response.body?.string().orEmpty())
                if (rows.length() == 0) return@use null
                val row = rows.getJSONObject(0)
                CustomerCard(
                    row.optString("customer_name", "عميل"),
                    row.optString("phone", phone),
                    row.optString("address").takeIf { it.isNotBlank() && it != "null" },
                    row.optString("google_location_url").takeIf { it.isNotBlank() && it != "null" }
                )
            }
        }.getOrNull()
    }

    fun signOut() { prefs.edit().clear().apply() }

    private fun enc(value: String) = URLEncoder.encode(value, Charsets.UTF_8.name())
    private fun normalizePhone(value: String) = value.filter { it.isDigit() || it == '+' }
}
