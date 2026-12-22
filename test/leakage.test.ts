/**
 * Leakage checks: nothing known only after the prediction moment may reach a feature,
 * and train/test must be separated by date. Run against the generated synthetic files.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../src/common/dates';
import { readCsv } from '../src/common/csv';
import { mean } from '../src/common/ml';
import { EssService } from '../src/ess/ess.service';
import { HssService } from '../src/hss/hss.service';

const cfg = { get: (_: string) => undefined } as any;
const essLoaded = () => { const s: any = new EssService(cfg); s.load(); return s; };
const hssLoaded = () => { const s: any = new HssService(cfg); s.load(); return s; };

/* The part of an ESS feature vector built from history: lag1, lag7, lag14, roll7, roll28, day-of-week and flower one-hots.
   The last four entries (promotion, valentines, diwali, price ratio) are planned in advance, so they may depend on the day itself. */
const HISTORY_FEATURES = 5 + 7 + 4;

test('ESS: features for day D do not change when sales on or after D change', () => {
  const s = essLoaded();
  const targets: [string, string][] = [['rose', '2026-09-15'], ['marigold', '2026-11-08'], ['lily', '2026-02-14'], ['rose', '2025-10-18']];
  for (const [flower, date] of targets) {
    const before = s.feat(flower, date);
    assert.ok(before, `feature exists for ${flower} ${date}`);
    for (const m of s.series.values())
      for (const row of m.values()) if (row.date >= date) { row.units *= 10 + 1; row.stockout = 1 - row.stockout; }
    const after = s.feat(flower, date);
    assert.deepEqual(after.x.slice(0, HISTORY_FEATURES), before.x.slice(0, HISTORY_FEATURES), `${flower} ${date}`);
    assert.equal(after.roll28, before.roll28);
    assert.equal(after.lag7, before.lag7);
  }
});

test('ESS: moving averages are shifted, i.e. exclude the predicted day', () => {
  const s = essLoaded();
  const flower = 'rose', date = '2026-09-15';
  const m = s.series.get(flower);
  const units = (k: number) => m.get(addDays(date, -k))?.units;
  const f = s.feat(flower, date);
  const expected7 = mean([1, 2, 3, 4, 5, 6, 7].map(units).filter((v: number | undefined) => v !== undefined) as number[]);
  assert.ok(Math.abs(f.x[3] - expected7) < 1e-9, 'roll7 = mean of days D-1..D-7');
  const withToday = mean([0, 1, 2, 3, 4, 5, 6].map(units).filter((v: number | undefined) => v !== undefined) as number[]);
  assert.notEqual(f.x[3], withToday, 'roll7 must not equal the average that includes day D');
});

test('negative control: a leaky rolling average WOULD be caught by this check', () => {
  const s = essLoaded();
  const m = s.series.get('rose');
  const date = '2026-09-15';
  const leaky = () => mean([0, 1, 2, 3, 4, 5, 6].map((k) => m.get(addDays(date, -k)).units));
  const before = leaky();
  m.get(date).units *= 11;
  assert.notEqual(leaky(), before, 'leaky feature moves when day D changes, so the test above is sensitive');
});

test('ESS: same-day stockout, waste and units_sold are not features', () => {
  const s = essLoaded();
  const row = s.series.get('rose').get('2026-09-15');
  const before = s.feat('rose', '2026-09-15').x.slice();
  row.units += 500; row.stockout = 1 - row.stockout;
  assert.deepEqual(s.feat('rose', '2026-09-15').x, before);
  // the Feat info shown to users is also history only
  assert.ok(!Object.keys(s.feat('rose', '2026-09-15').info).some((k) => /stockout|waste|opening/i.test(k)));
});

test('ESS: train and test are split by date with no overlap and no shuffling', async () => {
  const s: any = new EssService(cfg);
  await s.train();
  const tr = s.rows('0000-00-00', s.trainEnd), te = s.rows(addDays(s.trainEnd, 1), s.lastDate);
  assert.ok(tr.length > 1000 && te.length > 100);
  assert.ok(tr.every((t: any) => t.row.date <= s.trainEnd));
  assert.ok(te.every((t: any) => t.row.date > s.trainEnd));
  const sorted = (xs: any[]) => xs.every((x, i) => i === 0 || xs[i - 1].row.date <= x.row.date);
  assert.ok(sorted(tr) && sorted(te), 'rows stay in date order');
});

test('ESS: price fill value comes from the training period only', () => {
  const s = essLoaded();
  for (const flower of ['rose', 'marigold', 'lily', 'carnation']) {
    const prices = readCsv('data/ess_flower_sales.csv')
      .filter((r) => r.flower_type.trim().toLowerCase().replace(/s$/, '').startsWith(flower.slice(0, 3)) && r.date <= s.trainEnd && r.price !== '')
      .map((r) => Number(r.price)).sort((a, b) => a - b);
    assert.equal(s.medPrice.get(flower), prices[Math.floor(prices.length / 2)], flower);
  }
});

test('ESS: missing dates are not filled with zero', () => {
  const s = essLoaded();
  let missing = 0;
  for (const m of s.series.values()) {
    const dates = [...m.keys()].sort();
    for (let d = dates[0]; d <= dates[dates.length - 1]; d = addDays(d, 1)) if (!m.has(d)) missing++;
    assert.ok([...m.values()].every((r: any) => r.units > 0 || r.units === 0));
  }
  assert.ok(missing > 0, 'the file has gaps and they stay gaps');
  const log = s.gaps.find((g: any) => g.issue.startsWith('Missing dates'));
  assert.equal(log.rowsAffected, missing);
});

test('ESS: cleaning removes duplicates and standardises names', () => {
  const s = essLoaded();
  const raw = readCsv('data/ess_flower_sales.csv');
  const keys = new Set(raw.map((r) => r.date + '|' + r.flower_type));
  const clean = [...s.series.values()].reduce((n: number, m: any) => n + m.size, 0);
  assert.ok(clean < raw.length, 'duplicates were removed');
  assert.deepEqual([...s.series.keys()].sort(), ['carnation', 'lily', 'marigold', 'rose']);
  assert.ok(keys.size > 0);
});

test('HSS: features for day D do not change when later readings change', () => {
  const s = hssLoaded();
  const [pid, m] = [...s.days.entries()][3];
  const date = '2026-11-05';
  const before = s.sampleFor(pid, date);
  assert.ok(before);
  for (const [d, day] of m) if (d > date) Object.assign(day, { hr: 220, sys: 250, spo2: 70, spo2Min: 70, sysMax: 250, risk: 1 });
  const after = s.sampleFor(pid, date);
  assert.deepEqual(after.x, before.x);
});

test('HSS: the target is tomorrow\'s status, features never include it', () => {
  const s = hssLoaded();
  for (const smp of s.samples.slice(0, 2000)) {
    const next = s.days.get(smp.patientId).get(addDays(smp.date, 1));
    assert.equal(smp.y, next.risk);
  }
  // flipping tomorrow's risk must not move today's features
  const smp = s.samples.find((x: any) => x.date === '2026-11-05');
  const before = s.sampleFor(smp.patientId, smp.date).x.slice();
  const next = s.days.get(smp.patientId).get(addDays(smp.date, 1));
  next.risk = 1 - next.risk;
  assert.deepEqual(s.sampleFor(smp.patientId, smp.date).x, before);
});

test('HSS: the 7-day average excludes the current day', () => {
  const s = hssLoaded();
  const smp = s.samples.find((x: any) => x.date === '2026-11-05');
  const m = s.days.get(smp.patientId);
  const prior = [1, 2, 3, 4, 5, 6, 7].map((k) => m.get(addDays(smp.date, -k))).filter(Boolean).map((d: any) => d.sys);
  assert.ok(Math.abs(smp.vitals.sys[1] - mean(prior)) < 1e-9);
});

test('HSS: split by date, training targets never reach into the test period', async () => {
  const s: any = new HssService(cfg);
  await s.train();
  const train = s.samples.filter((x: any) => x.date < s.trainEnd), test = s.samples.filter((x: any) => x.date >= s.trainEnd);
  assert.ok(train.length > 500 && test.length > 200);
  const lastTrain = train.map((x: any) => x.date).sort().pop();
  assert.ok(addDays(lastTrain, 1) <= s.trainEnd, 'last training target day is inside the training period');
  const rep = await s.evaluate();
  assert.ok(rep.testPeriod.startsWith(s.trainEnd));
});

test('HSS: scaler is fitted on training rows only', async () => {
  const s: any = new HssService(cfg);
  await s.train();
  const train = s.samples.filter((x: any) => x.date < s.trainEnd);
  for (let j = 0; j < 3; j++) assert.ok(Math.abs(s.scaler.mean[j] - mean(train.map((x: any) => x.x[j]))) < 1e-9);
});

test('HSS: missing readings and impossible values are never treated as normal', () => {
  const s = hssLoaded();
  const raw = readCsv('data/hss_patient_readings.csv');
  const blanks = raw.filter((r) => r.heart_rate === '' && r.systolic_bp === '' && r.spo2 === '').length;
  assert.ok(blanks > 0 && s.gaps.find((g: any) => g.issue.startsWith('Missed')).rowsAffected <= blanks);
  for (const m of s.days.values()) for (const d of m.values()) {
    for (const v of [d.hr, d.sys, d.spo2]) assert.ok(v === null || v > 0);
    if (d.spo2Min !== null) assert.ok(d.spo2Min >= 70 && d.spo2Min <= 100, 'impossible SpO2 removed');
    if (d.sysMax !== null) assert.ok(d.sysMax <= 250, 'impossible BP removed');
  }
});

test('HSS: duplicates are removed once', () => {
  const s = hssLoaded();
  const dup = s.gaps.find((g: any) => g.issue === 'Duplicate rows').rowsAffected;
  assert.ok(dup > 0);
  const raw = readCsv('data/hss_patient_readings.csv');
  const uniq = new Set(raw.map((r) => [r.patient_id, r.timestamp, r.heart_rate, r.systolic_bp, r.spo2].join('|')));
  assert.equal(raw.length - uniq.size, dup);
});

test('models beat their baselines on the held-out test period', async () => {
  const e: any = new EssService(cfg), h: any = new HssService(cfg);
  const er = await e.evaluate(), hr = await h.evaluate();
  assert.ok(er.model['MAE (units)'] < er.baseline['MAE (units)']);
  assert.ok(er.model['WAPE (%)'] < er.baseline['WAPE (%)']);
  assert.ok(hr.model['Recall (%)'] > hr.baseline['Recall (%)']);
  assert.ok(hr.model.FN < hr.baseline.FN);
});
