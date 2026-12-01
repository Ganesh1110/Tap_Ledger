package com.tapledger.core.ai.assistant

import android.content.Context
import com.tapledger.core.ai.engine.LocalAIEngine
import com.tapledger.core.preferences.AiBackendPreference
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.lastOrNull
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class FinancialAssistantOrchestrator @Inject constructor(
    private val financialContextBuilder: FinancialContextBuilder,
    private val localAIEngine: LocalAIEngine
) {

    fun answer(
        context: Context,
        modelPath: String?,
        question: String,
        backendPreference: AiBackendPreference
    ): Flow<AssistantStreamUpdate> = flow {
        val regexIntent = FinancialIntentClassifier.classify(question)
        val parsedIntent = if (modelPath != null && regexIntent.intent == FinancialIntentType.GENERAL) {
            extractIntentWithLlm(context, modelPath, question, backendPreference) ?: regexIntent
        } else {
            regexIntent
        }

        val evidence = if (parsedIntent.requiresFinancialData) {
            financialContextBuilder.buildEvidence(parsedIntent)
        } else {
            null
        }

        val templatedAnswer = evidence?.let { ResponseNumberGuard.buildTemplatedAnswer(it) }

        // Work without a model: immediately provide deterministic evidence + templated answer
        if (modelPath == null) {
            val reply = templatedAnswer
                ?: "Ask about your spending, top categories, budget status, or month-over-month comparison—or install a local GGUF model in AI Settings for conversational Q&A."
            emit(AssistantStreamUpdate(evidence = evidence, explanation = reply))
            return@flow
        }

        if (evidence != null && templatedAnswer != null) {
            emit(AssistantStreamUpdate(evidence = evidence, explanation = templatedAnswer))
        }

        val prompt = if (evidence != null) {
            val jsonContext = financialContextBuilder.toMinimizedJsonContext(evidence)
            buildString {
                append("Verified Indian Rupee (INR / ₹) data from TapLedger (NEVER use $ or USD; use ONLY these exact ₹ figures):\n")
                append(jsonContext)
                append("\n\nUser question: ")
                append(question.trim())
                append("\n\nAnswer concisely in 2-3 sentences using Indian Rupees (₹) only.")
            }
        } else {
            question.trim()
        }

        val systemInstruction = if (evidence != null) {
            "You are TapLedger's offline Indian financial assistant. ALWAYS use Indian Rupees (₹), NEVER use $ or USD. Explain only the verified figures from the JSON."
        } else {
            "You are TapLedger's concise offline Indian financial assistant. Always use Indian Rupees (₹), never $ or USD."
        }

        var latestText = ""
        localAIEngine.generate(
            context = context,
            modelPath = modelPath,
            prompt = prompt,
            backendPreference = backendPreference,
            systemInstruction = systemInstruction
        ).collect { text ->
            latestText = text
            emit(AssistantStreamUpdate(evidence = evidence, explanation = text))
        }

        if (evidence != null && templatedAnswer != null && latestText.isNotBlank()) {
            val guarded = ResponseNumberGuard.verifyOrFallback(latestText, evidence, templatedAnswer)
            if (guarded != latestText) {
                emit(AssistantStreamUpdate(evidence = evidence, explanation = guarded))
            }
        }
    }

    private suspend fun extractIntentWithLlm(
        context: Context,
        modelPath: String,
        question: String,
        backendPreference: AiBackendPreference
    ): ParsedFinancialIntent? {
        return runCatching {
            val intentPrompt = buildString {
                append("Classify this financial question into strict JSON only: ")
                append("""{"intent":"SPENDING_ANALYSIS|CATEGORY_ANALYSIS|BUDGET_STATUS|PERIOD_COMPARISON|FINANCIAL_SUMMARY|GENERAL","period":{"type":"MONTH","offset":0},"category":null,"requiresFinancialData":true}""")
                append("\nQuestion: ")
                append(question.trim())
            }
            val raw = localAIEngine.generate(
                context = context,
                modelPath = modelPath,
                prompt = intentPrompt,
                backendPreference = backendPreference,
                systemInstruction = "Output only a single valid JSON object. No markdown, no explanation."
            ).lastOrNull() ?: return null

            val jsonBlock = Regex("""\{.*\}""", RegexOption.DOT_MATCHES_ALL).find(raw)?.value ?: raw
            FinancialIntentClassifier.validateIntentJson(jsonBlock)
        }.getOrNull()
    }
}
