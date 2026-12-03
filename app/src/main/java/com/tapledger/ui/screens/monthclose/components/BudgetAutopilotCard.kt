package com.tapledger.ui.screens.monthclose.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.tapledger.core.model.MoneyFormatter
import com.tapledger.domain.calculator.BudgetAutopilotResult
import com.tapledger.ui.theme.ExpenseRed
import com.tapledger.ui.theme.IncomeGreen
import com.tapledger.ui.theme.Spacing

@Composable
fun BudgetAutopilotCard(
    result: BudgetAutopilotResult,
    isApplied: Boolean,
    onApplySuggestions: (Set<Long>) -> Unit,
    modifier: Modifier = Modifier
) {
    var selectedIds by remember(result) {
        mutableStateOf(
            result.suggestions
                .filter { it.deltaPaise != 0L }
                .map { it.categoryId }
                .toSet()
                .ifEmpty { result.suggestions.map { it.categoryId }.toSet() }
        )
    }

    Card(
        modifier = modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.4f)),
        shape = RoundedCornerShape(14.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(Spacing.md),
            verticalArrangement = Arrangement.spacedBy(Spacing.xs)
        ) {
            Text(
                text = "Budget Autopilot",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold
            )
            val historySubtitle = if (result.hasMinimumHistory) {
                "Next month suggestions from your trailing ${result.maxMonthsSampled}-month average spend"
            } else {
                "Early estimate from ${result.maxMonthsSampled} month(s) of data (3–6 months recommended)"
            }
            Text(
                text = historySubtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            Spacer(modifier = Modifier.height(Spacing.xxs))
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.4f))

            result.suggestions.forEach { item ->
                val isChecked = item.categoryId in selectedIds
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Checkbox(
                        checked = isChecked,
                        enabled = !isApplied,
                        onCheckedChange = { checked ->
                            selectedIds = if (checked) {
                                selectedIds + item.categoryId
                            } else {
                                selectedIds - item.categoryId
                            }
                        }
                    )
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = item.categoryName,
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = "Now ${MoneyFormatter.formatPaiseToRupees(item.currentBudgetPaise)} · Avg ${MoneyFormatter.formatPaiseToRupees(item.trailingAverageSpendPaise)}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text(
                            text = MoneyFormatter.formatPaiseToRupees(item.suggestedBudgetPaise),
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.Bold
                        )
                        if (item.deltaPaise != 0L) {
                            val sign = if (item.deltaPaise > 0L) "+" else "-"
                            val absFormatted = MoneyFormatter.formatPaiseToRupees(kotlin.math.abs(item.deltaPaise))
                            Text(
                                text = "$sign$absFormatted",
                                style = MaterialTheme.typography.labelSmall,
                                color = if (item.deltaPaise > 0L) ExpenseRed else IncomeGreen
                            )
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(Spacing.xs))

            Button(
                onClick = { onApplySuggestions(selectedIds) },
                enabled = !isApplied && selectedIds.isNotEmpty(),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = if (isApplied) {
                        "Autopilot Applied to Next Month"
                    } else {
                        "Apply ${selectedIds.size} Suggested Allocations"
                    }
                )
            }
        }
    }
}
