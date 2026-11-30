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
    val recommendedBadge: String
) {
    NANO(
        title = "Nano",
        modelName = "Qwen 2.5 0.5B / SmolLM2 360M",
        parameterCount = "0.5B params (INT4)",
        approxDownloadSizeMb = 180,
        minRamGb = 3,
        description = "Instant (<100ms) on-device transaction parsing and merchant cleanup with ultra-low battery usage.",
        recommendedBadge = "Budget & Compact (3-4 GB RAM)"
    ),
    BALANCED(
        title = "Balanced",
        modelName = "Qwen 2.5 1.5B / SmolLM2 1.7B",
        parameterCount = "1.5B params (INT4)",
        approxDownloadSizeMb = 750,
        minRamGb = 6,
        description = "Natural language conversation, complex bill split parsing, and smart auto-categorization.",
        recommendedBadge = "Recommended for most devices (6-8 GB RAM)"
    ),
    PRO(
        title = "Pro",
        modelName = "Gemma 2 2B / Llama 3.2 3B",
        parameterCount = "2-3B params (INT4)",
        approxDownloadSizeMb = 1600,
        minRamGb = 8,
        description = "Deep financial insights, monthly cashflow reasoning, and budget forecasting.",
        recommendedBadge = "Flagship Devices (8+ GB RAM)"
    )
}

data class DeviceHardwareProfile(
    val totalRamGb: Int,
    val availableStorageGb: Int,
    val cpuCores: Int,
    val recommendedTier: AiModelTier
)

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

        val recommended = when {
            ramGb >= 7 -> AiModelTier.BALANCED
            ramGb >= 5 -> AiModelTier.BALANCED
            else -> AiModelTier.NANO
        }

        return DeviceHardwareProfile(
            totalRamGb = ramGb,
            availableStorageGb = freeStorageGb,
            cpuCores = cores,
            recommendedTier = recommended
        )
    }
}
