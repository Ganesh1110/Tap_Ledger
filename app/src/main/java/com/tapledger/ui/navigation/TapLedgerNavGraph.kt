package com.tapledger.ui.navigation

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.navigation.NavHostController
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.tapledger.core.security.MpinManager
import com.tapledger.ui.screens.accounts.AccountsScreen
import com.tapledger.ui.screens.ai.AiAssistantScreen
import com.tapledger.ui.screens.ai.AiModelSettingsScreen
import com.tapledger.ui.screens.backup.BackupRestoreScreen
import com.tapledger.ui.screens.categories.CategoryManagementScreen
import com.tapledger.ui.screens.dashboard.DashboardScreen
import com.tapledger.ui.screens.insights.InsightsScreen
import com.tapledger.ui.screens.manual.ManualEntryScreen
import com.tapledger.ui.screens.mpin.AppLockSettingsScreen
import com.tapledger.ui.screens.mpin.MpinSetupScreen
import com.tapledger.ui.screens.pending.PendingInboxScreen
import com.tapledger.ui.screens.setup.SetupScreen
import com.tapledger.ui.screens.transactions.TransactionsScreen
import com.tapledger.ui.theme.MotionSpec

sealed class Screen(val route: String) {
    object Dashboard : Screen("dashboard")
    object Transactions : Screen("transactions")
    object ManualEntry : Screen("manual_entry") {
        fun createRoute(dateMillis: Long? = null): String {
            return if (dateMillis != null && dateMillis > 0L) "manual_entry?dateMillis=$dateMillis" else route
        }
    }
    object PendingInbox : Screen("pending_inbox")
    object Accounts : Screen("accounts")
    object BackupRestore : Screen("backup_restore")
    object Setup : Screen("setup")
    object CategoryManagement : Screen("categories")
    object Insights : Screen("insights")
    object MonthClose : Screen("month_close")
    object Onboarding : Screen("onboarding")
    object MpinSetup : Screen("mpin_setup")
    object AppLockSettings : Screen("app_lock_settings")
    object AiSettings : Screen("ai_settings")
    object AiAssistant : Screen("ai_assistant")
    object MerchantRules : Screen("merchant_rules")
    object StatementImport : Screen("statement_import")
}


@Composable
fun TapLedgerNavGraph(
    mpinManager: MpinManager,
    navController: NavHostController = rememberNavController(),
    startDestination: String = Screen.Dashboard.route,
    initialDashboardScrollIndex: Int = 0,
    modifier: Modifier = Modifier
) {
    NavHost(
        navController = navController,
        startDestination = startDestination,
        modifier = modifier,
        enterTransition = {
            fadeIn(animationSpec = tween(MotionSpec.EnterDurationMillis, easing = FastOutSlowInEasing)) +
                    scaleIn(initialScale = 0.97f, animationSpec = tween(MotionSpec.EnterDurationMillis, easing = FastOutSlowInEasing))
        },
        exitTransition = {
            fadeOut(animationSpec = tween(MotionSpec.ExitDurationMillis, easing = FastOutSlowInEasing))
        },
        popEnterTransition = {
            fadeIn(animationSpec = tween(MotionSpec.EnterDurationMillis, easing = FastOutSlowInEasing)) +
                    scaleIn(initialScale = 0.97f, animationSpec = tween(MotionSpec.EnterDurationMillis, easing = FastOutSlowInEasing))
        },
        popExitTransition = {
            fadeOut(animationSpec = tween(MotionSpec.ExitDurationMillis, easing = FastOutSlowInEasing))
        }
    ) {
        composable(Screen.Dashboard.route) {
            DashboardScreen(
                initialScrollIndex = initialDashboardScrollIndex,
                onNavigateToManualEntry = { navController.navigate(Screen.ManualEntry.route) },
                onNavigateToTransactions = { navController.navigate(Screen.Transactions.route) },
                onNavigateToPending = { navController.navigate(Screen.PendingInbox.route) },
                onNavigateToAccounts = { navController.navigate(Screen.Accounts.route) },
                onNavigateToBackup = { navController.navigate(Screen.BackupRestore.route) },
                onNavigateToSetup = { navController.navigate(Screen.Setup.route) },
                onNavigateToCategories = { navController.navigate(Screen.CategoryManagement.route) },
                onNavigateToInsights = { navController.navigate(Screen.Insights.route) },
                onNavigateToMonthClose = { navController.navigate(Screen.MonthClose.route) },
                onNavigateToAppLockSettings = { navController.navigate(Screen.AppLockSettings.route) },
                onNavigateToAiSettings = { navController.navigate(Screen.AiSettings.route) },
                onNavigateToMerchantRules = { navController.navigate(Screen.MerchantRules.route) },
                onNavigateToStatementImport = { navController.navigate(Screen.StatementImport.route) }
            )
        }

        composable(Screen.Transactions.route) {
            TransactionsScreen(
                onNavigateToManualEntry = { dateMillis ->
                    navController.navigate(Screen.ManualEntry.createRoute(dateMillis))
                }
            )
        }
        composable(
            route = Screen.ManualEntry.route,
            arguments = listOf(
                navArgument("dateMillis") {
                    type = NavType.StringType
                    nullable = true
                    defaultValue = null
                }
            )
        ) {
            ManualEntryScreen(
                onNavigateBack = { navController.popBackStack() }
            )
        }
        composable(Screen.PendingInbox.route) {
            PendingInboxScreen(
                onNavigateBack = { navController.popBackStack() },
                onNavigateToSetup = { navController.navigate(Screen.Setup.route) },
                onNavigateToMerchantRules = { navController.navigate(Screen.MerchantRules.route) }
            )
        }
        composable(Screen.MerchantRules.route) {
            com.tapledger.ui.screens.rules.MerchantRulesScreen(
                onNavigateBack = { navController.popBackStack() }
            )
        }
        composable(Screen.Accounts.route) {
            AccountsScreen(
                onNavigateBack = { navController.popBackStack() },
                onNavigateToStatementImport = { navController.navigate(Screen.StatementImport.route) }
            )
        }
        composable(Screen.BackupRestore.route) {
            BackupRestoreScreen(
                onNavigateBack = { navController.popBackStack() },
                onNavigateToMpinSetup = { navController.navigate(Screen.MpinSetup.route) }
            )
        }
        composable(Screen.Setup.route) {
            SetupScreen(
                onNavigateBack = { navController.popBackStack() }
            )
        }
        composable(Screen.CategoryManagement.route) {
            CategoryManagementScreen()
        }
        composable(Screen.Insights.route) {
            InsightsScreen(
                onNavigateBack = { navController.popBackStack() }
            )
        }
        composable(Screen.MonthClose.route) {
            com.tapledger.ui.screens.monthclose.MonthCloseScreen(
                onNavigateBack = { navController.popBackStack() }
            )
        }
        composable(Screen.Onboarding.route) {
            com.tapledger.ui.screens.onboarding.OnboardingScreen(
                onOnboardingComplete = {
                    if (!mpinManager.isMpinSet.value) {
                        navController.navigate(Screen.MpinSetup.route) {
                            popUpTo(Screen.Onboarding.route) { inclusive = true }
                        }
                    } else {
                        navController.navigate(Screen.Dashboard.route) {
                            popUpTo(Screen.Onboarding.route) { inclusive = true }
                        }
                    }
                },
                onNavigateToRestoreBackup = {
                    navController.navigate(Screen.BackupRestore.route)
                }
            )
        }
        composable(Screen.MpinSetup.route) {
            MpinSetupScreen(
                mpinManager = mpinManager,
                onSetupSuccess = {
                    if (navController.previousBackStackEntry == null) {
                        navController.navigate(Screen.Dashboard.route) {
                            popUpTo(0) { inclusive = true }
                        }
                    } else {
                        navController.popBackStack()
                    }
                },
                canSkip = false
            )
        }
        composable(Screen.AppLockSettings.route) {
            AppLockSettingsScreen(
                mpinManager = mpinManager,
                onNavigateBack = { navController.popBackStack() },
                onNavigateToSetup = { navController.navigate(Screen.MpinSetup.route) }
            )
        }
        composable(Screen.AiSettings.route) {
            AiModelSettingsScreen(
                onNavigateBack = { navController.popBackStack() },
                onOpenAiAssistant = {
                    navController.navigate(Screen.AiAssistant.route) {
                        popUpTo(Screen.Dashboard.route)
                    }
                }
            )
        }
        composable(Screen.AiAssistant.route) {
            AiAssistantScreen(
                onNavigateToAiSettings = { navController.navigate(Screen.AiSettings.route) }
            )
        }
        composable(Screen.StatementImport.route) {
            com.tapledger.ui.screens.statement.StatementImportScreen(
                onNavigateBack = { navController.popBackStack() },
                onNavigateToTransactions = {
                    navController.navigate(Screen.Transactions.route) {
                        popUpTo(Screen.Dashboard.route)
                    }
                }
            )
        }
    }
}

