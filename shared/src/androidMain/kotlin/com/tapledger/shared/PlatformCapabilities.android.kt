package com.tapledger.shared

actual object PlatformCapabilities {
    actual val platformName: String = "Android"
    actual val supportsNotificationCapture: Boolean = true
    actual val supportsSmsCapture: Boolean = true
}
