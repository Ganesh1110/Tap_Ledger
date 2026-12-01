package com.tapledger.widget

import com.google.common.truth.Truth.assertThat
import com.tapledger.core.database.entity.AccountEntity
import com.tapledger.core.model.AccountType
import com.tapledger.domain.model.AccountBalanceSummary
import org.junit.Test
import java.time.LocalDate

class CreditCardDueCalculatorTest {

    private fun makeCard(
        id: Long,
        name: String,
        dueDay: Int?,
        statementDay: Int? = 1,
        isActive: Boolean = true
    ) = AccountEntity(
        id = id,
        name = name,
        type = AccountType.CREDIT_CARD,
        identifierLast4 = "1234",
        openingBalancePaise = 0L,
        openingBalanceDate = 0L,
        creditLimitPaise = 100_000_00L,
        statementDay = statementDay,
        dueDay = dueDay,
        isSavings = false,
        isActive = isActive,
        createdAt = 0L,
        updatedAt = 0L
    )

    private fun makeSummary(account: AccountEntity, balancePaise: Long) = AccountBalanceSummary(
        account = account,
        openingBalancePaise = 0L,
        totalIncomingPaise = 0L,
        totalOutgoingPaise = if (balancePaise < 0) -balancePaise else 0L,
        currentBalancePaise = balancePaise,
        creditCardUtilizationPercent = 0
    )

    @Test
    fun computeNextDueDate_sameMonthUpcoming() {
        val today = LocalDate.of(2026, 12, 1)
        val due = CreditCardDueCalculator.computeNextDueDate(15, today)
        assertThat(due).isEqualTo(LocalDate.of(2026, 12, 15))
    }

    @Test
    fun computeNextDueDate_dueTodayReturnsToday() {
        val today = LocalDate.of(2026, 12, 15)
        val due = CreditCardDueCalculator.computeNextDueDate(15, today)
        assertThat(due).isEqualTo(LocalDate.of(2026, 12, 15))
    }

    @Test
    fun computeNextDueDate_pastDueDayRollsToNextMonth() {
        val today = LocalDate.of(2026, 12, 20)
        val due = CreditCardDueCalculator.computeNextDueDate(15, today)
        assertThat(due).isEqualTo(LocalDate.of(2027, 1, 15))
    }

    @Test
    fun computeNextDueDate_clampsDay31InFebruary() {
        val today = LocalDate.of(2026, 2, 10)
        val due = CreditCardDueCalculator.computeNextDueDate(31, today)
        assertThat(due).isEqualTo(LocalDate.of(2026, 2, 28))
    }

    @Test
    fun computeNextDueDate_nullOrInvalidReturnsNull() {
        val today = LocalDate.of(2026, 12, 1)
        assertThat(CreditCardDueCalculator.computeNextDueDate(null, today)).isNull()
        assertThat(CreditCardDueCalculator.computeNextDueDate(0, today)).isNull()
        assertThat(CreditCardDueCalculator.computeNextDueDate(32, today)).isNull()
    }

    @Test
    fun selectPrimaryCard_prefersCardWithOutstandingAndSoonestDue() {
        val today = LocalDate.of(2026, 12, 1)
        val zeroCard = makeCard(1L, "Zero Card", dueDay = 3)
        val laterCard = makeCard(2L, "Later Card", dueDay = 25)
        val urgentCard = makeCard(3L, "Urgent Card", dueDay = 10)

        val selected = CreditCardDueCalculator.selectPrimaryCard(
            cards = listOf(
                zeroCard to makeSummary(zeroCard, 0L),
                laterCard to makeSummary(laterCard, -500_000L),
                urgentCard to makeSummary(urgentCard, -250_000L)
            ),
            today = today
        )

        assertThat(selected).isNotNull()
        assertThat(selected!!.account.id).isEqualTo(3L)
        assertThat(selected.outstandingPaise).isEqualTo(250_000L)
        assertThat(selected.daysLeft).isEqualTo(9)
    }

    @Test
    fun formatLabels_formatsCorrectly() {
        assertThat(CreditCardDueCalculator.formatDueDateLabel(LocalDate.of(2026, 12, 15)))
            .isEqualTo("Due Dec 15")
        assertThat(CreditCardDueCalculator.formatDueDateLabel(null))
            .isEqualTo("Due date not set")

        assertThat(CreditCardDueCalculator.formatDaysLeftLabel(0)).isEqualTo("Due today!")
        assertThat(CreditCardDueCalculator.formatDaysLeftLabel(1)).isEqualTo("1 day left")
        assertThat(CreditCardDueCalculator.formatDaysLeftLabel(14)).isEqualTo("14 days left")
        assertThat(CreditCardDueCalculator.formatDaysLeftLabel(null)).isEqualTo("No due day")
    }
}
