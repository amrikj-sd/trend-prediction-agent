import { Injectable } from '@nestjs/common';
import { LlmService } from '../llm/llm.service';
import { HssService } from '../hss/hss.service';
import { EssService } from '../ess/ess.service';
import { RouterService } from './router.service';
import { isIsoDate } from '../common/dates';

/** Orchestration layer: route the query at runtime, call the matching model, return the result with caveats. */
@Injectable()
export class AgentService {
  constructor(
    private readonly llm: LlmService,
    private readonly router: RouterService,
    private readonly hss: HssService,
    private readonly ess: EssService,
  ) {}

  get mode() { return this.llm.engine; }

  async ask(query: string) {
    const route = await this.router.route(query);
    if (route.domain === 'unknown') return { outcome: 'clarify', question: route.clarification, route, mode: this.mode };
    const date = isIsoDate(route.date) ? route.date : undefined; // ignore "tomorrow" etc.; services default sensibly
    if (route.domain === 'hss') {
      if (!route.patientId) return { outcome: 'clarify', question: 'Which patient ID (e.g. P003)?', route, mode: this.mode };
      return { outcome: 'predicted', route, result: await this.hss.predict({ patientId: route.patientId, date }), mode: this.mode };
    }
    if (!route.flower) return { outcome: 'clarify', question: 'Which flower (rose, marigold, lily or carnation)?', route, mode: this.mode };
    return { outcome: 'predicted', route, result: await this.ess.predict({ flower: route.flower, date }), mode: this.mode };
  }

  hssDashboard(date?: string) {
    return this.hss.dashboard(date);
  }

  essDashboard(date?: string) {
    return this.ess.dashboard(date);
  }

  evaluate(domain: 'hss' | 'ess') {
    return (domain === 'hss' ? this.hss : this.ess).evaluate();
  }
}
