package com.tapledger.parser

import com.google.common.truth.Truth.assertThat
import org.junit.Test

class StatementParserTest {

    @Test
    fun parseExactHdfcTableFormat_success() {
        val exactCsv = """
            Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance
            15/10/24,"UPI-SWIGGY-swiggy@icici-423189218291",423189218291,15/10/24,625.50,,45200.00
            16/10/24,"SALARY CREDIT FROM TECH CORP",000000000000,16/10/24,,95000.00,140200.00
            17/10/24,"POS 123456 STARBUCKS BANGALORE IN",000012345678,17/10/24,350.00,,139850.00
        """.trimIndent()

        val result = StatementParser.parse(exactCsv)

        assertThat(result.bankDetected).isEqualTo("HDFC Bank")
        assertThat(result.transactions).hasSize(3)

        val tx1 = result.transactions[0]
        assertThat(tx1.isDebit).isTrue()
        assertThat(tx1.amountPaise).isEqualTo(62550L) // ₹625.50
        assertThat(tx1.cleanMerchant).contains("SWIGGY")
        assertThat(tx1.referenceNumber).isEqualTo("423189218291")

        val tx2 = result.transactions[1]
        assertThat(tx2.isDebit).isFalse()
        assertThat(tx2.amountPaise).isEqualTo(9500000L) // ₹95,000.00
        assertThat(tx2.cleanMerchant).contains("SALARY")
        assertThat(tx2.referenceNumber).isNull() // all-zero ref stripped to null

        val tx3 = result.transactions[2]
        assertThat(tx3.isDebit).isTrue()
        assertThat(tx3.amountPaise).isEqualTo(35000L) // ₹350.00
        assertThat(tx3.cleanMerchant).isEqualTo("STARBUCKS")
        assertThat(tx3.referenceNumber).isEqualTo("000012345678")
    }

    @Test
    fun parseHdfcFormat_success() {
        val hdfcCsv = """
            HDFC BANK LIMITED
            Account Branch: KORAMANGALA
            Date,Narration,Chq/Ref No,Value Dt,Withdrawal Amt,Deposit Amt,Closing Balance
            01/10/2024,"UPI/423189218291/SWIGGY/ICICI/Payment",423189218291,01/10/2024,450.00,,45200.00
            02/10/2024,"NEFT CR-CITI0000003-GOOGLE INDIA PVT LTD",CITIN2418291,02/10/2024,,150000.00,195200.00
            03/10/2024,"POS 40129381 STARBUCKS BANGALORE IN",POS40129381,03/10/2024,320.50,,194879.50
        """.trimIndent()

        val result = StatementParser.parse(hdfcCsv)

        assertThat(result.bankDetected).isEqualTo("HDFC Bank")
        assertThat(result.transactions).hasSize(3)

        val tx1 = result.transactions[0]
        assertThat(tx1.isDebit).isTrue()
        assertThat(tx1.amountPaise).isEqualTo(45000L) // ₹450.00 strictly in paise
        assertThat(tx1.cleanMerchant).contains("SWIGGY")
        assertThat(tx1.referenceNumber).isEqualTo("423189218291")

        val tx2 = result.transactions[1]
        assertThat(tx2.isDebit).isFalse()
        assertThat(tx2.amountPaise).isEqualTo(15000000L) // ₹1,50,000.00 in paise
        assertThat(tx2.cleanMerchant).contains("GOOGLE")

        val tx3 = result.transactions[2]
        assertThat(tx3.isDebit).isTrue()
        assertThat(tx3.amountPaise).isEqualTo(32050L) // ₹320.50 in paise
        assertThat(tx3.cleanMerchant).contains("STARBUCKS")
    }

    @Test
    fun parseSbiFormat_success() {
        val sbiCsv = """
            State Bank of India - Account Statement
            Txn Date,Value Date,Description,Ref No./Cheque No.,Debit,Credit,Balance
            15-Aug-2024,15-Aug-2024,"UPI/DR/123456789012/Zomato/SBI/Lunch",123456789012,280.00,,12000.00
            16-Aug-2024,16-Aug-2024,"TRANSFER FROM RAMESH SHARMA",TRANSFER01,,5000.00,17000.00
        """.trimIndent()

        val result = StatementParser.parse(sbiCsv)

        assertThat(result.bankDetected).isEqualTo("State Bank of India")
        assertThat(result.transactions).hasSize(2)

        assertThat(result.transactions[0].amountPaise).isEqualTo(28000L)
        assertThat(result.transactions[0].isDebit).isTrue()
        assertThat(result.transactions[0].cleanMerchant).contains("Zomato")

        assertThat(result.transactions[1].amountPaise).isEqualTo(500000L)
        assertThat(result.transactions[1].isDebit).isFalse()
    }

    @Test
    fun parseSingleAmountWithCrDr_success() {
        val iciciCsv = """
            ICICI BANK STATEMENT
            Transaction Date,Description,Cheque No,Transaction Amount,Cr/Dr,Balance
            2024-09-01,"ACH D- NETFLIX ENTERTAINMENT",,649.00,DR,54000.00
            2024-09-05,"INTEREST CREDITED",,125.75,CR,54125.75
        """.trimIndent()

        val result = StatementParser.parse(iciciCsv)

        assertThat(result.bankDetected).isEqualTo("ICICI Bank")
        assertThat(result.transactions).hasSize(2)

        assertThat(result.transactions[0].amountPaise).isEqualTo(64900L)
        assertThat(result.transactions[0].isDebit).isTrue()
        assertThat(result.transactions[0].cleanMerchant).contains("NETFLIX")

        assertThat(result.transactions[1].amountPaise).isEqualTo(12575L)
        assertThat(result.transactions[1].isDebit).isFalse()
    }

    @Test
    fun parseTsvFormat_success() {
        val tsv = "Txn Date\tDescription\tDebit\tCredit\n" +
                "10/11/2024\tUBER RIDES INDIA\t349.00\t\n" +
                "11/11/2024\tSALARY CREDIT\t\t85000.00"

        val result = StatementParser.parse(tsv)

        assertThat(result.transactions).hasSize(2)
        assertThat(result.transactions[0].amountPaise).isEqualTo(34900L)
        assertThat(result.transactions[0].isDebit).isTrue()
        assertThat(result.transactions[0].cleanMerchant).contains("UBER")

        assertThat(result.transactions[1].amountPaise).isEqualTo(8500000L)
        assertThat(result.transactions[1].isDebit).isFalse()
    }

    @Test
    fun extractCleanMerchant_variousPatterns() {
        assertThat(StatementParser.extractCleanMerchant("UPI/DR/423189218291/SWIGGY/ICICI/Payment"))
            .isEqualTo("SWIGGY")

        assertThat(StatementParser.extractCleanMerchant("POS 40129381 STARBUCKS BANGALORE IN"))
            .isEqualTo("STARBUCKS")

        assertThat(StatementParser.extractCleanMerchant("ACH D- NETFLIX ENTERTAINMENT"))
            .isEqualTo("NETFLIX ENTERTAINMENT")

        assertThat(StatementParser.extractCleanMerchant("AMAZON SELLER SERVICES PRIVATE LIMITED"))
            .contains("AMAZON SELLER")
    }

    @Test
    fun emptyOrInvalidStatement_returnsEmptyResult() {
        val result = StatementParser.parse("")
        assertThat(result.transactions).isEmpty()

        val invalid = StatementParser.parse("Hello world\nThis is not a CSV")
        assertThat(invalid.transactions).isEmpty()
    }

    @Test
    fun parsePdfText_hdfcMultiLineWithBalanceDelta_success() {
        val pdfText = """
            HDFC BANK LIMITED
            Statement of account From : 01/10/2024 To : 31/10/2024
            Opening Balance : 50,000.00
            Date Narration Chq./Ref.No. Value Dt Withdrawal Amt. Deposit Amt. Closing Balance
            15/10/24 UPI-SWIGGY-swiggy@icici 0000423189218291 15/10/24 625.50 49,374.50
            PAYMENT FROM PHONE
            16/10/24 NEFT CR-CITI0000003-ACME TECH 000000000000 16/10/24 95,000.00 1,44,374.50
            17/10/24 POS 123456 STARBUCKS BANGALORE IN 000012345678 17/10/24 350.00 1,44,024.50
            Page 1 of 1
        """.trimIndent()

        val result = StatementParser.parsePdfText(pdfText)

        assertThat(result.bankDetected).isEqualTo("HDFC Bank (PDF)")
        assertThat(result.transactions).hasSize(3)

        val tx1 = result.transactions[0]
        assertThat(tx1.isDebit).isTrue()
        assertThat(tx1.amountPaise).isEqualTo(62550L)
        assertThat(tx1.cleanMerchant).contains("SWIGGY")

        val tx2 = result.transactions[1]
        assertThat(tx2.isDebit).isFalse()
        assertThat(tx2.amountPaise).isEqualTo(9500000L)
        assertThat(tx2.referenceNumber).isNull()

        val tx3 = result.transactions[2]
        assertThat(tx3.isDebit).isTrue()
        assertThat(tx3.amountPaise).isEqualTo(35000L)
        assertThat(tx3.cleanMerchant).contains("STARBUCKS")
    }

    @Test
    fun parsePdfText_explicitCrDrMarkers_success() {
        val pdfText = """
            ICICI BANK STATEMENT
            01-09-2024 ACH D- NETFLIX ENTERTAINMENT 649.00 DR 54,000.00
            05-09-2024 INTEREST CREDITED 125.75 CR 54,125.75
        """.trimIndent()

        val result = StatementParser.parsePdfText(pdfText)

        assertThat(result.bankDetected).isEqualTo("ICICI Bank (PDF)")
        assertThat(result.transactions).hasSize(2)

        assertThat(result.transactions[0].isDebit).isTrue()
        assertThat(result.transactions[0].amountPaise).isEqualTo(64900L)
        assertThat(result.transactions[1].isDebit).isFalse()
        assertThat(result.transactions[1].amountPaise).isEqualTo(12575L)
    }
}
