package com.tapledger.ui.screens.ai

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tapledger.core.ai.LocalLlmEngine
import com.tapledger.core.ai.assistant.FinancialAssistantOrchestrator
import com.tapledger.core.ai.assistant.FinancialEvidence
import com.tapledger.core.preferences.AiBackendPreference
import com.tapledger.core.preferences.AiPreferences
import dagger.hilt.android.lifecycle.HiltViewModel
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.onCompletion
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.io.File
import java.util.UUID
import javax.inject.Inject

data class AiChatMessage(
    val id: String = UUID.randomUUID().toString(),
    val isUser: Boolean,
    val text: String,
    val evidence: FinancialEvidence? = null,
    val isError: Boolean = false
)

data class AiAssistantUiState(
    val tierTitle: String = "",
    val modelFileName: String? = null,
    val modelSizeMb: Long = 0L,
    val modelPath: String? = null,
    val isModelReady: Boolean = false,
    val backendPreference: AiBackendPreference = AiBackendPreference.AUTO,
    val backendLabel: String? = null,
    val messages: List<AiChatMessage> = emptyList(),
    val isGenerating: Boolean = false
)

@HiltViewModel
class AiAssistantViewModel @Inject constructor(
    @ApplicationContext private val context: Context,
    private val aiPreferences: AiPreferences,
    private val localLlmEngine: LocalLlmEngine,
    private val orchestrator: FinancialAssistantOrchestrator
) : ViewModel() {

    private val _uiState = MutableStateFlow(AiAssistantUiState())
    val uiState: StateFlow<AiAssistantUiState> = _uiState.asStateFlow()

    private var inferenceJob: Job? = null

    init {
        viewModelScope.launch {
            aiPreferences.configFlow.collect { config ->
                val file = config.customModelPath?.let { File(it) }?.takeIf { it.exists() && it.length() > 1_000_000L }
                _uiState.update {
                    it.copy(
                        tierTitle = config.selectedTier.title,
                        modelFileName = file?.name,
                        modelSizeMb = if (file != null) file.length() / (1024L * 1024L) else 0L,
                        modelPath = file?.absolutePath,
                        isModelReady = file != null,
                        backendPreference = config.backendPreference
                    )
                }
                if (file != null) {
                    launch {
                        localLlmEngine.preloadEngine(context, file.absolutePath, config.backendPreference)
                    }
                }
            }
        }
        viewModelScope.launch {
            localLlmEngine.activeBackend.collect { backend ->
                _uiState.update { it.copy(backendLabel = backend) }
            }
        }
    }

    fun sendPrompt(rawPrompt: String) {
        val prompt = rawPrompt.trim()
        if (prompt.isEmpty() || _uiState.value.isGenerating) return

        val modelPath = _uiState.value.modelPath ?: return
        val backendPref = _uiState.value.backendPreference
        val userMsg = AiChatMessage(isUser = true, text = prompt)
        val assistantMsgId = UUID.randomUUID().toString()
        val placeholderMsg = AiChatMessage(
            id = assistantMsgId,
            isUser = false,
            text = "Checking local ledger & thinking..."
        )

        _uiState.update {
            it.copy(
                messages = it.messages + userMsg + placeholderMsg,
                isGenerating = true
            )
        }

        inferenceJob?.cancel()
        inferenceJob = viewModelScope.launch {
            orchestrator.answer(context, modelPath, prompt, backendPref)
                .catch { throwable ->
                    if (throwable is CancellationException) throw throwable
                    val errorText = throwable.message
                        ?: throwable::class.simpleName
                        ?: "Unsupported model file or insufficient RAM"
                    updateAssistantMessage(
                        id = assistantMsgId,
                        text = "Inference error: $errorText",
                        evidence = null,
                        isError = true
                    )
                }
                .onCompletion { cause ->
                    if (cause == null || cause is CancellationException) {
                        _uiState.update { it.copy(isGenerating = false) }
                    }
                }
                .collect { update ->
                    updateAssistantMessage(
                        id = assistantMsgId,
                        text = update.explanation,
                        evidence = update.evidence,
                        isError = false
                    )
                }
        }
    }

    fun cancelGeneration() {
        localLlmEngine.cancelActiveInference()
        inferenceJob?.cancel()
        inferenceJob = null
        _uiState.update { it.copy(isGenerating = false) }
    }

    fun clearChat() {
        cancelGeneration()
        _uiState.update { it.copy(messages = emptyList()) }
    }

    private fun updateAssistantMessage(
        id: String,
        text: String,
        evidence: FinancialEvidence?,
        isError: Boolean
    ) {
        _uiState.update { state ->
            state.copy(
                messages = state.messages.map { msg ->
                    if (msg.id == id) {
                        msg.copy(
                            text = text,
                            evidence = evidence ?: msg.evidence,
                            isError = isError
                        )
                    } else msg
                },
                isGenerating = if (isError) false else state.isGenerating
            )
        }
    }
}
