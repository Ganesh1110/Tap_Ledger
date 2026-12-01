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

# LiteRT-LM JNI ProGuard rules (preserve JNI callbacks and native-accessed classes)
-dontwarn com.google.ai.edge.litertlm.**
-keep class com.google.ai.edge.litertlm.** { *; }
