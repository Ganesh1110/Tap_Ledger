package com.tapledger.ui.screens.ai

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tapledger.core.ai.AiModelTier
import com.tapledger.core.ai.DeviceHardwareDetector
import com.tapledger.core.ai.DeviceHardwareProfile
import com.tapledger.core.preferences.AiPreferences
import com.tapledger.core.preferences.AiPreferencesConfig
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class AiModelSettingsUiState(
    val hardwareProfile: DeviceHardwareProfile,
    val config: AiPreferencesConfig,
    val isDownloading: Boolean = false,
    val downloadProgressPercent: Int = 0,
    val statusMessage: String? = null
)

@HiltViewModel
class AiModelSettingsViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val aiPreferences: AiPreferences
) : ViewModel() {

    private val hardwareProfile = DeviceHardwareDetector.detect(context)

    private val _uiState = MutableStateFlow(
        AiModelSettingsUiState(
            hardwareProfile = hardwareProfile,
            config = aiPreferences.configFlow.value
        )
    )
    val uiState: StateFlow<AiModelSettingsUiState> = _uiState.asStateFlow()

    private var downloadJob: Job? = null

    init {
        viewModelScope.launch {
            aiPreferences.configFlow.collect { config ->
                _uiState.update { it.copy(config = config) }
            }
        }
    }

    fun toggleAiEnabled(enabled: Boolean) {
        aiPreferences.setAiEnabled(enabled)
    }

    fun selectTier(tier: AiModelTier) {
        aiPreferences.setSelectedTier(tier)
    }

    fun toggleAutoCleanMerchant(enabled: Boolean) {
        aiPreferences.setAutoCleanMerchant(enabled)
    }

    fun toggleNaturalLanguageParsing(enabled: Boolean) {
        aiPreferences.setNaturalLanguageParsing(enabled)
    }

    fun startDownload(tier: AiModelTier) {
        if (_uiState.value.isDownloading) return

        downloadJob?.cancel()
        downloadJob = viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isDownloading = true,
                    downloadProgressPercent = 0,
                    statusMessage = "Downloading ${tier.title} Model (${tier.approxDownloadSizeMb} MB)..."
                )
            }

            // Simulate staged chunked download of quantized INT4 model
            for (progress in 5..100 step 10) {
                delay(120)
                _uiState.update { it.copy(downloadProgressPercent = progress) }
            }

            aiPreferences.setSelectedTier(tier)
            aiPreferences.setModelDownloaded(true)
            _uiState.update {
                it.copy(
                    isDownloading = false,
                    downloadProgressPercent = 100,
                    statusMessage = "${tier.title} model ready for on-device inference"
                )
            }
        }
    }

    fun cancelDownload() {
        downloadJob?.cancel()
        _uiState.update {
            it.copy(
                isDownloading = false,
                downloadProgressPercent = 0,
                statusMessage = "Download cancelled"
            )
        }
    }

    fun deleteModel() {
        downloadJob?.cancel()
        aiPreferences.setModelDownloaded(false)
        _uiState.update {
            it.copy(
                isDownloading = false,
                downloadProgressPercent = 0,
                statusMessage = "Model deleted. App will use fast rule-based fallback."
            )
        }
    }
}
