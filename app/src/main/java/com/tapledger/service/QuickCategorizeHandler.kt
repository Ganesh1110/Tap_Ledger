package com.tapledger.service

import com.tapledger.core.database.dao.AccountDao
import com.tapledger.core.database.dao.CategoryDao
import com.tapledger.core.database.dao.TransactionDao
import com.tapledger.core.model.AccountType
import com.tapledger.core.model.BudgetBucket
import com.tapledger.core.model.TransactionKind
import com.tapledger.core.model.TransactionStatus
import com.tapledger.data.repository.MerchantRepository
import com.tapledger.data.repository.TransactionRepository
import javax.inject.Inject
import javax.inject.Singleton

sealed interface QuickCategorizeResult {
    data object Skipped : QuickCategorizeResult
    data object ConfirmedIncome : QuickCategorizeResult
    data class Categorized(val categoryId: Long, val bucket: BudgetBucket) : QuickCategorizeResult
}

/**
 * Shared guarded categorization logic for quick-action surfaces
 * (Pending Inbox Widget and actionable capture notifications).
 */
@Singleton
class QuickCategorizeHandler @Inject constructor(
    private val transactionDao: TransactionDao,
    private val categoryDao: CategoryDao,
    private val accountDao: AccountDao,
    private val transactionRepository: TransactionRepository,
    private val merchantRepository: MerchantRepository
) {
    suspend fun categorizeByBucket(
        txId: Long,
        targetBucket: BudgetBucket,
        reason: String
    ): QuickCategorizeResult {
        val tx = transactionDao.getById(txId) ?: return QuickCategorizeResult.Skipped
        if (tx.status != TransactionStatus.PENDING) return QuickCategorizeResult.Skipped

        // Guard: Flow §3.1 — cannot confirm/categorize an unassigned transaction.
        if (tx.accountId == null) {
            val activeAccounts = accountDao.getAllAccountsSync().filter { it.isActive }
            val defaultAccount = activeAccounts.firstOrNull {
                !it.isSavings && it.type != AccountType.INVESTMENT
            } ?: activeAccounts.firstOrNull() ?: return QuickCategorizeResult.Skipped
            transactionRepository.assignAccount(txId, defaultAccount.id)
        }

        // Guard: Income / interest transactions are confirmed rather than bucket-split.
        if (tx.kind == TransactionKind.INCOME || tx.kind == TransactionKind.INTEREST_EARNED) {
            transactionRepository.confirmTransaction(txId, reason)
            return QuickCategorizeResult.ConfirmedIncome
        }

        val activeCategories = categoryDao.getAllCategoriesSync().filter { it.isActive }
        val suggestedId = merchantRepository.findSmartMatch(tx.merchantRaw)
            ?: merchantRepository.getSuggestedCategoryId(tx.merchantRaw)

        val chosenCategory = activeCategories.firstOrNull {
            it.id == suggestedId && it.defaultBucket == targetBucket
        } ?: activeCategories.firstOrNull {
            it.defaultBucket == targetBucket
        } ?: return QuickCategorizeResult.Skipped

        tx.merchantRaw?.takeIf { it.isNotBlank() }?.let { merchant ->
            merchantRepository.rememberMerchantCategory(merchant, chosenCategory.id)
        }

        transactionRepository.splitTransaction(
            transactionId = txId,
            allocations = listOf(chosenCategory.id to tx.amountPaise),
            reason = reason
        )
        return QuickCategorizeResult.Categorized(
            categoryId = chosenCategory.id,
            bucket = targetBucket
        )
    }
}
