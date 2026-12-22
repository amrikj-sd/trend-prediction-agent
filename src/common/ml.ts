import { Rng, rng } from './rng';

export const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export class Scaler {
  constructor(readonly mean: number[], readonly std: number[]) {}
  static fit(X: number[][]) {
    const d = X[0].length;
    const m = Array.from({ length: d }, (_, j) => mean(X.map((r) => r[j])));
    const s = Array.from({ length: d }, (_, j) => Math.sqrt(mean(X.map((r) => (r[j] - m[j]) ** 2))) || 1);
    return new Scaler(m, s);
  }
  apply(x: number[]) { return x.map((v, i) => (v - this.mean[i]) / this.std[i]); }
}

/* ---------- logistic regression ---------- */
export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
export interface Logistic { w: number[]; b: number }
export function trainLogistic(X: number[][], y: number[], o: { lr?: number; epochs?: number; l2?: number; posWeight?: number } = {}): Logistic {
  const { lr = 0.2, epochs = 1500, l2 = 1e-3, posWeight = 1 } = o;
  const n = X.length, d = X[0].length;
  const w = new Array(d).fill(0);
  let b = 0;
  for (let e = 0; e < epochs; e++) {
    const gw = new Array(d).fill(0);
    let gb = 0;
    for (let i = 0; i < n; i++) {
      let z = b;
      for (let j = 0; j < d; j++) z += w[j] * X[i][j];
      const err = (sigmoid(z) - y[i]) * (y[i] ? posWeight : 1);
      for (let j = 0; j < d; j++) gw[j] += err * X[i][j];
      gb += err;
    }
    for (let j = 0; j < d; j++) w[j] -= lr * (gw[j] / n + l2 * w[j]);
    b -= lr * (gb / n);
  }
  return { w, b };
}
export const predictLogistic = (m: Logistic, x: number[]) => sigmoid(m.b + m.w.reduce((s, wj, j) => s + wj * x[j], 0));

/* ---------- linear regression (ridge, normal equations) ---------- */
export interface Linear { w: number[]; b: number }
export function trainLinear(X: number[][], y: number[], ridge = 1e-3): Linear {
  const d = X[0].length + 1;
  const A = Array.from({ length: d }, () => new Array(d + 1).fill(0));
  for (let i = 0; i < X.length; i++) {
    const r = [...X[i], 1];
    for (let a = 0; a < d; a++) {
      for (let c = 0; c < d; c++) A[a][c] += r[a] * r[c];
      A[a][d] += r[a] * y[i];
    }
  }
  for (let a = 0; a < d - 1; a++) A[a][a] += ridge * X.length;
  for (let c = 0; c < d; c++) {
    let p = c;
    for (let r = c + 1; r < d; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < d; r++) {
      if (r === c) continue;
      const f = A[r][c] / A[c][c];
      for (let k = c; k <= d; k++) A[r][k] -= f * A[c][k];
    }
  }
  const sol = A.map((row, i) => row[d] / row[i]);
  return { w: sol.slice(0, d - 1), b: sol[d - 1] };
}
export const predictLinear = (m: Linear, x: number[]) => m.b + m.w.reduce((s, wj, j) => s + wj * x[j], 0);

/* ---------- random forest (regression) ---------- */
interface Node { v: number; f?: number; t?: number; l?: Node; r?: Node }
function build(X: number[][], y: number[], idx: number[], depth: number, o: ForestOpts, rand: Rng): Node {
  const n = idx.length;
  const sum = idx.reduce((s, i) => s + y[i], 0);
  const node: Node = { v: sum / n };
  if (depth >= o.maxDepth || n < 2 * o.minLeaf) return node;
  const d = X[0].length;
  const feats = Array.from({ length: d }, (_, i) => i).sort(() => rand.next() - 0.5).slice(0, o.mtry);
  let best = { score: sum * sum / n + 1e-9, f: -1, t: 0 };
  for (const f of feats) {
    const vals = [...new Set(idx.map((i) => X[i][f]))].sort((a, b) => a - b);
    if (vals.length < 2) continue;
    const step = Math.max(1, Math.floor(vals.length / 12));
    for (let k = step; k < vals.length; k += step) {
      const t = (vals[k - 1] + vals[k]) / 2;
      let sl = 0, nl = 0;
      for (const i of idx) if (X[i][f] <= t) { sl += y[i]; nl++; }
      const nr = n - nl;
      if (nl < o.minLeaf || nr < o.minLeaf) continue;
      const score = sl * sl / nl + (sum - sl) ** 2 / nr;
      if (score > best.score) best = { score, f, t };
    }
  }
  if (best.f < 0) return node;
  node.f = best.f; node.t = best.t;
  node.l = build(X, y, idx.filter((i) => X[i][best.f] <= best.t), depth + 1, o, rand);
  node.r = build(X, y, idx.filter((i) => X[i][best.f] > best.t), depth + 1, o, rand);
  return node;
}
export interface ForestOpts { trees: number; maxDepth: number; minLeaf: number; mtry: number }
export class RandomForest {
  private constructor(private trees: Node[]) {}
  static train(X: number[][], y: number[], o: Partial<ForestOpts> = {}, seed = 7) {
    const opts: ForestOpts = { trees: 60, maxDepth: 8, minLeaf: 5, mtry: Math.max(2, Math.ceil(X[0].length / 2)), ...o };
    const rand = rng(seed);
    const trees = Array.from({ length: opts.trees }, () => {
      const idx = Array.from({ length: X.length }, () => Math.floor(rand.next() * X.length));
      return build(X, y, idx, 0, opts, rand);
    });
    return new RandomForest(trees);
  }
  predict(x: number[]) {
    let s = 0;
    for (let t of this.trees) {
      while (t.f !== undefined) t = x[t.f] <= t.t! ? t.l! : t.r!;
      s += t.v;
    }
    return s / this.trees.length;
  }
}

/* ---------- metrics ---------- */
export function classification(actual: number[], pred: number[]) {
  let TP = 0, FP = 0, FN = 0, TN = 0;
  actual.forEach((a, i) => (a ? (pred[i] ? TP++ : FN++) : pred[i] ? FP++ : TN++));
  const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);
  return { TP, FP, FN, TN, 'Recall (%)': pct(TP, TP + FN), 'Precision (%)': pct(TP, TP + FP), 'Accuracy (%)': pct(TP + TN, actual.length) };
}
export function regression(actual: number[], pred: number[]) {
  const err = actual.reduce((s, a, i) => s + Math.abs(a - pred[i]), 0);
  const tot = actual.reduce((s, a) => s + a, 0);
  return { 'MAE (units)': Math.round((100 * err) / actual.length) / 100, 'WAPE (%)': Math.round((1000 * err) / tot) / 10 };
}
