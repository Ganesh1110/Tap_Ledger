package com.tapledger

import android.content.Context
import android.provider.Settings
import android.os.Build
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.ReadableArray

class NotificationModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String {
        return "NotificationModule"
    }

    @ReactMethod
    fun isPermissionGranted(): Boolean {
        return checkPermission()
    }

    @ReactMethod
    fun openSettings() {
        if (!checkPermission()) {
            reactApplicationContext.startActivity(
                android.content.Intent("android.settings.ACTION_NOTIFICATION_SETTINGS")
            )
        }
    }

    @ReactMethod
    fun getLatestNotifications(): String {
        return "ready"
    }

    private fun checkPermission(): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val permissions = Settings.Secure.getString(reactApplicationContext.contentResolver, "notification_listener_enabled")
            return permissions != null && permissions.contains("com.tapledger")
        } else {
            return true
        }
    }
}