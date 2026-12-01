package com.tapledger.widget

import com.tapledger.core.database.entity.AccountEntity
import com.tapledger.core.model.AccountType
import com.tapledger.domain.model.AccountBalanceSummary
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

data class CreditCardDueInfo(
    val account: AccountEntity,
    val outstandingPaise: Long,
    val nextDueDate: LocalDate?,
    val daysLeft: Int?,
    val creditLimitPaise: Long?
)

object CreditCardDueCalculator {

    private val DUE_DATE_FORMATTER = DateTimeFormatter.ofPattern("MMM d", Locale.ENGLISH)

    fun computeDueInfo(
        account: AccountEntity,
        balanceSummary: AccountBalanceSummary,
        today: LocalDate
    ): CreditCardDueInfo {
        val outstanding = if (balanceSummary.currentBalancePaise < 0L) {
            -balanceSummary.currentBalancePaise
        } else {
            0L
        }
        val nextDue = computeNextDueDate(account.dueDay, today)
        val daysLeft = nextDue?.let { ChronoUnit.DAYS.between(today, it).toInt() }
        return CreditCardDueInfo(
            account = account,
            outstandingPaise = outstanding,
            nextDueDate = nextDue,
            daysLeft = daysLeft,
            creditLimitPaise = account.creditLimitPaise
        )
    }

    fun computeNextDueDate(dueDay: Int?, today: LocalDate): LocalDate? {
        if (dueDay == null || dueDay !in 1..31) return null
        val thisMonth = YearMonth.of(today.year, today.monthValue)
        val clampedThisMonth = dueDay.coerceAtMost(thisMonth.lengthOfMonth())
        val thisMonthDue = LocalDate.of(today.year, today.monthValue, clampedThisMonth)

        return if (!thisMonthDue.isBefore(today)) {
            thisMonthDue
        } else {
            val nextMonth = thisMonth.plusMonths(1)
            val clampedNextMonth = dueDay.coerceAtMost(nextMonth.lengthOfMonth())
            LocalDate.of(nextMonth.year, nextMonth.monthValue, clampedNextMonth)
        }
    }

    fun selectPrimaryCard(
        cards: List<Pair<AccountEntity, AccountBalanceSummary>>,
        today: LocalDate
    ): CreditCardDueInfo? {
        val activeCards = cards.filter { (acc, _) ->
            acc.isActive && acc.type == AccountType.CREDIT_CARD
        }
        if (activeCards.isEmpty()) return null

        val infos = activeCards.map { (acc, summary) ->
            computeDueInfo(acc, summary, today)
        }

        return infos.sortedWith(
            compareByDescending<CreditCardDueInfo> { it.outstandingPaise > 0L }
                .thenBy { it.daysLeft ?: Int.MAX_VALUE }
                .thenByDescending { it.outstandingPaise }
        ).firstOrNull()
    }

    fun formatDueDateLabel(dueDate: LocalDate?): String {
        return dueDate?.let { "Due ${it.format(DUE_DATE_FORMATTER)}" } ?: "Due date not set"
    }

    fun formatDaysLeftLabel(daysLeft: Int?): String {
        return when {
            daysLeft == null -> "No due day"
            daysLeft == 0 -> "Due today!"
            daysLeft == 1 -> "1 day left"
            else -> "$daysLeft days left"
        }
    }
}
