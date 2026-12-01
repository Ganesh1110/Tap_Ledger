#include <jni.h>
#include <android/log.h>
#include "llama.h"

#include <atomic>
#include <cstring>
#include <string>
#include <vector>

#define LOG_TAG "TapLedgerLlama"
#define LOGI(...) __android_log_print(ANDROID_LOG_INFO, LOG_TAG, __VA_ARGS__)
#define LOGE(...) __android_log_print(ANDROID_LOG_ERROR, LOG_TAG, __VA_ARGS__)

namespace {

struct LlamaSession {
    llama_model * model = nullptr;
    llama_context * ctx = nullptr;
    llama_sampler * sampler = nullptr;
    std::atomic<bool> cancelled{false};
};

std::string format_chat_prompt(
    const llama_model * model,
    const std::string & system_prompt,
    const std::string & user_prompt
) {
    const char * tmpl = llama_model_chat_template(model, nullptr);
    std::vector<llama_chat_message> messages;
    if (!system_prompt.empty()) {
        messages.push_back({"system", system_prompt.c_str()});
    }
    messages.push_back({"user", user_prompt.c_str()});

    int32_t needed = llama_chat_apply_template(tmpl, messages.data(), messages.size(), true, nullptr, 0);
    if (needed <= 0) {
        // Fallback plain prompt if model has no built-in template
        if (system_prompt.empty()) return user_prompt;
        return system_prompt + "\n\nUser: " + user_prompt + "\nAssistant:";
    }

    std::vector<char> buf(static_cast<size_t>(needed) + 1);
    int32_t written = llama_chat_apply_template(
        tmpl, messages.data(), messages.size(), true, buf.data(), static_cast<int32_t>(buf.size())
    );
    if (written <= 0) {
        return user_prompt;
    }
    return std::string(buf.data(), static_cast<size_t>(written));
}

} // namespace

extern "C" {

JNIEXPORT jlong JNICALL
Java_com_tapledger_core_ai_engine_LlamaCppBridge_nativeLoadModel(
    JNIEnv * env,
    jobject /* thiz */,
    jstring jModelPath,
    jint nCtx,
    jint nThreads
) {
    const char * modelPath = env->GetStringUTFChars(jModelPath, nullptr);
    if (!modelPath) return 0L;

    llama_backend_init();

    llama_model_params mparams = llama_model_default_params();
    llama_model * model = llama_model_load_from_file(modelPath, mparams);
    env->ReleaseStringUTFChars(jModelPath, modelPath);

    if (!model) {
        LOGE("Failed to load GGUF model");
        return 0L;
    }

    llama_context_params cparams = llama_context_default_params();
    cparams.n_ctx = static_cast<uint32_t>(nCtx > 0 ? nCtx : 1024);
    cparams.n_batch = 256;
    cparams.n_threads = nThreads > 0 ? nThreads : 4;
    cparams.n_threads_batch = cparams.n_threads;

    llama_context * ctx = llama_init_from_model(model, cparams);
    if (!ctx) {
        LOGE("Failed to create llama_context");
        llama_model_free(model);
        return 0L;
    }

    llama_sampler_chain_params sparams = llama_sampler_chain_default_params();
    llama_sampler * sampler = llama_sampler_chain_init(sparams);
    llama_sampler_chain_add(sampler, llama_sampler_init_top_k(40));
    llama_sampler_chain_add(sampler, llama_sampler_init_top_p(0.95f, 1));
    llama_sampler_chain_add(sampler, llama_sampler_init_temp(0.2f));
    llama_sampler_chain_add(sampler, llama_sampler_init_dist(LLAMA_DEFAULT_SEED));

    auto * session = new LlamaSession();
    session->model = model;
    session->ctx = ctx;
    session->sampler = sampler;
    session->cancelled.store(false);

    LOGI("Loaded GGUF model (n_ctx=%u, threads=%d)", cparams.n_ctx, cparams.n_threads);
    return reinterpret_cast<jlong>(session);
}

JNIEXPORT jint JNICALL
Java_com_tapledger_core_ai_engine_LlamaCppBridge_nativeGenerateStream(
    JNIEnv * env,
    jobject /* thiz */,
    jlong handle,
    jstring jSystemPrompt,
    jstring jUserPrompt,
    jint maxTokens,
    jobject callback
) {
    auto * session = reinterpret_cast<LlamaSession *>(handle);
    if (!session || !session->model || !session->ctx || !session->sampler) {
        return -1;
    }

    session->cancelled.store(false);
    llama_memory_clear(llama_get_memory(session->ctx), true);
    llama_sampler_reset(session->sampler);

    const char * sysChars = jSystemPrompt ? env->GetStringUTFChars(jSystemPrompt, nullptr) : nullptr;
    const char * usrChars = env->GetStringUTFChars(jUserPrompt, nullptr);
    std::string sysPrompt = sysChars ? sysChars : "";
    std::string usrPrompt = usrChars ? usrChars : "";
    if (sysChars) env->ReleaseStringUTFChars(jSystemPrompt, sysChars);
    if (usrChars) env->ReleaseStringUTFChars(jUserPrompt, usrChars);

    std::string formatted = format_chat_prompt(session->model, sysPrompt, usrPrompt);
    const llama_vocab * vocab = llama_model_get_vocab(session->model);

    int32_t n_prompt = -llama_tokenize(
        vocab, formatted.c_str(), static_cast<int32_t>(formatted.size()), nullptr, 0, true, true
    );
    if (n_prompt <= 0) {
        LOGE("Tokenization failed");
        return -2;
    }

    std::vector<llama_token> tokens(static_cast<size_t>(n_prompt));
    if (llama_tokenize(
            vocab,
            formatted.c_str(),
            static_cast<int32_t>(formatted.size()),
            tokens.data(),
            static_cast<int32_t>(tokens.size()),
            true,
            true
        ) < 0) {
        LOGE("Tokenization buffer mismatch");
        return -2;
    }

    jclass cbClass = env->GetObjectClass(callback);
    jmethodID onTokenMethod = env->GetMethodID(cbClass, "onToken", "(Ljava/lang/String;)V");
    if (!onTokenMethod) {
        LOGE("Could not find onToken(String) callback");
        return -3;
    }

    // Prefill prompt in chunks of n_batch (256)
    const int32_t batchSize = 256;
    for (int32_t offset = 0; offset < n_prompt; offset += batchSize) {
        if (session->cancelled.load()) return 0;
        int32_t chunk = std::min(batchSize, n_prompt - offset);
        llama_batch batch = llama_batch_get_one(tokens.data() + offset, chunk);
        if (llama_decode(session->ctx, batch) != 0) {
            LOGE("llama_decode prefill failed");
            return -4;
        }
    }

    const int32_t limit = maxTokens > 0 ? maxTokens : 256;
    std::string utf8Buffer;
    char pieceBuf[256];

    for (int32_t i = 0; i < limit; ++i) {
        if (session->cancelled.load()) break;

        llama_token nextToken = llama_sampler_sample(session->sampler, session->ctx, -1);
        if (llama_vocab_is_eog(vocab, nextToken)) {
            break;
        }

        int32_t n = llama_token_to_piece(vocab, nextToken, pieceBuf, sizeof(pieceBuf), 0, true);
        if (n > 0) {
            utf8Buffer.append(pieceBuf, static_cast<size_t>(n));
            // Emit only valid UTF-8 boundaries to avoid JNI Modified UTF-8 issues
            jstring jPiece = env->NewStringUTF(utf8Buffer.c_str());
            if (jPiece != nullptr && !env->ExceptionCheck()) {
                env->CallVoidMethod(callback, onTokenMethod, jPiece);
                env->DeleteLocalRef(jPiece);
                utf8Buffer.clear();
            } else {
                if (env->ExceptionCheck()) env->ExceptionClear();
            }
        }

        llama_batch nextBatch = llama_batch_get_one(&nextToken, 1);
        if (llama_decode(session->ctx, nextBatch) != 0) {
            LOGE("llama_decode step failed");
            return -5;
        }
    }

    return 0;
}

JNIEXPORT void JNICALL
Java_com_tapledger_core_ai_engine_LlamaCppBridge_nativeCancel(
    JNIEnv * /* env */,
    jobject /* thiz */,
    jlong handle
) {
    auto * session = reinterpret_cast<LlamaSession *>(handle);
    if (session) {
        session->cancelled.store(true);
    }
}

JNIEXPORT void JNICALL
Java_com_tapledger_core_ai_engine_LlamaCppBridge_nativeFree(
    JNIEnv * /* env */,
    jobject /* thiz */,
    jlong handle
) {
    auto * session = reinterpret_cast<LlamaSession *>(handle);
    if (session) {
        if (session->sampler) llama_sampler_free(session->sampler);
        if (session->ctx) llama_free(session->ctx);
        if (session->model) llama_model_free(session->model);
        delete session;
    }
}

} // extern "C"
