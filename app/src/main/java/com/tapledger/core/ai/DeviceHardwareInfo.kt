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
        modelName = "SmolLM2 360M Instruct (.gguf)",
        parameterCount = "360M params (Q8_0)",
        approxDownloadSizeMb = 386,
        minRamGb = 3,
        description = "Ultra-fast on-device inference for budget devices and low battery usage.",
        recommendedBadge = "Compact & Fast (3-5 GB RAM)",
        hfRepoId = "HuggingFaceTB/SmolLM2-360M-Instruct-GGUF",
        downloadUrl = "https://huggingface.co/HuggingFaceTB/SmolLM2-360M-Instruct-GGUF/tree/main",
        suggestedFileName = "smollm2-360m-instruct-q8_0.gguf"
    ),
    BALANCED(
        title = "Balanced",
        modelName = "Qwen 2.5 1.5B Instruct (.gguf)",
        parameterCount = "1.5B params (Q4_K_M)",
        approxDownloadSizeMb = 986,
        minRamGb = 6,
        description = "Fast 4-bit quantized assistant for spending analysis, budgeting, and Q&A.",
        recommendedBadge = "Recommended for most devices (6+ GB RAM)",
        hfRepoId = "Qwen/Qwen2.5-1.5B-Instruct-GGUF",
        downloadUrl = "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/tree/main",
        suggestedFileName = "qwen2.5-1.5b-instruct-q4_k_m.gguf"
    ),
    PRO(
        title = "Pro",
        modelName = "Qwen 2.5 3B Instruct (.gguf)",
        parameterCount = "3B params (Q4_K_M)",
        approxDownloadSizeMb = 1930,
        minRamGb = 8,
        description = "Higher-capacity 3B model for deeper cashflow reasoning on flagship phones.",
        recommendedBadge = "Flagship Devices (8+ GB RAM)",
        hfRepoId = "Qwen/Qwen2.5-3B-Instruct-GGUF",
        downloadUrl = "https://huggingface.co/Qwen/Qwen2.5-3B-Instruct-GGUF/tree/main",
        suggestedFileName = "qwen2.5-3b-instruct-q4_k_m.gguf"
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
     * Selects the most suitable GGUF model tier for the device based on RAM,
     * available storage (~2x model size headroom), and CPU core count.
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
            totalRamGb >= 6 && availableStorageGb >= 3 && cpuCores >= 6 -> AiModelTier.BALANCED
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
            recommended == AiModelTier.BALANCED -> "Balanced (Qwen 2.5 1.5B Q4_K_M) fits your ${ramGb} GB RAM & ${freeStorageGb} GB free storage."
            else -> "Nano (SmolLM2 360M Q8_0) recommended for fast, low-memory inference on your device."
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
