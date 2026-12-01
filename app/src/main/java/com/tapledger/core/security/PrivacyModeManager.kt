package com.tapledger.core.security

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.compositionLocalOf
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

val LocalPrivacyMode = compositionLocalOf { false }

object PrivacyModeManager {
    private const val PREFS_NAME = "tapledger_privacy_prefs"
    private const val KEY_PRIVACY_MODE = "is_privacy_mode"

    @Volatile
    private var prefs: SharedPreferences? = null

    private val _isPrivacyMode = MutableStateFlow(false)
    val isPrivacyMode: StateFlow<Boolean> = _isPrivacyMode.asStateFlow()

    fun init(context: Context, customPrefs: SharedPreferences? = null) {
        val targetPrefs = customPrefs
            ?: context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs = targetPrefs
        _isPrivacyMode.value = targetPrefs.getBoolean(KEY_PRIVACY_MODE, false)
    }

    fun isEnabled(context: Context): Boolean {
        if (prefs == null) {
            init(context)
        }
        return _isPrivacyMode.value
    }

    fun toggle(context: Context? = null) {
        if (context != null && prefs == null) {
            init(context)
        }
        set(!_isPrivacyMode.value)
    }

    fun set(enabled: Boolean, context: Context? = null) {
        if (context != null && prefs == null) {
            init(context)
        }
        _isPrivacyMode.value = enabled
        prefs?.edit()?.putBoolean(KEY_PRIVACY_MODE, enabled)?.apply()
    }
}
