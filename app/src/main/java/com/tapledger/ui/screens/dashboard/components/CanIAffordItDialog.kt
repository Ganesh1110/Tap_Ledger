package com.tapledger.ui.screens.dashboard.components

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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Error
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.tapledger.core.model.MoneyFormatter
import com.tapledger.ui.theme.ExpenseRed
import com.tapledger.ui.theme.IncomeGreen
import com.tapledger.ui.theme.Spacing
import com.tapledger.ui.theme.WarningAmber

@Composable
fun CanIAffordItDialog(
    remainingBudgetPaise: Long,
    netWorthPaise: Long,
    daysRemainingInMonth: Int,
    currentSafeDailyPaise: Long,
    onDismissRequest: () -> Unit
) {
    var amountInput by remember { mutableStateOf("") }
    val purchasePaise = (amountInput.trim().toLongOrNull() ?: 0L) * 100L

    val effectiveDays = daysRemainingInMonth.coerceAtLeast(1)
    val newRemainingBudgetPaise = remainingBudgetPaise - purchasePaise
    val newSafeDailyPaise = if (newRemainingBudgetPaise > 0L) (newRemainingBudgetPaise / effectiveDays.toLong()) else 0L
    val dailyDropPaise = (currentSafeDailyPaise - newSafeDailyPaise).coerceAtLeast(0L)

    val isAffordableWithinBudget = purchasePaise <= remainingBudgetPaise && purchasePaise > 0L
    val isAffordableFromSavings = purchasePaise > remainingBudgetPaise && purchasePaise <= netWorthPaise && purchasePaise > 0L
    val isExceedingTotalBalance = purchasePaise > netWorthPaise && purchasePaise > 0L

    AlertDialog(
        onDismissRequest = onDismissRequest,
        icon = {
            Icon(
                imageVector = Icons.Default.AutoAwesome,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.primary,
                modifier = Modifier.size(28.dp)
            )
        },
        title = {
            Text(
                text = "Can I Afford It?",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )
        },
        text = {
            Column(
                modifier = Modifier.fillMaxWidth(),
                verticalArrangement = Arrangement.spacedBy(Spacing.sm)
            ) {
                Text(
                    text = "Simulate how a planned purchase will impact your safe daily allowance for the next $effectiveDays days.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )

                OutlinedTextField(
                    value = amountInput,
                    onValueChange = { input ->
                        if (input.all { it.isDigit() } && input.length <= 9) {
                            amountInput = input
                        }
                    },
                    modifier = Modifier.fillMaxWidth(),
                    label = { Text("Planned Purchase Amount (₹)") },
                    placeholder = { Text("e.g. 5000") },
                    prefix = { Text("₹ ", fontWeight = FontWeight.Bold) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    shape = RoundedCornerShape(12.dp)
                )

                if (purchasePaise > 0L) {
                    val (statusColor, statusBg, statusIcon, statusTitle) = when {
                        isAffordableWithinBudget -> Quadruple(IncomeGreen, IncomeGreen.copy(alpha = 0.12f), Icons.Default.CheckCircle, "Easily Affordable")
                        isAffordableFromSavings -> Quadruple(WarningAmber, WarningAmber.copy(alpha = 0.12f), Icons.Default.Warning, "Over Monthly Budget")
                        else -> Quadruple(ExpenseRed, ExpenseRed.copy(alpha = 0.12f), Icons.Default.Error, "Exceeds Total Balance")
                    }

                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(containerColor = statusBg),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, statusColor.copy(alpha = 0.4f))
                    ) {
                        Column(modifier = Modifier.padding(Spacing.sm)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Icon(statusIcon, contentDescription = null, tint = statusColor, modifier = Modifier.size(18.dp))
                                Spacer(modifier = Modifier.width(Spacing.xs))
                                Text(statusTitle, fontWeight = FontWeight.Bold, color = statusColor, fontSize = 13.sp)
                            }

                            Spacer(modifier = Modifier.height(4.dp))

                            when {
                                isAffordableWithinBudget -> {
                                    Text(
                                        text = "Your daily allowance adjusts from ${MoneyFormatter.formatPaiseToRupees(currentSafeDailyPaise)} to ${MoneyFormatter.formatPaiseToRupees(newSafeDailyPaise)}/day (a drop of ${MoneyFormatter.formatPaiseToRupees(dailyDropPaise)}/day).",
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                isAffordableFromSavings -> {
                                    val overspendPaise = purchasePaise - remainingBudgetPaise
                                    Text(
                                        text = "This purchase exceeds your remaining monthly budget by ${MoneyFormatter.formatPaiseToRupees(overspendPaise)}. It will draw from your savings and reduce your daily budget to ₹0.",
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                                isExceedingTotalBalance -> {
                                    val shortagePaise = purchasePaise - netWorthPaise
                                    Text(
                                        text = "You do not have enough total liquid balance to cover this purchase (short by ${MoneyFormatter.formatPaiseToRupees(shortagePaise)}).",
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = onDismissRequest) {
                Text("Close", fontWeight = FontWeight.Bold)
            }
        }
    )
}

private data class Quadruple<A, B, C, D>(val first: A, val second: B, val third: C, val fourth: D)
