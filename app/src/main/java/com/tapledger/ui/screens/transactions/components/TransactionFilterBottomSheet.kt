package com.tapledger.ui.screens.transactions.components

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.tapledger.core.database.entity.AccountEntity
import com.tapledger.core.database.entity.CategoryEntity
import com.tapledger.core.model.BudgetBucket
import com.tapledger.core.model.TransactionKind
import com.tapledger.core.model.TransactionStatus
import com.tapledger.ui.theme.Spacing

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun TransactionFilterBottomSheet(
    onDismissRequest: () -> Unit,
    accounts: Map<Long, AccountEntity>,
    categories: Map<Long, CategoryEntity>,
    selectedKind: TransactionKind?,
    onKindSelected: (TransactionKind?) -> Unit,
    selectedAccountId: Long?,
    onAccountSelected: (Long?) -> Unit,
    selectedCategoryId: Long?,
    onCategorySelected: (Long?) -> Unit,
    selectedBucket: BudgetBucket?,
    onBucketSelected: (BudgetBucket?) -> Unit,
    selectedStatus: TransactionStatus?,
    onStatusSelected: (TransactionStatus?) -> Unit,
    onResetAll: () -> Unit
) {
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val scrollState = rememberScrollState()

    ModalBottomSheet(
        onDismissRequest = onDismissRequest,
        sheetState = sheetState,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
        containerColor = MaterialTheme.colorScheme.surface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = Spacing.md)
                .padding(bottom = Spacing.lg)
                .verticalScroll(scrollState),
            verticalArrangement = Arrangement.spacedBy(Spacing.md)
        ) {
            // Header
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Filter Transactions",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
                TextButton(onClick = onResetAll) {
                    Text("Reset All", color = MaterialTheme.colorScheme.error)
                }
            }

            // 1. Transaction Type Section
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                Text(
                    text = "Transaction Type",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(Spacing.xs),
                    verticalArrangement = Arrangement.spacedBy(Spacing.xs)
                ) {
                    FilterChip(
                        selected = selectedKind == null,
                        onClick = { onKindSelected(null) },
                        label = { Text("All Types") }
                    )
                    listOf(
                        TransactionKind.EXPENSE to "Expenses",
                        TransactionKind.INCOME to "Income",
                        TransactionKind.TRANSFER to "Transfers"
                    ).forEach { (kind, label) ->
                        FilterChip(
                            selected = selectedKind == kind,
                            onClick = {
                                onKindSelected(if (selectedKind == kind) null else kind)
                            },
                            label = { Text(label) }
                        )
                    }
                }
            }

            // 2. Account Section
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                Text(
                    text = "Account",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(Spacing.xs),
                    verticalArrangement = Arrangement.spacedBy(Spacing.xs)
                ) {
                    FilterChip(
                        selected = selectedAccountId == null,
                        onClick = { onAccountSelected(null) },
                        label = { Text("All Accounts") }
                    )
                    accounts.values.sortedBy { it.name }.forEach { account ->
                        FilterChip(
                            selected = selectedAccountId == account.id,
                            onClick = {
                                onAccountSelected(if (selectedAccountId == account.id) null else account.id)
                            },
                            label = { Text(account.name) }
                        )
                    }
                }
            }

            // 2. Category & Bucket Section
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                Text(
                    text = "Budget Bucket",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(Spacing.xs),
                    verticalArrangement = Arrangement.spacedBy(Spacing.xs)
                ) {
                    FilterChip(
                        selected = selectedBucket == null && selectedCategoryId == null,
                        onClick = {
                            onBucketSelected(null)
                            onCategorySelected(null)
                        },
                        label = { Text("All") }
                    )
                    BudgetBucket.entries.forEach { bucket ->
                        val isBucketSelected = selectedBucket == bucket && selectedCategoryId == null
                        FilterChip(
                            selected = isBucketSelected,
                            onClick = {
                                if (isBucketSelected) {
                                    onBucketSelected(null)
                                } else {
                                    onCategorySelected(null)
                                    onBucketSelected(bucket)
                                }
                            },
                            label = { Text(bucket.name.lowercase().replaceFirstChar { it.uppercase() }) }
                        )
                    }
                }

                if (categories.isNotEmpty()) {
                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = "Specific Category",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    FlowRow(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(Spacing.xs),
                        verticalArrangement = Arrangement.spacedBy(Spacing.xs)
                    ) {
                        categories.values.sortedBy { it.name }.forEach { cat ->
                            val isCatSelected = selectedCategoryId == cat.id
                            FilterChip(
                                selected = isCatSelected,
                                onClick = {
                                    if (isCatSelected) {
                                        onCategorySelected(null)
                                    } else {
                                        onBucketSelected(null)
                                        onCategorySelected(cat.id)
                                    }
                                },
                                label = { Text(cat.name) }
                            )
                        }
                    }
                }
            }

            // 3. Status Section
            Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
                Text(
                    text = "Status",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
                FlowRow(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(Spacing.xs),
                    verticalArrangement = Arrangement.spacedBy(Spacing.xs)
                ) {
                    FilterChip(
                        selected = selectedStatus == null,
                        onClick = { onStatusSelected(null) },
                        label = { Text("All") }
                    )
                    listOf(
                        TransactionStatus.CATEGORIZED to "Categorized",
                        TransactionStatus.PENDING to "Pending",
                        TransactionStatus.VOIDED to "Voided"
                    ).forEach { (status, label) ->
                        FilterChip(
                            selected = selectedStatus == status,
                            onClick = {
                                onStatusSelected(if (selectedStatus == status) null else status)
                            },
                            label = { Text(label) }
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(Spacing.xs))

            Button(
                onClick = onDismissRequest,
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(12.dp)
            ) {
                Text("Apply Filters", fontWeight = FontWeight.Bold)
            }
        }
    }
}
