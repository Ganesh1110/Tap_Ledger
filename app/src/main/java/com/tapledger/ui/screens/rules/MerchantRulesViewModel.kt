package com.tapledger.ui.screens.rules

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.tapledger.core.database.entity.CategoryEntity
import com.tapledger.core.database.entity.MerchantMapEntity
import com.tapledger.data.repository.BudgetRepository
import com.tapledger.data.repository.MerchantRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

data class MerchantRuleItem(
    val entity: MerchantMapEntity,
    val categoryName: String,
    val isHighConfidence: Boolean
)

@HiltViewModel
class MerchantRulesViewModel @Inject constructor(
    private val merchantRepository: MerchantRepository,
    private val budgetRepository: BudgetRepository
) : ViewModel() {

    private val _searchQuery = MutableStateFlow("")
    val searchQuery: StateFlow<String> = _searchQuery.asStateFlow()

    private val _categories = MutableStateFlow<List<CategoryEntity>>(emptyList())
    val categories: StateFlow<List<CategoryEntity>> = _categories.asStateFlow()

    val ruleItems: StateFlow<List<MerchantRuleItem>> = combine(
        merchantRepository.observeAllMappings(),
        _categories,
        _searchQuery
    ) { mappings, cats, query ->
        val catMap = cats.associateBy { it.id }
        mappings
            .filter { rule ->
                query.isBlank() || rule.merchantNormalized.contains(query.trim().uppercase())
            }
            .map { rule ->
                val catName = catMap[rule.categoryId]?.name ?: "Uncategorized"
                val isHigh = merchantRepository.isHighConfidence(rule.timesConfirmed, rule.timesOverridden)
                MerchantRuleItem(
                    entity = rule,
                    categoryName = catName,
                    isHighConfidence = isHigh
                )
            }
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), emptyList())

    init {
        viewModelScope.launch {
            _categories.value = budgetRepository.getAllCategoriesSync().filter { it.isActive }
        }
    }

    fun onSearchQueryChanged(query: String) {
        _searchQuery.value = query
    }

    fun addRule(keyword: String, categoryId: Long) {
        viewModelScope.launch {
            merchantRepository.addCustomRule(keyword, categoryId)
        }
    }

    fun deleteRule(id: Long) {
        viewModelScope.launch {
            merchantRepository.deleteRule(id)
        }
    }
}
