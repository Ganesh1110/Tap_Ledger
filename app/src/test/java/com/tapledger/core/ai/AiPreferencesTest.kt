package com.tapledger.core.ai

import com.google.common.truth.Truth.assertThat
import com.tapledger.core.preferences.AiPreferences
import com.tapledger.core.security.FakeSharedPreferences
import org.junit.Before
import org.junit.Test

class AiPreferencesTest {

    private lateinit var prefs: FakeSharedPreferences
    private lateinit var aiPreferences: AiPreferences

    @Before
    fun setup() {
        prefs = FakeSharedPreferences()
        aiPreferences = AiPreferences(prefs)
    }

    @Test
    fun testDefaultValues() {
        val config = aiPreferences.configFlow.value
        assertThat(config.isAiEnabled).isTrue()
        assertThat(config.selectedTier).isEqualTo(AiModelTier.BALANCED)
        assertThat(config.isModelDownloaded).isFalse()
        assertThat(config.isAutoCleanMerchantEnabled).isTrue()
        assertThat(config.isNaturalLanguageParsingEnabled).isTrue()
        assertThat(config.customModelPath).isNull()
    }

    @Test
    fun testSetTierAndDownloadStatus() {
        aiPreferences.setSelectedTier(AiModelTier.NANO)
        assertThat(aiPreferences.configFlow.value.selectedTier).isEqualTo(AiModelTier.NANO)

        aiPreferences.setModelDownloaded(true)
        assertThat(aiPreferences.configFlow.value.isModelDownloaded).isTrue()
    }

    @Test
    fun testToggleFeatureFlags() {
        aiPreferences.setAutoCleanMerchant(false)
        assertThat(aiPreferences.configFlow.value.isAutoCleanMerchantEnabled).isFalse()

        aiPreferences.setNaturalLanguageParsing(false)
        assertThat(aiPreferences.configFlow.value.isNaturalLanguageParsingEnabled).isFalse()

        aiPreferences.setAiEnabled(false)
        assertThat(aiPreferences.configFlow.value.isAiEnabled).isFalse()
    }

    @Test
    fun testCustomModelPath() {
        aiPreferences.setCustomModelPath("/sdcard/models/qwen05b.bin")
        assertThat(aiPreferences.configFlow.value.customModelPath).isEqualTo("/sdcard/models/qwen05b.bin")
    }
}
