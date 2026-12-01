package com.tapledger.core.ai.assistant

import android.content.Context
import com.tapledger.core.ai.LocalLlmEngine
import com.tapledger.core.preferences.AiBackendPreference
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class FinancialAssistantOrchestrator @Inject constructor(
    private val financialContextBuilder: FinancialContextBuilder,
    private val localLlmEngine: LocalLlmEngine
) {

    fun answer(
        context: Context,
        modelPath: String,
        question: String,
        backendPreference: AiBackendPreference
    ): Flow<AssistantStreamUpdate> = flow {
        val parsedIntent = FinancialIntentClassifier.classify(question)
        val evidence = if (parsedIntent.requiresFinancialData) {
            financialContextBuilder.buildEvidence(parsedIntent)
        } else {
            null
        }

        if (evidence != null) {
            emit(AssistantStreamUpdate(evidence = evidence, explanation = "Generating explanation..."))
        }

        val prompt = if (evidence != null) {
            val jsonContext = financialContextBuilder.toMinimizedJsonContext(evidence)
            buildString {
                append("Verified financial data from TapLedger (use ONLY these exact INR figures, never invent numbers):\n")
                append(jsonContext)
                append("\n\nUser question: ")
                append(question.trim())
                append("\n\nAnswer concisely in 2-3 sentences based only on the verified data above.")
            }
        } else {
            question.trim()
        }

        val systemInstruction = if (evidence != null) {
            "You are TapLedger's offline financial assistant. Explain the verified INR figures clearly and concisely. Never invent balances or numbers not present in the provided JSON."
        } else {
            "You are TapLedger's concise offline financial assistant. Answer briefly and directly."
        }

        localLlmEngine.generateResponseStream(
            context = context,
            modelPath = modelPath,
            prompt = prompt,
            backendPreference = backendPreference,
            systemInstruction = systemInstruction
        ).collect { text ->
            emit(AssistantStreamUpdate(evidence = evidence, explanation = text))
        }
    }
}
