import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readCsv } from '../common/csv';
import { addDays, isIsoDate } from '../common/dates';
import { Scaler, classification, mean, predictLogistic, trainLogistic, Logistic } from '../common/ml';
import { DataGap, EvaluationReport, PredictionModel } from '../common/types';

export interface HssRequest { patientId: string; date?: string }
export interface HssPrediction {
  patientId: string;
  asOfDate: string;
  predictsFor: string;
  riskNextDay: 0 | 1;
  probability: number;
  baselineRiskNextDay: 0 | 1;
  drivers: { feature: string; today: number; avg7d: number; change: number }[];
  actualNextDay?: 0 | 1 | null;
  disclaimer: string;
}

interface Day { hr: number | null; sys: number | null; spo2: number | null; spo2Min: number | null; sysMax: number | null; risk: 0 | 1 }
interface Sample { patientId: string; date: string; x: number[]; y: 0 | 1; riskToday: 0 | 1; vitals: Record<'hr' | 'sys' | 'spo2', [number, number, number]> }

const DISCLAIMER = 'A request for clinician review, not a diagnosis. It must not trigger treatment by itself.';

/**
 * HSS: remote patient monitoring. Binary classification of risk_next_day.
 * Baseline = same status as today. Model = logistic regression on today's vitals and their change vs the patient's own previous 7 days.
 */
@Injectable()
export class HssService implements PredictionModel<HssRequest, HssPrediction>, OnModuleInit {
  readonly domain = 'hss' as const;
  private readonly log = new Logger(HssService.name);
  readonly spo2Below: number;
  readonly systolicAtLeast: number;
  readonly trainEnd: string;
  private readonly threshold: number;
  private readonly posWeight: number;

  private days = new Map<string, Map<string, Day>>();
  private samples: Sample[] = [];
  private gaps: DataGap[] = [];
  private scaler!: Scaler;
  private model!: Logistic;
  private ready?: Promise<void>;

  constructor(config: ConfigService) {
    this.spo2Below = Number(config.get('HSS_SPO2_BELOW') ?? 92);
    this.systolicAtLeast = Number(config.get('HSS_SYSTOLIC_AT_LEAST') ?? 160);
    this.trainEnd = config.get('HSS_TRAIN_END') ?? '2026-10-30';
    this.threshold = Number(config.get('HSS_THRESHOLD') ?? 0.5);
    this.posWeight = Number(config.get('HSS_POS_WEIGHT') ?? 3);
  }

  async onModuleInit() {
    try { await this.train(); } catch (e) { this.log.warn((e as Error).message); }
  }

  /** Training rule for the target; real limits are set by clinicians. */
  isRisk(r: { spo2: number | null; systolic: number | null }) {
    return (r.spo2 !== null && r.spo2 < this.spo2Below) || (r.systolic !== null && r.systolic >= this.systolicAtLeast);
  }

  train(): Promise<void> {
    this.ready ??= Promise.resolve().then(() => this.fit()).catch((e) => { this.ready = undefined; throw e; });
    return this.ready;
  }

  private fit() {
    this.load();
    const trainRows = this.samples.filter((s) => s.date < this.trainEnd);
    if (trainRows.length < 50) throw new Error('Not enough HSS training rows');
    this.scaler = Scaler.fit(trainRows.map((s) => s.x));
    this.model = trainLogistic(trainRows.map((s) => this.scaler.apply(s.x)), trainRows.map((s) => s.y), { posWeight: this.posWeight });
    this.log.log(`HSS trained on ${trainRows.length} patient-days (${trainRows.filter((s) => s.y).length} risk days)`);
  }

  /* ---- steps 1-3: clean, log gaps, build features from the past only ---- */
  private load() {
    const raw = readCsv('data/hss_patient_readings.csv');
    const seen = new Set<string>();
    const gaps = { dup: 0, blank: 0, impossible: 0, absentDays: 0 };
    const devices = new Map<string, Set<string>>();
    const readings: { p: string; d: string; hr: number | null; sys: number | null; spo2: number | null }[] = [];
    const num = (s: string, lo: number, hi: number) => {
      if (s === '') return null;
      const v = Number(s);
      if (!isFinite(v) || v < lo || v > hi) { gaps.impossible++; return null; }
      return v;
    };
    for (const r of raw) {
      const key = [r.patient_id, r.timestamp, r.heart_rate, r.systolic_bp, r.spo2].join('|');
      if (seen.has(key)) { gaps.dup++; continue; }
      seen.add(key);
      if (!devices.has(r.patient_id)) devices.set(r.patient_id, new Set());
      devices.get(r.patient_id)!.add(r.device_id);
      if (r.heart_rate === '' && r.systolic_bp === '' && r.spo2 === '') { gaps.blank++; continue; } // silence is not "normal"
      readings.push({
        p: r.patient_id, d: r.timestamp.slice(0, 10),
        hr: num(r.heart_rate, 30, 220), sys: num(r.systolic_bp, 70, 250), spo2: num(r.spo2, 70, 100),
      });
    }
    this.days = new Map();
    const group = new Map<string, typeof readings>();
    for (const r of readings) {
      const k = r.p + '|' + r.d;
      (group.get(k) ?? group.set(k, []).get(k)!).push(r);
    }
    const allDates = [...new Set(readings.map((r) => r.d))].sort();
    for (const [k, rs] of group) {
      const [p, d] = k.split('|');
      const vals = (f: 'hr' | 'sys' | 'spo2') => rs.map((x) => x[f]).filter((v): v is number => v !== null);
      const avg = (v: number[]) => (v.length ? mean(v) : null);
      const day: Day = {
        hr: avg(vals('hr')), sys: avg(vals('sys')), spo2: avg(vals('spo2')),
        spo2Min: vals('spo2').length ? Math.min(...vals('spo2')) : null,
        sysMax: vals('sys').length ? Math.max(...vals('sys')) : null,
        risk: rs.some((x) => this.isRisk({ spo2: x.spo2, systolic: x.sys })) ? 1 : 0,
      };
      (this.days.get(p) ?? this.days.set(p, new Map()).get(p)!).set(d, day);
    }
    for (const m of this.days.values()) gaps.absentDays += allDates.filter((d) => !m.has(d)).length;

    this.samples = [];
    for (const [p, m] of this.days) {
      for (const d of m.keys()) {
        const s = this.sampleFor(p, d);
        const next = m.get(addDays(d, 1));
        if (s && next) this.samples.push({ ...s, y: next.risk });
      }
    }
    const swapped = [...devices].filter(([, s]) => s.size > 1).map(([p]) => p);
    this.gaps = [
      { issue: 'Duplicate rows', rowsAffected: gaps.dup, action: 'Removed the extra copy' },
      { issue: 'Missed readings (device sent blank values)', rowsAffected: gaps.blank, action: 'Left blank and counted; never assumed normal' },
      { issue: 'Impossible values (e.g. SpO2 0 or 127, HR 0 or 310)', rowsAffected: gaps.impossible, action: 'Treated as missing' },
      { issue: 'Patient-days with no usable readings', rowsAffected: gaps.absentDays, action: 'Skipped; a silent day is not a well day' },
      { issue: `Device replaced (${swapped.length} patients)`, rowsAffected: swapped.length, action: 'Noted; a jump near the swap date may be the device, not the patient' },
    ];
  }

  /** Features for one patient on one evening. Uses only that day and the 7 days before it. */
  private sampleFor(patientId: string, date: string): Omit<Sample, 'y'> | null {
    const m = this.days.get(patientId);
    const t = m?.get(date);
    if (!m || !t || t.hr === null || t.sys === null || t.spo2 === null || t.spo2Min === null || t.sysMax === null) return null;
    const prior: Day[] = [];
    for (let i = 1; i <= 7; i++) { const x = m.get(addDays(date, -i)); if (x) prior.push(x); }
    if (prior.length < 3) return null;
    const avg = (f: 'hr' | 'sys' | 'spo2') => {
      const v = prior.map((x) => x[f]).filter((q): q is number => q !== null);
      return v.length ? mean(v) : null;
    };
    const a = { hr: avg('hr'), sys: avg('sys'), spo2: avg('spo2') };
    if (a.hr === null || a.sys === null || a.spo2 === null) return null;
    const c = { hr: t.hr - a.hr, sys: t.sys - a.sys, spo2: t.spo2 - a.spo2 };
    return {
      patientId, date, riskToday: t.risk,
      x: [t.hr, t.sys, t.spo2, t.spo2Min, t.sysMax, c.hr, c.sys, c.spo2, t.risk],
      vitals: { hr: [t.hr, a.hr, c.hr], sys: [t.sys, a.sys, c.sys], spo2: [t.spo2, a.spo2, c.spo2] },
    };
  }

  /* ---- steps 4-7: split by date, baseline, model, compare ---- */
  async evaluate(): Promise<EvaluationReport> {
    await this.train();
    const test = this.samples.filter((s) => s.date >= this.trainEnd);
    const train = this.samples.filter((s) => s.date < this.trainEnd);
    const y = test.map((s) => s.y);
    const base = classification(y, test.map((s) => s.riskToday));
    const prob = test.map((s) => predictLogistic(this.model, this.scaler.apply(s.x)));
    const mod = classification(y, prob.map((p) => (p >= this.threshold ? 1 : 0)));
    const alwaysNo = Math.round((1000 * y.filter((v) => !v).length) / y.length) / 10;
    const dates = test.map((s) => s.date).sort();
    return {
      domain: 'hss',
      trainPeriod: `${train.map((s) => s.date).sort()[0]} to ${addDays(this.trainEnd, -1)} (${train.length} patient-days)`,
      testPeriod: `${this.trainEnd} to ${dates[dates.length - 1]} (${test.length} patient-days, ${y.filter(Boolean).length} risk days)`,
      baseline: base, model: mod,
      notes: [
        `Rows are evening features; the target is risk on the following day. Risk rule: SpO2 < ${this.spo2Below} or systolic >= ${this.systolicAtLeast} (training rule, clinicians set real limits).`,
        `Accuracy misleads here: always answering "no risk" would score ${alwaysNo}% and catch nobody.`,
        `Compare recall against false alarms (FP): clinicians decide which balance is safe. Probability threshold ${this.threshold}, positive class weight ${this.posWeight}.`,
      ],
      gaps: this.gaps,
    };
  }

  async predict(req: HssRequest): Promise<HssPrediction> {
    await this.train();
    const id = req.patientId.toUpperCase();
    const m = this.days.get(id);
    if (!m) throw new NotFoundException(`No readings for patient ${id}. Try one of ${[...this.days.keys()].slice(0, 3).join(', ')}...`);
    const last = [...m.keys()].sort().pop()!;
    const date = isIsoDate(req.date) ? req.date : last;
    const s = this.sampleFor(id, date);
    if (!s) throw new BadRequestException(`Cannot build features for ${id} on ${date}: needs readings that day and on at least 3 of the 7 days before. Latest day with data: ${last}.`);
    const p = predictLogistic(this.model, this.scaler.apply(s.x));
    const next = addDays(date, 1);
    return {
      patientId: id, asOfDate: date, predictsFor: next,
      riskNextDay: p >= this.threshold ? 1 : 0,
      probability: Math.round(p * 1000) / 1000,
      baselineRiskNextDay: s.riskToday,
      drivers: (['hr', 'sys', 'spo2'] as const).map((k) => ({
        feature: { hr: 'Heart rate (bpm)', sys: 'Systolic BP (mmHg)', spo2: 'SpO2 (%)' }[k],
        today: round(s.vitals[k][0]), avg7d: round(s.vitals[k][1]), change: round(s.vitals[k][2]),
      })),
      actualNextDay: m.get(next)?.risk ?? null,
      disclaimer: DISCLAIMER,
    };
  }

  /** All patients' risk for one evening, with the KPIs a clinician or lead would scan first. */
  async dashboard(dateArg?: string) {
    await this.train();
    const allDates = [...this.days.values()].flatMap((m) => [...m.keys()]).sort();
    const earliest = allDates[0], latest = allDates[allDates.length - 1];
    const date = isIsoDate(dateArg) ? dateArg : latest;
    if (date < earliest || date > latest) throw new BadRequestException(`Readings run from ${earliest} to ${latest}. Pick a date in that range.`);
    const WATCH = 0.2;
    const patients = [...this.days.keys()].sort().map((id) => {
      const m = this.days.get(id)!;
      const series = { dates: [] as string[], spo2: [] as (number | null)[], sys: [] as (number | null)[], hr: [] as (number | null)[] };
      for (let k = 13; k >= 0; k--) {
        const d = addDays(date, -k), x = m.get(d);
        series.dates.push(d);
        series.spo2.push(x?.spo2 != null ? round(x.spo2) : null);
        series.sys.push(x?.sys != null ? round(x.sys) : null);
        series.hr.push(x?.hr != null ? round(x.hr) : null);
      }
      const s = this.sampleFor(id, date);
      if (!s) {
        const seen = [...m.keys()].filter((d) => d <= date).sort().pop() ?? null;
        return { patientId: id, status: 'no_data' as const, reason: m.has(date) ? 'Not enough usable readings in the previous 7 days' : 'No usable readings on this day', lastReadingDate: seen, series };
      }
      const p = predictLogistic(this.model, this.scaler.apply(s.x));
      const flag = p >= this.threshold;
      const band = flag ? 'high' : p >= WATCH ? 'watch' : 'low';
      return {
        patientId: id, status: 'scored' as const, probability: Math.round(p * 1000) / 1000, band, flag,
        riskToday: s.riskToday, newWarning: flag && !s.riskToday,
        vitals: { hr: s.vitals.hr.map(round), sys: s.vitals.sys.map(round), spo2: s.vitals.spo2.map(round) },
        actualNextDay: m.get(addDays(date, 1))?.risk ?? null, series,
      };
    });
    patients.sort((a, b) => (b.status === 'scored' ? b.probability : -1) - (a.status === 'scored' ? a.probability : -1));
    const scored = patients.filter((p): p is Extract<typeof p, { status: 'scored' }> => p.status === 'scored');
    const known = scored.filter((p) => p.actualNextDay !== null);
    const ev = await this.evaluate();
    const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);
    return {
      date, predictsFor: addDays(date, 1), earliest, latest, inTrainingPeriod: date < this.trainEnd, threshold: this.threshold,
      kpis: {
        monitored: patients.length, scored: scored.length, noData: patients.length - scored.length,
        flagged: scored.filter((p) => p.flag).length, flaggedPct: pct(scored.filter((p) => p.flag).length, scored.length),
        watch: scored.filter((p) => p.band === 'watch').length,
        atRiskToday: scored.filter((p) => p.riskToday).length,
        newWarnings: scored.filter((p) => p.newWarning).length,
        avgProbability: scored.length ? Math.round((1000 * mean(scored.map((p) => p.probability))) / 1) / 1000 : 0,
      },
      outcomes: known.length ? {
        caught: known.filter((p) => p.flag && p.actualNextDay).length,
        missed: known.filter((p) => !p.flag && p.actualNextDay).length,
        falseAlarms: known.filter((p) => p.flag && !p.actualNextDay).length,
        correctClear: known.filter((p) => !p.flag && !p.actualNextDay).length,
      } : null,
      model: {
        recall: ev.model['Recall (%)'], precision: ev.model['Precision (%)'], falseAlarms: ev.model.FP, missed: ev.model.FN,
        baselineRecall: ev.baseline['Recall (%)'], baselinePrecision: ev.baseline['Precision (%)'], baselineMissed: ev.baseline.FN,
        testPeriod: ev.testPeriod,
      },
      dataQuality: this.gaps,
      patients,
      disclaimer: DISCLAIMER,
    };
  }
}
const round = (v: number) => Math.round(v * 10) / 10;
