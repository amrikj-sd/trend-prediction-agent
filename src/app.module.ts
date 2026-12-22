import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { LlmModule } from './llm/llm.module';
import { HssModule } from './hss/hss.module';
import { EssModule } from './ess/ess.module';
import { AgentModule } from './agent/agent.module';

@Module({ imports: [ConfigModule.forRoot({ isGlobal: true }), LlmModule, HssModule, EssModule, AgentModule] })
export class AppModule {}
