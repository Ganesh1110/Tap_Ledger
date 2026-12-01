package com.tapledger.core.ai.engine

import android.content.Context
import com.tapledger.core.preferences.AiBackendPreference
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Routes inference requests to [LiteRtModelEngine] (.litertlm) or [LlamaCppModelEngine] (.gguf)
 * based on the selected model file format.
 */
@Singleton
class RoutingLocalAIEngine @Inject constructor(
    private val liteRtModelEngine: LiteRtModelEngine,
    private val llamaCppModelEngine: LlamaCppModelEngine
) : LocalAIEngine {

    override val activeBackend: StateFlow<String?> = liteRtModelEngine.activeBackend

    fun resolveRuntime(modelPath: String): AiRuntimeType {
        return if (modelPath.endsWith(".gguf", ignoreCase = true)) {
            AiRuntimeType.LLAMA_CPP
        } else {
            AiRuntimeType.LITERT_LM
        }
    }

    private fun engineFor(modelPath: String): LocalAIEngine {
        return when (resolveRuntime(modelPath)) {
            AiRuntimeType.LLAMA_CPP -> llamaCppModelEngine
            AiRuntimeType.LITERT_LM -> liteRtModelEngine
        }
    }

    override suspend fun preload(
        context: Context,
        modelPath: String,
        backendPreference: AiBackendPreference
    ) {
        engineFor(modelPath).preload(context, modelPath, backendPreference)
    }

    override fun generate(
        context: Context,
        modelPath: String,
        prompt: String,
        backendPreference: AiBackendPreference,
        systemInstruction: String?
    ): Flow<String> {
        return engineFor(modelPath).generate(
            context = context,
            modelPath = modelPath,
            prompt = prompt,
            backendPreference = backendPreference,
            systemInstruction = systemInstruction
        )
    }

    override fun cancel() {
        liteRtModelEngine.cancel()
        llamaCppModelEngine.cancel()
    }

    override suspend fun close() {
        liteRtModelEngine.close()
        llamaCppModelEngine.close()
    }
}
