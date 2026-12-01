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
import com.tapledger.core.database.dao.AccountDao
import com.tapledger.core.database.dao.CategoryDao
import com.tapledger.core.database.dao.TransactionDao
import com.tapledger.core.model.AccountType
import com.tapledger.core.model.BudgetBucket
import com.tapledger.core.model.MoneyFormatter
import com.tapledger.core.model.TransactionKind
import com.tapledger.core.model.TransactionStatus
import com.tapledger.core.security.PrivacyModeManager
import com.tapledger.data.repository.MerchantRepository
import com.tapledger.data.repository.TransactionRepository
import com.tapledger.ui.MainActivity
import com.tapledger.ui.navigation.Screen
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

class PendingInboxWidgetProvider : AppWidgetProvider() {

    @EntryPoint
    @InstallIn(SingletonComponent::class)
    interface PendingInboxWidgetEntryPoint {
        fun transactionDao(): TransactionDao
        fun categoryDao(): CategoryDao
        fun accountDao(): AccountDao
        fun transactionRepository(): TransactionRepository
        fun merchantRepository(): MerchantRepository
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_CATEGORIZE) {
            val txId = intent.getLongExtra(EXTRA_TRANSACTION_ID, -1L)
            val bucketName = intent.getStringExtra(EXTRA_BUCKET)
            val targetBucket = bucketName?.let {
                runCatching { BudgetBucket.valueOf(it) }.getOrNull()
            }
            if (txId > 0L && targetBucket != null) {
                val pendingResult = goAsync()
                CoroutineScope(Dispatchers.IO).launch {
                    try {
                        categorizeFromWidget(context, txId, targetBucket)
                    } finally {
                        updateAll(context)
                        BucketRingsWidgetProvider.updateAll(context)
                        TapLedgerWidgetProvider.updateAll(context)
                        pendingResult.finish()
                    }
                }
            }
        }
    }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        super.onUpdate(context, appWidgetManager, appWidgetIds)
        updateWidgets(context, appWidgetManager, appWidgetIds)
    }

    companion object {
        const val ACTION_CATEGORIZE = "com.tapledger.widget.ACTION_PENDING_CATEGORIZE"
        const val EXTRA_TRANSACTION_ID = "extra_transaction_id"
        const val EXTRA_BUCKET = "extra_bucket"

        private data class RowIds(
            val rowId: Int,
            val merchantId: Int,
            val amountId: Int,
            val needsBtnId: Int,
            val wantsBtnId: Int,
            val savingsBtnId: Int
        )

        private val ROW_IDS = listOf(
            RowIds(
                R.id.row_pending_1,
                R.id.tv_pending_merchant_1,
                R.id.tv_pending_amount_1,
                R.id.btn_pending_needs_1,
                R.id.btn_pending_wants_1,
                R.id.btn_pending_savings_1
            ),
            RowIds(
                R.id.row_pending_2,
                R.id.tv_pending_merchant_2,
                R.id.tv_pending_amount_2,
                R.id.btn_pending_needs_2,
                R.id.btn_pending_wants_2,
                R.id.btn_pending_savings_2
            ),
            RowIds(
                R.id.row_pending_3,
                R.id.tv_pending_merchant_3,
                R.id.tv_pending_amount_3,
                R.id.btn_pending_needs_3,
                R.id.btn_pending_wants_3,
                R.id.btn_pending_savings_3
            )
        )

        fun updateAll(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val componentName = ComponentName(context, PendingInboxWidgetProvider::class.java)
            val appWidgetIds = appWidgetManager.getAppWidgetIds(componentName)
            if (appWidgetIds != null && appWidgetIds.isNotEmpty()) {
                val intent = Intent(context, PendingInboxWidgetProvider::class.java).apply {
                    action = AppWidgetManager.ACTION_APPWIDGET_UPDATE
                    putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, appWidgetIds)
                }
                context.sendBroadcast(intent)
            }
        }

        private suspend fun categorizeFromWidget(
            context: Context,
            txId: Long,
            targetBucket: BudgetBucket
        ) {
            try {
                val entryPoint = EntryPointAccessors.fromApplication(
                    context.applicationContext,
                    PendingInboxWidgetEntryPoint::class.java
                )
                val transactionDao = entryPoint.transactionDao()
                val categoryDao = entryPoint.categoryDao()
                val accountDao = entryPoint.accountDao()
                val transactionRepository = entryPoint.transactionRepository()
                val merchantRepository = entryPoint.merchantRepository()

                val tx = transactionDao.getById(txId) ?: return
                if (tx.status != TransactionStatus.PENDING) return

                if (tx.accountId == null) {
                    val activeAccounts = accountDao.getAllAccountsSync().filter { it.isActive }
                    val defaultAccount = activeAccounts.firstOrNull {
                        !it.isSavings && it.type != AccountType.INVESTMENT
                    } ?: activeAccounts.firstOrNull() ?: return
                    transactionRepository.assignAccount(txId, defaultAccount.id)
                }

                if (tx.kind == TransactionKind.INCOME || tx.kind == TransactionKind.INTEREST_EARNED) {
                    transactionRepository.confirmTransaction(txId, "Confirmed via Pending Inbox Widget")
                    return
                }

                val activeCategories = categoryDao.getAllCategoriesSync().filter { it.isActive }
                val suggestedId = merchantRepository.findSmartMatch(tx.merchantRaw)
                    ?: merchantRepository.getSuggestedCategoryId(tx.merchantRaw)

                val chosenCategory = activeCategories.firstOrNull {
                    it.id == suggestedId && it.defaultBucket == targetBucket
                } ?: activeCategories.firstOrNull {
                    it.defaultBucket == targetBucket
                } ?: return

                tx.merchantRaw?.takeIf { it.isNotBlank() }?.let { merchant ->
                    merchantRepository.rememberMerchantCategory(merchant, chosenCategory.id)
                }

                transactionRepository.splitTransaction(
                    transactionId = txId,
                    allocations = listOf(chosenCategory.id to tx.amountPaise),
                    reason = "Categorized via Pending Inbox Widget"
                )
            } catch (_: Exception) {
                // Keep widget resilient; UI refresh in finally will reflect current DB state.
            }
        }

        fun updateWidgets(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
            CoroutineScope(Dispatchers.IO).launch {
                try {
                    val entryPoint = EntryPointAccessors.fromApplication(
                        context.applicationContext,
                        PendingInboxWidgetEntryPoint::class.java
                    )
                    val pendingList = entryPoint.transactionDao().observePendingTransactions().first()
                    val pendingCount = pendingList.size
                    val topItems = pendingList.take(3)
                    val isPrivacy = PrivacyModeManager.isEnabled(context)

                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_pending_inbox)

                        views.setTextViewText(
                            R.id.tv_pending_count,
                            if (pendingCount == 0) "0 left" else "$pendingCount left"
                        )

                        if (topItems.isEmpty()) {
                            views.setViewVisibility(R.id.tv_pending_empty, View.VISIBLE)
                            for (row in ROW_IDS) {
                                views.setViewVisibility(row.rowId, View.GONE)
                            }
                        } else {
                            views.setViewVisibility(R.id.tv_pending_empty, View.GONE)
                            ROW_IDS.forEachIndexed { index, row ->
                                val tx = topItems.getOrNull(index)
                                if (tx == null) {
                                    views.setViewVisibility(row.rowId, View.GONE)
                                } else {
                                    views.setViewVisibility(row.rowId, View.VISIBLE)
                                    val label = if (isPrivacy) {
                                        "••••••"
                                    } else {
                                        tx.merchantNormalized?.takeIf { it.isNotBlank() }
                                            ?: tx.merchantRaw?.takeIf { it.isNotBlank() }
                                            ?: tx.notes?.takeIf { it.isNotBlank() }
                                            ?: "Unclassified"
                                    }
                                    views.setTextViewText(row.merchantId, label)
                                    views.setTextViewText(
                                        row.amountId,
                                        if (isPrivacy) "₹ ••••" else MoneyFormatter.formatPaiseToRupees(tx.amountPaise)
                                    )

                                    views.setOnClickPendingIntent(
                                        row.needsBtnId,
                                        buildCategorizePendingIntent(context, widgetId, index, tx.id, BudgetBucket.NEEDS)
                                    )
                                    views.setOnClickPendingIntent(
                                        row.wantsBtnId,
                                        buildCategorizePendingIntent(context, widgetId, index, tx.id, BudgetBucket.WANTS)
                                    )
                                    views.setOnClickPendingIntent(
                                        row.savingsBtnId,
                                        buildCategorizePendingIntent(context, widgetId, index, tx.id, BudgetBucket.SAVINGS)
                                    )
                                }
                            }
                        }

                        val openIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                            putExtra("start_destination", Screen.PendingInbox.route)
                            putExtra("navigate_to", Screen.PendingInbox.route)
                        }
                        val openPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId * 100 + 99,
                            openIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_pending_root, openPendingIntent)

                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                } catch (_: Exception) {
                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_pending_inbox)
                        val openIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                            putExtra("start_destination", Screen.PendingInbox.route)
                        }
                        val openPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId,
                            openIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_pending_root, openPendingIntent)
                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                }
            }
        }

        private fun buildCategorizePendingIntent(
            context: Context,
            widgetId: Int,
            rowIndex: Int,
            txId: Long,
            bucket: BudgetBucket
        ): PendingIntent {
            val intent = Intent(context, PendingInboxWidgetProvider::class.java).apply {
                action = ACTION_CATEGORIZE
                putExtra(EXTRA_TRANSACTION_ID, txId)
                putExtra(EXTRA_BUCKET, bucket.name)
            }
            val requestCode = widgetId * 100 + rowIndex * 10 + bucket.ordinal
            return PendingIntent.getBroadcast(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }
    }
}
