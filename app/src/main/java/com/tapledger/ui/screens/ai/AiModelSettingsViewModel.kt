package com.tapledger.ui.screens.ai

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tapledger.core.ai.AiModelTier
import com.tapledger.core.ai.DeviceHardwareDetector
import com.tapledger.core.ai.DeviceHardwareProfile
import com.tapledger.core.ai.LocalLlmEngine
import com.tapledger.core.preferences.AiPreferences
import com.tapledger.core.preferences.AiPreferencesConfig
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import javax.inject.Inject

data class AiModelSettingsUiState(
    val hardwareProfile: DeviceHardwareProfile,
    val config: AiPreferencesConfig,
    val isDownloading: Boolean = false,
    val downloadProgressPercent: Int = 0,
    val downloadedMb: Long = 0L,
    val totalMb: Long = 0L,
    val statusMessage: String? = null,
    val localModelFileName: String? = null,
    val localModelSizeMb: Long = 0L,
    val isRunningInference: Boolean = false,
    val inferenceOutput: String? = null
)

@HiltViewModel
class AiModelSettingsViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val aiPreferences: AiPreferences,
    private val localLlmEngine: LocalLlmEngine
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
                val customFile = config.customModelPath?.let { File(it) }?.takeIf { it.exists() }
                _uiState.update {
                    it.copy(
                        config = config,
                        localModelFileName = customFile?.name,
                        localModelSizeMb = if (customFile != null) customFile.length() / (1024L * 1024L) else 0L
                    )
                }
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
                    downloadedMb = 0L,
                    totalMb = tier.approxDownloadSizeMb.toLong(),
                    statusMessage = "Connecting to Hugging Face (${tier.modelName})..."
                )
            }
            try {
                val downloadedFile = localLlmEngine.downloadModel(context, tier) { progress ->
                    _uiState.update {
                        it.copy(
                            downloadProgressPercent = progress.percent,
                            downloadedMb = progress.downloadedMb,
                            totalMb = progress.totalMb,
                            statusMessage = "Downloading ${tier.title}: ${progress.downloadedMb} / ${progress.totalMb} MB"
                        )
                    }
                }

                aiPreferences.setSelectedTier(tier)
                aiPreferences.setCustomModelPath(downloadedFile.absolutePath)
                aiPreferences.setModelDownloaded(true)
                val sizeMb = downloadedFile.length() / (1024L * 1024L)
                _uiState.update {
                    it.copy(
                        isDownloading = false,
                        downloadProgressPercent = 100,
                        downloadedMb = sizeMb,
                        totalMb = sizeMb,
                        localModelFileName = downloadedFile.name,
                        localModelSizeMb = sizeMb,
                        statusMessage = "${tier.title} ready (${downloadedFile.name}, ${sizeMb} MB)"
                    )
                }
            } catch (_: CancellationException) {
                _uiState.update {
                    it.copy(
                        isDownloading = false,
                        downloadProgressPercent = 0,
                        statusMessage = "Download cancelled"
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isDownloading = false,
                        downloadProgressPercent = 0,
                        statusMessage = "Download failed: ${e.message ?: "Check internet connection"}"
                    )
                }
            }
        }
    }

    fun runInferenceTest(prompt: String) {
        val modelPath = _uiState.value.config.customModelPath
        if (modelPath.isNullOrBlank() || !File(modelPath).exists()) {
            _uiState.update { it.copy(inferenceOutput = "No local .litertlm model file found. Download or import one first.") }
            return
        }
        if (_uiState.value.isRunningInference) return

        viewModelScope.launch {
            _uiState.update { it.copy(isRunningInference = true, inferenceOutput = "Initializing LiteRT-LM on device...") }
            try {
                localLlmEngine.generateResponseStream(modelPath, prompt).collect { response ->
                    _uiState.update { it.copy(isRunningInference = false, inferenceOutput = response) }
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isRunningInference = false,
                        inferenceOutput = "Inference error: ${e.message ?: "Unsupported model file or insufficient RAM"}"
                    )
                }
            }
        }
    }

    fun importLocalModel(uri: Uri, tier: AiModelTier) {
        if (_uiState.value.isDownloading) return

        downloadJob?.cancel()
        downloadJob = viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isDownloading = true,
                    downloadProgressPercent = 25,
                    statusMessage = "Importing local model file into private storage..."
                )
            }
            try {
                val importedFile = withContext(Dispatchers.IO) {
                    val fileName = resolveFileName(uri) ?: "${tier.name.lowercase()}_model.gguf"
                    val modelsDir = File(context.filesDir, "ai_models").apply { mkdirs() }
                    val targetFile = File(modelsDir, fileName)
                    context.contentResolver.openInputStream(uri)?.use { input ->
                        targetFile.outputStream().use { output ->
                            input.copyTo(output)
                        }
                    } ?: throw IllegalArgumentException("Unable to read selected file")
                    targetFile
                }

                aiPreferences.setSelectedTier(tier)
                aiPreferences.setCustomModelPath(importedFile.absolutePath)
                aiPreferences.setModelDownloaded(true)
                val sizeMb = importedFile.length() / (1024L * 1024L)
                _uiState.update {
                    it.copy(
                        isDownloading = false,
                        downloadProgressPercent = 100,
                        localModelFileName = importedFile.name,
                        localModelSizeMb = sizeMb,
                        statusMessage = "Loaded ${importedFile.name} (${sizeMb} MB)"
                    )
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isDownloading = false,
                        downloadProgressPercent = 0,
                        statusMessage = "Import failed: ${e.message ?: "Unknown error"}"
                    )
                }
            }
        }
    }

    private fun resolveFileName(uri: Uri): String? {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                if (idx >= 0) return cursor.getString(idx)
            }
        }
        return uri.lastPathSegment?.substringAfterLast('/')
    }

    fun cancelDownload() {
        downloadJob?.cancel()
        _uiState.update {
            it.copy(
                isDownloading = false,
                downloadProgressPercent = 0,
                statusMessage = "Operation cancelled"
            )
        }
    }

    fun deleteModel() {
        downloadJob?.cancel()
        val path = _uiState.value.config.customModelPath
        if (path != null) {
            runCatching { File(path).delete() }
        }
        aiPreferences.setCustomModelPath(null)
        aiPreferences.setModelDownloaded(false)
        _uiState.update {
            it.copy(
                isDownloading = false,
                downloadProgressPercent = 0,
                localModelFileName = null,
                localModelSizeMb = 0L,
                statusMessage = "Model removed from local storage"
            )
        }
    }
}
