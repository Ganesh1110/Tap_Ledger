package com.tapledger.ui.screens.statement

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.tapledger.core.database.dao.TransactionDao
import com.tapledger.core.database.entity.AccountEntity
import com.tapledger.core.database.entity.CategoryEntity
import com.tapledger.core.model.TransactionDirection
import com.tapledger.core.model.TransactionSource
import com.tapledger.data.repository.AccountRepository
import com.tapledger.data.repository.BudgetRepository
import com.tapledger.data.repository.MerchantRepository
import com.tapledger.data.repository.TransactionRepository
import com.tapledger.parser.ParsedStatementTransaction
import com.tapledger.parser.StatementParseResult
import com.tapledger.parser.StatementParser
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.BufferedReader
import java.io.InputStreamReader
import javax.inject.Inject

data class StatementImportUiState(
    val accounts: List<AccountEntity> = emptyList(),
    val selectedAccount: AccountEntity? = null,
    val categories: List<CategoryEntity> = emptyList(),
    val isParsing: Boolean = false,
    val isImporting: Boolean = false,
    val parseResult: StatementParseResult? = null,
    val importedCount: Int? = null,
    val errorMessage: String? = null
)

@HiltViewModel
class StatementImportViewModel @Inject constructor(
    application: Application,
    private val accountRepository: AccountRepository,
    private val transactionRepository: TransactionRepository,
    private val transactionDao: TransactionDao,
    private val merchantRepository: MerchantRepository,
    private val budgetRepository: BudgetRepository
) : AndroidViewModel(application) {

    private val _uiState = MutableStateFlow(StatementImportUiState())
    val uiState: StateFlow<StatementImportUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            accountRepository.getAllActiveAccounts().collect { accList ->
                _uiState.value = _uiState.value.copy(
                    accounts = accList,
                    selectedAccount = _uiState.value.selectedAccount ?: accList.firstOrNull()
                )
            }
        }
        viewModelScope.launch {
            val cats = budgetRepository.getAllCategoriesSync().filter { it.isActive }
            _uiState.value = _uiState.value.copy(categories = cats)
        }
    }

    fun selectAccount(account: AccountEntity) {
        _uiState.value = _uiState.value.copy(selectedAccount = account)
    }

    fun parseStatementFile(uri: Uri) {
        val account = _uiState.value.selectedAccount
        if (account == null) {
            _uiState.value = _uiState.value.copy(errorMessage = "Please select an account first")
            return
        }

        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isParsing = true, errorMessage = null, importedCount = null)
            try {
                val content = withContext(Dispatchers.IO) {
                    val inputStream = getApplication<Application>().contentResolver.openInputStream(uri)
                        ?: throw IllegalArgumentException("Cannot open selected file")
                    BufferedReader(InputStreamReader(inputStream)).use { it.readText() }
                }

                val result = withContext(Dispatchers.Default) {
                    StatementParser.parse(content)
                }

                if (result.transactions.isEmpty()) {
                    _uiState.value = _uiState.value.copy(
                        isParsing = false,
                        errorMessage = "No valid transactions found in statement. Please verify file format."
                    )
                    return@launch
                }

                // Check duplicates against existing transactions for this account
                val existingTxs = withContext(Dispatchers.IO) {
                    transactionDao.getTransactionsForAccountSync(account.id)
                }

                // Match with smart merchant categorization rules
                val enrichedTxs = result.transactions.map { tx ->
                    val matchedCatId = merchantRepository.findSmartMatch(tx.cleanMerchant)

                    // Duplicate detection: match by UPI ref or (same day + same amount + same direction)
                    val isDup = existingTxs.any { existing ->
                        val refMatch = !tx.referenceNumber.isNullOrBlank() &&
                                !existing.upiReference.isNullOrBlank() &&
                                existing.upiReference.equals(tx.referenceNumber, ignoreCase = true)

                        val dayDelta = Math.abs(existing.occurredAt - tx.dateMillis)
                        val sameDay = dayDelta <= 86_400_000L
                        val amountMatch = existing.amountPaise == tx.amountPaise
                        val directionMatch = (tx.isDebit && existing.direction == TransactionDirection.OUT) ||
                                (!tx.isDebit && existing.direction == TransactionDirection.IN)

                        refMatch || (sameDay && amountMatch && directionMatch)
                    }

                    tx.copy(
                        suggestedCategoryId = matchedCatId,
                        isDuplicate = isDup,
                        isSelected = !isDup // auto-uncheck duplicates
                    )
                }

                _uiState.value = _uiState.value.copy(
                    isParsing = false,
                    parseResult = result.copy(transactions = enrichedTxs)
                )

            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(
                    isParsing = false,
                    errorMessage = e.message ?: "Failed to parse bank statement"
                )
            }
        }
    }

    fun toggleTransactionSelection(index: Int) {
        val currentResult = _uiState.value.parseResult ?: return
        val currentList = currentResult.transactions.toMutableList()
        if (index in currentList.indices) {
            val item = currentList[index]
            currentList[index] = item.copy(isSelected = !item.isSelected)
            _uiState.value = _uiState.value.copy(
                parseResult = currentResult.copy(transactions = currentList)
            )
        }
    }

    fun selectAll(select: Boolean) {
        val currentResult = _uiState.value.parseResult ?: return
        val updated = currentResult.transactions.map {
            if (it.isDuplicate && select) it.copy(isSelected = false) else it.copy(isSelected = select)
        }
        _uiState.value = _uiState.value.copy(
            parseResult = currentResult.copy(transactions = updated)
        )
    }

    fun importSelectedTransactions() {
        val account = _uiState.value.selectedAccount ?: return
        val parseResult = _uiState.value.parseResult ?: return
        val selected = parseResult.transactions.filter { it.isSelected }

        if (selected.isEmpty()) {
            _uiState.value = _uiState.value.copy(errorMessage = "No transactions selected for import")
            return
        }

        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isImporting = true, errorMessage = null)
            try {
                var imported = 0
                withContext(Dispatchers.IO) {
                    for (tx in selected) {
                        if (tx.isDebit) {
                            val allocations = if (tx.suggestedCategoryId != null) {
                                listOf(Pair(tx.suggestedCategoryId, tx.amountPaise))
                            } else {
                                emptyList()
                            }

                            transactionRepository.recordExpense(
                                accountId = account.id,
                                amountPaise = tx.amountPaise,
                                occurredAt = tx.dateMillis,
                                merchantRaw = tx.cleanMerchant,
                                merchantNormalized = tx.cleanMerchant.uppercase(),
                                upiReference = tx.referenceNumber,
                                source = TransactionSource.STATEMENT,
                                note = tx.rawNarration,
                                allocations = allocations
                            )
                        } else {
                            transactionRepository.recordIncome(
                                accountId = account.id,
                                amountPaise = tx.amountPaise,
                                occurredAt = tx.dateMillis,
                                merchantRaw = tx.cleanMerchant,
                                merchantNormalized = tx.cleanMerchant.uppercase(),
                                upiReference = tx.referenceNumber,
                                source = TransactionSource.STATEMENT,
                                note = tx.rawNarration
                            )
                        }
                        imported++
                    }
                }

                _uiState.value = _uiState.value.copy(
                    isImporting = false,
                    importedCount = imported,
                    parseResult = null
                )

            } catch (e: Exception) {
                _uiState.value = _uiState.value.copy(
                    isImporting = false,
                    errorMessage = e.message ?: "Failed to import transactions"
                )
            }
        }
    }

    fun clearError() {
        _uiState.value = _uiState.value.copy(errorMessage = null)
    }

    fun resetImportState() {
        _uiState.value = _uiState.value.copy(
            parseResult = null,
            importedCount = null,
            errorMessage = null
        )
    }
}
