package com.romansiah.dialer

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Bundle
import android.telecom.Call
import android.view.Gravity
import android.view.WindowManager
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.romansiah.phone.shared.RomansiahSession
import kotlinx.coroutines.launch

class CallScreenActivity : AppCompatActivity() {
    companion object {
        const val ACTION_CALL_CHANGED = "com.romansiah.dialer.CALL_CHANGED"
        const val ACTION_CALL_ENDED = "com.romansiah.dialer.CALL_ENDED"
    }
    private lateinit var title: TextView
    private lateinit var info: TextView
    private lateinit var session: RomansiahSession
    private val updates = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action == ACTION_CALL_ENDED && ActiveCall.current == null) finish() else refresh()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (android.os.Build.VERSION.SDK_INT >= 27) setShowWhenLocked(true)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        session = RomansiahSession(this)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(28, 48, 28, 48)
            setBackgroundColor(0xFFFAF7F6.toInt())
        }
        title = TextView(this).apply { textSize = 28f; gravity = Gravity.CENTER; setTextColor(0xFF54202A.toInt()) }
        info = TextView(this).apply { textSize = 17f; gravity = Gravity.CENTER; setTextColor(0xFF333333.toInt()) }
        root.addView(title); root.addView(info)
        root.addView(Button(this).apply { text = "رد على المكالمة"; setOnClickListener { ActiveCall.current?.answer(android.telecom.VideoProfile.STATE_AUDIO_ONLY) } })
        root.addView(Button(this).apply { text = "إنهاء المكالمة"; setOnClickListener { ActiveCall.current?.disconnect(); finish() } })
        setContentView(root)
        registerReceiver(updates, IntentFilter().apply { addAction(ACTION_CALL_CHANGED); addAction(ACTION_CALL_ENDED) }, RECEIVER_NOT_EXPORTED)
        refresh()
    }

    private fun refresh() {
        val call = ActiveCall.current ?: run { finish(); return }
        val number = call.details.handle?.schemeSpecificPart.orEmpty()
        title.text = number.ifBlank { "مكالمة هاتفية" }
        info.text = when (call.state) {
            Call.STATE_RINGING -> "مكالمة واردة"
            Call.STATE_DIALING -> "جارٍ الاتصال"
            Call.STATE_ACTIVE -> "المكالمة متصلة"
            Call.STATE_HOLDING -> "المكالمة قيد الانتظار"
            else -> "حالة المكالمة"
        }
        if (session.isSignedIn && number.isNotBlank()) {
            lifecycleScope.launch {
                val customer = session.findCustomer(number)
                if (customer != null && ActiveCall.current === call) {
                    info.text = "${info.text}\n\n${customer.name}\n${customer.address.orEmpty()}"
                    customer.mapUrl?.let { info.append("\nالموقع المحفوظ: $it") }
                }
            }
        } else if (!session.isSignedIn) info.append("\nسجّل الدخول لعرض بيانات العملاء")
    }

    override fun onDestroy() {
        runCatching { unregisterReceiver(updates) }
        super.onDestroy()
    }
}
