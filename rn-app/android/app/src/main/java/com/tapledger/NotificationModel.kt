package com.tapledger

import java.util.concurrent.CopyOnWriteArrayList

data class NotificationData(
    val id: String,
    val packageName: String,
    val title: String,
    val content: String,
    val timestamp: Long
)

/**
 * This repository handles the storage of notifications.
 * We are using an in-memory CopyOnWriteArrayList for immediate reactivity.
 * For persistence across app restarts, this can be swapped to Room Database.
 */
object NotificationRepository {
    private val notifications = CopyOnWriteArrayList<NotificationData>()

    fun addNotification(packageName: String, title: String, content: String) {
        val newData = NotificationData(
            id = System.currentTimeMillis().toString(),
            packageName = packageName,
            title = title,
            content = content,
            timestamp = System.currentTimeMillis()
        )
        notifications.add(0, newData)
        
        // Limit to 100 entries to keep memory usage low
        if (notifications.size > 100) {
            notifications.removeAt(notifications.size - 1)
        }
    }

    fun getAll(): List<NotificationData> {
        return notifications.toList()
    }
}
