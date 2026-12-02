// MIRAYA Core — statistical utilities and explainable k-means segmentation
import { Rng } from './rng.js';

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const round = (x, d = 3) => { const f = 10 ** d; return Math.round((x + Number.EPSILON) * f) / f; };
export const sum = (a) => { let s = 0; for (const v of a) s += v; return s; };
export const mean = (a) => (a.length ? sum(a) / a.length : 0);
export function sd(a) {
  if (a.length < 2) return 0;
  const m = mean(a); let s = 0;
  for (const v of a) s += (v - m) ** 2;
  return Math.sqrt(s / (a.length - 1));
}
export function quantile(a, q) {
  if (!a.length) return 0;
  const s = Float64Array.from(a).sort();
  const pos = (s.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return s[lo] + (s[hi] - s[lo]) * (pos - lo);
}
export function gini(values) {
  const v = Float64Array.from(values).sort(); const n = v.length;
  if (!n) return 0; const total = sum(v); if (total <= 0) return 0;
  let cum = 0; for (let i = 0; i < n; i++) cum += (i + 1) * v[i];
  return (2 * cum) / (n * total) - (n + 1) / n;
}
export function histogram(values, bins = 12, lo, hi) {
  const min = lo ?? Math.min(...values), max = hi ?? Math.max(...values);
  const w = (max - min) / bins || 1;
  const counts = new Array(bins).fill(0);
  for (const v of values) counts[clamp(Math.floor((v - min) / w), 0, bins - 1)]++;
  return counts.map((c, i) => ({ x0: min + i * w, x1: min + (i + 1) * w, count: c }));
}
/** Percentile bootstrap CI for a proportion of flags (0/1). */
export function bootstrapProportion(flags, rng, resamples = 200, alpha = 0.1) {
  const n = flags.length; if (!n) return { est: 0, lo: 0, hi: 0 };
  const est = mean(flags); const stats = new Float64Array(resamples);
  for (let b = 0; b < resamples; b++) {
    let s = 0; for (let i = 0; i < n; i++) s += flags[(rng.next() * n) | 0];
    stats[b] = s / n;
  }
  return { est, lo: quantile(stats, alpha / 2), hi: quantile(stats, 1 - alpha / 2) };
}
/** Standardised mean difference (Cohen's d with pooled SD). */
export function smd(a, b) {
  if (a.length < 2 || b.length < 2) return 0;
  const pooled = Math.sqrt(((a.length - 1) * sd(a) ** 2 + (b.length - 1) * sd(b) ** 2) / (a.length + b.length - 2));
  return pooled > 1e-9 ? (mean(a) - mean(b)) / pooled : 0;
}
export function summarize(a) {
  return { n: a.length, mean: mean(a), sd: sd(a), min: a.length ? Math.min(...a) : 0, max: a.length ? Math.max(...a) : 0,
    p05: quantile(a, 0.05), p50: quantile(a, 0.5), p95: quantile(a, 0.95) };
}
export function logSumExp(arr) {
  let m = -Infinity; for (const v of arr) if (v > m) m = v;
  if (m === -Infinity) return -Infinity;
  let s = 0; for (const v of arr) s += Math.exp(v - m);
  return m + Math.log(s);
}
/** Numerically stable softmax. */
export function softmax(arr) {
  const lse = logSumExp(arr);
  return arr.map((v) => Math.exp(v - lse));
}

/**
 * Seeded k-means++ on standardised features. Returns assignments and centroid z-scores
 * so each cluster can be described by its most distinctive features (explainable segmentation).
 */
export function kmeans(rows, featureNames, k, seed, iters = 40) {
  const n = rows.length, d = featureNames.length;
  const mu = new Array(d).fill(0), sg = new Array(d).fill(0);
  for (let j = 0; j < d; j++) { const col = rows.map((r) => r[j]); mu[j] = mean(col); sg[j] = sd(col) || 1; }
  const X = rows.map((r) => r.map((v, j) => (v - mu[j]) / sg[j]));
  const rng = new Rng(seed, 'population/kmeans');
  const dist2 = (a, b) => { let s = 0; for (let j = 0; j < d; j++) s += (a[j] - b[j]) ** 2; return s; };
  const C = [X[(rng.next() * n) | 0].slice()];
  while (C.length < k) {
    const D = X.map((x) => Math.min(...C.map((c) => dist2(x, c))));
    let r = rng.next() * sum(D), idx = 0;
    for (; idx < n - 1; idx++) { r -= D[idx]; if (r <= 0) break; }
    C.push(X[idx].slice());
  }
  const assign = new Int32Array(n);
  let it = 0;
  for (; it < iters; it++) {
    let changed = 0;
    for (let i = 0; i < n; i++) {
      let best = 0, bd = Infinity;
      for (let c = 0; c < k; c++) { const dd = dist2(X[i], C[c]); if (dd < bd) { bd = dd; best = c; } }
      if (assign[i] !== best) { assign[i] = best; changed++; }
    }
    for (let c = 0; c < k; c++) {
      const acc = new Array(d).fill(0); let cnt = 0;
      for (let i = 0; i < n; i++) if (assign[i] === c) { cnt++; for (let j = 0; j < d; j++) acc[j] += X[i][j]; }
      if (cnt) C[c] = acc.map((v) => v / cnt);
    }
    if (!changed && it > 0) break;
  }
  let inertia = 0; for (let i = 0; i < n; i++) inertia += dist2(X[i], C[assign[i]]);
  const clusters = C.map((c, ci) => {
    const size = assign.reduce((s, a) => s + (a === ci ? 1 : 0), 0);
    const ranked = featureNames.map((f, j) => ({ feature: f, z: c[j] })).sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
    return { id: ci, size, centroidZ: Object.fromEntries(featureNames.map((f, j) => [f, round(c[j], 2)])), distinctive: ranked.slice(0, 3).map((r) => ({ feature: r.feature, z: round(r.z, 2) })) };
  });
  return { assign, clusters, iterations: it + 1, inertia: round(inertia, 2) };
}
