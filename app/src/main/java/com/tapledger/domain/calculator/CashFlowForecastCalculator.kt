package com.tapledger.domain.calculator

import com.tapledger.core.database.entity.RecurringCommitmentEntity
import com.tapledger.core.database.entity.TransactionEntity
import com.tapledger.core.model.TransactionDirection
import com.tapledger.core.model.TransactionKind
import com.tapledger.core.model.TransactionStatus
import com.tapledger.domain.feature.SmartFintechFeatures
import com.tapledger.widget.CreditCardDueInfo
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import java.time.temporal.ChronoUnit

enum class ForecastItemType {
    SUBSCRIPTION_OR_BILL,
    CREDIT_CARD_DUE
}

data class ForecastUpcomingItem(
    val title: String,
    val amountPaise: Long,
    val dueDay: Int,
    val type: ForecastItemType
)

data class CashFlowForecast(
    val currentLiquidBalancePaise: Long,
    val upcomingCommitmentsPaise: Long,
    val upcomingCardDuesPaise: Long,
    val dailyRecurringSpendPaise: Long,
    val projectedRemainingSpendPaise: Long,
    val projectedTotalOutflowPaise: Long,
    val projectedEndOfMonthBalancePaise: Long,
    val daysRemainingInMonth: Int,
    val upcomingItems: List<ForecastUpcomingItem>
)

/**
 * Projects end-of-month liquid balance from current balances, unpaid subscriptions/bills,
 * credit card due dates falling this month, and trailing daily recurring spend.
 */
object CashFlowForecastCalculator {

    private const val TRAILING_WINDOW_DAYS = 30L

    fun calculate(
        currentLiquidBalancePaise: Long,
        today: LocalDate,
        zoneId: ZoneId,
        activeCommitments: List<RecurringCommitmentEntity>,
        creditCardDues: List<CreditCardDueInfo>,
        currentMonthTransactions: List<TransactionEntity>,
        trailingTransactions: List<TransactionEntity>
    ): CashFlowForecast {
        val month = YearMonth.from(today)
        val lengthOfMonth = month.lengthOfMonth()
        val endOfMonth = month.atEndOfMonth()
        val daysRemaining = (lengthOfMonth - today.dayOfMonth).coerceAtLeast(0)

        // 1. Unpaid subscriptions / recurring commitments due on or after today in this month
        val (subscriptionStatuses, _) = SmartFintechFeatures.calculateSubscriptionsAndHikes(
            commitments = activeCommitments.filter { it.active },
            periodTransactions = currentMonthTransactions,
            todayDayOfMonth = today.dayOfMonth
        )

        val upcomingItems = mutableListOf<ForecastUpcomingItem>()
        var upcomingCommitmentsPaise = 0L

        for (sub in subscriptionStatuses) {
            val clampedDueDay = sub.dueDay.coerceIn(1, lengthOfMonth)
            if (!sub.isPaidThisMonth && clampedDueDay >= today.dayOfMonth) {
                upcomingCommitmentsPaise += sub.amountPaise
                upcomingItems.add(
                    ForecastUpcomingItem(
                        title = sub.name,
                        amountPaise = sub.amountPaise,
                        dueDay = clampedDueDay,
                        type = ForecastItemType.SUBSCRIPTION_OR_BILL
                    )
                )
            }
        }

        // 2. Credit card dues falling between today and end of month
        var upcomingCardDuesPaise = 0L
        for (card in creditCardDues) {
            val dueDate = card.nextDueDate ?: continue
            if (card.outstandingPaise > 0L && !dueDate.isBefore(today) && !dueDate.isAfter(endOfMonth)) {
                upcomingCardDuesPaise += card.outstandingPaise
                upcomingItems.add(
                    ForecastUpcomingItem(
                        title = "${card.account.name} Bill",
                        amountPaise = card.outstandingPaise,
                        dueDay = dueDate.dayOfMonth,
                        type = ForecastItemType.CREDIT_CARD_DUE
                    )
                )
            }
        }

        // 3. Trailing daily recurring spend (excluding transfers & known commitments to avoid double counting)
        val commitmentNames = activeCommitments.filter { it.active }.map { it.name.trim() }
        val windowStartDate = today.minusDays(TRAILING_WINDOW_DAYS)
        val windowStartEpoch = windowStartDate.atStartOfDay(zoneId).toInstant().toEpochMilli()
        val tomorrowStartEpoch = today.plusDays(1).atStartOfDay(zoneId).toInstant().toEpochMilli()

        val recurringOutTxs = trailingTransactions.filter { tx ->
            tx.occurredAt in windowStartEpoch until tomorrowStartEpoch &&
                tx.direction == TransactionDirection.OUT &&
                tx.kind != TransactionKind.TRANSFER &&
                tx.status != TransactionStatus.VOIDED &&
                tx.status != TransactionStatus.IGNORED &&
                !matchesAnyCommitment(tx, commitmentNames)
        }

        val totalRecurringSpendPaise = recurringOutTxs.sumOf { it.amountPaise }
        val effectiveWindowDays = if (recurringOutTxs.isEmpty()) {
            TRAILING_WINDOW_DAYS
        } else {
            val earliestEpoch = recurringOutTxs.minOf { it.occurredAt }
            val earliestDate = Instant.ofEpochMilli(earliestEpoch).atZone(zoneId).toLocalDate()
            val spanDays = ChronoUnit.DAYS.between(earliestDate, today) + 1L
            spanDays.coerceIn(1L, TRAILING_WINDOW_DAYS)
        }

        val dailyRecurringSpendPaise = totalRecurringSpendPaise / effectiveWindowDays
        val projectedRemainingSpendPaise = dailyRecurringSpendPaise * daysRemaining.toLong()

        val projectedTotalOutflowPaise =
            upcomingCommitmentsPaise + upcomingCardDuesPaise + projectedRemainingSpendPaise
        val projectedEndOfMonthBalancePaise =
            currentLiquidBalancePaise - projectedTotalOutflowPaise

        return CashFlowForecast(
            currentLiquidBalancePaise = currentLiquidBalancePaise,
            upcomingCommitmentsPaise = upcomingCommitmentsPaise,
            upcomingCardDuesPaise = upcomingCardDuesPaise,
            dailyRecurringSpendPaise = dailyRecurringSpendPaise,
            projectedRemainingSpendPaise = projectedRemainingSpendPaise,
            projectedTotalOutflowPaise = projectedTotalOutflowPaise,
            projectedEndOfMonthBalancePaise = projectedEndOfMonthBalancePaise,
            daysRemainingInMonth = daysRemaining,
            upcomingItems = upcomingItems.sortedBy { it.dueDay }
        )
    }

    private fun matchesAnyCommitment(
        tx: TransactionEntity,
        commitmentNames: List<String>
    ): Boolean {
        if (commitmentNames.isEmpty()) return false
        val merchant = (tx.merchantNormalized ?: tx.merchantRaw ?: "").trim()
        val notes = (tx.notes ?: "").trim()
        return commitmentNames.any { name ->
            name.isNotBlank() && (
                (merchant.isNotBlank() && (merchant.contains(name, ignoreCase = true) || name.contains(merchant, ignoreCase = true))) ||
                    notes.contains(name, ignoreCase = true)
                )
        }
    }
}
