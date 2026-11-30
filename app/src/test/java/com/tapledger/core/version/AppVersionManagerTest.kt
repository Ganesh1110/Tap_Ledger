package com.tapledger.core.version

import com.google.common.truth.Truth.assertThat
import com.tapledger.core.security.FakeSharedPreferences
import org.junit.Before
import org.junit.Test

class AppVersionManagerTest {

    private lateinit var prefs: FakeSharedPreferences

    @Before
    fun setUp() {
        prefs = FakeSharedPreferences()
    }

    @Test
    fun `first install detects launch type and registers install version`() {
        val manager = AppVersionManagerImpl(
            context = null,
            customPrefs = prefs,
            injectedVersionCode = 1L,
            injectedVersionName = "1.0.0",
            injectedDatabaseVersion = 2
        )

        assertThat(manager.lastSeenVersionCode).isEqualTo(-1L)
        assertThat(manager.getLaunchType()).isEqualTo(LaunchType.FirstInstall)
        assertThat(prefs.contains(AppVersionManagerImpl.PREF_FIRST_INSTALL_VERSION_CODE)).isTrue()
        assertThat(prefs.getLong(AppVersionManagerImpl.PREF_FIRST_INSTALL_VERSION_CODE, 0L)).isEqualTo(1L)
    }

    @Test
    fun `updateLastSeenVersion updates lastSeenVersionCode and sets normal launch type`() {
        val manager = AppVersionManagerImpl(
            context = null,
            customPrefs = prefs,
            injectedVersionCode = 1L,
            injectedVersionName = "1.0.0",
            injectedDatabaseVersion = 2
        )

        assertThat(manager.getLaunchType()).isEqualTo(LaunchType.FirstInstall)

        manager.updateLastSeenVersion()

        assertThat(manager.lastSeenVersionCode).isEqualTo(1L)
        assertThat(manager.getLaunchType()).isEqualTo(LaunchType.Normal)
    }

    @Test
    fun `upgrade detection identifies version increase`() {
        // User had previously seen version 1
        prefs.storage[AppVersionManagerImpl.PREF_LAST_SEEN_VERSION_CODE] = 1L
        prefs.storage[AppVersionManagerImpl.PREF_FIRST_INSTALL_VERSION_CODE] = 1L

        // App updated to version 2
        val manager = AppVersionManagerImpl(
            context = null,
            customPrefs = prefs,
            injectedVersionCode = 2L,
            injectedVersionName = "1.1.0",
            injectedDatabaseVersion = 2
        )

        assertThat(manager.getLaunchType()).isEqualTo(LaunchType.Upgrade(fromVersionCode = 1L, toVersionCode = 2L))

        manager.updateLastSeenVersion()

        assertThat(manager.lastSeenVersionCode).isEqualTo(2L)
        assertThat(manager.getLaunchType()).isEqualTo(LaunchType.Normal)
    }

    @Test
    fun `downgrade detection works safely`() {
        prefs.storage[AppVersionManagerImpl.PREF_LAST_SEEN_VERSION_CODE] = 3L

        val manager = AppVersionManagerImpl(
            context = null,
            customPrefs = prefs,
            injectedVersionCode = 2L,
            injectedVersionName = "1.1.0",
            injectedDatabaseVersion = 2
        )

        assertThat(manager.getLaunchType()).isEqualTo(LaunchType.Downgrade(fromVersionCode = 3L, toVersionCode = 2L))
    }

    @Test
    fun `version formatting and details contain complete metadata`() {
        val manager = AppVersionManagerImpl(
            context = null,
            customPrefs = prefs,
            injectedVersionCode = 1L,
            injectedVersionName = "1.0.0",
            injectedDatabaseVersion = 2
        )

        assertThat(manager.getFormattedVersionString()).isEqualTo("v1.0.0 (Build 1)")

        val details = manager.getVersionDetails()
        assertThat(details.versionName).isEqualTo("1.0.0")
        assertThat(details.versionCode).isEqualTo(1L)
        assertThat(details.databaseSchemaVersion).isEqualTo(2)
        assertThat(details.launchType).isEqualTo(LaunchType.FirstInstall)
    }
}
