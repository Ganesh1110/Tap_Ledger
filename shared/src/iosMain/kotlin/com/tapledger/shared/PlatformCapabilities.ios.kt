package com.tapledger.shared

import platform.UIKit.UIDevice

actual object PlatformCapabilities {
    actual val platformName: String =
        "${UIDevice.currentDevice.systemName()} ${UIDevice.currentDevice.systemVersion}"
    actual val supportsNotificationCapture: Boolean = false
    actual val supportsSmsCapture: Boolean = false
}
