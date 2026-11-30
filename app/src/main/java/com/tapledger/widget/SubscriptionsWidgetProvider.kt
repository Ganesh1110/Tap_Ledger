package com.tapledger.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import com.tapledger.R
import com.tapledger.core.database.dao.BudgetPeriodDao
import com.tapledger.core.database.dao.RecurringCommitmentDao
import com.tapledger.core.database.dao.TransactionDao
import com.tapledger.core.model.MoneyFormatter
import com.tapledger.core.util.DateTimeUtils
import com.tapledger.domain.feature.SmartFintechFeatures
import com.tapledger.ui.MainActivity
import com.tapledger.ui.navigation.Screen
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.time.LocalDate

class SubscriptionsWidgetProvider : AppWidgetProvider() {

    @EntryPoint
    @InstallIn(SingletonComponent::class)
    interface SubscriptionsWidgetEntryPoint {
        fun recurringCommitmentDao(): RecurringCommitmentDao
        fun budgetPeriodDao(): BudgetPeriodDao
        fun transactionDao(): TransactionDao
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        super.onUpdate(context, appWidgetManager, appWidgetIds)
        updateWidgets(context, appWidgetManager, appWidgetIds)
    }

    companion object {
        fun updateAll(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val componentName = ComponentName(context, SubscriptionsWidgetProvider::class.java)
            val appWidgetIds = appWidgetManager.getAppWidgetIds(componentName)
            if (appWidgetIds != null && appWidgetIds.isNotEmpty()) {
                val intent = Intent(context, SubscriptionsWidgetProvider::class.java).apply {
                    action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
                    putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, appWidgetIds)
                }
                context.sendBroadcast(intent)
            }
        }

        fun updateWidgets(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
            CoroutineScope(Dispatchers.IO).launch {
                try {
                    val entryPoint = EntryPointAccessors.fromApplication(
                        context.applicationContext,
                        SubscriptionsWidgetEntryPoint::class.java
                    )
                    val recurringCommitmentDao = entryPoint.recurringCommitmentDao()
                    val budgetPeriodDao = entryPoint.budgetPeriodDao()
                    val transactionDao = entryPoint.transactionDao()

                    val activeCommitments = recurringCommitmentDao.getAllActiveSync()
                    val today = LocalDate.now(DateTimeUtils.IST_ZONE)
                    val startOfMonth = DateTimeUtils.getStartOfMonthEpochMillis(today.year, today.monthValue)
                    val endOfMonth = DateTimeUtils.getEndOfMonthEpochMillis(today.year, today.monthValue)

                    val monthTransactions = transactionDao.getTransactionsInPeriod(startOfMonth, endOfMonth)

                    val (upcoming, hikes) = SmartFintechFeatures.calculateSubscriptionsAndHikes(
                        commitments = activeCommitments,
                        periodTransactions = monthTransactions,
                        todayDayOfMonth = today.dayOfMonth
                    )

                    val unpaid = upcoming.filter { !it.isPaidThisMonth }
                    val totalUnpaidPaise = unpaid.sumOf { it.amountPaise }
                    val hikeMap = hikes.associateBy { it.commitmentName.lowercase() }

                    val isPrivacy = com.tapledger.core.security.PrivacyModeManager.isPrivacyMode.value

                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_subscriptions)

                        views.setTextViewText(
                            R.id.tv_widget_sub_total,
                            if (isPrivacy) "•••• Due"
                            else if (totalUnpaidPaise > 0L) "${MoneyFormatter.formatPaiseToRupees(totalUnpaidPaise)} Due" else "0 Due"
                        )

                        if (unpaid.isEmpty()) {
                            views.setViewVisibility(R.id.tv_widget_sub_empty, View.VISIBLE)
                            if (activeCommitments.isEmpty()) {
                                views.setTextViewText(R.id.tv_widget_sub_empty, "No recurring bills set up yet.\nTap to manage in TapLedger.")
                            } else {
                                views.setTextViewText(R.id.tv_widget_sub_empty, "All recurring bills paid this month! ✨")
                            }
                            views.setViewVisibility(R.id.row_sub_1, View.GONE)
                            views.setViewVisibility(R.id.row_sub_2, View.GONE)
                            views.setViewVisibility(R.id.row_sub_3, View.GONE)
                        } else {
                            views.setViewVisibility(R.id.tv_widget_sub_empty, View.GONE)

                            // Row 1
                            val item1 = unpaid.getOrNull(0)
                            if (item1 != null) {
                                views.setViewVisibility(R.id.row_sub_1, View.VISIBLE)
                                views.setTextViewText(R.id.tv_sub_name_1, item1.name)
                                views.setTextViewText(R.id.tv_sub_amount_1, if (isPrivacy) "••••" else MoneyFormatter.formatPaiseToRupees(item1.amountPaise))
                                val dueLabel = when {
                                    item1.daysUntilDue == 0 -> "Due today!"
                                    item1.daysUntilDue in 1..3 -> "Due in ${item1.daysUntilDue} days"
                                    item1.daysUntilDue > 3 -> "Due on day ${item1.dueDay}"
                                    else -> "Overdue (day ${item1.dueDay})"
                                }
                                views.setTextViewText(R.id.tv_sub_due_1, dueLabel)
                                if (hikeMap.containsKey(item1.name.lowercase())) {
                                    views.setViewVisibility(R.id.tv_sub_hike_1, View.VISIBLE)
                                } else {
                                    views.setViewVisibility(R.id.tv_sub_hike_1, View.GONE)
                                }
                            } else {
                                views.setViewVisibility(R.id.row_sub_1, View.GONE)
                            }

                            // Row 2
                            val item2 = unpaid.getOrNull(1)
                            if (item2 != null) {
                                views.setViewVisibility(R.id.row_sub_2, View.VISIBLE)
                                views.setTextViewText(R.id.tv_sub_name_2, item2.name)
                                views.setTextViewText(R.id.tv_sub_amount_2, if (isPrivacy) "••••" else MoneyFormatter.formatPaiseToRupees(item2.amountPaise))
                                val dueLabel = when {
                                    item2.daysUntilDue == 0 -> "Due today!"
                                    item2.daysUntilDue in 1..3 -> "Due in ${item2.daysUntilDue} days"
                                    item2.daysUntilDue > 3 -> "Due on day ${item2.dueDay}"
                                    else -> "Overdue (day ${item2.dueDay})"
                                }
                                views.setTextViewText(R.id.tv_sub_due_2, dueLabel)
                                if (hikeMap.containsKey(item2.name.lowercase())) {
                                    views.setViewVisibility(R.id.tv_sub_hike_2, View.VISIBLE)
                                } else {
                                    views.setViewVisibility(R.id.tv_sub_hike_2, View.GONE)
                                }
                            } else {
                                views.setViewVisibility(R.id.row_sub_2, View.GONE)
                            }

                            // Row 3
                            val item3 = unpaid.getOrNull(2)
                            if (item3 != null) {
                                views.setViewVisibility(R.id.row_sub_3, View.VISIBLE)
                                views.setTextViewText(R.id.tv_sub_name_3, item3.name)
                                views.setTextViewText(R.id.tv_sub_amount_3, if (isPrivacy) "••••" else MoneyFormatter.formatPaiseToRupees(item3.amountPaise))
                                val dueLabel = when {
                                    item3.daysUntilDue == 0 -> "Due today!"
                                    item3.daysUntilDue in 1..3 -> "Due in ${item3.daysUntilDue} days"
                                    item3.daysUntilDue > 3 -> "Due on day ${item3.dueDay}"
                                    else -> "Overdue (day ${item3.dueDay})"
                                }
                                views.setTextViewText(R.id.tv_sub_due_3, dueLabel)
                                if (hikeMap.containsKey(item3.name.lowercase())) {
                                    views.setViewVisibility(R.id.tv_sub_hike_3, View.VISIBLE)
                                } else {
                                    views.setViewVisibility(R.id.tv_sub_hike_3, View.GONE)
                                }
                            } else {
                                views.setViewVisibility(R.id.row_sub_3, View.GONE)
                            }
                        }

                        // Root Intent -> Open Dashboard
                        val rootIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                            putExtra("start_destination", Screen.Dashboard.route)
                        }
                        val rootPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId * 10 + 5,
                            rootIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_sub_root, rootPendingIntent)

                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                } catch (e: Exception) {
                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_subscriptions)
                        val rootIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                        }
                        val rootPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId,
                            rootIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_sub_root, rootPendingIntent)
                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                }
            }
        }
    }
}
