package com.tapledger

import android.content.Intent
import android.os.Build
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray
import com.facebook.react.module.annotations.ReactModule

@ReactModule(name = NotificationModule.NAME)
class NotificationModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = NAME

    @ReactMethod
    fun isPermissionGranted(promise: Promise) {
        promise.resolve(checkPermission())
    }

    @ReactMethod
    fun openSettings() {
        try {
            val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            reactApplicationContext.startActivity(intent)
        } catch (e: Exception) {
            // No settings screen available; nothing else to do.
        }
    }

    @ReactMethod
    fun getLatestNotifications(promise: Promise) {
        try {
            val notifications: WritableArray = Arguments.createArray()
            for (notification in NotificationRepository.getAll()) {
                val map = Arguments.createMap()
                map.putString("id", notification.id)
                map.putString("packageName", notification.packageName)
                map.putString("title", notification.title)
                map.putString("content", notification.content)
                map.putDouble("timestamp", notification.timestamp.toDouble())
                notifications.pushMap(map)
            }
            val result = Arguments.createMap()
            result.putArray("notifications", notifications)
            promise.resolve(result)
        } catch (e: Exception) {
            promise.reject("E_NOTIFICATIONS", e)
        }
    }

    private fun checkPermission(): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            val enabled = Settings.Secure.getString(
                reactApplicationContext.contentResolver,
                "enabled_notification_listeners"
            )
            return enabled != null && enabled.contains(reactApplicationContext.packageName)
        }
        return true
    }

    companion object {
        const val NAME = "NotificationModule"
    }
}
