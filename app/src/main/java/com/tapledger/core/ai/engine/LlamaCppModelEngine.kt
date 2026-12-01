package com.tapledger.core.ai.engine

import android.content.Context
import com.tapledger.core.preferences.AiBackendPreference
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flow
import java.io.File
import javax.inject.Inject
import javax.inject.Singleton

/**
 * llama.cpp (.gguf) adapter implementing [LocalAIEngine].
 * Ready to delegate to a bundled libllama.so JNI bridge when GGUF models are enabled.
 */
@Singleton
class LlamaCppModelEngine @Inject constructor() : LocalAIEngine {

    private val _activeBackend = MutableStateFlow<String?>(null)
    override val activeBackend: StateFlow<String?> = _activeBackend.asStateFlow()

    fun isNativeLibraryAvailable(): Boolean {
        return try {
            System.loadLibrary("llama")
            true
        } catch (_: UnsatisfiedLinkError) {
            false
        }
    }

    override suspend fun preload(
        context: Context,
        modelPath: String,
        backendPreference: AiBackendPreference
    ) {
        if (isNativeLibraryAvailable()) {
            _activeBackend.value = "llama.cpp (CPU)"
        }
    }

    override fun generate(
        context: Context,
        modelPath: String,
        prompt: String,
        backendPreference: AiBackendPreference,
        systemInstruction: String?
    ): Flow<String> = flow {
        val file = File(modelPath)
        require(file.exists()) { "GGUF model file not found: ${file.name}" }
        if (!isNativeLibraryAvailable()) {
            throw IllegalStateException(
                "GGUF (llama.cpp) native runtime is not bundled in this APK. Use a .litertlm model with LiteRT-LM."
            )
        }
        emit("llama.cpp runtime ready for ${file.name}")
    }

    override fun cancel() = Unit

    override suspend fun close() {
        _activeBackend.value = null
    }
}
