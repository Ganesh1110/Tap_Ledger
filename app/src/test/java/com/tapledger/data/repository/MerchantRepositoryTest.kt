package com.tapledger.data.repository

import com.google.common.truth.Truth.assertThat
import com.tapledger.core.database.dao.MerchantMapDao
import com.tapledger.core.database.entity.MerchantMapEntity
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.runTest
import org.junit.Before
import org.junit.Test

class MerchantRepositoryTest {

    private lateinit var fakeDao: FakeMerchantMapDao
    private lateinit var repository: MerchantRepository

    @Before
    fun setUp() {
        fakeDao = FakeMerchantMapDao()
        repository = MerchantRepository(fakeDao)
    }

    @Test
    fun isHighConfidence_strictlyEnforcesEightyPercentAndMinTwo() {
        // Less than 2 confirmations -> false
        assertThat(repository.isHighConfidence(1, 0)).isFalse()

        // 2 confirmed, 0 overridden -> 100% -> true
        assertThat(repository.isHighConfidence(2, 0)).isTrue()

        // 4 confirmed, 1 overridden -> 4*100 >= 80*5 (400 >= 400) -> true
        assertThat(repository.isHighConfidence(4, 1)).isTrue()

        // 3 confirmed, 1 overridden -> 3*100 >= 80*4 (300 >= 320) -> false
        assertThat(repository.isHighConfidence(3, 1)).isFalse()
    }

    @Test
    fun isP2PTransfer_identifiesPersonalVpasAndPhoneNumbers() {
        // Phone number VPAs
        assertThat(repository.isP2PTransfer("9876543210@paytm")).isTrue()
        assertThat(repository.isP2PTransfer("+919876543210@upi")).isTrue()

        // Personal name VPAs
        assertThat(repository.isP2PTransfer("rahul.verma@okhdfcbank")).isTrue()
        assertThat(repository.isP2PTransfer("john.doe@okaxis")).isTrue()

        // Commercial VPAs are NOT P2P
        assertThat(repository.isP2PTransfer("swiggy.orders@icici")).isFalse()
        assertThat(repository.isP2PTransfer("zomato.online@hdfcbank")).isFalse()
        assertThat(repository.isP2PTransfer("uber.india@axisbank")).isFalse()
    }

    @Test
    fun addCustomRule_createsHighConfidenceShortcut() = runTest {
        repository.addCustomRule("STARBUCKS", 101L)

        val rules = repository.getAllRules()
        assertThat(rules).hasSize(1)
        assertThat(rules[0].merchantNormalized).isEqualTo("STARBUCKS")
        assertThat(rules[0].categoryId).isEqualTo(101L)
        assertThat(rules[0].timesConfirmed).isEqualTo(5)

        val match = repository.findSmartMatch("STARBUCKS KORAMANGALA BANGALORE")
        assertThat(match).isEqualTo(101L)
    }

    @Test
    fun findSmartMatch_matchesExactAndContainedKeywords() = runTest {
        repository.addCustomRule("SWIGGY", 201L)
        repository.addCustomRule("UBER", 202L)

        // Exact match
        assertThat(repository.findSmartMatch("SWIGGY")).isEqualTo(201L)

        // Substring narration containment
        assertThat(repository.findSmartMatch("UPI/DR/123/SWIGGY BANGALORE/PAY")).isEqualTo(201L)
        assertThat(repository.findSmartMatch("UBER RIDES INDIA TECHNOLOGY")).isEqualTo(202L)

        // No match
        assertThat(repository.findSmartMatch("UNKNOWN VENDOR")).isNull()
    }

    @Test
    fun deleteRule_removesMapping() = runTest {
        repository.addCustomRule("FLIPKART", 301L)
        val rule = repository.getAllRules().first()

        repository.deleteRule(rule.id)
        assertThat(repository.getAllRules()).isEmpty()
    }

    private class FakeMerchantMapDao : MerchantMapDao {
        val items = mutableListOf<MerchantMapEntity>()
        private var nextId = 1L
        private val stateFlow = MutableStateFlow<List<MerchantMapEntity>>(emptyList())

        override suspend fun insertOrUpdate(entry: MerchantMapEntity): Long {
            val id = if (entry.id == 0L) nextId++ else entry.id
            val saved = entry.copy(id = id)
            items.removeAll { it.id == id || (it.merchantNormalized == entry.merchantNormalized && it.categoryId == entry.categoryId) }
            items.add(saved)
            stateFlow.value = items.toList()
            return id
        }

        override suspend fun findByMerchant(merchantNormalized: String): MerchantMapEntity? {
            return items.filter { it.merchantNormalized == merchantNormalized }
                .maxWithOrNull(compareByDescending<MerchantMapEntity> { it.timesConfirmed }.thenByDescending { it.lastUsedAt })
        }

        override suspend fun findByMerchantAndCategory(
            merchantNormalized: String,
            categoryId: Long
        ): MerchantMapEntity? {
            return items.find { it.merchantNormalized == merchantNormalized && it.categoryId == categoryId }
        }

        override suspend fun getMappingsForMerchant(merchantNormalized: String): List<MerchantMapEntity> {
            return items.filter { it.merchantNormalized == merchantNormalized }
        }

        override fun observeAll(): Flow<List<MerchantMapEntity>> = stateFlow

        override suspend fun getAllSync(): List<MerchantMapEntity> = items.toList()

        override suspend fun deleteById(id: Long) {
            items.removeAll { it.id == id }
            stateFlow.value = items.toList()
        }

        override suspend fun deleteByMerchant(merchantNormalized: String) {
            items.removeAll { it.merchantNormalized == merchantNormalized }
            stateFlow.value = items.toList()
        }
    }
}
