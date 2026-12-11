package com.tapledger

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log

class Notification_ListenerService : NotificationListenerService() {

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        val packageName = sbn.packageName
        val extras = sbn.notification.extras
        val title = extras.getString("android.title") ?: "No Title"
        val text = extras.getCharSequence("android.text")?.toString() ?: ""

        Log.d("NotificationService", "New Notification from $packageName: $title - $text")

        // Save to the repository
        NotificationRepository.addNotification(packageName, title, text)
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification) {
        Log.d("NotificationService", "Notification removed from $sbn.packageName")
    }
}
