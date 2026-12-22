import { Module } from '@nestjs/common';
import { HssService } from './hss.service';

@Module({ providers: [HssService], exports: [HssService] })
export class HssModule {}
