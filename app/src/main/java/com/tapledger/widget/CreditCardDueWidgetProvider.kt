package com.tapledger.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.view.View
import android.widget.RemoteViews
import com.tapledger.R
import com.tapledger.core.database.dao.AccountDao
import com.tapledger.core.database.dao.TransactionDao
import com.tapledger.core.model.AccountType
import com.tapledger.core.model.MoneyFormatter
import com.tapledger.core.preferences.SavingsGuidePreferences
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

class CreditCardDueWidgetProvider : AppWidgetProvider() {

    @EntryPoint
    @InstallIn(SingletonComponent::class)
    interface CreditCardDueWidgetEntryPoint {
        fun accountDao(): AccountDao
        fun transactionDao(): TransactionDao
        fun savingsGuidePreferences(): SavingsGuidePreferences
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        super.onUpdate(context, appWidgetManager, appWidgetIds)
        updateWidgets(context, appWidgetManager, appWidgetIds)
    }

    companion object {
        private val FALLBACK_UPI_PACKAGES = listOf(
            "com.google.android.apps.nbu.paisa.user", // GPay
            "com.phonepe.app",                        // PhonePe
            "net.one97.paytm",                        // Paytm
            "in.org.npci.upiapp"                      // BHIM
        )

        fun updateAll(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val componentName = ComponentName(context, CreditCardDueWidgetProvider::class.java)
            val appWidgetIds = appWidgetManager.getAppWidgetIds(componentName)
            if (appWidgetIds != null && appWidgetIds.isNotEmpty()) {
                val intent = Intent(context, CreditCardDueWidgetProvider::class.java).apply {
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
                        CreditCardDueWidgetEntryPoint::class.java
                    )
                    val accountDao = entryPoint.accountDao()
                    val transactionDao = entryPoint.transactionDao()
                    val savingsGuidePreferences = entryPoint.savingsGuidePreferences()

                    val creditCards = accountDao.getAllAccountsSync()
                        .filter { it.isActive && it.type == AccountType.CREDIT_CARD }

                    val cardPairs = creditCards.map { card ->
                        val txs = transactionDao.getBalanceTransactionsForAccount(card.id, 0L)
                        card to AccountBalanceCalculator.calculateAccountBalance(card, txs)
                    }

                    val today = LocalDate.now(DateTimeUtils.IST_ZONE)
                    val primaryCard = CreditCardDueCalculator.selectPrimaryCard(cardPairs, today)
                    val isPrivacy = PrivacyModeManager.isEnabled(context)
                    val preferredPayApp = savingsGuidePreferences.getConfig().preferredPayApp

                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_credit_card_due)

                        if (primaryCard == null) {
                            views.setTextViewText(R.id.tv_cc_card_name, "Credit Card Due")
                            views.setViewVisibility(R.id.tv_cc_days_left, View.GONE)
                            views.setViewVisibility(R.id.tv_cc_empty, View.VISIBLE)
                            views.setViewVisibility(R.id.layout_cc_content, View.GONE)
                            views.setViewVisibility(R.id.layout_cc_footer, View.GONE)
                        } else {
                            views.setViewVisibility(R.id.tv_cc_empty, View.GONE)
                            views.setViewVisibility(R.id.layout_cc_content, View.VISIBLE)
                            views.setViewVisibility(R.id.layout_cc_footer, View.VISIBLE)
                            views.setViewVisibility(R.id.tv_cc_days_left, View.VISIBLE)

                            val last4Suffix = primaryCard.account.identifierLast4
                                ?.takeIf { it.isNotBlank() }
                                ?.let { " ••$it" }
                                ?: ""
                            views.setTextViewText(R.id.tv_cc_card_name, primaryCard.account.name)
                            views.setTextViewText(R.id.tv_cc_outstanding_label, "OUTSTANDING$last4Suffix")

                            if (primaryCard.daysLeft != null) {
                                views.setViewVisibility(R.id.tv_cc_days_left, View.VISIBLE)
                                val daysLabel = CreditCardDueCalculator.formatDaysLeftLabel(primaryCard.daysLeft)
                                views.setTextViewText(R.id.tv_cc_days_left, daysLabel)
                                val daysColor = when {
                                    primaryCard.daysLeft <= 2 -> Color.parseColor("#FF5252")
                                    primaryCard.daysLeft <= 7 -> Color.parseColor("#FFA726")
                                    else -> Color.parseColor("#00E676")
                                }
                                views.setTextColor(R.id.tv_cc_days_left, daysColor)
                            } else {
                                views.setViewVisibility(R.id.tv_cc_days_left, View.GONE)
                            }

                            val outstandingText = if (isPrivacy) {
                                "₹ •••••"
                            } else {
                                MoneyFormatter.formatPaiseToRupees(primaryCard.outstandingPaise)
                            }
                            views.setTextViewText(R.id.tv_cc_outstanding_amount, outstandingText)

                            val limitPaise = primaryCard.creditLimitPaise
                            val utilFraction = if (limitPaise != null && limitPaise > 0L) {
                                (primaryCard.outstandingPaise.toFloat() / limitPaise.toFloat()).coerceIn(0f, 1f)
                            } else 0f
                            val utilColor = when {
                                utilFraction >= 0.7f -> Color.parseColor("#FF5252")
                                utilFraction >= 0.3f -> Color.parseColor("#FFA726")
                                else -> Color.parseColor("#56B4E9")
                            }
                            if (limitPaise != null && limitPaise > 0L) {
                                views.setViewVisibility(R.id.iv_cc_util_bar, View.VISIBLE)
                                views.setImageViewBitmap(
                                    R.id.iv_cc_util_bar,
                                    WidgetProgressRenderer.renderHorizontalBar(
                                        progressFraction = utilFraction,
                                        fillColor = utilColor,
                                        paceFraction = null,
                                        heightPx = 20
                                    )
                                )
                            } else {
                                views.setViewVisibility(R.id.iv_cc_util_bar, View.GONE)
                            }

                            val dueText = CreditCardDueCalculator.formatDueDateLabel(primaryCard.nextDueDate)
                            val utilPctText = if (limitPaise != null && limitPaise > 0L && !isPrivacy) {
                                " • ${(utilFraction * 100).toInt()}% of limit"
                            } else ""
                            views.setTextViewText(R.id.tv_cc_due_date, "$dueText$utilPctText")

                            val payIntent = resolvePaymentAppIntent(context, preferredPayApp)
                            val payPendingIntent = PendingIntent.getActivity(
                                context,
                                widgetId * 10 + 2,
                                payIntent,
                                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                            )
                            views.setOnClickPendingIntent(R.id.btn_cc_pay_now, payPendingIntent)
                        }

                        val accountsIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                            putExtra("start_destination", Screen.Accounts.route)
                            putExtra("navigate_to", Screen.Accounts.route)
                        }
                        val rootPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId * 10 + 1,
                            accountsIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_cc_root, rootPendingIntent)

                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                } catch (_: Exception) {
                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_credit_card_due)
                        val accountsIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                            putExtra("start_destination", Screen.Accounts.route)
                        }
                        val rootPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId,
                            accountsIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_cc_root, rootPendingIntent)
                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                }
            }
        }

        internal fun resolvePaymentAppIntent(context: Context, preferredPackage: String?): Intent {
            val pm = context.packageManager

            if (!preferredPackage.isNullOrBlank()) {
                pm.getLaunchIntentForPackage(preferredPackage)?.let { launchIntent ->
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    return launchIntent
                }
            }

            for (pkg in FALLBACK_UPI_PACKAGES) {
                pm.getLaunchIntentForPackage(pkg)?.let { launchIntent ->
                    launchIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    return launchIntent
                }
            }

            val upiIntent = Intent(Intent.ACTION_VIEW, Uri.parse("upi://pay")).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            if (upiIntent.resolveActivity(pm) != null) {
                return upiIntent
            }

            return Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra("start_destination", Screen.Accounts.route)
                putExtra("navigate_to", Screen.Accounts.route)
            }
        }
    }
}
