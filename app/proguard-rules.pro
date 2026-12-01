# Proguard rules for tapLedger
-keepattributes *Annotation*
-keepclassmembers class * {
    @androidx.room.Dao *;
    @androidx.room.Database *;
    @androidx.room.Entity *;
}

# BouncyCastle ProGuard rules
-dontwarn org.bouncycastle.**
-keep class org.bouncycastle.** { *; }

# PDFBox-Android ProGuard rules
-dontwarn com.tom_roush.pdfbox.**
-dontwarn com.tom_roush.fontbox.**
-keep class com.tom_roush.pdfbox.** { *; }
-keep class com.tom_roush.fontbox.** { *; }

# llama.cpp JNI bridge (preserve native methods and token callback)
-keep class com.tapledger.core.ai.engine.LlamaCppBridge { *; }
-keep interface com.tapledger.core.ai.engine.LlamaTokenCallback { *; }
-keepclassmembers class * implements com.tapledger.core.ai.engine.LlamaTokenCallback { *; }
