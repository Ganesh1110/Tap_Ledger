package com.tapledger.widget

import com.google.common.truth.Truth.assertThat
import org.junit.Test
import java.io.File

class TapLedgerWidgetProviderTest {

    @Test
    fun testWidgetProviderClassExists() {
        val provider = TapLedgerWidgetProvider()
        assertThat(provider).isNotNull()
    }

    @Test
    fun testWidgetInfoXmlExistsAndHasValidAttributes() {
        val widgetInfoFile = File("src/main/res/xml/tapledger_widget_info.xml")
        assertThat(widgetInfoFile.exists()).isTrue()
        val content = widgetInfoFile.readText()

        assertThat(content).contains("android:initialLayout=\"@layout/widget_tapledger\"")
        assertThat(content).contains("android:widgetCategory=\"home_screen\"")
        assertThat(content).contains("android:updatePeriodMillis=\"1800000\"")
    }

    @Test
    fun testWidgetLayoutContainsCoreInteractiveElements() {
        val layoutFile = File("src/main/res/layout/widget_tapledger.xml")
        assertThat(layoutFile.exists()).isTrue()
        val content = layoutFile.readText()

        // 1. Root container
        assertThat(content).contains("android:id=\"@+id/widget_root\"")
        // 2. Quick Add Action Button
        assertThat(content).contains("android:id=\"@+id/btn_widget_quick_add\"")
        // 3. Balance Value TextView
        assertThat(content).contains("android:id=\"@+id/tv_widget_balance_value\"")
        // 4. Budget Progress Bar (Ring/Progress section)
        assertThat(content).contains("android:id=\"@+id/pb_widget_budget\"")
        assertThat(content).contains("android:id=\"@+id/tv_widget_spent_text\"")
        assertThat(content).contains("android:id=\"@+id/tv_widget_budget_status\"")
    }

    @Test
    fun testShortcutsXmlConfiguredForQuickAddAndTransactions() {
        val shortcutsFile = File("src/main/res/xml/shortcuts.xml")
        assertThat(shortcutsFile.exists()).isTrue()
        val content = shortcutsFile.readText()

        // 1. Quick Add Shortcut
        assertThat(content).contains("android:shortcutId=\"shortcut_add_transaction\"")
        assertThat(content).contains("android:value=\"manual_entry\"")

        // 2. Transactions Shortcut
        assertThat(content).contains("android:shortcutId=\"shortcut_view_transactions\"")
        assertThat(content).contains("android:value=\"transactions\"")
    }
}
