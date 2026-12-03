package com.tapledger.domain.calculator

import com.google.common.truth.Truth.assertThat
import com.tapledger.core.database.entity.AccountEntity
import com.tapledger.core.database.entity.RecurringCommitmentEntity
import com.tapledger.core.database.entity.TransactionEntity
import com.tapledger.core.model.AccountType
import com.tapledger.core.model.RecurringCommitmentType
import com.tapledger.core.model.TransactionDirection
import com.tapledger.core.model.TransactionKind
import com.tapledger.core.model.TransactionSource
import com.tapledger.core.model.TransactionStatus
import com.tapledger.core.util.DateTimeUtils
import com.tapledger.widget.CreditCardDueInfo
import org.junit.Test
import java.time.LocalDate

class CashFlowForecastCalculatorTest {

    private val zoneId = DateTimeUtils.IST_ZONE

    @Test
    fun calculate_projectsEndOfMonthBalanceFromCommitmentsCardDuesAndRecurringSpend() {
        val today = LocalDate.of(2026, 12, 21) // 10 days remaining in Dec (31 - 21)
        val todayEpoch = today.atStartOfDay(zoneId).toInstant().toEpochMilli()

        val commitments = listOf(
            // Paid already this month -> should be excluded
            RecurringCommitmentEntity(
                id = 1L,
                type = RecurringCommitmentType.SUBSCRIPTION,
                name = "Netflix",
                amountPaise = 649_00L,
                dueDay = 25,
                active = true,
                createdAt = todayEpoch
            ),
            // Unpaid & due on Dec 25 -> should be included
            RecurringCommitmentEntity(
                id = 2L,
                type = RecurringCommitmentType.SUBSCRIPTION,
                name = "Spotify",
                amountPaise = 119_00L,
                dueDay = 25,
                active = true,
                createdAt = todayEpoch
            ),
            // Unpaid but due day already passed (Dec 5) -> excluded
            RecurringCommitmentEntity(
                id = 3L,
                type = RecurringCommitmentType.BILL,
                name = "Internet",
                amountPaise = 999_00L,
                dueDay = 5,
                active = true,
                createdAt = todayEpoch
            )
        )

        val cardAccountDueThisMonth = AccountEntity(
            id = 10L,
            name = "HDFC Millennia",
            type = AccountType.CREDIT_CARD,
            identifierLast4 = "1234",
            openingBalancePaise = 0L,
            openingBalanceDate = todayEpoch,
            dueDay = 28,
            createdAt = todayEpoch,
            updatedAt = todayEpoch
        )
        val cardAccountDueNextMonth = AccountEntity(
            id = 11L,
            name = "ICICI Amazon",
            type = AccountType.CREDIT_CARD,
            identifierLast4 = "5678",
            openingBalancePaise = 0L,
            openingBalanceDate = todayEpoch,
            dueDay = 5,
            createdAt = todayEpoch,
            updatedAt = todayEpoch
        )

        val cardDues = listOf(
            CreditCardDueInfo(
                account = cardAccountDueThisMonth,
                outstandingPaise = 5000_00L,
                nextDueDate = LocalDate.of(2026, 12, 28),
                daysLeft = 7,
                creditLimitPaise = 100000_00L
            ),
            CreditCardDueInfo(
                account = cardAccountDueNextMonth,
                outstandingPaise = 3000_00L,
                nextDueDate = LocalDate.of(2027, 1, 5),
                daysLeft = 15,
                creditLimitPaise = 100000_00L
            )
        )

        val tenDaysAgoEpoch = today.minusDays(9).atStartOfDay(zoneId).toInstant().toEpochMilli()
        val currentMonthTxs = listOf(
            // Matches Netflix commitment -> marks Netflix as paid
            TransactionEntity(
                id = 100L,
                accountId = 1L,
                kind = TransactionKind.EXPENSE,
                direction = TransactionDirection.OUT,
                amountPaise = 649_00L,
                occurredAt = tenDaysAgoEpoch,
                createdAt = tenDaysAgoEpoch,
                updatedAt = tenDaysAgoEpoch,
                merchantNormalized = "Netflix",
                status = TransactionStatus.CATEGORIZED,
                source = TransactionSource.NOTIFICATION
            )
        )

        // Trailing non-commitment spend: ₹2,000 over 10 days (earliest Dec 12 to Dec 21 = 10 days) => ₹200/day
        val trailingTxs = currentMonthTxs + listOf(
            TransactionEntity(
                id = 101L,
                accountId = 1L,
                kind = TransactionKind.EXPENSE,
                direction = TransactionDirection.OUT,
                amountPaise = 2000_00L,
                occurredAt = tenDaysAgoEpoch,
                createdAt = tenDaysAgoEpoch,
                updatedAt = tenDaysAgoEpoch,
                merchantNormalized = "Groceries",
                status = TransactionStatus.CATEGORIZED,
                source = TransactionSource.MANUAL
            ),
            // Transfer should be ignored from recurring spend rate
            TransactionEntity(
                id = 102L,
                accountId = 1L,
                kind = TransactionKind.TRANSFER,
                direction = TransactionDirection.OUT,
                amountPaise = 10000_00L,
                occurredAt = tenDaysAgoEpoch,
                createdAt = tenDaysAgoEpoch,
                updatedAt = tenDaysAgoEpoch,
                status = TransactionStatus.CONFIRMED,
                source = TransactionSource.MANUAL
            )
        )

        val forecast = CashFlowForecastCalculator.calculate(
            currentLiquidBalancePaise = 25000_00L,
            today = today,
            zoneId = zoneId,
            activeCommitments = commitments,
            creditCardDues = cardDues,
            currentMonthTransactions = currentMonthTxs,
            trailingTransactions = trailingTxs
        )

        assertThat(forecast.daysRemainingInMonth).isEqualTo(10)
        assertThat(forecast.upcomingCommitmentsPaise).isEqualTo(119_00L) // Spotify only
        assertThat(forecast.upcomingCardDuesPaise).isEqualTo(5000_00L) // HDFC Millennia only
        assertThat(forecast.dailyRecurringSpendPaise).isEqualTo(200_00L)
        assertThat(forecast.projectedRemainingSpendPaise).isEqualTo(2000_00L) // 200/day * 10 days
        assertThat(forecast.projectedTotalOutflowPaise).isEqualTo(7119_00L)
        assertThat(forecast.projectedEndOfMonthBalancePaise).isEqualTo(17881_00L)
        assertThat(forecast.upcomingItems).hasSize(2)
        assertThat(forecast.upcomingItems.map { it.title }).containsExactly("Spotify", "HDFC Millennia Bill").inOrder()
    }
}
