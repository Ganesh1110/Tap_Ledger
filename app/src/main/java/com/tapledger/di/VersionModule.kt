package com.tapledger.di

import android.content.Context
import com.tapledger.core.version.AppVersionManager
import com.tapledger.core.version.AppVersionManagerImpl
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object VersionModule {

    @Provides
    @Singleton
    fun provideAppVersionManager(
        @ApplicationContext context: Context
    ): AppVersionManager = AppVersionManagerImpl(context)
}
