package com.tapledger.ui.screens.monthclose

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tapledger.core.model.BudgetPeriodStatus
import com.tapledger.core.util.DateTimeUtils
import com.tapledger.data.repository.BudgetRepository
import com.tapledger.data.repository.MonthCloseRepository
import com.tapledger.domain.monthclose.MonthCloseEngine
import com.tapledger.ui.charts.builder.MonthCloseChartBuilder
import com.tapledger.ui.charts.model.ChartState
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.YearMonth
import javax.inject.Inject

@HiltViewModel
class MonthCloseViewModel @Inject constructor(
    private val monthCloseRepository: MonthCloseRepository,
    private val monthCloseEngine: MonthCloseEngine,
    private val budgetRepository: BudgetRepository,
    private val savingsTransferPlanDao: com.tapledger.core.database.dao.SavingsTransferPlanDao,
    val mpinManager: com.tapledger.core.security.MpinManager
) : ViewModel() {

    private val _uiState = MutableStateFlow(MonthCloseUiState())
    val uiState: StateFlow<MonthCloseUiState> = _uiState.asStateFlow()

    init {
        loadData()
    }

    fun loadData() {
        viewModelScope.launch {
            try {
                val today = LocalDate.now(DateTimeUtils.IST_ZONE)
                val currentYear = today.year
                val currentMonth = today.monthValue

                val summary = monthCloseRepository.getPeriodSummary(currentYear, currentMonth)

                val periodId = summary?.period?.id ?: 0L
                val rolloverState = if (periodId > 0L) {
                    try {
                        val preview = monthCloseEngine.preview(periodId)
                        MonthCloseChartBuilder.buildAdvanceRolloverBars(preview)
                    } catch (e: Exception) {
                        ChartState.Error(e.message ?: "Failed to generate rollover preview")
                    }
                } else {
                    ChartState.Empty("No active budget period")
                }

                val savingsSummary = if (periodId > 0L) {
                    val plans = savingsTransferPlanDao.getPlansForPeriod(periodId)
                    val targetPaise = summary?.categorySummaries
                        ?.filter { it.allocation.bucketSnapshot == com.tapledger.core.model.BudgetBucket.SAVINGS }
                        ?.sumOf { it.adjustedBudgetPaise } ?: 0L
                    val movedPaise = plans.sumOf { it.movedPaise ?: 0L }
                    val verifiedCount = plans.count { it.status == com.tapledger.core.model.TransferPlanStatus.VERIFIED }
                    SavingsChecklistSummary(
                        targetPaise = targetPaise,
                        movedPaise = movedPaise,
                        verifiedCount = verifiedCount
                    )
                } else null

                val autopilotResult = if (summary != null) {
                    runCatching { monthCloseRepository.getBudgetAutopilotPreview(summary) }.getOrNull()
                } else null

                if (periodId > 0L) {
                    monthCloseRepository.observeMonthCloseForPeriod(periodId).collect { monthClose ->
                        _uiState.update {
                            it.copy(
                                isLoading = false,
                                currentYear = currentYear,
                                currentMonth = currentMonth,
                                summary = summary,
                                monthCloseRecord = monthClose,
                                advanceRolloverState = rolloverState,
                                savingsSummary = savingsSummary,
                                autopilotResult = autopilotResult,
                                errorMessage = null
                            )
                        }
                    }
                } else {
                    _uiState.update {
                        it.copy(
                            isLoading = false,
                            currentYear = currentYear,
                            currentMonth = currentMonth,
                            summary = summary,
                            advanceRolloverState = rolloverState,
                            savingsSummary = savingsSummary,
                            autopilotResult = autopilotResult,
                            errorMessage = null
                        )
                    }
                }
            } catch (e: Exception) {
                _uiState.update {
                    it.copy(
                        isLoading = false,
                        errorMessage = e.message ?: "Failed to load month close details"
                    )
                }
            }
        }
    }

    fun closeMonth(
        reconciliationStatus: com.tapledger.core.model.MonthCloseReconciliationStatus = com.tapledger.core.model.MonthCloseReconciliationStatus.RECONCILED,
        overrideReason: String? = null
    ) {
        viewModelScope.launch {
            try {
                val summary = _uiState.value.summary ?: return@launch
                monthCloseRepository.closeMonth(summary, reconciliationStatus, overrideReason)
                loadData()
            } catch (e: Exception) {
                _uiState.update { it.copy(errorMessage = e.message ?: "Failed to close month") }
            }
        }
    }

    fun reopenMonth() {
        viewModelScope.launch {
            try {
                val periodId = _uiState.value.summary?.period?.id ?: return@launch
                monthCloseRepository.reopenMonth(periodId)
                loadData()
            } catch (e: Exception) {
                _uiState.update { it.copy(errorMessage = e.message ?: "Failed to reopen month") }
            }
        }
    }

    fun applyAutopilotSuggestions(selectedCategoryIds: Set<Long>) {
        viewModelScope.launch {
            try {
                val state = _uiState.value
                val autopilot = state.autopilotResult ?: return@launch
                val toApply = autopilot.suggestions.filter { it.categoryId in selectedCategoryIds }
                if (toApply.isEmpty()) return@launch

                val nextYm = YearMonth.of(state.currentYear, state.currentMonth).plusMonths(1)
                val nextPeriod = budgetRepository.getOrCreateBudgetPeriod(nextYm.year, nextYm.monthValue)
                if (nextPeriod.status == BudgetPeriodStatus.CLOSED) {
                    _uiState.update { it.copy(errorMessage = "Next month's budget period is already closed") }
                    return@launch
                }

                for (suggestion in toApply) {
                    budgetRepository.ensureAllocationExists(nextPeriod.id, suggestion.categoryId)
                    budgetRepository.updateBudgetAllocationAmount(
                        periodId = nextPeriod.id,
                        categoryId = suggestion.categoryId,
                        newAmountPaise = suggestion.suggestedBudgetPaise
                    )
                }

                val nextMonthLabel = DateTimeUtils.formatMonthYear(nextYm.year, nextYm.monthValue)
                _uiState.update {
                    it.copy(
                        autopilotApplied = true,
                        statusMessage = "Applied ${toApply.size} autopilot allocations to $nextMonthLabel"
                    )
                }
            } catch (e: Exception) {
                _uiState.update { it.copy(errorMessage = e.message ?: "Failed to apply autopilot suggestions") }
            }
        }
    }

    fun clearStatusMessage() {
        _uiState.update { it.copy(statusMessage = null) }
    }

    fun clearErrorMessage() {
        _uiState.update { it.copy(errorMessage = null) }
    }
}
