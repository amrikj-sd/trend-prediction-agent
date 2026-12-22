import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EssService } from '../src/ess/ess.service';

const e: any = new EssService({ get: (_: string) => undefined } as any);

test('ESS dashboard forecasts every flower for the day after the data ends by default', async () => {
  const d = await e.dashboard();
  assert.equal(d.date, '2026-12-01');
  assert.ok(d.isFuture);
  assert.equal(d.flowers.length, 4);
  const ok = d.flowers.filter((f: any) => f.status === 'forecast');
  assert.equal(d.kpis.totalForecast, ok.reduce((a: number, f: any) => a + f.forecast, 0));
  assert.equal(d.kpis.totalBaseline, ok.reduce((a: number, f: any) => a + f.baseline, 0));
  assert.equal(d.kpis.actualTotal, null);
  assert.ok(ok.every((f: any) => f.low <= f.forecast && f.forecast <= f.high && f.series.units.length === 28));
});

test('ESS dashboard on a past day shows actuals and the Diwali event', async () => {
  const d = await e.dashboard('2026-11-08');
  assert.equal(d.kpis.event, 'diwali');
  assert.equal(d.kpis.flowersOnEvent, 4);
  assert.equal(d.kpis.actualTotal, d.flowers.reduce((a: number, f: any) => a + f.actual, 0));
  assert.ok(d.kpis.modelAbsError < d.kpis.baselineAbsError, 'model beats same-day-last-week on Diwali');
});

test('ESS dashboard chart covers the test period only, with all flowers per day', async () => {
  const d = await e.dashboard();
  assert.ok(d.chart.length > 60);
  assert.ok(d.chart.every((c: any) => c.date > e.trainEnd));
  assert.ok(d.model.errorCut > 0 && d.model.wape < d.model.baselineWape);
});

test('ESS dashboard rejects dates beyond tomorrow and ignores non-dates', async () => {
  await assert.rejects(() => e.dashboard('2027-01-01'), /furthest forecast/);
  assert.equal((await e.dashboard('tomorrow')).date, '2026-12-01');
});
