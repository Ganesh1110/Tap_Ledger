package com.tapledger.domain.feature

import com.tapledger.core.database.entity.RecurringCommitmentEntity
import com.tapledger.core.database.entity.TransactionEntity
import com.tapledger.core.model.RecurringCommitmentType
import com.tapledger.core.model.TransactionDirection
import com.tapledger.core.model.TransactionKind
import com.tapledger.core.model.TransactionSource
import com.tapledger.core.model.TransactionStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SmartFintechFeaturesTest {

    private fun createTx(
        id: Long = 1L,
        amountPaise: Long = 100_00L,
        direction: TransactionDirection = TransactionDirection.OUT,
        kind: TransactionKind = TransactionKind.EXPENSE,
        status: TransactionStatus = TransactionStatus.CONFIRMED,
        merchantRaw: String? = "Chai Stall",
        notes: String? = null
    ): TransactionEntity {
        return TransactionEntity(
            id = id,
            accountId = 1L,
            kind = kind,
            direction = direction,
            amountPaise = amountPaise,
            merchantRaw = merchantRaw,
            merchantNormalized = merchantRaw,
            status = status,
            source = TransactionSource.SMS,
            occurredAt = 1000L,
            notes = notes,
            createdAt = 1000L,
            updatedAt = 1000L
        )
    }

    @Test
    fun testMicroLeakDetector_detectsUnder150Expenses() {
        val txs = listOf(
            createTx(id = 1, amountPaise = 20_00L, merchantRaw = "Chai"),
            createTx(id = 2, amountPaise = 30_00L, merchantRaw = "Chai"),
            createTx(id = 3, amountPaise = 150_00L, merchantRaw = "Metro"),
            createTx(id = 4, amountPaise = 151_00L, merchantRaw = "Grocery"), // Over ₹150 threshold
            createTx(id = 5, amountPaise = 50_00L, direction = TransactionDirection.IN, kind = TransactionKind.INCOME) // Income ignored
        )

        val summary = SmartFintechFeatures.calculateMicroLeaks(txs)
        assertEquals(3, summary.count)
        assertEquals(200_00L, summary.totalSpentPaise)
        assertEquals(2, summary.topMerchants.size)
        assertEquals("Chai", summary.topMerchants[0].first)
        assertEquals(2, summary.topMerchants[0].second)
    }

    @Test
    fun testImpulseRating_taggingAndSummary() {
        val txImpulse = createTx(id = 1, amountPaise = 1200_00L, notes = "Late night snack #impulse")
        val txWorthIt = createTx(id = 2, amountPaise = 3500_00L, notes = "Running shoes #worthit")
        val txUnrated = createTx(id = 3, amountPaise = 500_00L, notes = "Groceries")

        assertTrue(SmartFintechFeatures.isImpulse(txImpulse))
        assertFalse(SmartFintechFeatures.isWorthIt(txImpulse))

        assertTrue(SmartFintechFeatures.isWorthIt(txWorthIt))
        assertFalse(SmartFintechFeatures.isImpulse(txWorthIt))

        val summary = SmartFintechFeatures.calculateImpulseSummary(listOf(txImpulse, txWorthIt, txUnrated))
        assertEquals(1, summary.impulseCount)
        assertEquals(1200_00L, summary.impulseTotalPaise)
        assertEquals(1, summary.worthItCount)
        assertEquals(3500_00L, summary.worthItTotalPaise)

        // Test rating update
        val updatedNotes = SmartFintechFeatures.updateImpulseRating("Snack #impulse", "#worthit")
        assertTrue(updatedNotes.contains("#worthit"))
        assertFalse(updatedNotes.contains("#impulse"))
    }

    @Test
    fun testBillSplitTracker_parsingAndStatusToggle() {
        val tx = createTx(
            id = 42L,
            amountPaise = 2000_00L,
            merchantRaw = "Barbeque Nation",
            notes = "Dinner #split[Rahul: ₹1000] (Pending)"
        )

        val debt = SmartFintechFeatures.parseSplitDebt(tx)
        assertNotNull(debt)
        assertEquals("Rahul", debt!!.person)
        assertEquals(1000_00L, debt.amountPaise)
        assertFalse(debt.isSettled)

        val toggledTx = SmartFintechFeatures.toggleSplitDebtStatus(tx)
        val toggledDebt = SmartFintechFeatures.parseSplitDebt(toggledTx)
        assertNotNull(toggledDebt)
        assertTrue(toggledDebt!!.isSettled)

        val summary = SmartFintechFeatures.calculateBillSplitSummary(listOf(tx))
        assertEquals(1, summary.pendingCount)
        assertEquals(1000_00L, summary.pendingTotalPaise)
    }

    @Test
    fun testStealthPriceHikeDetector_flagsWhenChargedMore() {
        val commitments = listOf(
            RecurringCommitmentEntity(
                id = 10,
                type = RecurringCommitmentType.SUBSCRIPTION,
                name = "Netflix",
                amountPaise = 649_00L,
                dueDay = 15,
                createdAt = 1000L
            )
        )

        // Netflix charged 799 instead of 649 (150 hike = ~23% increase)
        val txs = listOf(
            createTx(
                id = 99,
                amountPaise = 799_00L,
                merchantRaw = "Netflix India"
            )
        )

        val (upcoming, hikes) = SmartFintechFeatures.calculateSubscriptionsAndHikes(
            commitments = commitments,
            periodTransactions = txs,
            todayDayOfMonth = 10
        )

        assertEquals(1, upcoming.size)
        assertTrue(upcoming[0].isPaidThisMonth)

        assertEquals(1, hikes.size)
        val hike = hikes[0]
        assertEquals("Netflix", hike.commitmentName)
        assertEquals(649_00L, hike.previousPaise)
        assertEquals(799_00L, hike.currentPaise)
        assertEquals(150_00L, hike.differencePaise)
        assertEquals(23, hike.percentageHike)
    }
}
