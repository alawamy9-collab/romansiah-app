package com.romansiah.dialer

import android.content.Intent
import android.telecom.Call
import android.telecom.InCallService

class RomansiahInCallService : InCallService() {
    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        ActiveCall.current = call
        call.registerCallback(object : Call.Callback() {
            override fun onStateChanged(call: Call, state: Int) {
                ActiveCall.current = call
                sendBroadcast(Intent(CallScreenActivity.ACTION_CALL_CHANGED).setPackage(packageName))
                if (state == Call.STATE_DISCONNECTED) {
                    sendBroadcast(Intent(CallScreenActivity.ACTION_CALL_ENDED).setPackage(packageName))
                }
            }
        })
        val intent = Intent(this, CallScreenActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        startActivity(intent)
    }

    override fun onCallRemoved(call: Call) {
        if (ActiveCall.current === call) ActiveCall.current = null
        sendBroadcast(Intent(CallScreenActivity.ACTION_CALL_ENDED).setPackage(packageName))
        super.onCallRemoved(call)
    }
}

object ActiveCall {
    @Volatile var current: Call? = null
}
