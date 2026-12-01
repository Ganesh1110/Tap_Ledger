package com.tapledger.core.ai

import android.app.ActivityManager
import android.content.Context
import android.os.Environment
import android.os.StatFs

enum class AiModelTier(
    val title: String,
    val modelName: String,
    val parameterCount: String,
    val approxDownloadSizeMb: Int,
    val minRamGb: Int,
    val description: String,
    val recommendedBadge: String,
    val hfRepoId: String,
    val downloadUrl: String,
    val suggestedFileName: String
) {
    NANO(
        title = "Nano",
        modelName = "SmolLM2 360M Instruct (.litertlm)",
        parameterCount = "360M params (INT8)",
        approxDownloadSizeMb = 360,
        minRamGb = 3,
        description = "Instant on-device transaction parsing and merchant cleanup with ultra-low battery usage.",
        recommendedBadge = "Budget & Compact (3-4 GB RAM)",
        hfRepoId = "litert-community/SmolLM2-360M-Instruct",
        downloadUrl = "https://huggingface.co/litert-community/SmolLM2-360M-Instruct/tree/main",
        suggestedFileName = "SmolLM2_360M_instruct.litertlm"
    ),
    BALANCED(
        title = "Balanced",
        modelName = "Qwen 2.5 1.5B Instruct (.litertlm)",
        parameterCount = "1.5B params (Q8)",
        approxDownloadSizeMb = 1550,
        minRamGb = 6,
        description = "Natural language conversation, complex bill split parsing, and smart auto-categorization.",
        recommendedBadge = "Recommended for most devices (6-8 GB RAM)",
        hfRepoId = "litert-community/Qwen2.5-1.5B-Instruct",
        downloadUrl = "https://huggingface.co/litert-community/Qwen2.5-1.5B-Instruct/tree/main",
        suggestedFileName = "Qwen2.5-1.5B-Instruct_multi-prefill-seq_q8_ekv4096.litertlm"
    ),
    PRO(
        title = "Pro",
        modelName = "Gemma 4 E2B IT (.litertlm)",
        parameterCount = "2B Effective (INT2/4/8)",
        approxDownloadSizeMb = 1900,
        minRamGb = 8,
        description = "Google's Gemma 4 mobile model for deep financial insights, cashflow reasoning, and budgeting.",
        recommendedBadge = "Flagship Devices (8+ GB RAM)",
        hfRepoId = "litert-community/gemma-4-E2B-it-litert-lm",
        downloadUrl = "https://huggingface.co/litert-community/gemma-4-E2B-it-litert-lm/tree/main",
        suggestedFileName = "gemma-4-E2B-it.litertlm"
    )
}

data class DeviceHardwareProfile(
    val totalRamGb: Int,
    val availableStorageGb: Int,
    val cpuCores: Int,
    val recommendedTier: AiModelTier,
    val isDeviceSupported: Boolean = true,
    val recommendationReason: String = ""
)

object AdaptiveModelSelector {

    /**
     * Selects the most suitable model tier for the device based on RAM, available storage
     * (requiring ~2x model size headroom), and CPU core count.
     * Never auto-recommends the Pro (E2B) upgrade on constrained devices.
     */
    fun assess(
        totalRamGb: Int,
        availableStorageGb: Int,
        cpuCores: Int
    ): Pair<AiModelTier, Boolean> {
        if (totalRamGb < 3 || availableStorageGb < 1) {
            return AiModelTier.NANO to false
        }
        val tier = when {
            totalRamGb >= 6 && availableStorageGb >= 4 && cpuCores >= 6 -> AiModelTier.BALANCED
            else -> AiModelTier.NANO
        }
        return tier to true
    }

    fun canFitStorage(tier: AiModelTier, availableStorageGb: Int): Boolean {
        val requiredGb = ((tier.approxDownloadSizeMb * 2L) / 1024L).coerceAtLeast(1L).toInt()
        return availableStorageGb >= requiredGb
    }
}

object DeviceHardwareDetector {
    fun detect(context: Context): DeviceHardwareProfile {
        val actManager = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        actManager?.getMemoryInfo(memInfo)
        val ramBytes = memInfo.totalMem
        val ramGb = ((ramBytes / (1024L * 1024L * 1024L)).toInt()).coerceAtLeast(1)

        val stat = StatFs(Environment.getDataDirectory().path)
        val freeBytes = stat.availableBlocksLong * stat.blockSizeLong
        val freeStorageGb = (freeBytes / (1024L * 1024L * 1024L)).toInt()

        val cores = Runtime.getRuntime().availableProcessors()
        val (recommended, supported) = AdaptiveModelSelector.assess(ramGb, freeStorageGb, cores)
        val reason = when {
            !supported -> "Insufficient RAM ($ramGb GB) or free storage ($freeStorageGb GB) for on-device AI."
            recommended == AiModelTier.BALANCED -> "Balanced (1.5B) fits your ${ramGb} GB RAM & ${freeStorageGb} GB free storage."
            else -> "Nano (360M) recommended for fast, low-memory inference on your device."
        }

        return DeviceHardwareProfile(
            totalRamGb = ramGb,
            availableStorageGb = freeStorageGb,
            cpuCores = cores,
            recommendedTier = recommended,
            isDeviceSupported = supported,
            recommendationReason = reason
        )
    }
}
