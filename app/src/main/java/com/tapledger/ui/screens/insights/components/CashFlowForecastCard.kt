package com.tapledger.ui.screens.insights.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.tapledger.core.model.MoneyFormatter
import com.tapledger.domain.calculator.CashFlowForecast
import com.tapledger.domain.calculator.ForecastItemType
import com.tapledger.ui.components.MoneySemantic
import com.tapledger.ui.components.MoneyText
import com.tapledger.ui.theme.ExpenseRed
import com.tapledger.ui.theme.IncomeGreen
import com.tapledger.ui.theme.Spacing

@Composable
fun CashFlowForecastCard(
    forecast: CashFlowForecast,
    modifier: Modifier = Modifier
) {
    val isProjectedPositive = forecast.projectedEndOfMonthBalancePaise >= 0L

    Card(
        modifier = modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f))
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(Spacing.md),
            verticalArrangement = Arrangement.spacedBy(Spacing.sm)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "End-of-Month Cash-Flow Forecast",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "${forecast.daysRemainingInMonth} days remaining this month",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                MoneyText(
                    amountPaise = forecast.projectedEndOfMonthBalancePaise,
                    style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold),
                    semantic = if (isProjectedPositive) MoneySemantic.Income else MoneySemantic.Expense,
                    showSign = true
                )
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.4f))

            ForecastBreakdownRow(
                label = "Current Liquid Balance",
                amountPaise = forecast.currentLiquidBalancePaise,
                isOutflow = false
            )
            ForecastBreakdownRow(
                label = "Upcoming Subscriptions & Bills",
                amountPaise = forecast.upcomingCommitmentsPaise,
                isOutflow = true
            )
            ForecastBreakdownRow(
                label = "Credit Card Dues This Month",
                amountPaise = forecast.upcomingCardDuesPaise,
                isOutflow = true
            )
            ForecastBreakdownRow(
                label = "Est. Recurring Spend (${MoneyFormatter.formatPaiseToRupees(forecast.dailyRecurringSpendPaise)}/day)",
                amountPaise = forecast.projectedRemainingSpendPaise,
                isOutflow = true
            )

            if (forecast.upcomingItems.isNotEmpty()) {
                Spacer(modifier = Modifier.height(Spacing.xxs))
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.4f))
                Text(
                    text = "Upcoming Scheduled Outflows",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.SemiBold,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                forecast.upcomingItems.take(5).forEach { item ->
                    val tag = if (item.type == ForecastItemType.CREDIT_CARD_DUE) "Card Due" else "Bill"
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "${item.title} · Day ${item.dueDay} ($tag)",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.weight(1f)
                        )
                        Text(
                            text = "-${MoneyFormatter.formatPaiseToRupees(item.amountPaise)}",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.SemiBold,
                            color = ExpenseRed
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ForecastBreakdownRow(
    label: String,
    amountPaise: Long,
    isOutflow: Boolean
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.weight(1f)
        )
        val formatted = if (isOutflow && amountPaise > 0L) {
            "-${MoneyFormatter.formatPaiseToRupees(amountPaise)}"
        } else {
            MoneyFormatter.formatPaiseToRupees(amountPaise)
        }
        Text(
            text = formatted,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = FontWeight.SemiBold,
            color = when {
                !isOutflow && amountPaise >= 0L -> IncomeGreen
                isOutflow && amountPaise > 0L -> ExpenseRed
                else -> MaterialTheme.colorScheme.onSurface
            }
        )
    }
}
