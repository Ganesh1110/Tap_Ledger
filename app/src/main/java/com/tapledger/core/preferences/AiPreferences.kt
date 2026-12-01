package com.tapledger.core.preferences

import android.content.Context
import android.content.SharedPreferences
import com.tapledger.core.ai.AiModelTier
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import javax.inject.Inject
import javax.inject.Singleton

enum class AiBackendPreference(val label: String) {
    AUTO("CPU (Stable Default)"),
    GPU("GPU (Experimental)"),
    CPU("CPU")
}

data class AiPreferencesConfig(
    val isAiEnabled: Boolean = true,
    val selectedTier: AiModelTier = AiModelTier.BALANCED,
    val isModelDownloaded: Boolean = false,
    val isAutoCleanMerchantEnabled: Boolean = true,
    val isNaturalLanguageParsingEnabled: Boolean = true,
    val customModelPath: String? = null,
    val backendPreference: AiBackendPreference = AiBackendPreference.AUTO
)

@Singleton
class AiPreferences(
    private val context: Context? = null,
    private val customPrefs: SharedPreferences? = null
) {
    @Inject
    constructor(@ApplicationContext context: Context) : this(context = context, customPrefs = null)

    constructor(prefs: SharedPreferences) : this(context = null, customPrefs = prefs)

    companion object {
        const val PREFS_NAME = "tapledger_ai_prefs"
        private const val KEY_AI_ENABLED = "ai_enabled"
        private const val KEY_SELECTED_TIER = "selected_tier"
        private const val KEY_MODEL_DOWNLOADED = "model_downloaded"
        private const val KEY_AUTO_CLEAN_MERCHANT = "auto_clean_merchant"
        private const val KEY_NL_PARSING = "nl_parsing"
        private const val KEY_CUSTOM_MODEL_PATH = "custom_model_path"
        private const val KEY_BACKEND_PREFERENCE = "backend_preference"
    }

    private val prefs: SharedPreferences by lazy {
        customPrefs ?: context?.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            ?: throw IllegalStateException("SharedPreferences not available")
    }

    private val _configFlow = MutableStateFlow(loadConfig())
    val configFlow: StateFlow<AiPreferencesConfig> = _configFlow.asStateFlow()

    private fun loadConfig(): AiPreferencesConfig {
        val tierStr = prefs.getString(KEY_SELECTED_TIER, AiModelTier.BALANCED.name) ?: AiModelTier.BALANCED.name
        val tier = try {
            AiModelTier.valueOf(tierStr)
        } catch (e: Exception) {
            AiModelTier.BALANCED
        }
        val backendStr = prefs.getString(KEY_BACKEND_PREFERENCE, AiBackendPreference.AUTO.name)
            ?: AiBackendPreference.AUTO.name
        val backendPref = try {
            AiBackendPreference.valueOf(backendStr)
        } catch (_: Exception) {
            AiBackendPreference.AUTO
        }
        return AiPreferencesConfig(
            isAiEnabled = prefs.getBoolean(KEY_AI_ENABLED, true),
            selectedTier = tier,
            isModelDownloaded = prefs.getBoolean(KEY_MODEL_DOWNLOADED, false),
            isAutoCleanMerchantEnabled = prefs.getBoolean(KEY_AUTO_CLEAN_MERCHANT, true),
            isNaturalLanguageParsingEnabled = prefs.getBoolean(KEY_NL_PARSING, true),
            customModelPath = prefs.getString(KEY_CUSTOM_MODEL_PATH, null),
            backendPreference = backendPref
        )
    }

    fun setAiEnabled(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_AI_ENABLED, enabled).apply()
        _configFlow.value = _configFlow.value.copy(isAiEnabled = enabled)
    }

    fun setSelectedTier(tier: AiModelTier) {
        prefs.edit().putString(KEY_SELECTED_TIER, tier.name).apply()
        _configFlow.value = _configFlow.value.copy(selectedTier = tier)
    }

    fun setModelDownloaded(downloaded: Boolean) {
        prefs.edit().putBoolean(KEY_MODEL_DOWNLOADED, downloaded).apply()
        _configFlow.value = _configFlow.value.copy(isModelDownloaded = downloaded)
    }

    fun setAutoCleanMerchant(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_AUTO_CLEAN_MERCHANT, enabled).apply()
        _configFlow.value = _configFlow.value.copy(isAutoCleanMerchantEnabled = enabled)
    }

    fun setNaturalLanguageParsing(enabled: Boolean) {
        prefs.edit().putBoolean(KEY_NL_PARSING, enabled).apply()
        _configFlow.value = _configFlow.value.copy(isNaturalLanguageParsingEnabled = enabled)
    }

    fun setCustomModelPath(path: String?) {
        prefs.edit().putString(KEY_CUSTOM_MODEL_PATH, path).apply()
        _configFlow.value = _configFlow.value.copy(customModelPath = path)
    }

    fun setBackendPreference(preference: AiBackendPreference) {
        prefs.edit().putString(KEY_BACKEND_PREFERENCE, preference.name).apply()
        _configFlow.value = _configFlow.value.copy(backendPreference = preference)
    }
}
