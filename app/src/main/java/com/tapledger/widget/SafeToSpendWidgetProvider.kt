package com.tapledger.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.widget.RemoteViews
import com.tapledger.R
import com.tapledger.core.database.dao.BudgetAdjustmentDao
import com.tapledger.core.database.dao.BudgetAllocationDao
import com.tapledger.core.database.dao.BudgetPeriodDao
import com.tapledger.core.database.dao.CategoryDao
import com.tapledger.core.database.dao.TransactionAllocationDao
import com.tapledger.core.database.dao.TransactionDao
import com.tapledger.core.model.BudgetBucket
import com.tapledger.core.model.MoneyFormatter
import com.tapledger.core.model.TransactionKind
import com.tapledger.core.model.TransactionStatus
import com.tapledger.core.security.PrivacyModeManager
import com.tapledger.core.util.DateTimeUtils
import com.tapledger.domain.calculator.BudgetCalculator
import com.tapledger.domain.calculator.SafeDailySpendCalculator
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
import kotlin.math.abs

class SafeToSpendWidgetProvider : AppWidgetProvider() {

    @EntryPoint
    @InstallIn(SingletonComponent::class)
    interface SafeToSpendEntryPoint {
        fun budgetPeriodDao(): BudgetPeriodDao
        fun budgetAllocationDao(): BudgetAllocationDao
        fun budgetAdjustmentDao(): BudgetAdjustmentDao
        fun transactionDao(): TransactionDao
        fun transactionAllocationDao(): TransactionAllocationDao
        fun categoryDao(): CategoryDao
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        super.onUpdate(context, appWidgetManager, appWidgetIds)
        updateWidgets(context, appWidgetManager, appWidgetIds)
    }

    companion object {
        fun updateAll(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val componentName = ComponentName(context, SafeToSpendWidgetProvider::class.java)
            val appWidgetIds = appWidgetManager.getAppWidgetIds(componentName)
            if (appWidgetIds != null && appWidgetIds.isNotEmpty()) {
                val intent = Intent(context, SafeToSpendWidgetProvider::class.java).apply {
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
                        SafeToSpendEntryPoint::class.java
                    )
                    val today = LocalDate.now(DateTimeUtils.IST_ZONE)
                    val nowIST = DateTimeUtils.nowEpochMillis()
                    val isPrivacy = PrivacyModeManager.isEnabled(context)

                    val period = entryPoint.budgetPeriodDao().getByYearMonth(today.year, today.monthValue)
                    val result = if (period != null) {
                        val allocations = entryPoint.budgetAllocationDao().getAllocationsForPeriodSync(period.id)
                        val adjustments = entryPoint.budgetAdjustmentDao().getAdjustmentsForPeriodSync(period.id)
                        val periodTxs = entryPoint.transactionDao().getTransactionsInPeriod(period.startAt, period.endAt)
                        val periodAllocations = entryPoint.transactionAllocationDao().getAllocationsInPeriod(period.startAt, period.endAt)
                        val categoryNames = entryPoint.categoryDao().getAllCategoriesSync().associate { it.id to it.name }

                        val summary = BudgetCalculator.calculateBudgetPeriodSummary(
                            period = period,
                            allocations = allocations,
                            adjustments = adjustments,
                            transactions = periodTxs,
                            allocationsForTransactions = periodAllocations,
                            categoryNames = categoryNames
                        )

                        val todayStart = DateTimeUtils.getStartOfDayEpochMillis(nowIST)
                        val todayEnd = todayStart + SafeDailySpendCalculator.MILLIS_PER_IST_DAY
                        val todayTxIds = periodTxs
                            .filter { it.occurredAt in todayStart until todayEnd && it.status != TransactionStatus.VOIDED && it.status != TransactionStatus.IGNORED }
                            .map { it.id }
                            .toSet()
                        val savingsCategoryIds = summary.categorySummaries
                            .filter { it.allocation.bucketSnapshot == BudgetBucket.SAVINGS }
                            .map { it.allocation.categoryId }
                            .toSet()

                        var todaySpent = 0L
                        for (alloc in periodAllocations) {
                            if (alloc.transactionId in todayTxIds && alloc.categoryId !in savingsCategoryIds) {
                                val tx = periodTxs.find { it.id == alloc.transactionId }
                                if (tx?.kind == TransactionKind.EXPENSE) {
                                    todaySpent += alloc.amountPaise
                                }
                            }
                        }

                        SafeDailySpendCalculator.calculate(
                            heroBudgetPaise = summary.dashboardHeroBudgetPaise,
                            heroSpentPaise = summary.dashboardHeroSpendPaise,
                            periodStartAt = period.startAt,
                            periodEndAt = period.endAt,
                            nowIST = nowIST,
                            isClosed = period.status.name == "CLOSED",
                            todaySpentPaise = todaySpent
                        )
                    } else null

                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_safe_to_spend)

                        if (result == null) {
                            views.setTextViewText(R.id.tv_safe_days_left, "${today.lengthOfMonth() - today.dayOfMonth + 1}d left")
                            views.setTextViewText(R.id.tv_safe_today_amount, if (isPrivacy) "₹ ••••" else "₹0")
                            views.setTextViewText(R.id.tv_safe_today_sub, "No monthly budget set")
                            views.setTextViewText(R.id.tv_safe_month_remaining, "Tap to configure budget")
                        } else {
                            views.setTextViewText(R.id.tv_safe_days_left, "${result.daysRemaining}d left")
                            val amountText = if (isPrivacy) {
                                "₹ ••••"
                            } else {
                                MoneyFormatter.formatPaiseToRupees(result.todayRemainingPaise)
                            }
                            views.setTextViewText(R.id.tv_safe_today_amount, amountText)
                            val color = if (result.isOverBudget || result.todayRemainingPaise == 0L) {
                                Color.parseColor("#FF5252")
                            } else {
                                Color.parseColor("#00E676")
                            }
                            views.setTextColor(R.id.tv_safe_today_amount, color)
                            views.setTextViewText(
                                R.id.tv_safe_today_sub,
                                if (isPrivacy) "Daily allowance" else "left today (daily cap ${MoneyFormatter.formatPaiseToRupees(result.safeDailyPaise)})"
                            )
                            val remText = when {
                                isPrivacy -> "Monthly left: ₹ ••••"
                                result.remainingBudgetPaise >= 0L -> "Monthly left: ${MoneyFormatter.formatPaiseToRupees(result.remainingBudgetPaise)}"
                                else -> "Over budget: ${MoneyFormatter.formatPaiseToRupees(abs(result.remainingBudgetPaise))}"
                            }
                            views.setTextViewText(R.id.tv_safe_month_remaining, remText)
                        }

                        val openIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                            putExtra("start_destination", Screen.Dashboard.route)
                        }
                        val openPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId * 10 + 1,
                            openIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_safe_root, openPendingIntent)
                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                } catch (_: Exception) {
                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_safe_to_spend)
                        val openIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                        }
                        val openPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId,
                            openIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_safe_root, openPendingIntent)
                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                }
            }
        }
    }
}
