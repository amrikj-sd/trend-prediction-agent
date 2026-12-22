import { BadRequestException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readCsv } from '../common/csv';
import { addDays, daysBetween, dow, isIsoDate } from '../common/dates';
import { eventOn } from '../common/calendar';
import { Linear, RandomForest, mean, predictLinear, regression, trainLinear } from '../common/ml';
import { DataGap, EvaluationReport, PredictionModel } from '../common/types';

export interface EssRequest { flower: string; date?: string }
export interface EssPrediction {
  flower: string;
  date: string;
  forecastUnits: number;
  linearUnits: number;
  baselineUnits: number; // same day last week
  features: Record<string, number | string>;
  actualUnits?: number | null;
  caveats: string[];
}

const FLOWERS = ['rose', 'marigold', 'lily', 'carnation'];
interface Row { date: string; flower: string; units: number; stockout: number; promo: number; price: number | null; wasted: number | null }
interface Feat { x: number[]; lag7: number; roll28: number; info: Record<string, number | string>; lag1Stockout: boolean }

function edit(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
/** Standardise spelling: rose / ROSE / roses / Rosee -> rose. Returns null if no flower is close enough. */
export function canonFlower(s: string): string | null {
  const t = s.trim().toLowerCase();
  let best: string | null = null, bd = 3;
  for (const f of FLOWERS) for (const c of [t, t.replace(/s$/, '')]) { const dd = edit(c, f); if (dd < bd) { bd = dd; best = f; } }
  return best;
}

/**
 * ESS: flower demand forecasting. Regression on units_sold.
 * Baseline = same day last week. Models: linear regression and random forest (the forest predicts units / 28-day average).
 */
@Injectable()
export class EssService implements PredictionModel<EssRequest, EssPrediction>, OnModuleInit {
  readonly domain = 'ess' as const;
  private readonly log = new Logger(EssService.name);
  readonly trainEnd: string;
  private series = new Map<string, Map<string, Row>>();
  private medPrice = new Map<string, number>();
  private gaps: DataGap[] = [];
  private lastDate = '';
  private linear!: Linear;
  private forest!: RandomForest;
  private ready?: Promise<void>;

  constructor(config: ConfigService) {
    this.trainEnd = config.get('ESS_TRAIN_END') ?? '2026-08-31';
  }

  async onModuleInit() {
    try { await this.train(); } catch (e) { this.log.warn((e as Error).message); }
  }

  train(): Promise<void> {
    this.ready ??= Promise.resolve().then(() => this.fit()).catch((e) => { this.ready = undefined; throw e; });
    return this.ready;
  }

  /* ---- steps 1-2: clean and log gaps ---- */
  private load() {
    const raw = readCsv('data/ess_flower_sales.csv');
    const g = { dup: 0, spelling: 0, unknown: 0, price: 0, waste: 0, event: 0, stockout: 0, missingDates: 0 };
    this.series = new Map(FLOWERS.map((f) => [f, new Map<string, Row>()]));
    for (const r of raw) {
      const flower = canonFlower(r.flower_type);
      const units = Number(r.units_sold);
      if (!flower || r.units_sold === '' || !isFinite(units) || units < 0) { g.unknown++; continue; }
      if (r.flower_type !== flower) g.spelling++;
      const m = this.series.get(flower)!;
      if (m.has(r.date)) { g.dup++; continue; }
      if (r.price === '') g.price++;
      if (r.units_wasted === '') g.waste++;
      if (eventOn(r.date) && r.event === '') g.event++;
      if (r.stockout_flag === '1') g.stockout++;
      m.set(r.date, { date: r.date, flower, units, stockout: Number(r.stockout_flag) || 0, promo: Number(r.promotion) || 0, price: r.price === '' ? null : Number(r.price), wasted: r.units_wasted === '' ? null : Number(r.units_wasted) });
    }
    for (const [f, m] of this.series) {
      const dates = [...m.keys()].sort();
      g.missingDates += daysBetween(dates[0], dates[dates.length - 1]) + 1 - dates.length;
      this.lastDate = dates[dates.length - 1] > this.lastDate ? dates[dates.length - 1] : this.lastDate;
      const prices = [...m.values()].filter((r) => r.price !== null && r.date <= this.trainEnd).map((r) => r.price!).sort((a, b) => a - b);
      this.medPrice.set(f, prices[Math.floor(prices.length / 2)] || 1);
    }
    this.gaps = [
      { issue: 'Duplicate rows', rowsAffected: g.dup, action: 'Removed the extra copy' },
      { issue: 'Different spellings of one flower (Rose, ROSE, roses, Merigold...)', rowsAffected: g.spelling, action: 'Standardised to rose / marigold / lily / carnation' },
      { issue: 'Unreadable rows (unknown flower or units)', rowsAffected: g.unknown, action: 'Dropped' },
      { issue: 'Missing dates inside the sales history', rowsAffected: g.missingDates, action: 'NOT filled with zero (closed shop and lost data look the same); rows needing them are skipped. Ask the shop.' },
      { issue: 'Missing price', rowsAffected: g.price, action: 'Counted; price ratio treated as 1 (training median)' },
      { issue: 'Missing units_wasted', rowsAffected: g.waste, action: 'Counted; not used as a feature (only known after close)' },
      { issue: 'Missing event label on event days', rowsAffected: g.event, action: 'Corrected from the event calendar (Valentine\'s Day, Diwali)' },
      { issue: 'Stockout days (sold out)', rowsAffected: g.stockout, action: 'Flagged; sales show what was available, not demand, so forecasts can run low' },
    ];
  }

  /* ---- step 3: features from the past only ---- */
  private feat(flower: string, date: string): Feat | null {
    const m = this.series.get(flower)!;
    const at = (k: number) => m.get(addDays(date, -k));
    const l1 = at(1), l7 = at(7), l14 = at(14);
    if (!l1 || !l7 || !l14) return null;
    const win = (n: number) => { const v: number[] = []; for (let k = 1; k <= n; k++) { const r = at(k); if (r) v.push(r.units); } return v; };
    const w7 = win(7), w28 = win(28);
    if (w7.length < 4 || w28.length < 14) return null;
    const roll7 = mean(w7), roll28 = mean(w28);
    const row = m.get(date);
    const promo = row?.promo ?? 0; // planned in advance
    const ev = eventOn(date);
    const priceRatio = row?.price != null ? row.price / this.medPrice.get(flower)! : 1;
    const d = dow(date);
    const x = [
      l1.units, l7.units, l14.units, roll7, roll28,
      ...Array.from({ length: 7 }, (_, i) => (i === d ? 1 : 0)),
      ...FLOWERS.map((f) => (f === flower ? 1 : 0)),
      promo, ev === 'valentines' ? 1 : 0, ev === 'diwali' ? 1 : 0, priceRatio,
    ];
    return {
      x, lag7: l7.units, roll28, lag1Stockout: l1.stockout === 1,
      info: { 'Sales 1 day ago': l1.units, 'Sales 7 days ago': l7.units, 'Sales 14 days ago': l14.units, 'Average last 7 days': Math.round(roll7 * 10) / 10, 'Average last 28 days': Math.round(roll28 * 10) / 10, 'Day of week': ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d], Promotion: promo, Event: ev || 'none' },
    };
  }

  private rows(from: string, to: string) {
    const out: { row: Row; f: Feat }[] = [];
    for (const [flower, m] of this.series)
      for (const row of m.values()) {
        if (row.date < from || row.date > to) continue;
        const f = this.feat(flower, row.date);
        if (f) out.push({ row, f });
      }
    return out.sort((a, b) => a.row.date.localeCompare(b.row.date));
  }

  private fit() {
    this.load();
    const tr = this.rows('0000-00-00', this.trainEnd);
    if (tr.length < 100) throw new Error('Not enough ESS training rows');
    this.linear = trainLinear(tr.map((t) => t.f.x), tr.map((t) => t.row.units));
    this.forest = RandomForest.train(tr.map((t) => t.f.x), tr.map((t) => t.row.units / t.f.roll28), { trees: 60, maxDepth: 8, minLeaf: 5 });
    this.log.log(`ESS trained on ${tr.length} flower-days up to ${this.trainEnd}`);
  }

  private forestUnits = (f: Feat) => this.forest.predict(f.x) * f.roll28;
  private linearUnits = (f: Feat) => Math.max(0, predictLinear(this.linear, f.x));

  /* ---- steps 4-7 ---- */
  async evaluate(): Promise<EvaluationReport> {
    await this.train();
    const te = this.rows(addDays(this.trainEnd, 1), this.lastDate);
    const tr = this.rows('0000-00-00', this.trainEnd);
    const y = te.map((t) => t.row.units);
    const bp = te.map((t) => t.f.lag7);
    const fp = te.map((t) => this.forestUnits(t.f));
    const lp = te.map((t) => this.linearUnits(t.f));
    const b = regression(y, bp), m = regression(y, fp), l = regression(y, lp);
    const weeks = new Map<number, number[]>();
    te.forEach((t, i) => { const w = Math.floor(daysBetween(te[0].row.date, t.row.date) / 7); (weeks.get(w) ?? weeks.set(w, []).get(w)!).push(i); });
    const weekly = [...weeks].map(([w, ix]) => {
      const a = ix.map((i) => y[i]);
      return { week: `${addDays(te[0].row.date, w * 7)}`, baseline: regression(a, ix.map((i) => bp[i]))['WAPE (%)'], model: regression(a, ix.map((i) => fp[i]))['WAPE (%)'] };
    });
    const avgW = (k: 'baseline' | 'model') => Math.round(10 * mean(weekly.map((w) => w[k]))) / 10;
    const cut = (x: number, ref: number) => Math.round((1000 * (ref - x)) / ref) / 10;
    return {
      domain: 'ess',
      trainPeriod: `${tr[0].row.date} to ${this.trainEnd} (${tr.length} flower-days)`,
      testPeriod: `${te[0].row.date} to ${this.lastDate} (${te.length} flower-days)`,
      baseline: { ...b, 'Avg weekly WAPE (%)': avgW('baseline') },
      model: { ...m, 'Avg weekly WAPE (%)': avgW('model'), 'Error cut vs baseline (%)': cut(m['MAE (units)'], b['MAE (units)']) },
      others: { 'Linear regression': { ...l, 'Error cut vs baseline (%)': cut(l['MAE (units)'], b['MAE (units)']) } },
      weekly,
      notes: [
        'Model column = random forest. Baseline = same day last week, scored on the same test rows.',
        'MAE = average units wrong by. WAPE = total error as a share of total sales. Weekly WAPE is the rolling one-week accuracy view (see the table below).',
        'Events (Valentine\'s Day, Diwali) and promotions are planned, so they are known in advance and safe to use. Same-day stockout and waste are not used.',
        'Stockout days understate demand; a model trained on them can forecast low.',
      ],
      gaps: this.gaps,
    };
  }

  async predict(req: EssRequest): Promise<EssPrediction> {
    await this.train();
    const flower = canonFlower(req.flower);
    if (!flower) throw new BadRequestException(`Unknown flower "${req.flower}". Known: ${FLOWERS.join(', ')}.`);
    const date = isIsoDate(req.date) ? req.date : addDays(this.lastDate, 1);
    if (date > addDays(this.lastDate, 1))
      throw new BadRequestException(`Sales history ends ${this.lastDate}, so the furthest forecast is ${addDays(this.lastDate, 1)}.`);
    const f = this.feat(flower, date);
    if (!f) throw new BadRequestException(`Not enough sales history before ${date} for ${flower} (needs yesterday, 7 and 14 days ago, and most of the last 28 days).`);
    const caveats = [];
    if (f.lag1Stockout) caveats.push('Yesterday was a stockout: sales understate demand, so this forecast may run low.');
    if (date <= this.trainEnd) caveats.push('This date is inside the training period, so the forecast is not an out-of-sample test.');
    if (eventOn(date)) caveats.push(`Event period (${eventOn(date)}): large swings are expected; the model has seen few of these.`);
    return {
      flower, date,
      forecastUnits: Math.round(this.forestUnits(f)),
      linearUnits: Math.round(this.linearUnits(f)),
      baselineUnits: f.lag7,
      features: f.info,
      actualUnits: this.series.get(flower)!.get(date)?.units ?? null,
      caveats,
    };
  }

  /** Rows scored out of sample, so the dashboard can chart forecast vs actual. */
  private backtest() {
    return this.rows(addDays(this.trainEnd, 1), this.lastDate).map((t) => ({
      date: t.row.date, flower: t.row.flower, actual: t.row.units, baseline: t.f.lag7, model: this.forestUnits(t.f), linear: this.linearUnits(t.f),
    }));
  }

  /** Forecast for every flower on one day, with the KPIs a shop manager scans before ordering. */
  async dashboard(dateArg?: string) {
    await this.train();
    const next = addDays(this.lastDate, 1);
    const date = isIsoDate(dateArg) ? dateArg : next;
    if (date > next) throw new BadRequestException(`Sales history ends ${this.lastDate}, so the furthest forecast is ${next}.`);
    const bt = this.backtest();
    const testStart = addDays(this.trainEnd, 1);
    const round1 = (v: number) => Math.round(v * 10) / 10;

    const flowers = FLOWERS.map((flower) => {
      const m = this.series.get(flower)!;
      const series = { dates: [] as string[], units: [] as (number | null)[] };
      for (let k = 28; k >= 1; k--) { const d = addDays(date, -k); series.dates.push(d); series.units.push(m.get(d)?.units ?? null); }
      const f = this.feat(flower, date);
      if (!f) return { flower, status: 'no_data' as const, reason: 'Not enough sales history before this date', series };
      const mine = bt.filter((b) => b.flower === flower);
      const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
      const act = sum(mine.map((b) => b.actual)) || 1;
      const mae = mine.length ? sum(mine.map((b) => Math.abs(b.actual - b.model))) / mine.length : 0;
      const last7 = [1, 2, 3, 4, 5, 6, 7].map((k) => m.get(addDays(date, -k))).filter((r): r is Row => !!r);
      const forecast = Math.round(this.forestUnits(f));
      const row = m.get(date);
      return {
        flower, status: 'forecast' as const,
        forecast, low: Math.max(0, Math.round(forecast - mae)), high: Math.round(forecast + mae),
        baseline: f.lag7, linear: Math.round(this.linearUnits(f)),
        vsLastWeekPct: f.lag7 ? round1((100 * (forecast - f.lag7)) / f.lag7) : 0,
        avg7: round1(f.roll28 && last7.length ? mean(last7.map((r) => r.units)) : 0),
        actual: row?.units ?? null,
        event: eventOn(date) || null, promotion: (row?.promo ?? 0) === 1,
        stockoutYesterday: f.lag1Stockout,
        stockouts7: last7.filter((r) => r.stockout === 1).length,
        wasted7: last7.reduce((a, r) => a + (r.wasted ?? 0), 0),
        sold7: last7.reduce((a, r) => a + r.units, 0),
        testWape: round1((100 * sum(mine.map((b) => Math.abs(b.actual - b.model)))) / act),
        testBaselineWape: round1((100 * sum(mine.map((b) => Math.abs(b.actual - b.baseline)))) / act),
        series,
      };
    });
    const ok = flowers.filter((f): f is Extract<typeof f, { status: 'forecast' }> => f.status === 'forecast');
    if (!ok.length) throw new BadRequestException(`No flower has enough history before ${date}.`);

    const totalForecast = ok.reduce((a, f) => a + f.forecast, 0), totalBaseline = ok.reduce((a, f) => a + f.baseline, 0);
    const known = ok.every((f) => f.actual !== null);
    const sold7 = ok.reduce((a, f) => a + f.sold7, 0), wasted7 = ok.reduce((a, f) => a + f.wasted7, 0);
    const ev = await this.evaluate();

    // chart: only days where all four flowers were scored, so totals are comparable
    const byDate = new Map<string, typeof bt>();
    for (const b of bt) (byDate.get(b.date) ?? byDate.set(b.date, []).get(b.date)!).push(b);
    const chart = [...byDate].filter(([, v]) => v.length === FLOWERS.length).sort(([a], [b]) => a.localeCompare(b))
      .map(([d, v]) => ({ date: d, actual: v.reduce((a, b) => a + b.actual, 0), baseline: Math.round(v.reduce((a, b) => a + b.baseline, 0)), model: Math.round(v.reduce((a, b) => a + b.model, 0)) }));

    return {
      date, earliest: testStart, latest: next, isFuture: date > this.lastDate, inTrainingPeriod: date <= this.trainEnd,
      kpis: {
        totalForecast, totalBaseline, vsLastWeekPct: totalBaseline ? round1((100 * (totalForecast - totalBaseline)) / totalBaseline) : 0,
        flowersOnEvent: ok.filter((f) => f.event).length, event: ok.find((f) => f.event)?.event ?? null,
        flowersOnPromo: ok.filter((f) => f.promotion).length,
        stockouts7: ok.reduce((a, f) => a + f.stockouts7, 0), stockoutsFlowers: ok.filter((f) => f.stockouts7 > 0).length,
        wasted7, wastedPct: sold7 + wasted7 ? round1((100 * wasted7) / (sold7 + wasted7)) : 0,
        actualTotal: known ? ok.reduce((a, f) => a + (f.actual ?? 0), 0) : null,
        modelAbsError: known ? ok.reduce((a, f) => a + Math.abs(f.forecast - (f.actual ?? 0)), 0) : null,
        baselineAbsError: known ? ok.reduce((a, f) => a + Math.abs(f.baseline - (f.actual ?? 0)), 0) : null,
      },
      model: {
        mae: ev.model['MAE (units)'], wape: ev.model['WAPE (%)'], baselineMae: ev.baseline['MAE (units)'], baselineWape: ev.baseline['WAPE (%)'],
        errorCut: ev.model['Error cut vs baseline (%)'], weeklyWape: ev.model['Avg weekly WAPE (%)'], baselineWeeklyWape: ev.baseline['Avg weekly WAPE (%)'],
        linearWape: ev.others!['Linear regression']['WAPE (%)'], testPeriod: ev.testPeriod, weekly: ev.weekly,
      },
      chart, flowers, dataQuality: this.gaps,
      caveats: ['Stockout days understate demand, so forecasts can run low after them.', 'Forecast range = forecast +/- that flower\'s average test error (MAE).', 'The forecast is a number to compare with current stock, not an order.'],
    };
  }
}
