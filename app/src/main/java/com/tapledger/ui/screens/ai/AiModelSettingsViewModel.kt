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
import com.tapledger.core.ai.ModelDownloadState
import com.tapledger.core.preferences.AiBackendPreference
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
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.onCompletion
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

    private var importJob: Job? = null
    private var inferenceJob: Job? = null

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

        viewModelScope.launch {
            localLlmEngine.downloadState.collect { dlState ->
                when (dlState) {
                    is ModelDownloadState.Idle -> Unit
                    is ModelDownloadState.Downloading -> {
                        _uiState.update {
                            it.copy(
                                isDownloading = true,
                                downloadProgressPercent = dlState.percent,
                                downloadedMb = dlState.downloadedMb,
                                totalMb = dlState.totalMb,
                                statusMessage = dlState.statusMessage
                            )
                        }
                    }
                    is ModelDownloadState.Completed -> {
                        aiPreferences.setSelectedTier(dlState.tier)
                        aiPreferences.setCustomModelPath(dlState.file.absolutePath)
                        aiPreferences.setModelDownloaded(true)
                        val sizeMb = dlState.file.length() / (1024L * 1024L)
                        _uiState.update {
                            it.copy(
                                isDownloading = false,
                                downloadProgressPercent = 100,
                                downloadedMb = sizeMb,
                                totalMb = sizeMb,
                                localModelFileName = dlState.file.name,
                                localModelSizeMb = sizeMb,
                                statusMessage = "${dlState.tier.title} ready (${dlState.file.name}, ${sizeMb} MB)"
                            )
                        }
                        localLlmEngine.resetDownloadState()
                    }
                    is ModelDownloadState.Cancelled -> {
                        _uiState.update {
                            it.copy(
                                isDownloading = false,
                                downloadProgressPercent = 0,
                                statusMessage = "Download paused/cancelled. Partial file kept so retry resumes."
                            )
                        }
                        localLlmEngine.resetDownloadState()
                    }
                    is ModelDownloadState.Failed -> {
                        _uiState.update {
                            it.copy(
                                isDownloading = false,
                                downloadProgressPercent = 0,
                                statusMessage = "Download failed: ${dlState.message}. Tap Download to resume."
                            )
                        }
                        localLlmEngine.resetDownloadState()
                    }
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

    fun setBackendPreference(preference: AiBackendPreference) {
        aiPreferences.setBackendPreference(preference)
        viewModelScope.launch {
            localLlmEngine.releaseEngine()
        }
    }

    fun startDownload(tier: AiModelTier) {
        if (_uiState.value.isDownloading) return
        localLlmEngine.startDownload(context, tier)
    }

    fun runInferenceTest(prompt: String) {
        val modelPath = _uiState.value.config.customModelPath
        if (modelPath.isNullOrBlank() || !File(modelPath).exists()) {
            _uiState.update {
                it.copy(inferenceOutput = "No local .litertlm model file found. Download or import one first.")
            }
            return
        }
        if (_uiState.value.isRunningInference) return

        inferenceJob?.cancel()
        inferenceJob = viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isRunningInference = true,
                    inferenceOutput = "Loading model into RAM (first run may take 10–30s)..."
                )
            }
            localLlmEngine.generateResponseStream(context, modelPath, prompt)
                .catch { throwable ->
                    if (throwable is CancellationException) throw throwable
                    _uiState.update {
                        it.copy(
                            isRunningInference = false,
                            inferenceOutput = "Inference error: ${throwable.message ?: throwable::class.simpleName ?: "Unsupported model file or insufficient RAM"}"
                        )
                    }
                }
                .onCompletion { cause ->
                    if (cause == null || cause is CancellationException) {
                        _uiState.update { it.copy(isRunningInference = false) }
                    }
                }
                .collect { partialOrFinal ->
                    _uiState.update { it.copy(inferenceOutput = partialOrFinal) }
                }
        }
    }

    fun cancelInference() {
        inferenceJob?.cancel()
        inferenceJob = null
        _uiState.update {
            it.copy(
                isRunningInference = false,
                inferenceOutput = it.inferenceOutput ?: "Inference cancelled."
            )
        }
    }

    fun importLocalModel(uri: Uri, tier: AiModelTier) {
        if (_uiState.value.isDownloading) return

        importJob?.cancel()
        importJob = viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isDownloading = true,
                    downloadProgressPercent = 25,
                    statusMessage = "Importing local model file into private storage..."
                )
            }
            try {
                val importedFile = withContext(Dispatchers.IO) {
                    val fileName = resolveFileName(uri) ?: "${tier.name.lowercase()}_model.litertlm"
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
        importJob?.cancel()
        localLlmEngine.cancelDownload(context, deletePartial = false)
        _uiState.update {
            it.copy(
                isDownloading = false,
                downloadProgressPercent = 0,
                statusMessage = "Operation cancelled"
            )
        }
    }

    fun deleteModel() {
        importJob?.cancel()
        inferenceJob?.cancel()
        localLlmEngine.cancelDownload(context, deletePartial = true)
        viewModelScope.launch {
            localLlmEngine.releaseEngine()
        }
        val path = _uiState.value.config.customModelPath
        if (path != null) {
            runCatching { File(path).delete() }
        }
        aiPreferences.setCustomModelPath(null)
        aiPreferences.setModelDownloaded(false)
        _uiState.update {
            it.copy(
                isDownloading = false,
                isRunningInference = false,
                downloadProgressPercent = 0,
                localModelFileName = null,
                localModelSizeMb = 0L,
                inferenceOutput = null,
                statusMessage = "Model removed from local storage"
            )
        }
    }
}
