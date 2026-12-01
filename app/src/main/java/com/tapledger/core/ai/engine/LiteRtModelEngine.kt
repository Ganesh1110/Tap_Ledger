package com.tapledger.core.ai.engine

import android.content.Context
import com.tapledger.core.ai.LocalLlmEngine
import com.tapledger.core.preferences.AiBackendPreference
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class LiteRtModelEngine @Inject constructor(
    private val localLlmEngine: LocalLlmEngine
) : LocalAIEngine {

    override val activeBackend: StateFlow<String?> = localLlmEngine.activeBackend

    override suspend fun preload(
        context: Context,
        modelPath: String,
        backendPreference: AiBackendPreference
    ) {
        localLlmEngine.preloadEngine(context, modelPath, backendPreference)
    }

    override fun generate(
        context: Context,
        modelPath: String,
        prompt: String,
        backendPreference: AiBackendPreference,
        systemInstruction: String?
    ): Flow<String> {
        return localLlmEngine.generateResponseStream(
            context = context,
            modelPath = modelPath,
            prompt = prompt,
            backendPreference = backendPreference,
            systemInstruction = systemInstruction
        )
    }

    override fun cancel() {
        localLlmEngine.cancelActiveInference()
    }

    override suspend fun close() {
        localLlmEngine.releaseEngine()
    }
}
