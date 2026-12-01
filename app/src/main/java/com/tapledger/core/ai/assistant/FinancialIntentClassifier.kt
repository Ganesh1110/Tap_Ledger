package com.tapledger.core.ai.assistant

import java.util.Locale

object FinancialIntentClassifier {

    private val ALLOWED_INTENTS = setOf(
        FinancialIntentType.SPENDING_ANALYSIS,
        FinancialIntentType.CATEGORY_ANALYSIS,
        FinancialIntentType.BUDGET_STATUS,
        FinancialIntentType.PERIOD_COMPARISON,
        FinancialIntentType.FINANCIAL_SUMMARY,
        FinancialIntentType.GENERAL
    )

    fun classify(question: String): ParsedFinancialIntent {
        val q = question.trim().lowercase(Locale.ENGLISH)
        val monthOffset = when {
            q.contains("last month") || q.contains("previous month") -> -1
            else -> 0
        }

        val intent = when {
            q.contains("compare") || q.contains("vs last month") || q.contains("versus last month") ->
                FinancialIntentType.PERIOD_COMPARISON
            q.contains("budget") || q.contains("remaining") || q.contains("left to spend") || q.contains("limit") || q.contains("on track") ->
                FinancialIntentType.BUDGET_STATUS
            q.contains("which category") || q.contains("top categor") || q.contains("most on") || q.contains("highest spend") || q.contains("biggest expense") || q.contains("most of my money") ->
                FinancialIntentType.CATEGORY_ANALYSIS
            q.contains("summarize") || q.contains("summary") || q.contains("habits") || q.contains("overview") ->
                FinancialIntentType.FINANCIAL_SUMMARY
            q.contains("spend") || q.contains("spent") || q.contains("expense") || q.contains("how much") || q.contains("cost") || q.contains("income") || q.contains("earned") ->
                FinancialIntentType.SPENDING_ANALYSIS
            else -> FinancialIntentType.GENERAL
        }

        val categoryHint = extractCategoryHint(q)
        return ParsedFinancialIntent(
            intent = intent,
            monthOffset = monthOffset.coerceIn(-12, 0),
            categoryHint = categoryHint,
            requiresFinancialData = intent != FinancialIntentType.GENERAL
        )
    }

    /**
     * Validates structured JSON returned by an LLM against the strict allowlist.
     * Uses pure Kotlin parsing so it has zero external JSON library dependencies.
     */
    fun validateIntentJson(rawJson: String): ParsedFinancialIntent? {
        val trimmed = rawJson.trim()
        if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return null

        val intentName = Regex(""""intent"\s*:\s*"([A-Za-z_]+)"""").find(trimmed)
            ?.groupValues?.getOrNull(1)?.uppercase(Locale.ENGLISH) ?: return null
        val intent = runCatching { FinancialIntentType.valueOf(intentName) }.getOrNull()
            ?.takeIf { it in ALLOWED_INTENTS } ?: return null

        val offset = Regex(""""offset"\s*:\s*(-?\d+)""").find(trimmed)
            ?.groupValues?.getOrNull(1)?.toIntOrNull()?.coerceIn(-12, 0) ?: 0

        val category = Regex(""""category"\s*:\s*"([^"]*)"""").find(trimmed)
            ?.groupValues?.getOrNull(1)?.trim()
            ?.takeIf { it.isNotEmpty() && !it.equals("null", ignoreCase = true) }
            ?.take(40)

        val requiresData = Regex(""""requiresFinancialData"\s*:\s*(true|false)""").find(trimmed)
            ?.groupValues?.getOrNull(1)?.toBooleanStrictOrNull()
            ?: (intent != FinancialIntentType.GENERAL)

        return ParsedFinancialIntent(
            intent = intent,
            monthOffset = offset,
            categoryHint = category,
            requiresFinancialData = requiresData
        )
    }

    private fun extractCategoryHint(q: String): String? {
        val pattern = Regex("(?:spent on|spend on|for|on)\\s+([a-z][a-z\\s]{1,24}?)(?:\\s+(?:this|last|previous)\\s+month|\\?|$)")
        val match = pattern.find(q) ?: return null
        val candidate = match.groupValues[1].trim()
        val stopWords = setOf("my", "the", "a", "an", "all", "total", "month", "money")
        return if (candidate.isBlank() || candidate in stopWords) null else candidate
    }
}
