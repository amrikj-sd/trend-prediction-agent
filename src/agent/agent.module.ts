import { Module } from '@nestjs/common';
import { AgentController } from './agent.controller';
import { AgentService } from './agent.service';
import { RouterService } from './router.service';
import { HssModule } from '../hss/hss.module';
import { EssModule } from '../ess/ess.module';

@Module({ imports: [HssModule, EssModule], controllers: [AgentController], providers: [AgentService, RouterService] })
export class AgentModule {}
