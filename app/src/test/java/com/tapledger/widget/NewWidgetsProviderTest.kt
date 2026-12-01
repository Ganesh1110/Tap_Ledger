package com.tapledger.widget

import com.google.common.truth.Truth.assertThat
import org.junit.Test
import java.io.File

class NewWidgetsProviderTest {

    @Test
    fun testProviderClassesInstantiate() {
        assertThat(PendingInboxWidgetProvider()).isNotNull()
        assertThat(BucketRingsWidgetProvider()).isNotNull()
        assertThat(CreditCardDueWidgetProvider()).isNotNull()
        assertThat(SafeToSpendWidgetProvider()).isNotNull()
        assertThat(MonthProgressWidgetProvider()).isNotNull()
    }

    @Test
    fun testPendingInboxWidgetXmlAndLayout() {
        val info = File("src/main/res/xml/pending_inbox_widget_info.xml")
        assertThat(info.exists()).isTrue()
        val infoContent = info.readText()
        assertThat(infoContent).contains("android:initialLayout=\"@layout/widget_pending_inbox\"")
        assertThat(infoContent).contains("android:widgetCategory=\"home_screen\"")

        val layout = File("src/main/res/layout/widget_pending_inbox.xml")
        assertThat(layout.exists()).isTrue()
        val layoutContent = layout.readText()
        assertThat(layoutContent).contains("android:id=\"@+id/tv_pending_count\"")
        assertThat(layoutContent).contains("android:id=\"@+id/btn_pending_needs_1\"")
        assertThat(layoutContent).contains("android:id=\"@+id/btn_pending_wants_1\"")
        assertThat(layoutContent).contains("android:id=\"@+id/btn_pending_savings_1\"")
        assertThat(layoutContent).contains("android:id=\"@+id/row_pending_3\"")
    }

    @Test
    fun testBucketRingsWidgetXmlAndLayout() {
        val info = File("src/main/res/xml/bucket_rings_widget_info.xml")
        assertThat(info.exists()).isTrue()
        val infoContent = info.readText()
        assertThat(infoContent).contains("android:initialLayout=\"@layout/widget_bucket_rings\"")
        assertThat(infoContent).contains("android:widgetCategory=\"home_screen\"")

        val layout = File("src/main/res/layout/widget_bucket_rings.xml")
        assertThat(layout.exists()).isTrue()
        val layoutContent = layout.readText()
        assertThat(layoutContent).contains("android:id=\"@+id/iv_ring_needs\"")
        assertThat(layoutContent).contains("android:id=\"@+id/iv_ring_wants\"")
        assertThat(layoutContent).contains("android:id=\"@+id/iv_ring_savings\"")
        assertThat(layoutContent).contains("android:id=\"@+id/tv_ring_needs_remaining\"")
        assertThat(layoutContent).contains("android:id=\"@+id/tv_ring_wants_remaining\"")
        assertThat(layoutContent).contains("android:id=\"@+id/tv_ring_savings_remaining\"")
    }

    @Test
    fun testCreditCardDueWidgetXmlAndLayout() {
        val info = File("src/main/res/xml/credit_card_due_widget_info.xml")
        assertThat(info.exists()).isTrue()
        val infoContent = info.readText()
        assertThat(infoContent).contains("android:initialLayout=\"@layout/widget_credit_card_due\"")
        assertThat(infoContent).contains("android:widgetCategory=\"home_screen\"")

        val layout = File("src/main/res/layout/widget_credit_card_due.xml")
        assertThat(layout.exists()).isTrue()
        val layoutContent = layout.readText()
        assertThat(layoutContent).contains("android:id=\"@+id/tv_cc_outstanding_amount\"")
        assertThat(layoutContent).contains("android:id=\"@+id/tv_cc_due_date\"")
        assertThat(layoutContent).contains("android:id=\"@+id/tv_cc_days_left\"")
        assertThat(layoutContent).contains("android:id=\"@+id/btn_cc_pay_now\"")
    }

    @Test
    fun testManifestRegistersAllNewWidgets() {
        val manifest = File("src/main/AndroidManifest.xml")
        assertThat(manifest.exists()).isTrue()
        val content = manifest.readText()
        assertThat(content).contains("android:name=\".widget.PendingInboxWidgetProvider\"")
        assertThat(content).contains("android:name=\".widget.BucketRingsWidgetProvider\"")
        assertThat(content).contains("android:name=\".widget.CreditCardDueWidgetProvider\"")
        assertThat(content).contains("android:name=\".widget.SafeToSpendWidgetProvider\"")
        assertThat(content).contains("android:name=\".widget.MonthProgressWidgetProvider\"")
    }
}
