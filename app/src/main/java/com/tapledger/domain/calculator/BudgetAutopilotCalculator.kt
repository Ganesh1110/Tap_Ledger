package com.tapledger.domain.calculator

import com.tapledger.core.model.BudgetBucket
import com.tapledger.domain.model.BudgetPeriodSummary

data class BudgetAutopilotSuggestion(
    val categoryId: Long,
    val categoryName: String,
    val bucket: BudgetBucket,
    val currentBudgetPaise: Long,
    val trailingAverageSpendPaise: Long,
    val suggestedBudgetPaise: Long,
    val deltaPaise: Long,
    val monthsSampled: Int
)

data class BudgetAutopilotResult(
    val suggestions: List<BudgetAutopilotSuggestion>,
    val totalCurrentBudgetPaise: Long,
    val totalSuggestedBudgetPaise: Long,
    val maxMonthsSampled: Int,
    val hasMinimumHistory: Boolean
)

/**
 * Computes next-month budget allocation suggestions at month close
 * using the trailing 3-6 month average actual spend per category.
 */
object BudgetAutopilotCalculator {

    const val MIN_RECOMMENDED_MONTHS = 3
    const val MAX_TRAILING_MONTHS = 6

    fun calculate(
        currentSummary: BudgetPeriodSummary,
        priorSummariesMostRecentFirst: List<BudgetPeriodSummary>
    ): BudgetAutopilotResult {
        // Trailing window up to 6 months: current closing month + up to 5 prior months
        val windowSummaries = listOf(currentSummary) +
            priorSummariesMostRecentFirst
                .filter { it.period.id != currentSummary.period.id && it.period.startAt < currentSummary.period.startAt }
                .sortedByDescending { it.period.startAt }
                .take(MAX_TRAILING_MONTHS - 1)

        val spendByCategoryAcrossWindow = mutableMapOf<Long, MutableList<Long>>()
        for (periodSummary in windowSummaries) {
            for (catSum in periodSummary.categorySummaries) {
                val spent = catSum.netSpentPaise.coerceAtLeast(0L)
                spendByCategoryAcrossWindow
                    .getOrPut(catSum.allocation.categoryId) { mutableListOf() }
                    .add(spent)
            }
        }

        val suggestions = currentSummary.categorySummaries.mapNotNull { currentCat ->
            val catId = currentCat.allocation.categoryId
            val samples = spendByCategoryAcrossWindow[catId] ?: return@mapNotNull null
            if (samples.isEmpty()) return@mapNotNull null

            val totalSpendPaise = samples.sum()
            val rawAveragePaise = totalSpendPaise / samples.size.toLong()
            // Round to nearest whole rupee (100 paise) for clean budget allocations
            val suggestedPaise = ((rawAveragePaise + 50L) / 100L) * 100L
            val currentBudgetPaise = currentCat.allocation.amountPaise

            BudgetAutopilotSuggestion(
                categoryId = catId,
                categoryName = currentCat.allocation.categoryNameSnapshot,
                bucket = currentCat.allocation.bucketSnapshot,
                currentBudgetPaise = currentBudgetPaise,
                trailingAverageSpendPaise = rawAveragePaise,
                suggestedBudgetPaise = suggestedPaise,
                deltaPaise = suggestedPaise - currentBudgetPaise,
                monthsSampled = samples.size
            )
        }

        val maxMonths = suggestions.maxOfOrNull { it.monthsSampled } ?: 0
        return BudgetAutopilotResult(
            suggestions = suggestions,
            totalCurrentBudgetPaise = suggestions.sumOf { it.currentBudgetPaise },
            totalSuggestedBudgetPaise = suggestions.sumOf { it.suggestedBudgetPaise },
            maxMonthsSampled = maxMonths,
            hasMinimumHistory = maxMonths >= MIN_RECOMMENDED_MONTHS
        )
    }
}
