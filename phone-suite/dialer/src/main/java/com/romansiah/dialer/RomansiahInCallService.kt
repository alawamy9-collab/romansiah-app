package com.romansiah.dialer

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.os.Build
import android.telecom.Call
import android.telecom.InCallService
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

class RomansiahInCallService : InCallService() {
    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        ActiveCall.current = call
        call.registerCallback(object : Call.Callback() {
            override fun onStateChanged(call: Call, state: Int) {
                ActiveCall.current = call
                sendBroadcast(Intent(CallScreenActivity.ACTION_CALL_CHANGED).setPackage(packageName))
                if (state == Call.STATE_DISCONNECTED) {
                    NotificationManagerCompat.from(this@RomansiahInCallService).cancel(901)
                    sendBroadcast(Intent(CallScreenActivity.ACTION_CALL_ENDED).setPackage(packageName))
                }
            }
        })
        if (call.state == Call.STATE_RINGING) showIncomingCallNotification(call)
        val intent = Intent(this, CallScreenActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        startActivity(intent)
    }

    private fun showIncomingCallNotification(call: Call) {
        val manager = getSystemService(NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(
                NotificationChannel("romansiah_calls", "مكالمات الرومانسية", NotificationManager.IMPORTANCE_HIGH).apply {
                    description = "تنبيهات المكالمات الواردة"
                    lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
                }
            )
        }
        val fullScreen = PendingIntent.getActivity(
            this, 901, Intent(this, CallScreenActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val number = call.details.handle?.schemeSpecificPart.orEmpty()
        val notification = NotificationCompat.Builder(this, "romansiah_calls")
            .setSmallIcon(android.R.drawable.sym_action_call)
            .setContentTitle("مكالمة واردة")
            .setContentText(number)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setOngoing(true)
            .setFullScreenIntent(fullScreen, true)
            .setContentIntent(fullScreen)
            .build()
        runCatching { NotificationManagerCompat.from(this).notify(901, notification) }
    }

    override fun onCallRemoved(call: Call) {
        if (ActiveCall.current === call) ActiveCall.current = null
        NotificationManagerCompat.from(this).cancel(901)
        sendBroadcast(Intent(CallScreenActivity.ACTION_CALL_ENDED).setPackage(packageName))
        super.onCallRemoved(call)
    }
}

object ActiveCall {
    @Volatile var current: Call? = null
}
