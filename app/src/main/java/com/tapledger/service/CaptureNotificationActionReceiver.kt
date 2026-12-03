package com.tapledger.service

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.tapledger.core.model.BudgetBucket
import com.tapledger.widget.BucketRingsWidgetProvider
import com.tapledger.widget.CreditCardDueWidgetProvider
import com.tapledger.widget.MonthProgressWidgetProvider
import com.tapledger.widget.PendingInboxWidgetProvider
import com.tapledger.widget.SafeToSpendWidgetProvider
import com.tapledger.widget.TapLedgerWidgetProvider
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

/**
 * Handles quick-categorization action buttons (Needs / Wants / Savings)
 * from captured transaction notifications using the same guards as the Pending Inbox widget.
 */
class CaptureNotificationActionReceiver : BroadcastReceiver() {

    @EntryPoint
    @InstallIn(SingletonComponent::class)
    interface ReceiverEntryPoint {
        fun quickCategorizeHandler(): QuickCategorizeHandler
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION_CATEGORIZE_CAPTURE) return

        val txId = intent.getLongExtra(EXTRA_TRANSACTION_ID, -1L)
        val bucketName = intent.getStringExtra(EXTRA_BUCKET)
        val notificationId = intent.getIntExtra(EXTRA_NOTIFICATION_ID, -1)
        val targetBucket = bucketName?.let {
            runCatching { BudgetBucket.valueOf(it) }.getOrNull()
        }

        if (txId <= 0L || targetBucket == null) return

        val pendingResult = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val entryPoint = EntryPointAccessors.fromApplication(
                    context.applicationContext,
                    ReceiverEntryPoint::class.java
                )
                entryPoint.quickCategorizeHandler().categorizeByBucket(
                    txId = txId,
                    targetBucket = targetBucket,
                    reason = "Categorized via Capture Notification"
                )
                if (notificationId != -1) {
                    val notificationManager =
                        context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                    notificationManager.cancel(notificationId)
                }
            } catch (_: Exception) {
                // Keep receiver resilient; widgets will still refresh current DB state.
            } finally {
                PendingInboxWidgetProvider.updateAll(context)
                BucketRingsWidgetProvider.updateAll(context)
                TapLedgerWidgetProvider.updateAll(context)
                SafeToSpendWidgetProvider.updateAll(context)
                MonthProgressWidgetProvider.updateAll(context)
                CreditCardDueWidgetProvider.updateAll(context)
                pendingResult.finish()
            }
        }
    }

    companion object {
        const val ACTION_CATEGORIZE_CAPTURE = "com.tapledger.service.ACTION_CATEGORIZE_CAPTURE"
        const val EXTRA_TRANSACTION_ID = "extra_transaction_id"
        const val EXTRA_BUCKET = "extra_bucket"
        const val EXTRA_NOTIFICATION_ID = "extra_notification_id"
    }
}
