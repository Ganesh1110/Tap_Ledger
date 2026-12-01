package com.tapledger.core.ai

import android.content.Context
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.SamplerConfig
import com.tapledger.core.preferences.AiBackendPreference
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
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

@Singleton
class LocalLlmEngine @Inject constructor() {

    private val downloadScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private var downloadJob: Job? = null

    private val _downloadState = MutableStateFlow<ModelDownloadState>(ModelDownloadState.Idle)
    val downloadState: StateFlow<ModelDownloadState> = _downloadState.asStateFlow()

    private val engineMutex = Mutex()
    private val inferenceMutex = Mutex()
    private var cachedEngine: Engine? = null
    private var cachedModelPath: String? = null
    private var cachedBackendPref: AiBackendPreference? = null
    private var activeConversation: Conversation? = null

    private val _activeBackend = MutableStateFlow<String?>(null)
    val activeBackend: StateFlow<String?> = _activeBackend.asStateFlow()

    /**
     * Starts or resumes a model download in an application-scoped coroutine so navigating
     * away from the settings screen does not abort the download or waste data.
     */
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

    /**
     * Resolves the .litertlm filename from Hugging Face's public model API, then streams
     * the file into app-private storage (files/ai_models/) with HTTP Range resume support
     * and atomic rename.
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

        val existingBytes = if (tempFile.exists()) tempFile.length() else 0L
        var connection: HttpURLConnection? = null
        try {
            connection = openFollowingRedirects(downloadUrl, rangeStart = existingBytes)
            val responseCode = connection.responseCode

            // If server says 416 Range Not Satisfiable, the partial file may already be complete or stale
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
                        selectBestLitertlmCandidate(candidates, tier.suggestedFileName)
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

    /**
     * Initializes (or reuses cached) LiteRT-LM Engine and streams generated tokens
     * using Conversation.sendMessageAsync(prompt). Serialized with [inferenceMutex]
     * because LiteRT-LM only supports one active session at a time.
     */
    fun generateResponseStream(
        context: Context,
        modelPath: String,
        prompt: String,
        backendPreference: AiBackendPreference = AiBackendPreference.AUTO,
        systemInstruction: String? = null
    ): Flow<String> = flow {
        val modelFile = File(modelPath)
        require(modelFile.exists() && modelFile.length() > 1_000_000L) {
            "Model file is missing or incomplete (${modelFile.name}). Please re-download."
        }

        val appContext = context.applicationContext
        inferenceMutex.withLock {
            closeActiveConversationLocked()

            val conversation = createConversationWithRecovery(
                appContext = appContext,
                modelPath = modelPath,
                backendPreference = backendPreference,
                systemInstruction = systemInstruction
            )
            activeConversation = conversation
            try {
                val accumulated = StringBuilder()
                conversation.sendMessageAsync(prompt).collect { message ->
                    val chunk = message.toString()
                    if (chunk.isNotEmpty()) {
                        accumulated.append(chunk)
                        emit(accumulated.toString())
                    }
                }
                if (accumulated.isEmpty()) {
                    emit("(Model returned an empty response)")
                }
            } finally {
                closeActiveConversationLocked()
            }
        }
    }.flowOn(Dispatchers.IO)

    private fun buildConversationConfig(systemInstruction: String? = null): ConversationConfig = ConversationConfig(
        systemInstruction = Contents.of(
            systemInstruction ?: "You are TapLedger's concise offline financial assistant. Answer briefly and directly."
        ),
        samplerConfig = SamplerConfig(
            topK = 40,
            topP = 0.95,
            temperature = 0.2
        )
    )

    private suspend fun createConversationWithRecovery(
        appContext: Context,
        modelPath: String,
        backendPreference: AiBackendPreference,
        systemInstruction: String?
    ): Conversation {
        val engine = getOrCreateEngine(appContext, modelPath, backendPreference, forceRecreate = false)
        val convConfig = buildConversationConfig(systemInstruction)
        return try {
            engine.createConversation(convConfig)
        } catch (e: Throwable) {
            val msg = e.message.orEmpty()
            if (msg.contains("session already exists", ignoreCase = true) ||
                msg.contains("FAILED_PRECONDITION", ignoreCase = true)
            ) {
                val freshEngine = getOrCreateEngine(appContext, modelPath, backendPreference, forceRecreate = true)
                freshEngine.createConversation(convConfig)
            } else {
                throw e
            }
        }
    }

    suspend fun preloadEngine(
        context: Context,
        modelPath: String,
        backendPreference: AiBackendPreference = AiBackendPreference.AUTO
    ) {
        val modelFile = File(modelPath)
        if (!modelFile.exists() || modelFile.length() <= 1_000_000L) return
        withContext(Dispatchers.IO) {
            runCatching { getOrCreateEngine(context.applicationContext, modelPath, backendPreference, forceRecreate = false) }
        }
    }

    private fun closeActiveConversationLocked() {
        activeConversation?.let { conv ->
            runCatching { conv.cancelProcess() }
            runCatching { conv.close() }
        }
        activeConversation = null
    }

    fun cancelActiveInference() {
        runCatching { activeConversation?.cancelProcess() }
    }

    private suspend fun getOrCreateEngine(
        appContext: Context,
        modelPath: String,
        backendPreference: AiBackendPreference = AiBackendPreference.AUTO,
        forceRecreate: Boolean = false
    ): Engine {
        return engineMutex.withLock {
            val existing = cachedEngine
            if (!forceRecreate && existing != null &&
                cachedModelPath == modelPath &&
                cachedBackendPref == backendPreference &&
                existing.isInitialized()
            ) {
                return@withLock existing
            }

            closeActiveConversationLocked()
            runCatching { existing?.close() }
            cachedEngine = null
            cachedModelPath = null
            cachedBackendPref = null

            val cacheDir = File(appContext.cacheDir, "litertlm_cache").apply { mkdirs() }.absolutePath
            val cpuThreads = Runtime.getRuntime().availableProcessors().coerceIn(2, 4)

            val (engine, backendLabel) = when (backendPreference) {
                AiBackendPreference.CPU -> {
                    val cpuEngine = Engine(
                        EngineConfig(
                            modelPath = modelPath,
                            backend = Backend.CPU(numOfThreads = cpuThreads),
                            maxNumTokens = 512,
                            cacheDir = cacheDir
                        )
                    )
                    cpuEngine.initialize()
                    cpuEngine to "CPU ($cpuThreads threads)"
                }
                AiBackendPreference.GPU -> {
                    val gpuEngine = Engine(
                        EngineConfig(
                            modelPath = modelPath,
                            backend = Backend.GPU(),
                            maxNumTokens = 512,
                            cacheDir = cacheDir
                        )
                    )
                    gpuEngine.initialize()
                    gpuEngine to "GPU"
                }
                AiBackendPreference.AUTO -> {
                    try {
                        val gpuEngine = Engine(
                            EngineConfig(
                                modelPath = modelPath,
                                backend = Backend.GPU(),
                                maxNumTokens = 512,
                                cacheDir = cacheDir
                            )
                        )
                        gpuEngine.initialize()
                        gpuEngine to "GPU"
                    } catch (_: Throwable) {
                        val cpuEngine = Engine(
                            EngineConfig(
                                modelPath = modelPath,
                                backend = Backend.CPU(numOfThreads = cpuThreads),
                                maxNumTokens = 512,
                                cacheDir = cacheDir
                            )
                        )
                        cpuEngine.initialize()
                        cpuEngine to "CPU ($cpuThreads threads)"
                    }
                }
            }

            cachedEngine = engine
            cachedModelPath = modelPath
            cachedBackendPref = backendPreference
            _activeBackend.value = backendLabel
            engine
        }
    }

    suspend fun releaseEngine() {
        engineMutex.withLock {
            closeActiveConversationLocked()
            runCatching { cachedEngine?.close() }
            cachedEngine = null
            cachedModelPath = null
            cachedBackendPref = null
            _activeBackend.value = null
        }
    }

    companion object {
        internal fun selectBestLitertlmCandidate(
            candidates: List<String>,
            suggestedFileName: String
        ): String {
            if (candidates.isEmpty()) return suggestedFileName
            if (candidates.contains(suggestedFileName)) return suggestedFileName

            // Prefer quantized mobile variants (q4/int4/q8/int8) over full-precision models
            val preferred = candidates.firstOrNull { name ->
                val lower = name.lowercase()
                lower.contains("q4") || lower.contains("int4") || lower.contains("q8") || lower.contains("int8")
            }
            return preferred ?: candidates.first()
        }
    }
}
