package com.tapledger.core.version

sealed interface LaunchType {
    object FirstInstall : LaunchType
    data class Upgrade(val fromVersionCode: Long, val toVersionCode: Long) : LaunchType
    object Normal : LaunchType
    data class Downgrade(val fromVersionCode: Long, val toVersionCode: Long) : LaunchType
}

data class VersionDetails(
    val versionName: String,
    val versionCode: Long,
    val databaseSchemaVersion: Int,
    val launchType: LaunchType,
    val lastSeenVersionCode: Long
)
