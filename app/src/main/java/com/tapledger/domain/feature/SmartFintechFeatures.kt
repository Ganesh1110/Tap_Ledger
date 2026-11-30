package com.tapledger.domain.feature

import com.tapledger.core.database.entity.RecurringCommitmentEntity
import com.tapledger.core.database.entity.TransactionEntity
import com.tapledger.core.model.TransactionDirection
import com.tapledger.core.model.TransactionKind
import com.tapledger.core.model.TransactionStatus
import java.time.LocalDate

data class MicroLeakSummary(
    val totalSpentPaise: Long = 0L,
    val count: Int = 0,
    val topMerchants: List<Pair<String, Int>> = emptyList()
)

data class ImpulseSpendingSummary(
    val impulseTotalPaise: Long = 0L,
    val impulseCount: Int = 0,
    val worthItTotalPaise: Long = 0L,
    val worthItCount: Int = 0
)

data class SplitDebtItem(
    val transactionId: Long,
    val person: String,
    val amountPaise: Long,
    val description: String,
    val isSettled: Boolean
)

data class BillSplitSummary(
    val pendingTotalPaise: Long = 0L,
    val pendingCount: Int = 0,
    val debts: List<SplitDebtItem> = emptyList()
)

data class UpcomingSubscriptionItem(
    val id: Long,
    val name: String,
    val amountPaise: Long,
    val dueDay: Int,
    val daysUntilDue: Int,
    val isPaidThisMonth: Boolean
)

data class PriceHikeAlert(
    val commitmentName: String,
    val previousPaise: Long,
    val currentPaise: Long,
    val differencePaise: Long,
    val percentageHike: Int
)

object SmartFintechFeatures {

    private const val MICRO_LEAK_THRESHOLD_PAISE = 150_00L // ₹150

    /**
     * Micro-Leak Detector: detects repeating small expenses (<= ₹150) that silently drain cash.
     */
    fun calculateMicroLeaks(periodTransactions: List<TransactionEntity>): MicroLeakSummary {
        val microTxs = periodTransactions.filter { tx ->
            tx.direction == TransactionDirection.OUT &&
            tx.kind != TransactionKind.TRANSFER &&
            tx.status != TransactionStatus.VOIDED &&
            tx.status != TransactionStatus.IGNORED &&
            tx.amountPaise in 1L..MICRO_LEAK_THRESHOLD_PAISE
        }

        val totalSpent = microTxs.sumOf { it.amountPaise }
        val count = microTxs.size

        val topMerchants = microTxs
            .groupBy { tx ->
                val name = tx.merchantNormalized?.takeIf { it.isNotBlank() }
                    ?: tx.merchantRaw?.takeIf { it.isNotBlank() }
                    ?: "Small Expense"
                name.trim()
            }
            .mapValues { it.value.size }
            .toList()
            .sortedByDescending { it.second }
            .take(3)

        return MicroLeakSummary(
            totalSpentPaise = totalSpent,
            count = count,
            topMerchants = topMerchants
        )
    }

    /**
     * "Worth It vs Impulse" Rating helpers:
     * Transactions can be tagged with #worthit or #impulse in notes.
     */
    fun isImpulse(tx: TransactionEntity): Boolean =
        tx.notes?.contains("#impulse", ignoreCase = true) == true

    fun isWorthIt(tx: TransactionEntity): Boolean =
        tx.notes?.contains("#worthit", ignoreCase = true) == true

    fun updateImpulseRating(notes: String?, rating: String): String {
        val cleanNotes = (notes ?: "")
            .replace("#worthit", "", ignoreCase = true)
            .replace("#impulse", "", ignoreCase = true)
            .trim()

        return if (cleanNotes.isBlank()) {
            rating
        } else {
            "$cleanNotes $rating"
        }
    }

    fun calculateImpulseSummary(periodTransactions: List<TransactionEntity>): ImpulseSpendingSummary {
        var impulsePaise = 0L
        var impulseCount = 0
        var worthItPaise = 0L
        var worthItCount = 0

        for (tx in periodTransactions) {
            if (tx.direction == TransactionDirection.OUT &&
                tx.status != TransactionStatus.VOIDED &&
                tx.status != TransactionStatus.IGNORED) {
                if (isImpulse(tx)) {
                    impulsePaise += tx.amountPaise
                    impulseCount++
                } else if (isWorthIt(tx)) {
                    worthItPaise += tx.amountPaise
                    worthItCount++
                }
            }
        }

        return ImpulseSpendingSummary(
            impulseTotalPaise = impulsePaise,
            impulseCount = impulseCount,
            worthItTotalPaise = worthItPaise,
            worthItCount = worthItCount
        )
    }

    /**
     * Bill Split & Reimbursement Tracker:
     * Note format: #split[Person: ₹Amount] (Pending) or #split[Person: ₹Amount] (Settled)
     */
    private val splitRegex = Regex(
        "#split\\[([^:]+):\\s*₹?(\\d+(?:\\.\\d{1,2})?)\\]\\s*\\((Pending|Settled)\\)",
        RegexOption.IGNORE_CASE
    )

    fun parseSplitDebt(tx: TransactionEntity): SplitDebtItem? {
        val note = tx.notes ?: return null
        val match = splitRegex.find(note) ?: return null
        val person = match.groupValues[1].trim()
        val amountStr = match.groupValues[2].trim()
        val statusStr = match.groupValues[3].trim()

        val amountPaise = parsePaise(amountStr)
        val isSettled = statusStr.equals("Settled", ignoreCase = true)
        val description = tx.merchantNormalized?.takeIf { it.isNotBlank() }
            ?: tx.merchantRaw?.takeIf { it.isNotBlank() }
            ?: "Bill Split"

        return SplitDebtItem(
            transactionId = tx.id,
            person = person,
            amountPaise = amountPaise,
            description = description,
            isSettled = isSettled
        )
    }

    fun formatSplitDebtNote(person: String, amountRupees: String, isSettled: Boolean): String {
        val status = if (isSettled) "Settled" else "Pending"
        return "#split[$person: ₹$amountRupees] ($status)"
    }

    fun toggleSplitDebtStatus(tx: TransactionEntity): TransactionEntity {
        val note = tx.notes ?: return tx
        val updatedNote = if (note.contains("(Pending)", ignoreCase = true)) {
            note.replace("(Pending)", "(Settled)", ignoreCase = true)
        } else if (note.contains("(Settled)", ignoreCase = true)) {
            note.replace("(Settled)", "(Pending)", ignoreCase = true)
        } else {
            note
        }
        return tx.copy(notes = updatedNote, updatedAt = System.currentTimeMillis())
    }

    fun calculateBillSplitSummary(periodTransactions: List<TransactionEntity>): BillSplitSummary {
        val debts = periodTransactions.mapNotNull { parseSplitDebt(it) }
        val pendingDebts = debts.filter { !it.isSettled }
        val pendingTotal = pendingDebts.sumOf { it.amountPaise }

        return BillSplitSummary(
            pendingTotalPaise = pendingTotal,
            pendingCount = pendingDebts.size,
            debts = debts
        )
    }

    /**
     * Subscriptions & Upcoming Bills + Stealth Price-Hike Detector:
     */
    fun calculateSubscriptionsAndHikes(
        commitments: List<RecurringCommitmentEntity>,
        periodTransactions: List<TransactionEntity>,
        todayDayOfMonth: Int
    ): Pair<List<UpcomingSubscriptionItem>, List<PriceHikeAlert>> {
        val upcomingList = mutableListOf<UpcomingSubscriptionItem>()
        val priceHikes = mutableListOf<PriceHikeAlert>()

        val outTxs = periodTransactions.filter {
            it.direction == TransactionDirection.OUT &&
            it.status != TransactionStatus.VOIDED &&
            it.status != TransactionStatus.IGNORED
        }

        for (commitment in commitments) {
            val commitmentName = commitment.name.trim()
            // Find any transaction matching this commitment by name
            val matchingTx = outTxs.firstOrNull { tx ->
                val merchant = (tx.merchantNormalized ?: tx.merchantRaw ?: "").trim()
                val notes = (tx.notes ?: "").trim()
                merchant.contains(commitmentName, ignoreCase = true) ||
                commitmentName.contains(merchant, ignoreCase = true) ||
                notes.contains(commitmentName, ignoreCase = true)
            }

            val isPaid = matchingTx != null
            val daysUntil = commitment.dueDay - todayDayOfMonth

            upcomingList.add(
                UpcomingSubscriptionItem(
                    id = commitment.id,
                    name = commitmentName,
                    amountPaise = commitment.amountPaise,
                    dueDay = commitment.dueDay,
                    daysUntilDue = daysUntil,
                    isPaidThisMonth = isPaid
                )
            )

            // Stealth Price-Hike Detection:
            // If paid, but transaction amount > expected commitment amountPaise
            if (matchingTx != null && matchingTx.amountPaise > commitment.amountPaise && commitment.amountPaise > 0L) {
                val diffPaise = matchingTx.amountPaise - commitment.amountPaise
                val hikePercent = ((diffPaise * 100L) / commitment.amountPaise).toInt()
                priceHikes.add(
                    PriceHikeAlert(
                        commitmentName = commitmentName,
                        previousPaise = commitment.amountPaise,
                        currentPaise = matchingTx.amountPaise,
                        differencePaise = diffPaise,
                        percentageHike = hikePercent
                    )
                )
            }
        }

        val sortedUpcoming = upcomingList.sortedWith(
            compareBy<UpcomingSubscriptionItem> { it.isPaidThisMonth }
                .thenBy { if (it.daysUntilDue >= 0) it.daysUntilDue else it.daysUntilDue + 31 }
        )

        return Pair(sortedUpcoming, priceHikes)
    }

    private fun parsePaise(amountStr: String): Long {
        val clean = amountStr.replace(",", "").trim()
        val parts = clean.split(".")
        val rupees = parts.getOrNull(0)?.toLongOrNull() ?: 0L
        val paise = if (parts.size > 1) {
            val frac = parts[1].padEnd(2, '0').take(2)
            frac.toLongOrNull() ?: 0L
        } else {
            0L
        }
        return rupees * 100L + paise
    }
}
