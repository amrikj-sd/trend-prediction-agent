/**
 * Seeded synthetic data generator. No real patients or sales.
 *  - data/hss_patient_readings.csv  40 patients, 3 readings/day, 2026-09-01 .. 2026-11-30
 *  - data/ess_flower_sales.csv      4 flowers, daily, 2025-01-01 .. 2026-11-30
 * Both files contain deliberate data gaps (duplicates, missing values, odd spellings, ...).
 * Run: npm run generate:data
 */
import { mkdirSync, writeFileSync } from 'fs';
import { rng } from '../src/common/rng';
import { addDays, dateRange, dow } from '../src/common/dates';
import { eventOn } from '../src/common/calendar';
import { stringifyCsv } from '../src/common/csv';

mkdirSync('data', { recursive: true });
const r = rng(42);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* ================= HSS ================= */
const DAYS = dateRange('2026-09-01', '2026-11-30');
type Row = Record<string, string | number | null>;
const hss: Row[] = [];
const counts = { dropped: 0, blank: 0, impossible: 0, dup: 0 };
let riskDays = 0, patientDays = 0;

for (let p = 1; p <= 40; p++) {
  const id = 'P' + String(p).padStart(3, '0');
  const hyper = r.next() < 0.25;
  const base = {
    hr: r.int(66, 86), sys: hyper ? r.int(138, 150) : r.int(112, 136), spo2: r.int(95, 98),
    glucose: r.int(90, 160), steps: r.int(2000, 8000), age: r.int(30, 85),
  };
  // episodes: gradual drift for 4-6 days, then 2-3 days over the limit, then recovery
  const episodes: { s: number; L: number; P: number; kind: 'spo2' | 'bp' }[] = [];
  if (r.next() < 0.75) {
    const n = r.int(2, 4);
    for (let a = 0; a < 40 && episodes.length < n; a++) {
      const s = r.int(3, 82), L = r.int(4, 6), P = r.int(2, 3);
      if (episodes.every((e) => Math.abs(e.s - s) > 14)) episodes.push({ s, L, P, kind: hyper && r.next() < 0.6 ? 'bp' : 'spo2' });
    }
  }
  const dev = (day: number) => {
    let f = 0, kind: 'spo2' | 'bp' = 'spo2';
    for (const e of episodes) {
      const k = day - e.s;
      let v = 0;
      if (k >= 0 && k < e.L) v = (k + 1) / e.L;
      else if (k >= e.L && k < e.L + e.P) v = 1;
      else if (k >= e.L + e.P && k < e.L + e.P + 2) v = 0.5 - 0.25 * (k - e.L - e.P);
      if (v > f) { f = v; kind = e.kind; }
    }
    return { f, kind };
  };
  const replaced = r.next() < 0.15;
  const replaceDay = r.int(20, 70), bias = r.pick([-2, -1, 1, 2]);
  const dayHasRisk: boolean[] = [];

  DAYS.forEach((date, di) => {
    const { f, kind } = dev(di);
    const steps = Math.round(base.steps * (0.7 + 0.6 * r.next()) * (1 - 0.4 * f));
    let anyRisk = false;
    [8, 14, 20].forEach((hour, ri) => {
      const afterReplace = replaced && di >= replaceDay;
      let spo2 = base.spo2 - (kind === 'spo2' ? f * (base.spo2 - 90.5) : f * 1.5) + 0.7 * r.normal() + (afterReplace ? bias : 0);
      let sys = base.sys + (kind === 'bp' ? f * (164 - base.sys) : f * 6) + 4 * r.normal();
      let hr = base.hr + [0, 4, 2][ri] + f * 14 + 4 * r.normal();
      spo2 = Math.round(clamp(spo2, 80, 100)); sys = Math.round(sys); hr = Math.round(hr);
      if (spo2 < 92 || sys >= 160) anyRisk = true;
      const ts = `${date}T${String(hour).padStart(2, '0')}:${String(r.int(0, 25)).padStart(2, '0')}:00`;
      const row: Row = {
        patient_id: id, timestamp: ts, device_id: `DV-${id.slice(1)}${afterReplace ? 'B' : 'A'}`,
        heart_rate: hr, systolic_bp: sys, spo2, age: base.age,
        glucose: Math.round(base.glucose + 8 * r.normal()), steps: Math.round((steps * (ri + 1)) / 3),
      };
      const u = r.next();
      if (u < 0.02) { counts.dropped++; return; }                       // reading never arrived
      if (u < 0.05) {                                                    // device sent nothing
        counts.blank++;
        Object.assign(row, { heart_rate: '', systolic_bp: '', spo2: '', glucose: '', steps: '' });
      } else if (u < 0.054) {                                            // impossible value
        counts.impossible++;
        const k = r.pick(['heart_rate', 'systolic_bp', 'spo2']);
        row[k] = k === 'spo2' ? r.pick([0, 127]) : k === 'heart_rate' ? r.pick([0, 310]) : r.pick([0, 400]);
      }
      hss.push(row);
      if (r.next() < 0.007) { counts.dup++; hss.push({ ...row }); }      // duplicate
    });
    patientDays++;
    if (anyRisk) riskDays++;
    dayHasRisk.push(anyRisk);
  });
}
hss.sort((a, b) => String(a.timestamp).localeCompare(String(b.timestamp)) || String(a.patient_id).localeCompare(String(b.patient_id)));
writeFileSync('data/hss_patient_readings.csv', stringifyCsv(hss, ['patient_id', 'timestamp', 'device_id', 'heart_rate', 'systolic_bp', 'spo2', 'age', 'glucose', 'steps']));
console.log(`hss_patient_readings.csv: ${hss.length} rows; risk days ${riskDays}/${patientDays} (${((100 * riskDays) / patientDays).toFixed(1)}%); injected`, counts);

/* ================= ESS ================= */
const FLOWERS = [
  { name: 'rose', base: 80, price: 40, vday: 2.6, diwali: 1.2 },
  { name: 'marigold', base: 45, price: 20, vday: 1.0, diwali: 2.7 },
  { name: 'lily', base: 30, price: 60, vday: 1.4, diwali: 1.2 },
  { name: 'carnation', base: 25, price: 30, vday: 1.5, diwali: 1.1 },
];
const SPELL: Record<string, string[]> = {
  rose: ['Rose', 'ROSE', 'roses', 'Rosee'], marigold: ['Marigold', 'marigold ', 'Merigold', 'MARIGOLD'],
  lily: ['Lily', 'lilly', 'LILY'], carnation: ['Carnation', 'carnations', 'CARNATION'],
};
const WD = [1.15, 0.85, 0.85, 0.9, 0.95, 1.1, 1.3]; // Sun..Sat
const SALE_DAYS = dateRange('2025-01-01', '2026-11-30');
const ess: Row[] = [];
const ec = { dup: 0, spelling: 0, missingDates: 0, price: 0, waste: 0, event: 0, stockout: 0 };

for (const f of FLOWERS) {
  const blockStart = r.int(100, 500);
  SALE_DAYS.forEach((date, i) => {
    const ev = eventOn(date);
    const promo = r.next() < 0.06 ? 1 : 0;
    const evMult = ev === 'valentines' ? f.vday : ev === 'diwali' ? f.diwali : 1;
    const mean = f.base * (1 + 0.25 * (i / SALE_DAYS.length)) * WD[dow(date)] * evMult * (promo ? 1.25 : 1);
    const demand = Math.max(0, Math.round(mean + 0.1 * mean * r.normal()));
    const stock = Math.max(5, Math.round(mean * (1.1 + 0.4 * r.next())));
    const sold = Math.min(demand, stock);
    const stockout = demand >= stock ? 1 : 0;
    if (stockout) ec.stockout++;
    const wasted = Math.round(0.6 * Math.max(0, stock - sold));
    const price = Math.round(f.price * (promo ? 0.85 : 1) * (ev ? 1.1 : 1));
    if (r.next() < 0.012 || (i >= blockStart && i < blockStart + 3)) { ec.missingDates++; return; }   // lost / missing day
    const row: Row = {
      date, flower_type: f.name, units_sold: sold, opening_stock: stock, stockout_flag: stockout,
      promotion: promo, event: ev, price, units_wasted: wasted,
    };
    if (r.next() < 0.03) { row.flower_type = r.pick(SPELL[f.name]); ec.spelling++; }
    if (r.next() < 0.02) { row.price = ''; ec.price++; }
    if (r.next() < 0.02) { row.units_wasted = ''; ec.waste++; }
    if (ev && r.next() < 0.2) { row.event = ''; ec.event++; }
    ess.push(row);
    if (r.next() < 0.008) { ec.dup++; ess.push({ ...row }); }
  });
}
ess.sort((a, b) => String(a.date).localeCompare(String(b.date)));
writeFileSync('data/ess_flower_sales.csv', stringifyCsv(ess, ['date', 'flower_type', 'units_sold', 'opening_stock', 'stockout_flag', 'promotion', 'event', 'price', 'units_wasted']));
console.log(`ess_flower_sales.csv: ${ess.length} rows; injected`, ec);
