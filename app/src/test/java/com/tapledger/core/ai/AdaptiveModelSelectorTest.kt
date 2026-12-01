package com.tapledger.core.ai

import com.google.common.truth.Truth.assertThat
import com.tapledger.core.ai.engine.AiRuntimeType
import com.tapledger.core.ai.engine.LiteRtModelEngine
import com.tapledger.core.ai.engine.LlamaCppModelEngine
import com.tapledger.core.ai.engine.RoutingLocalAIEngine
import org.junit.Test

class AdaptiveModelSelectorTest {

    @Test
    fun assess_constrainedDeviceMarkedUnsupported() {
        val (tier, supported) = AdaptiveModelSelector.assess(
            totalRamGb = 2,
            availableStorageGb = 10,
            cpuCores = 4
        )
        assertThat(supported).isFalse()
        assertThat(tier).isEqualTo(AiModelTier.NANO)
    }

    @Test
    fun assess_lowStorageFallsBackToNano() {
        val (tier, supported) = AdaptiveModelSelector.assess(
            totalRamGb = 8,
            availableStorageGb = 2,
            cpuCores = 8
        )
        assertThat(supported).isTrue()
        assertThat(tier).isEqualTo(AiModelTier.NANO)
    }

    @Test
    fun assess_capableDeviceRecommendsBalanced() {
        val (tier, supported) = AdaptiveModelSelector.assess(
            totalRamGb = 8,
            availableStorageGb = 20,
            cpuCores = 8
        )
        assertThat(supported).isTrue()
        assertThat(tier).isEqualTo(AiModelTier.BALANCED)
    }

    @Test
    fun router_resolvesLitertlmVsGgufRuntime() {
        val router = RoutingLocalAIEngine(
            liteRtModelEngine = LiteRtModelEngine(LocalLlmEngine()),
            llamaCppModelEngine = LlamaCppModelEngine()
        )
        assertThat(router.resolveRuntime("/models/qwen.litertlm")).isEqualTo(AiRuntimeType.LITERT_LM)
        assertThat(router.resolveRuntime("/models/qwen-q4.gguf")).isEqualTo(AiRuntimeType.LLAMA_CPP)
    }
}
