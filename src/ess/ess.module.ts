import { Module } from '@nestjs/common';
import { EssService } from './ess.service';

@Module({ providers: [EssService], exports: [EssService] })
export class EssModule {}
