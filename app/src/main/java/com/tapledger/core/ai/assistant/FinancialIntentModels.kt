package com.tapledger.core.ai.assistant

enum class FinancialIntentType {
    SPENDING_ANALYSIS,
    CATEGORY_ANALYSIS,
    BUDGET_STATUS,
    PERIOD_COMPARISON,
    FINANCIAL_SUMMARY,
    GENERAL
}

data class ParsedFinancialIntent(
    val intent: FinancialIntentType,
    val monthOffset: Int = 0, // 0 = current month, -1 = last month
    val categoryHint: String? = null,
    val requiresFinancialData: Boolean = intent != FinancialIntentType.GENERAL
)

data class CategoryTotalEvidence(
    val name: String,
    val amountPaise: Long
)

data class FinancialEvidence(
    val intent: FinancialIntentType,
    val periodLabel: String,
    val totalExpensesPaise: Long,
    val totalIncomePaise: Long,
    val totalBudgetPaise: Long,
    val remainingBudgetPaise: Long,
    val topCategories: List<CategoryTotalEvidence>,
    val matchedCategoryName: String? = null,
    val matchedCategoryTotalPaise: Long? = null,
    val previousPeriodLabel: String? = null,
    val previousExpensesPaise: Long? = null
)

data class AssistantStreamUpdate(
    val evidence: FinancialEvidence?,
    val explanation: String
)
