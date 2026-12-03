package com.tapledger.parser

import com.google.common.truth.Truth.assertThat
import com.tapledger.core.model.TransactionDirection
import com.tapledger.core.model.TransactionKind
import org.junit.Test

class FinancialNotificationParserTest {

    @Test
    fun parse_hdfcBankDebit_extractsAllFields() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "HDFC Bank",
            text = "Sent Rs. 850.00 from HDFC Bank A/C **1234 to SWIGGY on 08-10-26 via UPI Ref 428192837482. Avl Bal: Rs 49,150.00",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(85000L)
            assertThat(it.accountLast4).isEqualTo("1234")
            assertThat(it.merchantRaw).isEqualTo("SWIGGY")
            assertThat(it.upiReference).isEqualTo("428192837482")
            assertThat(it.kind).isEqualTo(TransactionKind.EXPENSE)
            assertThat(it.reportedAvailableBalancePaise).isEqualTo(4915000L)
        }
    }

    @Test
    fun parse_hdfcCreditAlertWithMaskedVpa_extractsIncomeAndVpa() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "HDFC Bank",
            text = "Credit Alert!\nRs.20.00 credited to HDFC Bank A/c XX6362 on 03-12-26 from VPA *20-2@okicici (UPI 670347036366)",
            postTime = 1796295700000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(2000L)
            assertThat(it.accountLast4).isEqualTo("6362")
            assertThat(it.upiReference).isEqualTo("670347036366")
            assertThat(it.merchantRaw).isEqualTo("*20-2@okicici")
            assertThat(it.kind).isEqualTo(TransactionKind.INCOME)
            assertThat(it.direction).isEqualTo(TransactionDirection.IN)
        }
    }

    @Test
    fun parse_creditedWithTapToViewAndPaymentWord_ignoresViewAndMarksIncome() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "HDFC Bank",
            text = "Payment of Rs.20.00 credited to A/c XX6362. Tap to View",
            postTime = 1796295700000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.kind).isEqualTo(TransactionKind.INCOME)
            assertThat(it.direction).isEqualTo(TransactionDirection.IN)
            assertThat(it.merchantRaw).isNotEqualTo("View")
        }
    }

    @Test
    fun parse_sbiDebit_extractsAmountAndLast4() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "SBI",
            text = "Dear UPI user A/C 5678 debited by 1,200.00 on 08Oct26 tran id 429182374928",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(120000L)
            assertThat(it.accountLast4).isEqualTo("5678")
            assertThat(it.upiReference).isEqualTo("429182374928")
            assertThat(it.kind).isEqualTo(TransactionKind.EXPENSE)
        }
    }

    @Test
    fun parse_hdfcCreditCardPurchase_extractsCardDetails() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "HDFC Bank Alert",
            text = "Alert: Rs. 2,000.00 spent on your HDFC Bank Card ending 9012 at AMAZON on 08-OCT-26",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(200000L)
            assertThat(it.accountLast4).isEqualTo("9012")
            assertThat(it.merchantRaw).isEqualTo("AMAZON")
            assertThat(it.kind).isEqualTo(TransactionKind.EXPENSE)
        }
    }

    @Test
    fun parse_creditCardSpend_isClassifiedAsExpenseNotIncome() {
        // Specifically verifies that "Credit Card" phrase does not get falsely parsed as credit/income
        val event = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "HDFC Bank Alert",
            text = "₹2,000 spent on your HDFC Credit Card ending in 9012 at AMAZON on 08-OCT-26",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)
        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(200000L)
            assertThat(it.accountLast4).isEqualTo("9012")
            assertThat(it.merchantRaw).isEqualTo("AMAZON")
            assertThat(it.kind).isEqualTo(TransactionKind.EXPENSE)
        }

        val axisEvent = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "Axis Bank",
            text = "Rs. 1,500.00 debited from Axis Bank Credit Card ending 4321 for Flipkart",
            postTime = 1728374000000L
        )
        val axisResult = FinancialNotificationParser.parse(axisEvent)
        assertThat(axisResult).isNotNull()
        assertThat(axisResult!!.kind).isEqualTo(TransactionKind.EXPENSE)
    }

    @Test
    fun parse_creditCardPaymentReceived_isClassifiedAsIncome() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "SBI Card",
            text = "Payment of Rs. 10,000.00 received for your SBI Credit Card ending 1234 on 08-OCT-26",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)
        assertThat(result).isNotNull()
        assertThat(result!!.kind).isEqualTo(TransactionKind.INCOME)
        assertThat(result.amountPaise).isEqualTo(1000000L)
    }

    @Test
    fun parse_gpayPayment_extractsAmountAndMerchant() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.nbu.paisa.user",
            title = "Google Pay",
            text = "Paid ₹850 to Swiggy",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(85000L)
            assertThat(it.merchantRaw).isEqualTo("Swiggy")
            assertThat(it.kind).isEqualTo(TransactionKind.EXPENSE)
        }
    }

    @Test
    fun parse_upiReversal_marksAsRefund() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "HDFC Bank",
            text = "Rs. 500.00 credited back to your A/C 1234. UPI transaction failed/reversed on 08-10-26",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(50000L)
            assertThat(it.kind).isEqualTo(TransactionKind.REFUND)
            assertThat(it.isReversalOrRefund).isTrue()
        }
    }

    @Test
    fun parse_filtersOtpAndPromotionalAlerts() {
        val otpEvent = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "HDFC Bank",
            text = "123456 is your secret OTP for transaction of Rs. 500.00. Do not share.",
            postTime = 1728374000000L
        )
        assertThat(FinancialNotificationParser.parse(otpEvent)).isNull()

        val promoEvent = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "Offers",
            text = "Special discount! Get cashback up to Rs. 200 on your next grocery order.",
            postTime = 1728374000000L
        )
        assertThat(FinancialNotificationParser.parse(promoEvent)).isNull()

        val billDueEvent = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "Credit Card",
            text = "Your HDFC Credit Card bill is due of Rs. 15,400. Minimum amount due is Rs. 1,000.",
            postTime = 1728374000000L
        )
        assertThat(FinancialNotificationParser.parse(billDueEvent)).isNull()
    }

    @Test
    fun parse_phonePePayment_extractsAmountAndMerchant() {
        val event = NotificationEvent(
            packageName = "com.phonepe.app",
            title = "PhonePe",
            text = "Payment of ₹350 to Starbucks was successful.",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(35000L)
            assertThat(it.merchantRaw).isEqualTo("Starbucks")
            assertThat(it.kind).isEqualTo(TransactionKind.EXPENSE)
        }
    }

    @Test
    fun parse_gpayBulletMaskedAccount_extractsLast4AndAmount() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.nbu.paisa.user",
            title = "Google Pay",
            text = "Paid ₹120 to Chai Point using State Bank of India •••• 5678",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(12000L)
            assertThat(it.accountLast4).isEqualTo("5678")
            assertThat(it.merchantRaw).isEqualTo("Chai Point")
            assertThat(it.kind).isEqualTo(TransactionKind.EXPENSE)
        }
    }

    @Test
    fun parse_debitWithPromoTagline_extractsTransactionSuccessfully() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "HDFC Bank Alert",
            text = "Alert: Rs. 400.00 spent on your HDFC Bank Card ending 9012 at DOMINOS on 23-OCT-26. Use coupon PIZZA for discount on next order.",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(40000L)
            assertThat(it.accountLast4).isEqualTo("9012")
            assertThat(it.merchantRaw).isEqualTo("DOMINOS")
            assertThat(it.kind).isEqualTo(TransactionKind.EXPENSE)
        }
    }

    @Test
    fun parse_billPaymentWithDueDateMention_extractsTransactionSuccessfully() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "Airtel",
            text = "Your Airtel bill payment of Rs. 999.00 was successful. Debited from A/C 1234 on 23-Oct-26. Due date was 24-Oct.",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(99900L)
            assertThat(it.accountLast4).isEqualTo("1234")
            assertThat(it.kind).isEqualTo(TransactionKind.EXPENSE)
        }
    }

    @Test
    fun parse_loanEmiDebit_recognizesLoanEmi() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "HDFC Bank",
            text = "Dear Customer, Rs. 14,500.00 debited from A/C 4321 on 05-Nov-26 towards Loan EMI for Home Loan. Avl Bal: Rs 85,200.00",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(1450000L)
            assertThat(it.accountLast4).isEqualTo("4321")
            assertThat(it.isLoanEmi).isTrue()
        }
    }

    @Test
    fun parse_nachLoanDebit_recognizesLoanEmi() {
        val event = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "Axis Bank",
            text = "A/C 1234 debited for Rs 8,250.00 via NACH debit loan EMI on 03-Oct-26.",
            postTime = 1728374000000L
        )

        val result = FinancialNotificationParser.parse(event)

        assertThat(result).isNotNull()
        result?.let {
            assertThat(it.amountPaise).isEqualTo(825000L)
            assertThat(it.accountLast4).isEqualTo("1234")
            assertThat(it.isLoanEmi).isTrue()
        }
    }

    @Test
    fun parse_promotionalAndProductDealNotifications_areIgnored() {
        // "200 rupee for this product" / deal / promotion
        val productDealEvent1 = NotificationEvent(
            packageName = "com.amazon.mShop.android.shopping",
            title = "Deal Alert",
            text = "Special deal: 200 rupee for this product! Buy now before stock ends.",
            postTime = 1728374000000L
        )
        assertThat(FinancialNotificationParser.parse(productDealEvent1)).isNull()
        assertThat(FinancialNotificationParser.isPotentialFinancialAlert(productDealEvent1.text)).isFalse()

        val productDealEvent2 = NotificationEvent(
            packageName = "com.application.zomato",
            title = "Craving something?",
            text = "₹200 for this product. Order now to get free delivery!",
            postTime = 1728374000000L
        )
        assertThat(FinancialNotificationParser.parse(productDealEvent2)).isNull()

        val cartEvent = NotificationEvent(
            packageName = "com.flipkart.android",
            title = "Cart Reminder",
            text = "Items waiting in your cart: Rs. 200 for this product. Complete your payment now.",
            postTime = 1728374000000L
        )
        assertThat(FinancialNotificationParser.parse(cartEvent)).isNull()

        val discountEvent = NotificationEvent(
            packageName = "com.google.android.apps.messaging",
            title = "Brand Offer",
            text = "Flat 200 off on this product! Use code SAVE200 on your next purchase.",
            postTime = 1728374000000L
        )
        assertThat(FinancialNotificationParser.parse(discountEvent)).isNull()

        val paymentPendingEvent = NotificationEvent(
            packageName = "in.swiggy.android",
            title = "Swiggy",
            text = "Payment is pending for your order of Rs. 200. Complete payment now.",
            postTime = 1728374000000L
        )
        assertThat(FinancialNotificationParser.parse(paymentPendingEvent)).isNull()
    }

    @Test
    fun parse_chatAndMediaAttachmentNotifications_areIgnored() {
        // WhatsApp media alerts: "sent 2 photos", "2 photos", "received 3 messages"
        val whatsappPhotosEvent1 = NotificationEvent(
            packageName = "com.whatsapp",
            title = "John",
            text = "sent 2 photos",
            postTime = 1728374000000L
        )
        assertThat(FinancialNotificationParser.parse(whatsappPhotosEvent1)).isNull()
        assertThat(FinancialNotificationParser.isPotentialFinancialAlert(whatsappPhotosEvent1.text)).isFalse()

        val whatsappPhotosEvent2 = NotificationEvent(
            packageName = "com.whatsapp",
            title = "Family Group",
            text = "2 photos",
            messages = listOf("John: sent a photo", "John: sent a photo"),
            postTime = 1728374000000L
        )
        assertThat(FinancialNotificationParser.parse(whatsappPhotosEvent2)).isNull()

        val telegramMessagesEvent = NotificationEvent(
            packageName = "org.telegram.messenger",
            title = "Channel",
            text = "received 3 new messages and 4 files",
            postTime = 1728374000000L
        )
        assertThat(FinancialNotificationParser.parse(telegramMessagesEvent)).isNull()

        val instagramEvent = NotificationEvent(
            packageName = "com.instagram.android",
            title = "Direct",
            text = "sent 5 videos",
            postTime = 1728374000000L
        )
        assertThat(FinancialNotificationParser.parse(instagramEvent)).isNull()
    }
}
