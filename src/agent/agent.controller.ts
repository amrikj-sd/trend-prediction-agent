import { Body, Controller, Get, Header, Param, Post, Query } from '@nestjs/common';
import { IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { AgentService } from './agent.service';
import { WEB_PAGE } from './web-page';

class AskDto {
  @IsString() @IsNotEmpty() @MaxLength(2000) query: string;
}

@Controller()
export class AgentController {
  constructor(private readonly agent: AgentService) {}

  @Get()
  @Header('content-type', 'text/html; charset=utf-8')
  page() {
    return WEB_PAGE;
  }

  @Get('status')
  status() {
    return { mode: this.agent.mode, domains: ['hss', 'ess'] };
  }

  /** Natural-language entry point: routes to the HSS or ESS model. */
  @Post('ask')
  ask(@Body() dto: AskDto) {
    return this.agent.ask(dto.query);
  }

  /** All patients' risk for one evening, plus KPIs. */
  @Get('dashboard/hss')
  dashboard(@Query('date') date?: string) {
    return this.agent.hssDashboard(date);
  }

  /** All flowers' forecast for one day, plus KPIs. */
  @Get('dashboard/ess')
  essDashboard(@Query('date') date?: string) {
    return this.agent.essDashboard(date);
  }

  /** Baseline vs model on the test period. */
  @Get('evaluate/:domain')
  evaluate(@Param('domain') domain: string) {
    return this.agent.evaluate(domain === 'hss' ? 'hss' : 'ess');
  }
}
