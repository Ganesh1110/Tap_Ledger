package com.tapledger.data.repository

import com.tapledger.core.database.dao.BudgetAllocationDao
import com.tapledger.core.database.dao.BudgetPeriodDao
import com.tapledger.core.database.dao.BudgetAdjustmentDao
import com.tapledger.core.database.dao.MonthCloseDao
import com.tapledger.core.database.dao.TransactionAllocationDao
import com.tapledger.core.database.dao.TransactionDao
import com.tapledger.core.database.entity.MonthCloseEntity
import com.tapledger.domain.calculator.BudgetAutopilotCalculator
import com.tapledger.domain.calculator.BudgetAutopilotResult
import com.tapledger.domain.calculator.BudgetCalculator
import com.tapledger.domain.model.BudgetPeriodSummary
import com.tapledger.domain.monthclose.MonthCloseEngine
import kotlinx.coroutines.flow.Flow
import java.time.YearMonth
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class MonthCloseRepository @Inject constructor(
    private val monthCloseEngine: MonthCloseEngine,
    private val budgetPeriodDao: BudgetPeriodDao,
    private val budgetAllocationDao: BudgetAllocationDao,
    private val budgetAdjustmentDao: BudgetAdjustmentDao,
    private val transactionDao: TransactionDao,
    private val transactionAllocationDao: TransactionAllocationDao,
    private val monthCloseDao: MonthCloseDao
) {

    fun observeMonthCloseForPeriod(periodId: Long): Flow<MonthCloseEntity?> =
        monthCloseDao.observeByPeriodId(periodId)

    suspend fun getPeriodSummary(year: Int, month: Int): BudgetPeriodSummary? {
        val period = budgetPeriodDao.getByYearMonth(year, month) ?: return null
        val allocations = budgetAllocationDao.getAllocationsForPeriodSync(period.id)
        val adjustments = budgetAdjustmentDao.getAdjustmentsForPeriodSync(period.id)
        val transactions = transactionDao.getTransactionsInPeriod(period.startAt, period.endAt)
        val txAllocations = transactionAllocationDao.getAllocationsInPeriod(period.startAt, period.endAt)

        return BudgetCalculator.calculateBudgetPeriodSummary(
            period = period,
            allocations = allocations,
            adjustments = adjustments,
            transactions = transactions,
            allocationsForTransactions = txAllocations
        )
    }

    suspend fun closeMonth(
        periodId: Long,
        reconciliationStatus: com.tapledger.core.model.MonthCloseReconciliationStatus = com.tapledger.core.model.MonthCloseReconciliationStatus.RECONCILED,
        overrideReason: String? = null,
        allowUnreviewedOverride: Boolean = false
    ): Long = monthCloseEngine.closeMonth(periodId, reconciliationStatus, overrideReason, allowUnreviewedOverride)

    suspend fun closeMonth(
        summary: BudgetPeriodSummary,
        reconciliationStatus: com.tapledger.core.model.MonthCloseReconciliationStatus = com.tapledger.core.model.MonthCloseReconciliationStatus.RECONCILED,
        overrideReason: String? = null
    ): Long = monthCloseEngine.closeMonth(summary.period.id, reconciliationStatus, overrideReason)

    suspend fun reopenMonth(periodId: Long) = monthCloseEngine.reopenMonth(periodId)

    suspend fun getBudgetAutopilotPreview(currentSummary: BudgetPeriodSummary): BudgetAutopilotResult {
        val currentYm = YearMonth.of(currentSummary.period.year, currentSummary.period.month)
        val priorSummaries = mutableListOf<BudgetPeriodSummary>()
        for (offset in 1 until BudgetAutopilotCalculator.MAX_TRAILING_MONTHS) {
            val ym = currentYm.minusMonths(offset.toLong())
            val prior = getPeriodSummary(ym.year, ym.monthValue)
            if (prior != null) {
                priorSummaries.add(prior)
            }
        }
        return BudgetAutopilotCalculator.calculate(
            currentSummary = currentSummary,
            priorSummariesMostRecentFirst = priorSummaries
        )
    }
}
