import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, daysBetween, dateRange, dow, isIsoDate } from '../src/common/dates';
import { eventOn } from '../src/common/calendar';
import { parseCsv, stringifyCsv } from '../src/common/csv';
import { canonFlower } from '../src/ess/ess.service';
import { HssService } from '../src/hss/hss.service';
import { RouterService } from '../src/agent/router.service';
import { AgentService } from '../src/agent/agent.service';

const cfg = { get: (_: string) => undefined } as any;

test('date helpers', () => {
  assert.equal(addDays('2026-10-31', 1), '2026-11-01');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(daysBetween('2026-10-17', '2026-10-24'), 7);
  assert.equal(dow('2026-10-24'), 6); // Saturday
  assert.equal(dateRange('2026-01-30', '2026-02-02').length, 4);
  assert.ok(isIsoDate('2026-11-07'));
  assert.ok(!isIsoDate('tomorrow') && !isIsoDate('2026-13-45') && !isIsoDate(undefined));
});

test('event calendar', () => {
  assert.equal(eventOn('2026-02-14'), 'valentines');
  assert.equal(eventOn('2026-11-08'), 'diwali');
  assert.equal(eventOn('2026-06-01'), '');
});

test('csv round trip keeps blanks', () => {
  const text = stringifyCsv([{ a: 1, b: '', c: 'x' }], ['a', 'b', 'c']);
  assert.deepEqual(parseCsv(text), [{ a: '1', b: '', c: 'x' }]);
});

test('flower names are standardised', () => {
  for (const s of ['Rose', 'ROSE', 'roses', 'Rosee', ' rose ']) assert.equal(canonFlower(s), 'rose', s);
  for (const s of ['Merigold', 'marigold ', 'MARIGOLD']) assert.equal(canonFlower(s), 'marigold', s);
  assert.equal(canonFlower('lilly'), 'lily');
  assert.equal(canonFlower('lilies'), 'lily');
  assert.equal(canonFlower('carnations'), 'carnation');
  assert.equal(canonFlower('table'), null);
});

test('HSS risk rule: SpO2 < 92 or systolic >= 160, nulls never count as risk', () => {
  const h = new HssService(cfg);
  assert.ok(h.isRisk({ spo2: 91, systolic: 120 }));
  assert.ok(!h.isRisk({ spo2: 92, systolic: 159 }));
  assert.ok(h.isRisk({ spo2: 95, systolic: 160 }));
  assert.ok(!h.isRisk({ spo2: null, systolic: null }));
});

test('HSS thresholds come from config', () => {
  const h = new HssService({ get: (k: string) => ({ HSS_SPO2_BELOW: '94' } as any)[k] } as any);
  assert.ok(h.isRisk({ spo2: 93, systolic: 120 }));
});

test('keyword router sends queries to the right model and asks when unclear', () => {
  const r = new RouterService({ mode: 'mock' } as any);
  assert.deepEqual(
    (({ domain, patientId, date }) => ({ domain, patientId, date }))(r.keywordRoute('Is patient p003 at risk after 2026-11-10?')),
    { domain: 'hss', patientId: 'P003', date: '2026-11-10' });
  assert.equal(r.keywordRoute('How many roses will we sell?').domain, 'ess');
  assert.equal(r.keywordRoute('How many roses will we sell?').flower, 'rose');
  assert.equal(r.keywordRoute('hello').domain, 'unknown');
  assert.equal(r.keywordRoute('patient risk and rose sales').domain, 'unknown');
});

function agent(route: any) {
  const calls: any[] = [];
  const a = new AgentService(
    { engine: 'test' } as any,
    { route: async () => route } as any,
    { predict: async (x: any) => (calls.push(['hss', x]), { ok: 'hss' }) } as any,
    { predict: async (x: any) => (calls.push(['ess', x]), { ok: 'ess' }) } as any,
  );
  return { a, calls };
}

test('agent routes to HSS and ESS, passing valid dates only', async () => {
  let t = agent({ domain: 'hss', patientId: 'P001', date: '2026-11-05' });
  assert.equal((await t.a.ask('q')).outcome, 'predicted');
  assert.deepEqual(t.calls, [['hss', { patientId: 'P001', date: '2026-11-05' }]]);
  t = agent({ domain: 'ess', flower: 'rose', date: 'tomorrow' });
  await t.a.ask('q');
  assert.deepEqual(t.calls, [['ess', { flower: 'rose', date: undefined }]]);
});

test('agent asks for missing details and never calls a model when unclear', async () => {
  for (const route of [{ domain: 'unknown', clarification: 'which?' }, { domain: 'hss' }, { domain: 'ess' }]) {
    const t = agent(route);
    assert.equal((await t.a.ask('q')).outcome, 'clarify');
    assert.equal(t.calls.length, 0);
  }
});
