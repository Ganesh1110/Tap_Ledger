package com.tapledger.data.backup

import android.content.Context
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.security.SecureRandom
import javax.inject.Inject
import javax.inject.Singleton

data class AutoBackupInfo(
    val file: File,
    val timestamp: Long,
    val sizeBytes: Long
)

@Singleton
class AutoBackupManager @Inject constructor(
    @ApplicationContext private val context: Context,
    private val backupManager: BackupManager
) {
    private val prefs = context.getSharedPreferences("tapledger_auto_backup", Context.MODE_PRIVATE)
    private val backupDir = File(context.filesDir, "auto_backups")
    private val maxRollingBackups = 3
    private val minimumIntervalMillis = 4 * 3600 * 1000L // 4 hours

    init {
        if (!backupDir.exists()) {
            backupDir.mkdirs()
        }
    }

    private fun getOrCreateDeviceBackupKey(): String {
        var key = prefs.getString("backup_device_key", null)
        if (key.isNullOrBlank()) {
            val random = SecureRandom()
            val bytes = ByteArray(24)
            random.nextBytes(bytes)
            key = android.util.Base64.encodeToString(bytes, android.util.Base64.NO_WRAP)
            prefs.edit().putString("backup_device_key", key).apply()
        }
        return key
    }

    /**
     * Executes a silent local encrypted snapshot if interval elapsed or forced.
     * Retains the newest 3 rolling encrypted backups.
     */
    suspend fun triggerSilentAutoBackup(force: Boolean = false): Result<File?> = withContext(Dispatchers.IO) {
        try {
            val lastTime = prefs.getLong("last_backup_time", 0L)
            val now = System.currentTimeMillis()

            if (!force && (now - lastTime) < minimumIntervalMillis && getAutoBackups().isNotEmpty()) {
                return@withContext Result.success(getAutoBackups().firstOrNull()?.file)
            }

            backupDir.mkdirs()
            val targetFile = File(backupDir, "autobackup_$now.tapledger")
            val secret = getOrCreateDeviceBackupKey()

            val result = backupManager.createEncryptedBackup(targetFile, secret)
            if (result.isFailure) {
                return@withContext Result.failure(result.exceptionOrNull() ?: Exception("Auto-backup failed"))
            }

            prefs.edit().putLong("last_backup_time", now).apply()

            // Prune old backups, retain newest 3
            pruneOldBackups()

            Result.success(targetFile)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun getAutoBackups(): List<AutoBackupInfo> {
        if (!backupDir.exists()) return emptyList()
        val files = backupDir.listFiles { file -> file.extension == "tapledger" } ?: return emptyList()

        return files.map { file ->
            val timestamp = file.nameWithoutExtension.removePrefix("autobackup_").toLongOrNull()
                ?: file.lastModified()
            AutoBackupInfo(
                file = file,
                timestamp = timestamp,
                sizeBytes = file.length()
            )
        }.sortedByDescending { it.timestamp }
    }

    suspend fun restoreFromAutoBackup(file: File): Result<Unit> = withContext(Dispatchers.IO) {
        val secret = getOrCreateDeviceBackupKey()
        backupManager.restoreBackup(file, secret)
    }

    suspend fun restoreLatestAutoBackup(): Result<Unit> = withContext(Dispatchers.IO) {
        val latest = getAutoBackups().firstOrNull()
            ?: return@withContext Result.failure(IllegalStateException("No auto-backup snapshots available"))
        restoreFromAutoBackup(latest.file)
    }

    private fun pruneOldBackups() {
        val backups = getAutoBackups()
        if (backups.size > maxRollingBackups) {
            val toDelete = backups.drop(maxRollingBackups)
            for (item in toDelete) {
                item.file.delete()
            }
        }
    }
}
