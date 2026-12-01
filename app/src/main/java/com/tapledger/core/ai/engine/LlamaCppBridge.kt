package com.tapledger.core.ai.engine

interface LlamaTokenCallback {
    fun onToken(piece: String)
}

object LlamaCppBridge {

    val isLibraryLoaded: Boolean by lazy {
        try {
            System.loadLibrary("tapledger_llama")
            true
        } catch (_: UnsatisfiedLinkError) {
            false
        }
    }

    external fun nativeLoadModel(modelPath: String, nCtx: Int, nThreads: Int): Long

    external fun nativeGenerateStream(
        handle: Long,
        systemPrompt: String,
        userPrompt: String,
        maxTokens: Int,
        callback: LlamaTokenCallback
    ): Int

    external fun nativeCancel(handle: Long)

    external fun nativeFree(handle: Long)
}
