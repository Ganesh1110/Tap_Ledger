package com.tapledger.ui.screens.transactions.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tapledger.core.model.MoneyFormatter
import com.tapledger.core.util.DateTimeUtils
import com.tapledger.ui.charts.model.ChartState
import com.tapledger.ui.charts.model.SpendingHeatmapModel
import com.tapledger.ui.charts.render.HeatmapDay
import com.tapledger.ui.charts.render.HeatmapRender
import com.tapledger.ui.theme.ChartPalette
import com.tapledger.ui.theme.Spacing
import java.time.Instant
import java.time.YearMonth

import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Warning
import com.tapledger.ui.charts.render.ChartDetailStrip
import com.tapledger.ui.charts.render.ChartTooltipItem
import com.tapledger.ui.charts.render.rememberIsCompactChart
import com.tapledger.ui.charts.util.ChartSummaryHelper
import com.tapledger.ui.theme.WarningAmber

/**
 * V7 Spending Calendar Heatmap Card per Flow.md §17.2 V7.
 * Daily Needs+Wants NetSpent in 5 intensity levels by integer quantile.
 * Tapping a day applies/clears date filter, displays detail strip, and adapts to compact screens.
 */
@Composable
fun SpendingHeatmapCard(
    heatmapState: ChartState<SpendingHeatmapModel>,
    selectedDateEpoch: Long?,
    onSelectDay: (Long) -> Unit,
    onClearDateFilter: () -> Unit,
    modifier: Modifier = Modifier,
    selectedYear: Int? = null,
    selectedMonth: Int? = null,
    onPreviousMonth: (() -> Unit)? = null,
    onNextMonth: (() -> Unit)? = null,
    onJumpToCurrentMonth: (() -> Unit)? = null,
    onAddTransactionForDate: ((Long) -> Unit)? = null
) {
    var isExpanded by remember { mutableStateOf(true) }
    val isCompact = rememberIsCompactChart()
    val summaryLine = remember(heatmapState) {
        if (heatmapState is ChartState.Data) {
            ChartSummaryHelper.summarizeV7Heatmap(heatmapState.data)
        } else {
            "Needs + Wants daily intensity"
        }
    }

    Card(
        modifier = modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = true) {
                contentDescription = summaryLine
            },
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f)),
        shape = RoundedCornerShape(16.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(Spacing.md)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Spending Calendar",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = summaryLine,
                        style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                        color = MaterialTheme.colorScheme.primary
                    )
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(horizontalAlignment = Alignment.End) {
                        if (heatmapState is ChartState.Data) {
                            Text(
                                text = MoneyFormatter.formatPaiseToRupees(heatmapState.data.totalSpentPaise),
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                        Text(
                            text = "Needs + Wants",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    Spacer(modifier = Modifier.width(Spacing.xs))

                    IconButton(
                        onClick = { isExpanded = !isExpanded },
                        modifier = Modifier.size(32.dp)
                    ) {
                        Icon(
                            imageVector = if (isExpanded) Icons.Default.KeyboardArrowUp else Icons.Default.KeyboardArrowDown,
                            contentDescription = if (isExpanded) "Collapse Calendar" else "Expand Calendar"
                        )
                    }
                }
            }

            if (selectedYear != null && selectedMonth != null && onPreviousMonth != null && onNextMonth != null) {
                Spacer(modifier = Modifier.height(Spacing.xs))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        IconButton(
                            onClick = onPreviousMonth,
                            modifier = Modifier.size(30.dp)
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                                contentDescription = "Previous Month",
                                modifier = Modifier.size(16.dp)
                            )
                        }

                        Text(
                            text = DateTimeUtils.formatMonthYear(selectedYear, selectedMonth),
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.onSurface
                        )

                        IconButton(
                            onClick = onNextMonth,
                            modifier = Modifier.size(30.dp)
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                                contentDescription = "Next Month",
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    }

                    val currentYm = remember { YearMonth.now(DateTimeUtils.IST_ZONE) }
                    val isCurrentMonth = selectedYear == currentYm.year && selectedMonth == currentYm.monthValue
                    if (!isCurrentMonth && onJumpToCurrentMonth != null) {
                        Surface(
                            onClick = onJumpToCurrentMonth,
                            shape = RoundedCornerShape(50),
                            color = MaterialTheme.colorScheme.primaryContainer,
                            contentColor = MaterialTheme.colorScheme.onPrimaryContainer
                        ) {
                            Text(
                                text = "This Month",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.SemiBold,
                                maxLines = 1,
                                softWrap = false,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    }
                }
            }

            AnimatedVisibility(visible = isExpanded) {
                Column {
                    Spacer(modifier = Modifier.height(Spacing.sm))

                    when (heatmapState) {
                is ChartState.Loading -> {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(140.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        CircularProgressIndicator(modifier = Modifier.size(32.dp))
                    }
                }
                is ChartState.Empty -> {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(100.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = heatmapState.message,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                is ChartState.Error -> {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(Spacing.md),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = heatmapState.message,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error
                        )
                    }
                }
                is ChartState.Data -> {
                    val data = heatmapState.data

                    // Align to calendar week with leading padding nulls
                    val gridDays = remember(data.cells) {
                        val firstEpoch = data.cells.firstOrNull()?.epochMillis ?: 0L
                        val dayOfWeek = if (firstEpoch > 0L) {
                            Instant.ofEpochMilli(firstEpoch).atZone(DateTimeUtils.IST_ZONE).dayOfWeek.value // 1..7 (Mon=1)
                        } else 1
                        val paddingCount = dayOfWeek - 1

                        val result = mutableListOf<HeatmapDay?>()
                        repeat(paddingCount) { result.add(null) }
                        data.cells.forEach { cell ->
                            result.add(
                                HeatmapDay(
                                    dayOfMonth = cell.dayOfMonth,
                                    dateEpochMillis = cell.epochMillis,
                                    netSpentPaise = cell.netSpentPaise,
                                    intensityLevel = cell.intensityLevel
                                )
                            )
                        }
                        result
                    }

                    HeatmapRender(
                        days = gridDays,
                        onDayClick = { onSelectDay(it.dateEpochMillis) },
                        baseColor = ChartPalette.NeedsBase
                    )

                    Spacer(modifier = Modifier.height(Spacing.sm))

                    // Active date filter indicator chip with quick Add Transaction action
                    if (selectedDateEpoch != null) {
                        val selectedCell = data.cells.find { it.epochMillis == selectedDateEpoch }
                        val dayStr = if (selectedCell != null) DateTimeUtils.formatDate(selectedDateEpoch) else "Selected Day"
                        val amountStr = if (selectedCell != null) MoneyFormatter.formatPaiseToRupees(selectedCell.netSpentPaise) else "₹0"

                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f)),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = Spacing.sm, vertical = 6.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = dayStr,
                                        style = MaterialTheme.typography.titleSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer
                                    )
                                    Text(
                                        text = "$amountStr spent",
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f)
                                    )
                                }
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    if (onAddTransactionForDate != null) {
                                        Button(
                                            onClick = { onAddTransactionForDate(selectedDateEpoch) },
                                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                            shape = RoundedCornerShape(8.dp)
                                        ) {
                                            Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(14.dp))
                                            Spacer(modifier = Modifier.width(2.dp))
                                            Text("+ Add on date", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                        }
                                    }
                                    IconButton(
                                        onClick = onClearDateFilter,
                                        modifier = Modifier.size(28.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Default.Close,
                                            contentDescription = "Clear date filter",
                                            modifier = Modifier.size(16.dp),
                                            tint = MaterialTheme.colorScheme.onPrimaryContainer
                                        )
                                    }
                                }
                            }
                        }
                    } else {
                        // Intensity Legend: 0 to 4
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.End,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Less",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            Spacer(modifier = Modifier.width(4.dp))
                            listOf(0, 1, 2, 3, 4).forEach { level ->
                                val color = when (level) {
                                    0 -> MaterialTheme.colorScheme.surfaceContainerHighest.copy(alpha = 0.5f)
                                    1 -> ChartPalette.NeedsBase.copy(alpha = 0.25f)
                                    2 -> ChartPalette.NeedsBase.copy(alpha = 0.50f)
                                    3 -> ChartPalette.NeedsBase.copy(alpha = 0.75f)
                                    else -> ChartPalette.NeedsBase
                                }
                                Box(
                                    modifier = Modifier
                                        .size(10.dp)
                                        .clip(RoundedCornerShape(2.dp))
                                        .background(color)
                                )
                                Spacer(modifier = Modifier.width(2.dp))
                            }
                            Spacer(modifier = Modifier.width(2.dp))
                            Text(
                                text = "More",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }

                    // Detail Strip (§17.2 D10)
                    val selectedCell = selectedDateEpoch?.let { epoch -> data.cells.find { it.epochMillis == epoch } }
                    val detailItem = selectedCell?.let { cell ->
                        ChartTooltipItem(
                            id = cell.dayOfMonth.toString(),
                            title = "Day ${cell.dayOfMonth}",
                            valueFormatted = MoneyFormatter.formatPaiseToRupees(cell.netSpentPaise),
                            context = "Intensity level ${cell.intensityLevel} of 4 • Tap cell to clear",
                            statusIcon = if (cell.intensityLevel >= 3) Icons.Default.Warning else Icons.Default.CheckCircle,
                            statusColor = if (cell.intensityLevel >= 3) WarningAmber else ChartPalette.NeedsBase
                        )
                    }
                    ChartDetailStrip(
                        item = detailItem,
                        defaultSummary = summaryLine,
                        onClear = onClearDateFilter
                    )
                }
            }
        }
    }
}
}
}
