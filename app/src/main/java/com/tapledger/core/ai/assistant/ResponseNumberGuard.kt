package com.tapledger.core.ai.assistant

import com.tapledger.core.model.MoneyFormatter
import kotlin.math.abs

object ResponseNumberGuard {

    private val RUPEE_PATTERN = Regex("""(?:₹|Rs\.?|INR)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)""", RegexOption.IGNORE_CASE)
    private val FOREIGN_CURRENCY_PATTERN = Regex("""(?:\$|USD\b|EUR\b|€|£)""", RegexOption.IGNORE_CASE)

    fun extractRupeeAmountsInRupees(text: String): List<Long> {
        return RUPEE_PATTERN.findAll(text).mapNotNull { match ->
            val raw = match.groupValues[1].replace(",", "")
            raw.toDoubleOrNull()?.toLong()
        }.toList()
    }

    fun buildAllowedRupeeValues(evidence: FinancialEvidence): Set<Long> {
        val values = mutableSetOf<Long>()
        fun addPaise(paise: Long?) {
            if (paise != null) {
                values.add(abs(paise) / 100L)
            }
        }
        addPaise(evidence.totalExpensesPaise)
        addPaise(evidence.totalIncomePaise)
        addPaise(evidence.totalBudgetPaise)
        addPaise(evidence.remainingBudgetPaise)
        addPaise(evidence.matchedCategoryTotalPaise)
        addPaise(evidence.previousExpensesPaise)
        evidence.previousExpensesPaise?.let { prev ->
            addPaise(evidence.totalExpensesPaise - prev)
        }
        evidence.topCategories.forEach { addPaise(it.amountPaise) }
        return values
    }

    /**
     * Ensures every rupee amount mentioned by the LLM exists in the deterministic [evidence].
     * If a hallucinated rupee figure is detected, returns [templatedFallback] instead.
     */
    fun verifyOrFallback(
        llmOutput: String,
        evidence: FinancialEvidence,
        templatedFallback: String
    ): String {
        if (FOREIGN_CURRENCY_PATTERN.containsMatchIn(llmOutput)) {
            return templatedFallback
        }
        val mentioned = extractRupeeAmountsInRupees(llmOutput)
        if (mentioned.isEmpty()) return llmOutput
        val allowed = buildAllowedRupeeValues(evidence)
        val allVerified = mentioned.all { it in allowed }
        return if (allVerified) llmOutput else templatedFallback
    }

    fun buildTemplatedAnswer(evidence: FinancialEvidence): String {
        val period = evidence.periodLabel
        val spent = MoneyFormatter.formatPaiseToRupees(evidence.totalExpensesPaise)
        val income = MoneyFormatter.formatPaiseToRupees(evidence.totalIncomePaise)
        val budget = MoneyFormatter.formatPaiseToRupees(evidence.totalBudgetPaise)
        val remaining = MoneyFormatter.formatPaiseToRupees(abs(evidence.remainingBudgetPaise))

        return when (evidence.intent) {
            FinancialIntentType.SPENDING_ANALYSIS -> {
                if (evidence.matchedCategoryName != null && evidence.matchedCategoryTotalPaise != null) {
                    val catSpent = MoneyFormatter.formatPaiseToRupees(evidence.matchedCategoryTotalPaise)
                    "In $period, you spent $catSpent on ${evidence.matchedCategoryName} (out of $spent total expenses)."
                } else {
                    "In $period, your total expenses are $spent against $income in income."
                }
            }
            FinancialIntentType.CATEGORY_ANALYSIS -> {
                val top = evidence.topCategories.firstOrNull()
                if (top != null) {
                    val topAmt = MoneyFormatter.formatPaiseToRupees(top.amountPaise)
                    "In $period, your highest spending category is ${top.name} at $topAmt (out of $spent total spent)."
                } else {
                    "No categorized expenses recorded for $period yet."
                }
            }
            FinancialIntentType.BUDGET_STATUS -> {
                when {
                    evidence.totalBudgetPaise <= 0L ->
                        "No monthly budget is configured for $period. Total spent so far is $spent."
                    evidence.remainingBudgetPaise >= 0L ->
                        "You are on track for $period: $spent spent of your $budget budget, with $remaining remaining."
                    else ->
                        "In $period, you have exceeded your $budget budget by $remaining (total spent: $spent)."
                }
            }
            FinancialIntentType.PERIOD_COMPARISON -> {
                val prevLabel = evidence.previousPeriodLabel ?: "last month"
                val prevSpentPaise = evidence.previousExpensesPaise ?: 0L
                val prevSpent = MoneyFormatter.formatPaiseToRupees(prevSpentPaise)
                val diffPaise = evidence.totalExpensesPaise - prevSpentPaise
                val diffFormatted = MoneyFormatter.formatPaiseToRupees(abs(diffPaise))
                when {
                    diffPaise > 0L -> "In $period you spent $spent, which is $diffFormatted more than $prevLabel ($prevSpent)."
                    diffPaise < 0L -> "In $period you spent $spent, which is $diffFormatted less than $prevLabel ($prevSpent)."
                    else -> "Your spending in $period ($spent) is the same as $prevLabel ($prevSpent)."
                }
            }
            FinancialIntentType.FINANCIAL_SUMMARY -> {
                val top = evidence.topCategories.firstOrNull()
                val topPart = if (top != null) {
                    " Top category: ${top.name} (${MoneyFormatter.formatPaiseToRupees(top.amountPaise)})."
                } else ""
                "Summary for $period: $spent spent, $income earned, $remaining ${if (evidence.remainingBudgetPaise >= 0) "budget left" else "over budget"}.$topPart"
            }
            FinancialIntentType.GENERAL -> {
                "In $period, total expenses are $spent and total income is $income."
            }
        }
    }
}
