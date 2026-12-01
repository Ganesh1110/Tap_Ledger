package com.tapledger.core.ai

import com.google.common.truth.Truth.assertThat
import org.junit.Test

class LocalLlmEngineTest {

    @Test
    fun selectBestGgufCandidate_prefersExactSuggestedFile() {
        val candidates = listOf(
            "qwen2.5-1.5b-instruct-fp16.gguf",
            "qwen2.5-1.5b-instruct-q4_k_m.gguf"
        )
        val chosen = LocalLlmEngine.selectBestGgufCandidate(
            candidates = candidates,
            suggestedFileName = "qwen2.5-1.5b-instruct-q4_k_m.gguf"
        )
        assertThat(chosen).isEqualTo("qwen2.5-1.5b-instruct-q4_k_m.gguf")
    }

    @Test
    fun selectBestGgufCandidate_prefersQuantizedOverFullPrecision() {
        val candidates = listOf(
            "qwen2.5-3b-instruct-fp16.gguf",
            "qwen2.5-3b-instruct-q4_k_m.gguf"
        )
        val chosen = LocalLlmEngine.selectBestGgufCandidate(
            candidates = candidates,
            suggestedFileName = "qwen2.5-3b-instruct.gguf"
        )
        assertThat(chosen).isEqualTo("qwen2.5-3b-instruct-q4_k_m.gguf")
    }

    @Test
    fun selectBestGgufCandidate_fallsBackToSuggestedWhenEmpty() {
        val chosen = LocalLlmEngine.selectBestGgufCandidate(
            candidates = emptyList(),
            suggestedFileName = "smollm2-360m-instruct-q8_0.gguf"
        )
        assertThat(chosen).isEqualTo("smollm2-360m-instruct-q8_0.gguf")
    }
}
