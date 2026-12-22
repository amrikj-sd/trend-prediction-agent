export type Domain = 'hss' | 'ess';

/** Every use-case model implements this, so the router can treat them uniformly. */
export interface PredictionModel<Req, Res> {
  readonly domain: Domain;
  /** Train (or load) the baseline and model on the training period. */
  train(): Promise<void>;
  /** Score baseline and model on the same test dates. */
  evaluate(): Promise<EvaluationReport>;
  predict(req: Req): Promise<Res>;
}

export interface EvaluationReport {
  domain: Domain;
  trainPeriod: string;
  testPeriod: string;
  baseline: Record<string, number>;
  model: Record<string, number>;
  notes: string[];
  gaps: DataGap[];
  /** Other models scored on the same test rows. */
  others?: Record<string, Record<string, number>>;
  weekly?: { week: string; baseline: number; model: number }[];
}

export interface DataGap {
  issue: string;
  rowsAffected: number;
  action: string;
}
