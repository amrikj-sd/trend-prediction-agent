import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RandomForest, Scaler, classification, mean, predictLinear, predictLogistic, regression, trainLinear, trainLogistic } from '../src/common/ml';
import { rng } from '../src/common/rng';

test('rng is reproducible for the same seed and differs across seeds', () => {
  const a = rng(1), b = rng(1), c = rng(2);
  const xs = [a.next(), a.next(), a.next()];
  assert.deepEqual(xs, [b.next(), b.next(), b.next()]);
  assert.notEqual(xs[0], c.next());
});

test('Scaler standardises to mean 0 / std 1 and survives constant columns', () => {
  const X = [[1, 5], [2, 5], [3, 5]];
  const s = Scaler.fit(X);
  const Z = X.map((r) => s.apply(r));
  assert.ok(Math.abs(mean(Z.map((r) => r[0]))) < 1e-9);
  assert.deepEqual(Z.map((r) => r[1]), [0, 0, 0]);
});

test('logistic regression separates a linearly separable problem', () => {
  const r = rng(3);
  const X: number[][] = [], y: number[] = [];
  for (let i = 0; i < 300; i++) { const a = r.normal(), b = r.normal(); X.push([a, b]); y.push(a + 0.5 * b > 0 ? 1 : 0); }
  const m = trainLogistic(X, y, { epochs: 600 });
  const pred = X.map((x) => (predictLogistic(m, x) >= 0.5 ? 1 : 0));
  assert.ok(classification(y, pred)['Accuracy (%)'] > 95);
});

test('positive class weight raises recall on an imbalanced problem', () => {
  const r = rng(4);
  const X: number[][] = [], y: number[] = [];
  for (let i = 0; i < 600; i++) { const a = r.normal(); X.push([a]); y.push(a + 0.7 * r.normal() > 1.4 ? 1 : 0); }
  const rec = (w: number) => {
    const m = trainLogistic(X, y, { epochs: 500, posWeight: w });
    return classification(y, X.map((x) => (predictLogistic(m, x) >= 0.5 ? 1 : 0)))['Recall (%)'];
  };
  assert.ok(rec(5) > rec(1));
});

test('linear regression recovers known coefficients', () => {
  const r = rng(5);
  const X: number[][] = [], y: number[] = [];
  for (let i = 0; i < 200; i++) { const a = r.normal(), b = r.normal(); X.push([a, b]); y.push(3 * a - 2 * b + 7); }
  const m = trainLinear(X, y, 1e-9);
  assert.ok(Math.abs(m.w[0] - 3) < 0.01 && Math.abs(m.w[1] + 2) < 0.01 && Math.abs(m.b - 7) < 0.01);
  assert.ok(Math.abs(predictLinear(m, [1, 1]) - 8) < 0.01);
});

test('random forest learns a step function and is deterministic per seed', () => {
  const X = Array.from({ length: 200 }, (_, i) => [i / 200, (i * 7) % 5]);
  const y = X.map((x) => (x[0] > 0.5 ? 10 : 2));
  const f1 = RandomForest.train(X, y, { trees: 20 }, 9);
  const f2 = RandomForest.train(X, y, { trees: 20 }, 9);
  assert.ok(Math.abs(f1.predict([0.9, 1]) - 10) < 1);
  assert.ok(Math.abs(f1.predict([0.1, 1]) - 2) < 1);
  assert.equal(f1.predict([0.3, 2]), f2.predict([0.3, 2]));
});

test('classification metrics match hand-counted values (doc example)', () => {
  // 113 TP, 102 FP, 4 FN, 889 TN
  const actual: number[] = [], pred: number[] = [];
  const add = (n: number, a: number, p: number) => { for (let i = 0; i < n; i++) { actual.push(a); pred.push(p); } };
  add(113, 1, 1); add(102, 0, 1); add(4, 1, 0); add(889, 0, 0);
  const m = classification(actual, pred);
  assert.equal(m.TP, 113); assert.equal(m.FP, 102); assert.equal(m.FN, 4); assert.equal(m.TN, 889);
  assert.equal(m['Recall (%)'], 96.6);
  assert.equal(m['Precision (%)'], 52.6);
  assert.equal(m['Accuracy (%)'], 90.4);
});

test('regression metrics match the 3-day example: MAE 5, WAPE 10%', () => {
  const m = regression([50, 40, 60], [45, 46, 56]);
  assert.equal(m['MAE (units)'], 5);
  assert.equal(m['WAPE (%)'], 10);
});
