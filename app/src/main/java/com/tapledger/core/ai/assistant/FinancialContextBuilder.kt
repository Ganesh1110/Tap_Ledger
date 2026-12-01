package com.tapledger.core.ai.assistant

import com.tapledger.core.database.dao.BudgetAdjustmentDao
import com.tapledger.core.database.dao.BudgetAllocationDao
import com.tapledger.core.database.dao.BudgetPeriodDao
import com.tapledger.core.database.dao.CategoryDao
import com.tapledger.core.database.dao.TransactionAllocationDao
import com.tapledger.core.database.dao.TransactionDao
import com.tapledger.core.model.MoneyFormatter
import com.tapledger.core.model.TransactionKind
import com.tapledger.core.model.TransactionStatus
import com.tapledger.core.util.DateTimeUtils
import com.tapledger.domain.calculator.BudgetCalculator
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class FinancialContextBuilder @Inject constructor(
    private val budgetPeriodDao: BudgetPeriodDao,
    private val budgetAllocationDao: BudgetAllocationDao,
    private val budgetAdjustmentDao: BudgetAdjustmentDao,
    private val transactionDao: TransactionDao,
    private val transactionAllocationDao: TransactionAllocationDao,
    private val categoryDao: CategoryDao
) {

    suspend fun buildEvidence(
        parsedIntent: ParsedFinancialIntent,
        today: LocalDate = LocalDate.now(DateTimeUtils.IST_ZONE)
    ): FinancialEvidence {
        val targetDate = today.plusMonths(parsedIntent.monthOffset.toLong())
        val periodLabel = DateTimeUtils.formatMonthYear(targetDate.year, targetDate.monthValue)
        val categories = categoryDao.getAllCategoriesSync()
        val categoryNames = categories.associate { it.id to sanitizeLabel(it.name) }

        val periodStats = computePeriodStats(targetDate.year, targetDate.monthValue, categoryNames)

        val matchedCategory = parsedIntent.categoryHint?.let { hint ->
            periodStats.topCategories.firstOrNull {
                it.name.contains(hint, ignoreCase = true) || hint.contains(it.name, ignoreCase = true)
            }
        }

        val (prevLabel, prevExpenses) = if (parsedIntent.intent == FinancialIntentType.PERIOD_COMPARISON) {
            val prevDate = targetDate.minusMonths(1)
            val prevStats = computePeriodStats(prevDate.year, prevDate.monthValue, categoryNames)
            DateTimeUtils.formatMonthYear(prevDate.year, prevDate.monthValue) to prevStats.totalExpensesPaise
        } else {
            null to null
        }

        return FinancialEvidence(
            intent = parsedIntent.intent,
            periodLabel = periodLabel,
            totalExpensesPaise = periodStats.totalExpensesPaise,
            totalIncomePaise = periodStats.totalIncomePaise,
            totalBudgetPaise = periodStats.totalBudgetPaise,
            remainingBudgetPaise = periodStats.totalBudgetPaise - periodStats.totalExpensesPaise,
            topCategories = periodStats.topCategories.take(5),
            matchedCategoryName = matchedCategory?.name,
            matchedCategoryTotalPaise = matchedCategory?.amountPaise,
            previousPeriodLabel = prevLabel,
            previousExpensesPaise = prevExpenses
        )
    }

    fun toMinimizedJsonContext(evidence: FinancialEvidence): String {
        val obj = JSONObject().apply {
            put("intent", evidence.intent.name)
            put("period", evidence.periodLabel)
            put("currency", "INR")
            put("total_expenses_inr", MoneyFormatter.formatPaiseToRupees(evidence.totalExpensesPaise))
            put("total_income_inr", MoneyFormatter.formatPaiseToRupees(evidence.totalIncomePaise))
            put("total_budget_inr", MoneyFormatter.formatPaiseToRupees(evidence.totalBudgetPaise))
            put("remaining_budget_inr", MoneyFormatter.formatPaiseToRupees(evidence.remainingBudgetPaise))
            if (evidence.matchedCategoryName != null && evidence.matchedCategoryTotalPaise != null) {
                put("matched_category", evidence.matchedCategoryName)
                put("matched_category_spent_inr", MoneyFormatter.formatPaiseToRupees(evidence.matchedCategoryTotalPaise))
            }
            if (evidence.previousPeriodLabel != null && evidence.previousExpensesPaise != null) {
                put("previous_period", evidence.previousPeriodLabel)
                put("previous_expenses_inr", MoneyFormatter.formatPaiseToRupees(evidence.previousExpensesPaise))
            }
            val catsArray = JSONArray()
            evidence.topCategories.forEach { cat ->
                catsArray.put(JSONObject().apply {
                    put("name", cat.name)
                    put("amount_inr", MoneyFormatter.formatPaiseToRupees(cat.amountPaise))
                })
            }
            put("top_categories", catsArray)
        }
        return obj.toString()
    }

    private data class PeriodStats(
        val totalExpensesPaise: Long,
        val totalIncomePaise: Long,
        val totalBudgetPaise: Long,
        val topCategories: List<CategoryTotalEvidence>
    )

    private suspend fun computePeriodStats(
        year: Int,
        month: Int,
        categoryNames: Map<Long, String>
    ): PeriodStats {
        val start = DateTimeUtils.getStartOfMonthEpochMillis(year, month)
        val end = DateTimeUtils.getEndOfMonthEpochMillis(year, month)
        val txs = transactionDao.getTransactionsInPeriod(start, end)
            .filter { it.status != TransactionStatus.VOIDED && it.status != TransactionStatus.IGNORED }

        val totalExpenses = txs.filter { it.kind == TransactionKind.EXPENSE }.sumOf { it.amountPaise }
        val totalIncome = txs.filter {
            it.kind == TransactionKind.INCOME || it.kind == TransactionKind.INTEREST_EARNED
        }.sumOf { it.amountPaise }

        val period = budgetPeriodDao.getByYearMonth(year, month)
        if (period != null) {
            val allocations = budgetAllocationDao.getAllocationsForPeriodSync(period.id)
            val adjustments = budgetAdjustmentDao.getAdjustmentsForPeriodSync(period.id)
            val txAllocations = transactionAllocationDao.getAllocationsInPeriod(period.startAt, period.endAt)

            val summary = BudgetCalculator.calculateBudgetPeriodSummary(
                period = period,
                allocations = allocations,
                adjustments = adjustments,
                transactions = txs,
                allocationsForTransactions = txAllocations,
                categoryNames = categoryNames
            )
            val topCats = summary.categorySummaries
                .filter { it.netSpentPaise > 0L }
                .sortedByDescending { it.netSpentPaise }
                .map {
                    val name = categoryNames[it.allocation.categoryId] ?: "Category #${it.allocation.categoryId}"
                    CategoryTotalEvidence(sanitizeLabel(name), it.netSpentPaise)
                }

            return PeriodStats(
                totalExpensesPaise = totalExpenses,
                totalIncomePaise = totalIncome,
                totalBudgetPaise = summary.totalBudgetedPaise,
                topCategories = topCats
            )
        }

        val txAllocs = transactionAllocationDao.getAllocationsInPeriod(start, end)
        val expenseTxIds = txs.filter { it.kind == TransactionKind.EXPENSE }.map { it.id }.toSet()
        val byCat = txAllocs
            .filter { it.transactionId in expenseTxIds }
            .groupBy { it.categoryId }
            .map { (catId, list) ->
                CategoryTotalEvidence(
                    name = categoryNames[catId] ?: "Category #$catId",
                    amountPaise = list.sumOf { it.amountPaise }
                )
            }
            .sortedByDescending { it.amountPaise }

        return PeriodStats(
            totalExpensesPaise = totalExpenses,
            totalIncomePaise = totalIncome,
            totalBudgetPaise = 0L,
            topCategories = byCat
        )
    }

    private fun sanitizeLabel(raw: String): String {
        return raw.replace(Regex("[\\r\\n\\t]+"), " ").trim().take(40)
    }
}
