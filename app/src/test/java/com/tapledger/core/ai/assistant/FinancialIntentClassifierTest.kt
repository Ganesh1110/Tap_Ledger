package com.tapledger.core.ai.assistant

import com.google.common.truth.Truth.assertThat
import org.junit.Test

class FinancialIntentClassifierTest {

    @Test
    fun classify_spendingAnalysisLastMonthWithCategory() {
        val result = FinancialIntentClassifier.classify("How much did I spend on food last month?")
        assertThat(result.intent).isEqualTo(FinancialIntentType.SPENDING_ANALYSIS)
        assertThat(result.monthOffset).isEqualTo(-1)
        assertThat(result.categoryHint).isEqualTo("food")
        assertThat(result.requiresFinancialData).isTrue()
    }

    @Test
    fun classify_categoryAnalysis() {
        val result = FinancialIntentClassifier.classify("Which category costs me the most?")
        assertThat(result.intent).isEqualTo(FinancialIntentType.CATEGORY_ANALYSIS)
        assertThat(result.monthOffset).isEqualTo(0)
        assertThat(result.requiresFinancialData).isTrue()
    }

    @Test
    fun classify_budgetStatus() {
        val result = FinancialIntentClassifier.classify("How much budget is remaining?")
        assertThat(result.intent).isEqualTo(FinancialIntentType.BUDGET_STATUS)
        assertThat(result.requiresFinancialData).isTrue()
    }

    @Test
    fun classify_periodComparison() {
        val result = FinancialIntentClassifier.classify("Compare this month with last month.")
        assertThat(result.intent).isEqualTo(FinancialIntentType.PERIOD_COMPARISON)
        assertThat(result.requiresFinancialData).isTrue()
    }

    @Test
    fun classify_financialSummary() {
        val result = FinancialIntentClassifier.classify("Summarize my spending habits.")
        assertThat(result.intent).isEqualTo(FinancialIntentType.FINANCIAL_SUMMARY)
        assertThat(result.requiresFinancialData).isTrue()
    }

    @Test
    fun validateIntentJson_acceptsValidAndRejectsUnknownIntent() {
        val valid = FinancialIntentClassifier.validateIntentJson(
            """{"intent":"SPENDING_ANALYSIS","period":{"type":"MONTH","offset":-1},"category":"Groceries","requiresFinancialData":true}"""
        )
        assertThat(valid).isNotNull()
        assertThat(valid!!.intent).isEqualTo(FinancialIntentType.SPENDING_ANALYSIS)
        assertThat(valid.monthOffset).isEqualTo(-1)
        assertThat(valid.categoryHint).isEqualTo("Groceries")

        val invalid = FinancialIntentClassifier.validateIntentJson(
            """{"intent":"DROP_TABLE_TRANSACTIONS","period":{"offset":0}}"""
        )
        assertThat(invalid).isNull()
    }
}
