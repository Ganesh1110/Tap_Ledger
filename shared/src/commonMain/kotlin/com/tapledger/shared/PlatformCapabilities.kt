package com.tapledger.shared

expect object PlatformCapabilities {
    val platformName: String
    val supportsNotificationCapture: Boolean
    val supportsSmsCapture: Boolean
}
