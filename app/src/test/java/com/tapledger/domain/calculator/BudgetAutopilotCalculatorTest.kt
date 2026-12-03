package com.tapledger.domain.calculator

import com.google.common.truth.Truth.assertThat
import com.tapledger.core.database.entity.BudgetAllocationEntity
import com.tapledger.core.database.entity.BudgetPeriodEntity
import com.tapledger.core.model.AdvancePolicy
import com.tapledger.core.model.BudgetBucket
import com.tapledger.core.model.BudgetPeriodStatus
import com.tapledger.domain.model.BudgetCategorySummary
import com.tapledger.domain.model.BudgetPeriodSummary
import org.junit.Test

class BudgetAutopilotCalculatorTest {

    private fun makeSummary(
        periodId: Long,
        year: Int,
        month: Int,
        categorySpends: List<Triple<Long, Long, Long>> // (catId, budgetPaise, spentPaise)
    ): BudgetPeriodSummary {
        val startAt = (year * 100L + month) * 1000L
        val period = BudgetPeriodEntity(
            id = periodId,
            year = year,
            month = month,
            startAt = startAt,
            endAt = startAt + 999L,
            incomePaise = 100000_00L,
            status = BudgetPeriodStatus.OPEN,
            createdAt = startAt,
            updatedAt = startAt
        )
        val catSummaries = categorySpends.map { (catId, budgetPaise, spentPaise) ->
            val alloc = BudgetAllocationEntity(
                id = periodId * 100 + catId,
                budgetPeriodId = periodId,
                categoryId = catId,
                categoryNameSnapshot = "Category $catId",
                bucketSnapshot = BudgetBucket.NEEDS,
                advancePolicySnapshot = AdvancePolicy.EXPIRE,
                sortOrderSnapshot = catId.toInt(),
                amountPaise = budgetPaise,
                createdAt = startAt,
                updatedAt = startAt
            )
            BudgetCategorySummary(
                allocation = alloc,
                baseBudgetPaise = budgetPaise,
                adjustedBudgetPaise = budgetPaise,
                expensePaise = spentPaise,
                refundPaise = 0L,
                netSpentPaise = spentPaise,
                remainingPaise = budgetPaise - spentPaise,
                percentageUsed = if (budgetPaise > 0L) ((spentPaise * 100L) / budgetPaise).toInt() else 0,
                isWarning = false,
                isExceeded = spentPaise > budgetPaise
            )
        }
        val totalBudgeted = catSummaries.sumOf { it.adjustedBudgetPaise }
        val totalSpent = catSummaries.sumOf { it.netSpentPaise }
        return BudgetPeriodSummary(
            period = period,
            totalIncomePaise = 100000_00L,
            totalBudgetedPaise = totalBudgeted,
            unallocatedBudgetPaise = 100000_00L - totalBudgeted,
            totalSpentPaise = totalSpent,
            totalRemainingPaise = totalBudgeted - totalSpent,
            bucketTotals = mapOf(BudgetBucket.NEEDS to totalBudgeted),
            bucketSpent = mapOf(BudgetBucket.NEEDS to totalSpent),
            categorySummaries = catSummaries,
            dashboardHeroSpendPaise = totalSpent,
            dashboardHeroBudgetPaise = totalBudgeted,
            actualSavingsPaise = 0L,
            actualIncomePaise = 100000_00L
        )
    }

    @Test
    fun calculate_usesTrailingSixMonthAverageAndSuggestsNextAllocations() {
        // 7 months total: only trailing 6 (Jul..Dec) should be sampled!
        val dec = makeSummary(7L, 2026, 12, listOf(Triple(1L, 5000_00L, 6000_00L)))
        val nov = makeSummary(6L, 2026, 11, listOf(Triple(1L, 5000_00L, 6000_00L)))
        val oct = makeSummary(5L, 2026, 10, listOf(Triple(1L, 5000_00L, 6000_00L)))
        val sep = makeSummary(4L, 2026, 9, listOf(Triple(1L, 5000_00L, 6000_00L)))
        val aug = makeSummary(3L, 2026, 8, listOf(Triple(1L, 5000_00L, 6000_00L)))
        val jul = makeSummary(2L, 2026, 7, listOf(Triple(1L, 5000_00L, 6000_00L)))
        val junOutlier = makeSummary(1L, 2026, 6, listOf(Triple(1L, 5000_00L, 99999_00L)))

        val result = BudgetAutopilotCalculator.calculate(
            currentSummary = dec,
            priorSummariesMostRecentFirst = listOf(nov, oct, sep, aug, jul, junOutlier)
        )

        assertThat(result.maxMonthsSampled).isEqualTo(6)
        assertThat(result.hasMinimumHistory).isTrue()
        assertThat(result.suggestions).hasSize(1)

        val suggestion = result.suggestions.first()
        assertThat(suggestion.trailingAverageSpendPaise).isEqualTo(6000_00L)
        assertThat(suggestion.suggestedBudgetPaise).isEqualTo(6000_00L)
        assertThat(suggestion.deltaPaise).isEqualTo(1000_00L)
    }

    @Test
    fun calculate_flagsWhenLessThanThreeMonthsAvailable() {
        val dec = makeSummary(2L, 2026, 12, listOf(Triple(1L, 4000_00L, 3000_00L)))
        val nov = makeSummary(1L, 2026, 11, listOf(Triple(1L, 4000_00L, 3500_00L)))

        val result = BudgetAutopilotCalculator.calculate(
            currentSummary = dec,
            priorSummariesMostRecentFirst = listOf(nov)
        )

        assertThat(result.maxMonthsSampled).isEqualTo(2)
        assertThat(result.hasMinimumHistory).isFalse()
        assertThat(result.suggestions.first().suggestedBudgetPaise).isEqualTo(3250_00L)
        assertThat(result.suggestions.first().deltaPaise).isEqualTo(-750_00L)
    }
}
