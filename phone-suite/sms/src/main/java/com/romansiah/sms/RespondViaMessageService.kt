package com.romansiah.sms

import android.app.Service
import android.content.Intent
import android.os.IBinder

class RespondViaMessageService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val compose = Intent(this, ComposeActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            .setData(intent?.data)
        startActivity(compose)
        stopSelf(startId)
        return START_NOT_STICKY
    }
}
