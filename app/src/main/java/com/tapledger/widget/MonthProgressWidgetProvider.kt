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
import com.tapledger.core.model.MoneyFormatter
import com.tapledger.core.security.PrivacyModeManager
import com.tapledger.core.util.DateTimeUtils
import com.tapledger.domain.calculator.BudgetCalculator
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

class MonthProgressWidgetProvider : AppWidgetProvider() {

    @EntryPoint
    @InstallIn(SingletonComponent::class)
    interface MonthProgressEntryPoint {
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
            val componentName = ComponentName(context, MonthProgressWidgetProvider::class.java)
            val appWidgetIds = appWidgetManager.getAppWidgetIds(componentName)
            if (appWidgetIds != null && appWidgetIds.isNotEmpty()) {
                val intent = Intent(context, MonthProgressWidgetProvider::class.java).apply {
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
                        MonthProgressEntryPoint::class.java
                    )
                    val today = LocalDate.now(DateTimeUtils.IST_ZONE)
                    val monthTitle = DateTimeUtils.formatMonthYear(today.year, today.monthValue)
                    val isPrivacy = PrivacyModeManager.isEnabled(context)

                    val period = entryPoint.budgetPeriodDao().getByYearMonth(today.year, today.monthValue)
                    val (spentPaise, budgetPaise) = if (period != null) {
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
                        summary.dashboardHeroSpendPaise to summary.dashboardHeroBudgetPaise
                    } else {
                        0L to 0L
                    }

                    val percent = if (budgetPaise > 0L) {
                        ((spentPaise * 100L) / budgetPaise).toInt().coerceIn(0, 100)
                    } else 0
                    val remainingPaise = budgetPaise - spentPaise
                    val isOver = budgetPaise > 0L && remainingPaise < 0L
                    val statusColor = when {
                        isOver -> Color.parseColor("#FF5252")
                        percent >= 80 -> Color.parseColor("#FFA726")
                        else -> Color.parseColor("#00E676")
                    }

                    val progressFraction = if (budgetPaise > 0L) {
                        (spentPaise.toFloat() / budgetPaise.toFloat()).coerceIn(0f, 1f)
                    } else 0f
                    val paceFraction = today.dayOfMonth.toFloat() / today.lengthOfMonth().toFloat()

                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_month_progress)
                        views.setTextViewText(R.id.tv_month_title, monthTitle)
                        views.setTextViewText(R.id.tv_month_percent, "$percent% used")
                        views.setTextColor(R.id.tv_month_percent, statusColor)
                        views.setImageViewBitmap(
                            R.id.iv_month_progress_bar,
                            WidgetProgressRenderer.renderHorizontalBar(
                                progressFraction = progressFraction,
                                fillColor = statusColor,
                                paceFraction = paceFraction
                            )
                        )

                        views.setTextViewText(
                            R.id.tv_month_spent,
                            if (isPrivacy) "₹ ••••" else MoneyFormatter.formatPaiseToRupees(spentPaise)
                        )
                        views.setTextViewText(
                            R.id.tv_month_remaining_label,
                            if (isOver) "OVER BY" else "REMAINING"
                        )
                        views.setTextViewText(
                            R.id.tv_month_remaining,
                            when {
                                isPrivacy -> "₹ ••••"
                                budgetPaise <= 0L -> "No budget"
                                isOver -> MoneyFormatter.formatPaiseToRupees(abs(remainingPaise))
                                else -> MoneyFormatter.formatPaiseToRupees(remainingPaise)
                            }
                        )
                        views.setTextColor(R.id.tv_month_remaining, statusColor)
                        views.setTextViewText(
                            R.id.tv_month_budget_total,
                            if (isPrivacy) "Budget: ₹ •••• • White line = pace" else "Budget: ${MoneyFormatter.formatPaiseToRupees(budgetPaise)} • White line = pace"
                        )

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
                        views.setOnClickPendingIntent(R.id.widget_month_root, openPendingIntent)
                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                } catch (_: Exception) {
                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_month_progress)
                        val openIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                        }
                        val openPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId,
                            openIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_month_root, openPendingIntent)
                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                }
            }
        }
    }
}
