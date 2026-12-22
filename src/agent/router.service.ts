import { Injectable } from '@nestjs/common';
import { LlmService, ToolDef } from '../llm/llm.service';
import { Domain } from '../common/types';

export interface Route {
  domain: Domain | 'unknown';
  patientId?: string;
  flower?: string;
  date?: string;
  clarification?: string;
}

const ROUTE_TOOL: ToolDef = {
  name: 'route',
  description: 'Choose which prediction model should handle the query, and extract its parameters.',
  input_schema: {
    type: 'object',
    properties: {
      domain: { type: 'string', enum: ['hss', 'ess', 'unknown'], description: 'hss = patient risk, ess = flower demand, unknown = neither or unclear' },
      patientId: { type: 'string', description: 'e.g. P003, uppercase' },
      flower: { type: 'string' },
      date: { type: 'string', description: 'YYYY-MM-DD only if the user gave an explicit calendar date; otherwise leave empty (never guess relative dates like tomorrow)' },
      clarification: { type: 'string', description: 'Question to ask the user when domain is unknown' },
    },
    required: ['domain'],
  },
};

const SYSTEM =
  'You route queries. HSS: remote patient monitoring, risk of crossing SpO2/BP limits tomorrow. ESS: how many units of a flower will sell. ' +
  'Anything else is unknown: ask a short clarifying question. Never answer the query yourself.';

const HSS_WORDS = /\b(patient|risk|spo2|blood pressure|bp|heart rate|reading|clinician|flag)/i;
const ESS_WORDS = /\b(flower|rose|marigold|lily|carnation|sales?|sell|demand|forecast|stock|order|units?)\b/i;

@Injectable()
export class RouterService {
  constructor(private readonly llm: LlmService) {}

  async route(query: string): Promise<Route> {
    if (this.llm.mode === 'mock') return this.keywordRoute(query);
    return (await this.llm.callTool(SYSTEM, query, ROUTE_TOOL)) as Route;
  }

  /** Mock / fallback router, no key needed. */
  keywordRoute(q: string): Route {
    const hss = HSS_WORDS.test(q);
    const ess = ESS_WORDS.test(q);
    if (hss === ess) return { domain: 'unknown', clarification: 'Do you want a patient risk flag (HSS) or a flower demand forecast (ESS)?' };
    return {
      domain: hss ? 'hss' : 'ess',
      patientId: q.match(/\bP\d{3}\b/i)?.[0].toUpperCase(),
      flower: q.match(/\b(rose|marigold|lily|carnation)s?\b/i)?.[1]?.toLowerCase(),
      date: q.match(/\d{4}-\d{2}-\d{2}/)?.[0],
    };
  }
}
