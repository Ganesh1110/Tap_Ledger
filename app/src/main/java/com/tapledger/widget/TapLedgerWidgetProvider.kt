package com.tapledger.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import com.tapledger.R
import com.tapledger.core.database.dao.AccountDao
import com.tapledger.core.database.dao.BudgetAllocationDao
import com.tapledger.core.database.dao.BudgetPeriodDao
import com.tapledger.core.database.dao.TransactionDao
import com.tapledger.core.model.MoneyFormatter
import com.tapledger.core.model.TransactionKind
import com.tapledger.core.model.TransactionStatus
import com.tapledger.core.security.PrivacyModeManager
import com.tapledger.core.util.DateTimeUtils
import com.tapledger.domain.calculator.AccountBalanceCalculator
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

class TapLedgerWidgetProvider : AppWidgetProvider() {

    @EntryPoint
    @InstallIn(SingletonComponent::class)
    interface WidgetEntryPoint {
        fun accountDao(): AccountDao
        fun budgetPeriodDao(): BudgetPeriodDao
        fun budgetAllocationDao(): BudgetAllocationDao
        fun transactionDao(): TransactionDao
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_TOGGLE_PRIVACY) {
            PrivacyModeManager.toggle(context)
            updateAll(context)
            SubscriptionsWidgetProvider.updateAll(context)
            PendingInboxWidgetProvider.updateAll(context)
            BucketRingsWidgetProvider.updateAll(context)
            CreditCardDueWidgetProvider.updateAll(context)
            SafeToSpendWidgetProvider.updateAll(context)
            MonthProgressWidgetProvider.updateAll(context)
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        super.onUpdate(context, appWidgetManager, appWidgetIds)
        updateWidgets(context, appWidgetManager, appWidgetIds)
    }

    companion object {
        const val ACTION_TOGGLE_PRIVACY = "com.tapledger.widget.ACTION_TOGGLE_PRIVACY"

        fun updateAll(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val componentName = ComponentName(context, TapLedgerWidgetProvider::class.java)
            val appWidgetIds = appWidgetManager.getAppWidgetIds(componentName)
            if (appWidgetIds != null && appWidgetIds.isNotEmpty()) {
                val intent = Intent(context, TapLedgerWidgetProvider::class.java).apply {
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
                        WidgetEntryPoint::class.java
                    )
                    val accountDao = entryPoint.accountDao()
                    val budgetPeriodDao = entryPoint.budgetPeriodDao()
                    val budgetAllocationDao = entryPoint.budgetAllocationDao()
                    val transactionDao = entryPoint.transactionDao()

                    // 1. Calculate Total Balance across active accounts
                    val allAccounts = accountDao.getAllAccountsSync().filter { it.isActive }
                    val summaries = allAccounts.map { acc ->
                        val txs = transactionDao.getBalanceTransactionsForAccount(acc.id, 0L)
                        AccountBalanceCalculator.calculateAccountBalance(acc, txs)
                    }
                    val netWorthSummary = AccountBalanceCalculator.calculateNetWorth(summaries)
                    val netWorthPaise = netWorthSummary.netWorthPaise

                    // 2. Calculate Current Month Budget & Spending
                    val today = LocalDate.now(DateTimeUtils.IST_ZONE)
                    val startOfMonth = DateTimeUtils.getStartOfMonthEpochMillis(today.year, today.monthValue)
                    val endOfMonth = DateTimeUtils.getEndOfMonthEpochMillis(today.year, today.monthValue)

                    val currentPeriod = budgetPeriodDao.getByYearMonth(today.year, today.monthValue)
                    val totalBudgetPaise = if (currentPeriod != null) {
                        budgetAllocationDao.getAllocationsForPeriodSync(currentPeriod.id)
                            .sumOf { it.amountPaise }
                    } else 0L

                    val monthTransactions = transactionDao.getTransactionsInPeriod(startOfMonth, endOfMonth)
                    val totalSpentPaise = monthTransactions
                        .filter { it.kind == TransactionKind.EXPENSE && it.status != TransactionStatus.VOIDED && it.status != TransactionStatus.IGNORED }
                        .sumOf { it.amountPaise }

                    val progressPercent = if (totalBudgetPaise > 0L) {
                        ((totalSpentPaise * 100L) / totalBudgetPaise).toInt().coerceIn(0, 100)
                    } else 0

                    val isOverBudget = totalBudgetPaise > 0L && totalSpentPaise > totalBudgetPaise
                    val remainingPaise = totalBudgetPaise - totalSpentPaise

                    // 3. Safe Daily Spend calculation
                    val daysInMonth = today.lengthOfMonth()
                    val daysRemaining = (daysInMonth - today.dayOfMonth + 1).coerceAtLeast(1)
                    val safeDailyPaise = if (remainingPaise > 0L) (remainingPaise / daysRemaining.toLong()) else 0L

                    val isPrivacy = PrivacyModeManager.isEnabled(context)

                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_tapledger)

                        // Privacy Masking vs Exact Balances
                        if (isPrivacy) {
                            views.setTextViewText(R.id.tv_widget_balance_value, "₹ ••••••")
                            views.setTextViewText(R.id.tv_widget_safe_value, "₹ ••••")
                            views.setTextViewText(R.id.btn_widget_privacy, "Show")
                            views.setTextViewText(R.id.tv_widget_spent_text, "Spent ₹ ••••")
                        } else {
                            views.setTextViewText(R.id.tv_widget_balance_value, MoneyFormatter.formatPaiseToRupees(netWorthPaise))
                            views.setTextViewText(R.id.tv_widget_safe_value, MoneyFormatter.formatPaiseToRupees(safeDailyPaise))
                            views.setTextViewText(R.id.btn_widget_privacy, "Hide")
                            views.setTextViewText(R.id.tv_widget_spent_text, "Spent ${MoneyFormatter.formatPaiseToRupees(totalSpentPaise)}")
                        }

                        val paceFraction = today.dayOfMonth.toFloat() / daysInMonth.toFloat()
                        if (totalBudgetPaise > 0L) {
                            val progressFraction = (totalSpentPaise.toFloat() / totalBudgetPaise.toFloat()).coerceIn(0f, 1f)
                            val barColor = when {
                                isOverBudget -> android.graphics.Color.parseColor("#FF5252")
                                progressPercent >= 80 -> android.graphics.Color.parseColor("#FFA726")
                                else -> android.graphics.Color.parseColor("#00E676")
                            }
                            views.setImageViewBitmap(
                                R.id.iv_widget_budget_bar,
                                WidgetProgressRenderer.renderHorizontalBar(
                                    progressFraction = progressFraction,
                                    fillColor = barColor,
                                    paceFraction = paceFraction
                                )
                            )
                            views.setTextViewText(
                                R.id.tv_widget_budget_caption,
                                if (isPrivacy) "Monthly Budget: ₹ •••••" else "Monthly Budget: ${MoneyFormatter.formatPaiseToRupees(totalBudgetPaise)}"
                            )
                            if (isOverBudget) {
                                views.setTextViewText(
                                    R.id.tv_widget_budget_status,
                                    if (isPrivacy) "Over" else "${MoneyFormatter.formatPaiseToRupees(kotlin.math.abs(remainingPaise))} Over"
                                )
                                views.setTextColor(R.id.tv_widget_budget_status, android.graphics.Color.parseColor("#FF5252"))
                            } else {
                                views.setTextViewText(
                                    R.id.tv_widget_budget_status,
                                    if (isPrivacy) "On Track" else "${MoneyFormatter.formatPaiseToRupees(remainingPaise)} Left"
                                )
                                views.setTextColor(R.id.tv_widget_budget_status, android.graphics.Color.parseColor("#00E676"))
                            }
                        } else {
                            views.setImageViewBitmap(
                                R.id.iv_widget_budget_bar,
                                WidgetProgressRenderer.renderHorizontalBar(
                                    progressFraction = 0f,
                                    fillColor = android.graphics.Color.parseColor("#56B4E9"),
                                    paceFraction = paceFraction
                                )
                            )
                            views.setTextViewText(R.id.tv_widget_budget_status, DateTimeUtils.formatMonthYear(today.year, today.monthValue))
                            views.setTextViewText(R.id.tv_widget_budget_caption, "No budget limit configured")
                        }

                        // Intent for Root View -> Open Dashboard
                        val rootIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                            putExtra("start_destination", Screen.Dashboard.route)
                        }
                        val rootPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId * 10 + 1,
                            rootIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_root, rootPendingIntent)

                        // Intent for Quick Add Button -> Open Manual Entry
                        val addIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                            putExtra("start_destination", Screen.ManualEntry.route)
                            putExtra("navigate_to", Screen.ManualEntry.route)
                        }
                        val addPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId * 10 + 2,
                            addIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.btn_widget_quick_add, addPendingIntent)

                        // Intent for Privacy Toggle Button -> Broadcast to Provider
                        val privacyIntent = Intent(context, TapLedgerWidgetProvider::class.java).apply {
                            action = ACTION_TOGGLE_PRIVACY
                        }
                        val privacyPendingIntent = PendingIntent.getBroadcast(
                            context,
                            widgetId * 10 + 3,
                            privacyIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.btn_widget_privacy, privacyPendingIntent)

                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                } catch (e: Exception) {
                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_tapledger)
                        val rootIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                        }
                        val rootPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId,
                            rootIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_root, rootPendingIntent)
                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                }
            }
        }
    }
}
