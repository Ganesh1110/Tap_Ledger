package com.tapledger.core.ai.assistant

import com.google.common.truth.Truth.assertThat
import org.junit.Test

class ResponseNumberGuardTest {

    private val sampleEvidence = FinancialEvidence(
        intent = FinancialIntentType.SPENDING_ANALYSIS,
        periodLabel = "Nov 2026",
        totalExpensesPaise = 2_850_000L, // ₹28,500
        totalIncomePaise = 5_000_000L,   // ₹50,000
        totalBudgetPaise = 3_500_000L,   // ₹35,000
        remainingBudgetPaise = 650_000L, // ₹6,500
        topCategories = listOf(
            CategoryTotalEvidence("Groceries", 850_000L), // ₹8,500
            CategoryTotalEvidence("Fuel", 420_000L)       // ₹4,200
        )
    )

    @Test
    fun verifyOrFallback_allowsGroundedRupeeNumbers() {
        val output = "In Nov 2026 you spent ₹28,500, with ₹6,500 remaining in your ₹35,000 budget."
        val fallback = ResponseNumberGuard.buildTemplatedAnswer(sampleEvidence)
        assertThat(ResponseNumberGuard.verifyOrFallback(output, sampleEvidence, fallback))
            .isEqualTo(output)
    }

    @Test
    fun verifyOrFallback_replacesHallucinatedRupeeNumbers() {
        val hallucinated = "You spent ₹99,999 in Nov 2026."
        val fallback = ResponseNumberGuard.buildTemplatedAnswer(sampleEvidence)
        assertThat(ResponseNumberGuard.verifyOrFallback(hallucinated, sampleEvidence, fallback))
            .isEqualTo(fallback)
    }

    @Test
    fun verifyOrFallback_replacesUsdDollarResponses() {
        val usdOutput = "In Nov 2026 you spent $28,500 USD."
        val fallback = ResponseNumberGuard.buildTemplatedAnswer(sampleEvidence)
        assertThat(ResponseNumberGuard.verifyOrFallback(usdOutput, sampleEvidence, fallback))
            .isEqualTo(fallback)
    }

    @Test
    fun buildTemplatedAnswer_worksWithoutLlmForAllIntents() {
        val budgetEvidence = sampleEvidence.copy(intent = FinancialIntentType.BUDGET_STATUS)
        val answer = ResponseNumberGuard.buildTemplatedAnswer(budgetEvidence)
        assertThat(answer).contains("Nov 2026")
        assertThat(answer).contains("28,500")
        assertThat(answer).contains("6,500")
    }
}
