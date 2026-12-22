import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HssService } from '../src/hss/hss.service';

const h: any = new HssService({ get: (_: string) => undefined } as any);

test('dashboard lists every patient, sorted by risk, with consistent KPIs', async () => {
  const d = await h.dashboard('2026-11-05');
  assert.equal(d.patients.length, 40);
  assert.equal(d.kpis.monitored, 40);
  assert.equal(d.kpis.scored + d.kpis.noData, 40);
  const probs = d.patients.filter((p: any) => p.status === 'scored').map((p: any) => p.probability);
  assert.deepEqual(probs, [...probs].sort((a, b) => b - a));
  assert.equal(d.kpis.flagged, d.patients.filter((p: any) => p.flag).length);
  assert.ok(d.kpis.flagged > 0);
  assert.ok(d.patients.every((p: any) => p.series.spo2.length === 14));
});

test('dashboard outcome counts add up to the scored patients with a known next day', async () => {
  const d = await h.dashboard('2026-11-05');
  const o = d.outcomes;
  const known = d.patients.filter((p: any) => p.status === 'scored' && p.actualNextDay !== null).length;
  assert.equal(o.caught + o.missed + o.falseAlarms + o.correctClear, known);
});

test('dashboard defaults to the latest day and rejects dates outside the data', async () => {
  const d = await h.dashboard();
  assert.equal(d.date, d.latest);
  await assert.rejects(() => h.dashboard('2027-01-01'), /Readings run from/);
});

test('a patient with no usable readings is shown as no data, never as low risk', async () => {
  await h.train();
  const id = [...h.days.keys()][0];
  const saved = h.days.get(id);
  h.days.set(id, new Map());
  try {
    const d = await h.dashboard('2026-11-05');
    const p = d.patients.find((x: any) => x.patientId === id);
    assert.equal(p.status, 'no_data');
    assert.equal(p.probability, undefined);
    assert.equal(d.kpis.noData, 1);
  } finally { h.days.set(id, saved); }
});
