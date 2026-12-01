package com.tapledger.core.ai.engine

import android.content.Context
import com.tapledger.core.preferences.AiBackendPreference
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.StateFlow

enum class AiRuntimeType(val displayName: String, val fileExtension: String) {
    LITERT_LM("LiteRT-LM", ".litertlm"),
    LLAMA_CPP("llama.cpp (GGUF)", ".gguf")
}

/**
 * Runtime-agnostic local AI engine interface so TapLedger's orchestrator and UI
 * remain completely decoupled from LiteRT-LM or llama.cpp specifics.
 */
interface LocalAIEngine {
    val activeBackend: StateFlow<String?>

    suspend fun preload(
        context: Context,
        modelPath: String,
        backendPreference: AiBackendPreference = AiBackendPreference.AUTO
    )

    fun generate(
        context: Context,
        modelPath: String,
        prompt: String,
        backendPreference: AiBackendPreference = AiBackendPreference.AUTO,
        systemInstruction: String? = null
    ): Flow<String>

    fun cancel()

    suspend fun close()
}
