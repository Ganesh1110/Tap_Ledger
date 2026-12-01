package com.tapledger.core.ai

import com.google.common.truth.Truth.assertThat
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
}
