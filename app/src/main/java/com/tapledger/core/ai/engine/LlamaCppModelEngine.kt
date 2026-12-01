package com.tapledger.core.ai.engine

import android.content.Context
import com.tapledger.core.preferences.AiBackendPreference
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.channelFlow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class LlamaCppModelEngine @Inject constructor() : LocalAIEngine {

    private val engineMutex = Mutex()
    private val inferenceMutex = Mutex()
    private var nativeHandle: Long = 0L
    private var loadedModelPath: String? = null

    private val _activeBackend = MutableStateFlow<String?>(null)
    override val activeBackend: StateFlow<String?> = _activeBackend.asStateFlow()

    override suspend fun preload(
        context: Context,
        modelPath: String,
        backendPreference: AiBackendPreference
    ) {
        val file = File(modelPath)
        if (!file.exists() || file.length() <= 1_000_000L) return
        withContext(Dispatchers.IO) {
            runCatching { ensureModelLoaded(modelPath) }
        }
    }

    override fun generate(
        context: Context,
        modelPath: String,
        prompt: String,
        backendPreference: AiBackendPreference,
        systemInstruction: String?
    ): Flow<String> = channelFlow {
        val modelFile = File(modelPath)
        require(modelFile.exists() && modelFile.length() > 1_000_000L) {
            "GGUF model file is missing or incomplete (${modelFile.name}). Please re-download."
        }
        require(LlamaCppBridge.isLibraryLoaded) {
            "Native llama.cpp library failed to load on this device."
        }

        inferenceMutex.withLock {
            val handle = ensureModelLoaded(modelPath)
            val accumulated = StringBuilder()
            val sysPrompt = systemInstruction
                ?: "You are TapLedger's concise offline financial assistant. Answer briefly and directly."

            val status = LlamaCppBridge.nativeGenerateStream(
                handle = handle,
                systemPrompt = sysPrompt,
                userPrompt = prompt,
                maxTokens = 256,
                callback = object : LlamaTokenCallback {
                    override fun onToken(piece: String) {
                        accumulated.append(piece)
                        trySend(accumulated.toString())
                    }
                }
            )

            if (status < 0) {
                throw IllegalStateException("llama.cpp inference failed (code $status)")
            }
            if (accumulated.isEmpty()) {
                send("(Model returned an empty response)")
            }
        }
    }.flowOn(Dispatchers.IO)

    override fun cancel() {
        val handle = nativeHandle
        if (handle != 0L && LlamaCppBridge.isLibraryLoaded) {
            LlamaCppBridge.nativeCancel(handle)
        }
    }

    override suspend fun close() {
        engineMutex.withLock {
            if (nativeHandle != 0L && LlamaCppBridge.isLibraryLoaded) {
                LlamaCppBridge.nativeFree(nativeHandle)
            }
            nativeHandle = 0L
            loadedModelPath = null
            _activeBackend.value = null
        }
    }

    private suspend fun ensureModelLoaded(modelPath: String): Long {
        return engineMutex.withLock {
            if (nativeHandle != 0L && loadedModelPath == modelPath) {
                return@withLock nativeHandle
            }
            if (nativeHandle != 0L) {
                LlamaCppBridge.nativeFree(nativeHandle)
                nativeHandle = 0L
                loadedModelPath = null
            }

            val threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 6)
            val handle = LlamaCppBridge.nativeLoadModel(
                modelPath = modelPath,
                nCtx = 1024,
                nThreads = threads
            )
            if (handle == 0L) {
                throw IllegalStateException("Failed to load GGUF model: ${File(modelPath).name}")
            }
            nativeHandle = handle
            loadedModelPath = modelPath
            _activeBackend.value = "llama.cpp ($threads threads)"
            handle
        }
    }
}
