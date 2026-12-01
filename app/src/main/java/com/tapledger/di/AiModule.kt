package com.tapledger.di

import com.tapledger.core.ai.engine.LocalAIEngine
import com.tapledger.core.ai.engine.RoutingLocalAIEngine
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
abstract class AiModule {

    @Binds
    @Singleton
    abstract fun bindLocalAIEngine(impl: RoutingLocalAIEngine): LocalAIEngine
}
