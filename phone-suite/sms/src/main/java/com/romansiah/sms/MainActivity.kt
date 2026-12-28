package com.romansiah.sms

import android.app.role.RoleManager
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.provider.Telephony
import android.view.Gravity
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.romansiah.phone.shared.RomansiahSession
import kotlinx.coroutines.launch

class MainActivity : AppCompatActivity() {
    private lateinit var session: RomansiahSession
    private lateinit var root: LinearLayout

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        session = RomansiahSession(this)
        showHome()
    }

    private fun base(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(24, 36, 24, 36)
        gravity = Gravity.CENTER_HORIZONTAL
        setBackgroundColor(0xFFFFFBFA.toInt())
    }
    private fun label(value: String, size: Float = 18f) = TextView(this).apply {
        text = value; textSize = size; gravity = Gravity.CENTER
        setTextColor(0xFF54202A.toInt()); setPadding(8, 12, 8, 12)
    }
    private fun button(value: String, action: () -> Unit) = Button(this).apply { text = value; setOnClickListener { action() } }

    private fun showHome() {
        root = base()
        root.addView(label("رسائل الرومانسية", 27f))
        root.addView(label("رسائلك النصية في مكان واحد"))
        val default = if (Telephony.Sms.getDefaultSmsPackage(this) == packageName) "التطبيق هو تطبيق الرسائل الأساسي" else "عيّن التطبيق كتطبيق الرسائل الأساسي لاستقبال وإرسال الرسائل"
        root.addView(label(default))
        root.addView(button("تعيين تطبيق الرسائل الأساسي") { requestSmsRole() })
        if (!session.isSignedIn) {
            val username = EditText(this).apply { hint = "اسم المستخدم أو رقم الهاتف" }
            val password = EditText(this).apply { hint = "كلمة المرور"; inputType = 129 }
            val result = label("")
            root.addView(username); root.addView(password); root.addView(result)
            root.addView(button("تسجيل الدخول") {
                lifecycleScope.launch {
                    result.text = "جارٍ التحقق…"
                    session.signIn(username.text.toString(), password.text.toString())
                        .onSuccess { result.text = "مرحباً $it" }
                        .onFailure { result.text = it.message ?: "تعذر تسجيل الدخول" }
                }
            })
        } else {
            root.addView(label("مرحباً ${session.employeeName}"))
            root.addView(button("تسجيل الخروج") { session.signOut(); showHome() })
        }
        root.addView(button("عرض الرسائل") { showMessages() })
        root.addView(button("رسالة جديدة") { startActivity(Intent(this, ComposeActivity::class.java)) })
        setContentView(root)
    }

    private fun requestSmsRole() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val manager = getSystemService(RoleManager::class.java)
            if (manager.isRoleAvailable(RoleManager.ROLE_SMS) && !manager.isRoleHeld(RoleManager.ROLE_SMS)) {
                startActivityForResult(manager.createRequestRoleIntent(RoleManager.ROLE_SMS), 8102)
            }
        } else {
            startActivity(Intent(Telephony.Sms.Intents.ACTION_CHANGE_DEFAULT).putExtra(Telephony.Sms.Intents.EXTRA_PACKAGE_NAME, packageName))
        }
    }

    private fun showMessages() {
        val list = base()
        list.addView(label("الرسائل النصية", 24f))
        try {
            contentResolver.query(Telephony.Sms.CONTENT_URI, arrayOf("_id", "address", "body", "date", "type"), null, null, "date DESC")?.use { cursor ->
                var count = 0
                while (cursor.moveToNext() && count < 100) {
                    val address = cursor.getString(cursor.getColumnIndexOrThrow("address")).orEmpty()
                    val body = cursor.getString(cursor.getColumnIndexOrThrow("body")).orEmpty()
                    val date = cursor.getLong(cursor.getColumnIndexOrThrow("date"))
                    list.addView(button("$address\n$body") {
                        startActivity(Intent(this, ComposeActivity::class.java).putExtra("phone", address))
                    })
                    count++
                }
                if (count == 0) list.addView(label("لا توجد رسائل حتى الآن"))
            }
        } catch (_: SecurityException) {
            list.addView(label("عيّن التطبيق كتطبيق الرسائل الأساسي واسمح بالصلاحيات لعرض الرسائل."))
        }
        list.addView(button("رسالة جديدة") { startActivity(Intent(this, ComposeActivity::class.java)) })
        setContentView(list)
    }

    override fun onResume() {
        super.onResume()
        if (::session.isInitialized && Telephony.Sms.getDefaultSmsPackage(this) == packageName) {
            // The system has assigned the SMS role; the user can now manage SMS in this app.
        }
    }
}
