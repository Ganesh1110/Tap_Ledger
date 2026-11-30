package com.tapledger.ui.navigation

import com.google.common.truth.Truth.assertThat
import org.junit.Test

class NavigationFlowTest {

    @Test
    fun testNavigationGraph() {
        // 1. Verify 3 Core Pillars in Ultra-Clean Bottom Navigation
        val bottomNavRoutes = BOTTOM_NAV_ITEMS.map { it.route }
        assertThat(bottomNavRoutes).containsExactly(
            Screen.Dashboard.route,
            Screen.Transactions.route,
            Screen.Accounts.route
        ).inOrder()

        val bottomNavTitles = BOTTOM_NAV_ITEMS.map { it.title }
        assertThat(bottomNavTitles).containsExactly(
            "Home",
            "Transactions",
            "Accounts"
        ).inOrder()

        // 2. Verify all active workflow destinations exist
        val screens = listOf(
            Screen.Dashboard,
            Screen.Transactions,
            Screen.ManualEntry,
            Screen.PendingInbox,
            Screen.Accounts,
            Screen.BackupRestore,
            Screen.Setup,
            Screen.CategoryManagement,
            Screen.Insights,
            Screen.Onboarding,
            Screen.MpinSetup,
            Screen.AppLockSettings,
            Screen.AiSettings
        )

        val routes = screens.map { it.route }
        assertThat(routes).contains("dashboard")
        assertThat(routes).contains("transactions")
        assertThat(routes).contains("manual_entry")
        assertThat(routes).contains("pending_inbox")
        assertThat(routes).contains("accounts")
        assertThat(routes).contains("backup_restore")
        assertThat(routes).contains("setup")
        assertThat(routes).contains("categories")
        assertThat(routes).contains("insights")
        assertThat(routes).contains("onboarding")
        assertThat(routes).contains("mpin_setup")
        assertThat(routes).contains("app_lock_settings")
        assertThat(routes).contains("ai_settings")

        // Unique routes invariant
        assertThat(routes.distinct().size).isEqualTo(screens.size)
    }
}
