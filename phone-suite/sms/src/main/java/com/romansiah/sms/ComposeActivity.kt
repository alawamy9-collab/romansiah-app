package com.romansiah.sms

import android.os.Bundle
import android.telephony.SmsManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity

class ComposeActivity : AppCompatActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 32, 24, 32)
            setBackgroundColor(0xFFFFFBFA.toInt())
        }
        val number = EditText(this).apply {
            hint = "رقم المستلم"
            setText(intent?.data?.schemeSpecificPart ?: intent?.getStringExtra("phone").orEmpty())
            inputType = 3
        }
        val body = EditText(this).apply { hint = "اكتب رسالتك"; minLines = 4; gravity = android.view.Gravity.TOP }
        root.addView(number); root.addView(body)
        root.addView(Button(this).apply {
            text = "إرسال الرسالة"
            setOnClickListener {
                val phone = number.text.toString().trim()
                val message = body.text.toString()
                if (phone.isBlank() || message.isBlank()) {
                    Toast.makeText(this@ComposeActivity, "أدخل الرقم ونص الرسالة", Toast.LENGTH_SHORT).show()
                    return@setOnClickListener
                }
                try {
                    val manager = if (android.os.Build.VERSION.SDK_INT >= 31) {
                        val subscription = SmsManager.getDefaultSmsSubscriptionId()
                        if (subscription >= 0) getSystemService(SmsManager::class.java).createForSubscriptionId(subscription)
                        else getSystemService(SmsManager::class.java)
                    } else SmsManager.getDefault()
                    val parts = manager.divideMessage(message)
                    manager.sendMultipartTextMessage(phone, null, parts, null, null)
                    Toast.makeText(this@ComposeActivity, "تم طلب إرسال الرسالة", Toast.LENGTH_SHORT).show()
                    finish()
                } catch (e: Exception) {
                    Toast.makeText(this@ComposeActivity, "تعذر إرسال الرسالة: ${e.message}", Toast.LENGTH_LONG).show()
                }
            }
        })
        setContentView(root)
    }
}
