package com.tapledger.core.security

import androidx.compose.runtime.compositionLocalOf
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

val LocalPrivacyMode = compositionLocalOf { false }

object PrivacyModeManager {
    private val _isPrivacyMode = MutableStateFlow(false)
    val isPrivacyMode: StateFlow<Boolean> = _isPrivacyMode.asStateFlow()

    fun toggle() {
        _isPrivacyMode.value = !_isPrivacyMode.value
    }

    fun set(enabled: Boolean) {
        _isPrivacyMode.value = enabled
    }
}
