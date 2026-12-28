package com.romansiah.dialer

import android.app.Activity
import android.app.role.RoleManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.telecom.TelecomManager
import android.view.Gravity
import android.view.View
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
    private lateinit var status: TextView
    private val requestDialer = 8101

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        session = RomansiahSession(this)
        if (intent?.data != null && intent.data?.scheme == "tel") {
            showDialPad(intent.data)
        } else showHome()
    }

    private fun base(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        gravity = Gravity.CENTER
        setPadding(32, 48, 32, 48)
        setBackgroundColor(0xFFFFFBFA.toInt())
    }

    private fun text(value: String, size: Float = 18f) = TextView(this).apply {
        text = value; textSize = size; gravity = Gravity.CENTER
        setTextColor(0xFF54202A.toInt()); setPadding(8, 14, 8, 14)
    }

    private fun button(value: String, action: () -> Unit) = Button(this).apply {
        text = value; setOnClickListener { action() }
    }

    private fun showHome() {
        val root = base()
        root.addView(text("اتصالات الرومانسية", 27f))
        root.addView(text("اتصال واضح… وبيانات عميلك أمامك"))
        status = text(if (isDefaultDialer()) "التطبيق هو تطبيق الاتصال الأساسي" else "يجب تعيين التطبيق كتطبيق الاتصال الأساسي")
        root.addView(status)
        root.addView(button("تعيين تطبيق الاتصال الأساسي") { requestDefaultDialer() })
        if (!session.isSignedIn) {
            val username = EditText(this).apply { hint = "اسم المستخدم أو رقم الهاتف" }
            val password = EditText(this).apply { hint = "كلمة المرور"; inputType = 129 }
            val error = text("")
            root.addView(username); root.addView(password); root.addView(error)
            root.addView(button("تسجيل الدخول") {
                lifecycleScope.launch {
                    error.text = "جارٍ التحقق…"
                    session.signIn(username.text.toString(), password.text.toString())
                        .onSuccess { error.text = "مرحباً $it" }
                        .onFailure { error.text = it.message ?: "تعذر تسجيل الدخول" }
                }
            })
        } else {
            root.addView(text("مرحباً ${session.employeeName}"))
            root.addView(button("تسجيل الخروج") { session.signOut(); showHome() })
        }
        setContentView(root)
    }

    private fun isDefaultDialer(): Boolean {
        val telecom = getSystemService(TELECOM_SERVICE) as TelecomManager
        return telecom.defaultDialerPackage == packageName
    }

    private fun requestDefaultDialer() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val manager = getSystemService(RoleManager::class.java)
            if (manager.isRoleAvailable(RoleManager.ROLE_DIALER) && !manager.isRoleHeld(RoleManager.ROLE_DIALER)) {
                startActivityForResult(manager.createRequestRoleIntent(RoleManager.ROLE_DIALER), requestDialer)
            }
        } else {
            startActivity(Intent(TelecomManager.ACTION_CHANGE_DEFAULT_DIALER).putExtra(TelecomManager.EXTRA_CHANGE_DEFAULT_DIALER_PACKAGE_NAME, packageName))
        }
    }

    private fun showDialPad(initial: Uri?) {
        val root = base()
        root.addView(text("اتصالات الرومانسية", 25f))
        val number = EditText(this).apply {
            hint = "رقم الهاتف"
            inputType = 3
            setText(initial?.schemeSpecificPart.orEmpty())
        }
        root.addView(number)
        root.addView(button("اتصال") {
            val value = number.text.toString().trim()
            if (value.isNotBlank()) {
                try {
                    val telecom = getSystemService(TELECOM_SERVICE) as TelecomManager
                    telecom.placeCall(Uri.fromParts("tel", value, null), Bundle())
                } catch (_: SecurityException) {
                    startActivity(Intent(Intent.ACTION_CALL, Uri.fromParts("tel", value, null)))
                }
            }
        })
        setContentView(root)
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == requestDialer) showHome()
    }
}
