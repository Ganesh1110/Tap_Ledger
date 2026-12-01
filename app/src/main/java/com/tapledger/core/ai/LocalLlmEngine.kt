package com.tapledger.core.ai

import android.content.Context
import com.tapledger.core.ai.engine.LocalAIEngine
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import javax.inject.Inject
import javax.inject.Singleton
import kotlin.coroutines.coroutineContext

data class ModelDownloadProgress(
    val downloadedMb: Long,
    val totalMb: Long,
    val percent: Int
)

sealed interface ModelDownloadState {
    data object Idle : ModelDownloadState
    data class Downloading(
        val tier: AiModelTier,
        val downloadedMb: Long,
        val totalMb: Long,
        val percent: Int,
        val statusMessage: String
    ) : ModelDownloadState
    data class Completed(
        val tier: AiModelTier,
        val file: File
    ) : ModelDownloadState
    data class Failed(
        val tier: AiModelTier,
        val message: String
    ) : ModelDownloadState
    data object Cancelled : ModelDownloadState
}

/**
 * Resumable HTTPS GGUF model downloader for Hugging Face repositories.
 * Inference execution is delegated to [LocalAIEngine] (llama.cpp).
 */
@Singleton
class LocalLlmEngine @Inject constructor(
    private val localAIEngine: LocalAIEngine
) {

    private val downloadScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var downloadJob: Job? = null

    private val _downloadState = MutableStateFlow<ModelDownloadState>(ModelDownloadState.Idle)
    val downloadState: StateFlow<ModelDownloadState> = _downloadState.asStateFlow()

    fun startDownload(context: Context, tier: AiModelTier) {
        if (_downloadState.value is ModelDownloadState.Downloading) return

        val appContext = context.applicationContext
        downloadJob?.cancel()
        downloadJob = downloadScope.launch {
            _downloadState.value = ModelDownloadState.Downloading(
                tier = tier,
                downloadedMb = 0L,
                totalMb = tier.approxDownloadSizeMb.toLong(),
                percent = 0,
                statusMessage = "Connecting to Hugging Face (${tier.modelName})..."
            )
            try {
                val file = downloadModel(appContext, tier) { progress ->
                    _downloadState.value = ModelDownloadState.Downloading(
                        tier = tier,
                        downloadedMb = progress.downloadedMb,
                        totalMb = progress.totalMb,
                        percent = progress.percent,
                        statusMessage = "Downloading ${tier.title}: ${progress.downloadedMb} / ${progress.totalMb} MB"
                    )
                }
                _downloadState.value = ModelDownloadState.Completed(tier, file)
            } catch (_: CancellationException) {
                _downloadState.value = ModelDownloadState.Cancelled
            } catch (e: Throwable) {
                _downloadState.value = ModelDownloadState.Failed(
                    tier = tier,
                    message = e.message ?: "Check internet connection"
                )
            }
        }
    }

    fun cancelDownload(context: Context, deletePartial: Boolean = false) {
        downloadJob?.cancel()
        downloadJob = null
        if (deletePartial) {
            val modelsDir = File(context.applicationContext.filesDir, "ai_models")
            modelsDir.listFiles()?.filter { it.name.endsWith(".part") }?.forEach { it.delete() }
        }
        _downloadState.value = ModelDownloadState.Cancelled
    }

    fun resetDownloadState() {
        if (_downloadState.value !is ModelDownloadState.Downloading) {
            _downloadState.value = ModelDownloadState.Idle
        }
    }

    suspend fun releaseEngine() {
        localAIEngine.close()
    }

    suspend fun downloadModel(
        context: Context,
        tier: AiModelTier,
        onProgress: (ModelDownloadProgress) -> Unit
    ): File = withContext(Dispatchers.IO) {
        val fileName = resolveGgufFileName(tier)
        val downloadUrl = "https://huggingface.co/${tier.hfRepoId}/resolve/main/$fileName?download=true"

        val modelsDir = File(context.filesDir, "ai_models").apply { mkdirs() }
        val targetFile = File(modelsDir, fileName)
        val tempFile = File(modelsDir, "$fileName.part")

        if (targetFile.exists() && targetFile.length() > 1_000_000L) {
            val mb = targetFile.length() / (1024L * 1024L)
            onProgress(ModelDownloadProgress(mb, mb, 100))
            return@withContext targetFile
        }

        val existingBytes = if (tempFile.exists()) tempFile.length() else 0L
        var connection: HttpURLConnection? = null
        try {
            connection = openFollowingRedirects(downloadUrl, rangeStart = existingBytes)
            val responseCode = connection.responseCode

            if (responseCode == 416 && existingBytes > 0L) {
                tempFile.delete()
                connection.disconnect()
                connection = openFollowingRedirects(downloadUrl, rangeStart = 0L)
            }

            val finalCode = connection.responseCode
            if (finalCode !in 200..299) {
                throw IllegalStateException("Download failed (HTTP $finalCode) for $fileName")
            }

            val isResuming = finalCode == HttpURLConnection.HTTP_PARTIAL && existingBytes > 0L
            val contentLength = connection.contentLengthLong
            val totalBytes = when {
                isResuming && contentLength > 0L -> existingBytes + contentLength
                contentLength > 0L -> contentLength
                else -> tier.approxDownloadSizeMb.toLong() * 1024L * 1024L
            }
            val totalMb = (totalBytes / (1024L * 1024L)).coerceAtLeast(1L)

            var downloadedBytes = if (isResuming) existingBytes else 0L
            var lastReportedPercent = -1

            connection.inputStream.use { input ->
                FileOutputStream(tempFile, isResuming).use { output ->
                    val buffer = ByteArray(64 * 1024)
                    while (true) {
                        coroutineContext.ensureActive()
                        val read = input.read(buffer)
                        if (read == -1) break
                        output.write(buffer, 0, read)
                        downloadedBytes += read

                        val percent = ((downloadedBytes * 100L) / totalBytes).toInt().coerceIn(0, 99)
                        if (percent != lastReportedPercent) {
                            lastReportedPercent = percent
                            val downloadedMb = downloadedBytes / (1024L * 1024L)
                            onProgress(ModelDownloadProgress(downloadedMb, totalMb, percent))
                        }
                    }
                    output.flush()
                }
            }

            if (targetFile.exists()) targetFile.delete()
            if (!tempFile.renameTo(targetFile)) {
                tempFile.copyTo(targetFile, overwrite = true)
                tempFile.delete()
            }

            val finalMb = targetFile.length() / (1024L * 1024L)
            onProgress(ModelDownloadProgress(finalMb, finalMb, 100))
            targetFile
        } finally {
            connection?.disconnect()
        }
    }

    private fun resolveGgufFileName(tier: AiModelTier): String {
        return try {
            val apiUrl = "https://huggingface.co/api/models/${tier.hfRepoId}"
            val conn = (URL(apiUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = 15_000
                readTimeout = 15_000
                setRequestProperty("Accept", "application/json")
            }
            conn.useDisconnect {
                if (conn.responseCode in 200..299) {
                    val json = conn.inputStream.bufferedReader().use { it.readText() }
                    val siblings = JSONObject(json).optJSONArray("siblings")
                    if (siblings != null) {
                        val candidates = mutableListOf<String>()
                        for (i in 0 until siblings.length()) {
                            val rfilename = siblings.optJSONObject(i)?.optString("rfilename").orEmpty()
                            if (rfilename.endsWith(".gguf", ignoreCase = true)) {
                                candidates.add(rfilename)
                            }
                        }
                        selectBestGgufCandidate(candidates, tier.suggestedFileName)
                    } else {
                        tier.suggestedFileName
                    }
                } else {
                    tier.suggestedFileName
                }
            }
        } catch (_: Exception) {
            tier.suggestedFileName
        }
    }

    private fun openFollowingRedirects(
        urlStr: String,
        rangeStart: Long = 0L,
        maxRedirects: Int = 5
    ): HttpURLConnection {
        var currentUrl = urlStr
        repeat(maxRedirects) {
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 20_000
                readTimeout = 60_000
                setRequestProperty("User-Agent", "TapLedger-Android/1.2")
                if (rangeStart > 0L) {
                    setRequestProperty("Range", "bytes=$rangeStart-")
                }
            }
            val code = conn.responseCode
            if (code == HttpURLConnection.HTTP_MOVED_PERM ||
                code == HttpURLConnection.HTTP_MOVED_TEMP ||
                code == HttpURLConnection.HTTP_SEE_OTHER ||
                code == 307 ||
                code == 308
            ) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) {
                    throw IllegalStateException("Redirect without Location header")
                }
                currentUrl = URL(URL(currentUrl), location).toString()
            } else {
                return conn
            }
        }
        throw IllegalStateException("Too many HTTP redirects")
    }

    private inline fun <T> HttpURLConnection.useDisconnect(block: () -> T): T {
        return try {
            block()
        } finally {
            disconnect()
        }
    }

    companion object {
        internal fun selectBestGgufCandidate(
            candidates: List<String>,
            suggestedFileName: String
        ): String {
            if (candidates.isEmpty()) return suggestedFileName
            if (candidates.contains(suggestedFileName)) return suggestedFileName

            val preferred = candidates.firstOrNull { name ->
                val lower = name.lowercase()
                lower.contains("q4_k_m") || lower.contains("q4_k_s") || lower.contains("q4_0") || lower.contains("q8_0")
            }
            return preferred ?: candidates.first()
        }
    }
}
