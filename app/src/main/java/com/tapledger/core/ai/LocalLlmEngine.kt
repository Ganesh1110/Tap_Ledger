package com.tapledger.core.ai

import android.content.Context
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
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

@Singleton
class LocalLlmEngine @Inject constructor() {

    /**
     * Resolves the .litertlm filename from Hugging Face's public model API, then streams
     * the file into app-private storage (files/ai_models/) with atomic rename.
     * Uses strictly integer Long/Int math (zero floating-point arithmetic).
     */
    suspend fun downloadModel(
        context: Context,
        tier: AiModelTier,
        onProgress: (ModelDownloadProgress) -> Unit
    ): File = withContext(Dispatchers.IO) {
        val fileName = resolveLitertlmFileName(tier)
        val downloadUrl = "https://huggingface.co/${tier.hfRepoId}/resolve/main/$fileName?download=true"

        val modelsDir = File(context.filesDir, "ai_models").apply { mkdirs() }
        val targetFile = File(modelsDir, fileName)
        val tempFile = File(modelsDir, "$fileName.part")

        if (targetFile.exists() && targetFile.length() > 1_000_000L) {
            val mb = targetFile.length() / (1024L * 1024L)
            onProgress(ModelDownloadProgress(mb, mb, 100))
            return@withContext targetFile
        }

        var connection: HttpURLConnection? = null
        try {
            connection = openFollowingRedirects(downloadUrl)
            val responseCode = connection.responseCode
            if (responseCode !in 200..299) {
                throw IllegalStateException("Download failed (HTTP $responseCode) for $fileName")
            }

            val totalBytes = connection.contentLengthLong.takeIf { it > 0L }
                ?: (tier.approxDownloadSizeMb.toLong() * 1024L * 1024L)
            val totalMb = (totalBytes / (1024L * 1024L)).coerceAtLeast(1L)

            var downloadedBytes = 0L
            var lastReportedPercent = -1

            connection.inputStream.use { input ->
                tempFile.outputStream().use { output ->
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
        } catch (e: CancellationException) {
            tempFile.delete()
            throw e
        } catch (e: Exception) {
            tempFile.delete()
            throw e
        } finally {
            connection?.disconnect()
        }
    }

    private fun resolveLitertlmFileName(tier: AiModelTier): String {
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
                            if (rfilename.endsWith(".litertlm", ignoreCase = true) &&
                                !rfilename.contains("-web.litertlm", ignoreCase = true)
                            ) {
                                candidates.add(rfilename)
                            }
                        }
                        candidates.firstOrNull() ?: tier.suggestedFileName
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

    private fun openFollowingRedirects(urlStr: String, maxRedirects: Int = 5): HttpURLConnection {
        var currentUrl = urlStr
        repeat(maxRedirects) {
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 20_000
                readTimeout = 60_000
                setRequestProperty("User-Agent", "TapLedger-Android/1.2")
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

    /**
     * Runs real on-device inference via LiteRT-LM on a downloaded .litertlm model file.
     */
    fun generateResponseStream(modelPath: String, prompt: String): Flow<String> = flow {
        val engineConfig = EngineConfig(modelPath = modelPath)
        Engine(engineConfig).use { engine ->
            engine.initialize()
            engine.createConversation().use { conversation ->
                val result = conversation.sendMessage(prompt)
                emit(result.toString())
            }
        }
    }.flowOn(Dispatchers.IO)
}
