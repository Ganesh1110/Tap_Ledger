package com.tapledger.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.view.View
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
import com.tapledger.core.security.PrivacyModeManager
import com.tapledger.core.util.DateTimeUtils
import com.tapledger.domain.calculator.BudgetCalculator
import com.tapledger.ui.MainActivity
import com.tapledger.ui.charts.builder.DashboardChartBuilder
import com.tapledger.ui.charts.model.BucketRingItem
import com.tapledger.ui.charts.model.ChartState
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

class BucketRingsWidgetProvider : AppWidgetProvider() {

    @EntryPoint
    @InstallIn(SingletonComponent::class)
    interface BucketRingsWidgetEntryPoint {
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
        private const val COLOR_NEEDS = 0xFF56B4E9.toInt()
        private const val COLOR_WANTS = 0xFFE69F00.toInt()
        private const val COLOR_SAVINGS = 0xFF009E73.toInt()
        private const val COLOR_WARNING = 0xFFFFA726.toInt()
        private const val COLOR_EXCEEDED = 0xFFFF5252.toInt()
        private const val COLOR_TRACK = 0xFF2E3038.toInt()

        fun updateAll(context: Context) {
            val appWidgetManager = AppWidgetManager.getInstance(context)
            val componentName = ComponentName(context, BucketRingsWidgetProvider::class.java)
            val appWidgetIds = appWidgetManager.getAppWidgetIds(componentName)
            if (appWidgetIds != null && appWidgetIds.isNotEmpty()) {
                val intent = Intent(context, BucketRingsWidgetProvider::class.java).apply {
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
                        BucketRingsWidgetEntryPoint::class.java
                    )
                    val today = LocalDate.now(DateTimeUtils.IST_ZONE)
                    val period = entryPoint.budgetPeriodDao().getByYearMonth(today.year, today.monthValue)
                    val isPrivacy = PrivacyModeManager.isPrivacyMode.value
                    val monthLabel = DateTimeUtils.formatMonthYear(today.year, today.monthValue)

                    val ringsModel = if (period != null) {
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
                        (DashboardChartBuilder.buildBucketRings(summary) as? ChartState.Data)?.data
                    } else null

                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_bucket_rings)
                        views.setTextViewText(R.id.tv_bucket_widget_month, monthLabel)

                        if (ringsModel == null) {
                            views.setViewVisibility(R.id.tv_bucket_widget_empty, View.VISIBLE)
                            views.setViewVisibility(R.id.layout_bucket_rings_row, View.GONE)
                        } else {
                            views.setViewVisibility(R.id.tv_bucket_widget_empty, View.GONE)
                            views.setViewVisibility(R.id.layout_bucket_rings_row, View.VISIBLE)

                            bindBucket(
                                views = views,
                                imageViewId = R.id.iv_ring_needs,
                                remainingViewId = R.id.tv_ring_needs_remaining,
                                item = ringsModel.needs,
                                baseColor = COLOR_NEEDS,
                                isPrivacy = isPrivacy
                            )
                            bindBucket(
                                views = views,
                                imageViewId = R.id.iv_ring_wants,
                                remainingViewId = R.id.tv_ring_wants_remaining,
                                item = ringsModel.wants,
                                baseColor = COLOR_WANTS,
                                isPrivacy = isPrivacy
                            )
                            bindBucket(
                                views = views,
                                imageViewId = R.id.iv_ring_savings,
                                remainingViewId = R.id.tv_ring_savings_remaining,
                                item = ringsModel.savings,
                                baseColor = COLOR_SAVINGS,
                                isPrivacy = isPrivacy
                            )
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
                        views.setOnClickPendingIntent(R.id.widget_bucket_rings_root, openPendingIntent)

                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                } catch (_: Exception) {
                    for (widgetId in appWidgetIds) {
                        val views = RemoteViews(context.packageName, R.layout.widget_bucket_rings)
                        val openIntent = Intent(context, MainActivity::class.java).apply {
                            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                        }
                        val openPendingIntent = PendingIntent.getActivity(
                            context,
                            widgetId,
                            openIntent,
                            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                        )
                        views.setOnClickPendingIntent(R.id.widget_bucket_rings_root, openPendingIntent)
                        appWidgetManager.updateAppWidget(widgetId, views)
                    }
                }
            }
        }

        private fun bindBucket(
            views: RemoteViews,
            imageViewId: Int,
            remainingViewId: Int,
            item: BucketRingItem,
            baseColor: Int,
            isPrivacy: Boolean
        ) {
            val activeColor = when {
                item.isExceeded -> COLOR_EXCEEDED
                item.isWarning -> COLOR_WARNING
                else -> baseColor
            }
            views.setImageViewBitmap(imageViewId, renderRingBitmap(item, activeColor))

            val remainingPaise = item.budgetPaise - item.spentPaise
            val remainingText = when {
                isPrivacy -> "₹ ••••"
                item.budgetPaise <= 0L -> "No limit"
                item.bucket == BudgetBucket.SAVINGS && item.isGoalAchieved -> "Goal met ✓"
                item.bucket == BudgetBucket.SAVINGS -> "${MoneyFormatter.formatPaiseToRupees(remainingPaise.coerceAtLeast(0L))} to go"
                remainingPaise >= 0L -> "${MoneyFormatter.formatPaiseToRupees(remainingPaise)} left"
                else -> "${MoneyFormatter.formatPaiseToRupees(abs(remainingPaise))} over"
            }
            views.setTextViewText(remainingViewId, remainingText)
            views.setTextColor(remainingViewId, activeColor)
        }

        internal fun renderRingBitmap(item: BucketRingItem, activeColor: Int): Bitmap {
            val size = 168
            val stroke = 16f
            val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)

            val pad = stroke / 2f + 4f
            val rect = RectF(pad, pad, size - pad, size - pad)

            val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = stroke
                color = COLOR_TRACK
                strokeCap = Paint.Cap.ROUND
            }
            canvas.drawArc(rect, 0f, 360f, false, trackPaint)

            val sweepAngle = (item.percentageBp / 10000f).coerceIn(0f, 1f) * 360f
            if (sweepAngle > 0f) {
                val progressPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    style = Paint.Style.STROKE
                    strokeWidth = stroke
                    color = activeColor
                    strokeCap = Paint.Cap.ROUND
                }
                canvas.drawArc(rect, -90f, sweepAngle, false, progressPaint)
            }

            val label = if (item.isGoalAchieved) {
                "✓"
            } else {
                "${(item.percentageBp / 100).coerceAtMost(999)}%"
            }

            val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = if (item.isGoalAchieved) activeColor else Color.WHITE
                textSize = 36f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                textAlign = Paint.Align.CENTER
            }
            val textY = (size / 2f) - ((textPaint.descent() + textPaint.ascent()) / 2f)
            canvas.drawText(label, size / 2f, textY, textPaint)

            return bitmap
        }
    }
}
