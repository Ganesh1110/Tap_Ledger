package com.tapledger.core.ai

import com.google.common.truth.Truth.assertThat
import org.junit.Test

class LocalLlmEngineTest {

    @Test
    fun selectBestLitertlmCandidate_prefersExactSuggestedFile() {
        val candidates = listOf(
            "Qwen2.5-1.5B-Instruct_fp16.litertlm",
            "Qwen2.5-1.5B-Instruct_multi-prefill-seq_q8_ekv4096.litertlm"
        )
        val chosen = LocalLlmEngine.selectBestLitertlmCandidate(
            candidates = candidates,
            suggestedFileName = "Qwen2.5-1.5B-Instruct_multi-prefill-seq_q8_ekv4096.litertlm"
        )
        assertThat(chosen).isEqualTo("Qwen2.5-1.5B-Instruct_multi-prefill-seq_q8_ekv4096.litertlm")
    }

    @Test
    fun selectBestLitertlmCandidate_prefersQuantizedOverFullPrecision() {
        val candidates = listOf(
            "gemma-4-E2B-it-f16.litertlm",
            "gemma-4-E2B-it-int4.litertlm"
        )
        val chosen = LocalLlmEngine.selectBestLitertlmCandidate(
            candidates = candidates,
            suggestedFileName = "gemma-4-E2B-it.litertlm"
        )
        assertThat(chosen).isEqualTo("gemma-4-E2B-it-int4.litertlm")
    }

    @Test
    fun selectBestLitertlmCandidate_fallsBackToSuggestedWhenEmpty() {
        val chosen = LocalLlmEngine.selectBestLitertlmCandidate(
            candidates = emptyList(),
            suggestedFileName = "SmolLM2-360M-Instruct.litertlm"
        )
        assertThat(chosen).isEqualTo("SmolLM2-360M-Instruct.litertlm")
    }
}
