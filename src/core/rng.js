// MIRAYA Core — Seeded random number engine
// Deterministic, stream-separated pseudo-random generation. No Math.random() is used anywhere in MIRAYA Core.
export const RNG_VERSION = 'rng-1.0.0';

/** Independent named random streams (spec §19 Reproducibility). */
export const STREAMS = Object.freeze({
  POPULATION: 'population',
  PREFERENCE: 'preference',
  MARKET: 'market',
  DECISION: 'decision',
  OPTIMIZATION: 'optimization',
  EVIDENCE: 'evidence',
  EXPERIENCE: 'experience',
});

/** FNV-1a 32-bit string hash. */
export function hashString(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Stable hash of any JSON-serialisable value (keys sorted). */
export function hashValue(value) {
  return hashString(stableStringify(value)).toString(16).padStart(8, '0');
}

export function stableStringify(v) {
  if (v === null || typeof v !== 'object') return JSON.stringify(v);
  if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
  return '{' + Object.keys(v).sort().filter((k) => v[k] !== undefined)
    .map((k) => JSON.stringify(k) + ':' + stableStringify(v[k])).join(',') + '}';
}

function mulberry32(a) {
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  /** @param {number|string} seed  @param {string} stream */
  constructor(seed, stream = 'default') {
    this.seed = seed;
    this.stream = stream;
    this._next = mulberry32(hashString(`${seed}::${stream}`));
    this._spare = null;
  }
  next() { return this._next(); }
  uniform(a = 0, b = 1) { return a + (b - a) * this._next(); }
  int(a, b) { return a + Math.floor(this._next() * (b - a + 1)); }
  bernoulli(p) { return this._next() < p; }
  normal(mu = 0, sd = 1) {
    if (this._spare !== null) { const z = this._spare; this._spare = null; return mu + sd * z; }
    let u = 0, v = 0;
    while (u <= 1e-12) u = this._next();
    v = this._next();
    const r = Math.sqrt(-2 * Math.log(u));
    this._spare = r * Math.sin(2 * Math.PI * v);
    return mu + sd * r * Math.cos(2 * Math.PI * v);
  }
  /** Log-normal parameterised by its median and log-sd. */
  lognormalMedian(median, sigma) { return median * Math.exp(this.normal(0, sigma)); }
  gamma(shape) {
    if (shape < 1) return this.gamma(shape + 1) * Math.pow(this._next() || 1e-12, 1 / shape);
    const d = shape - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      let x, v;
      do { x = this.normal(); v = 1 + c * x; } while (v <= 0);
      v = v * v * v;
      const u = this._next();
      if (u < 1 - 0.0331 * x ** 4) return d * v;
      if (Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
    }
  }
  /** Beta distribution parameterised by mean and concentration. */
  betaMean(mean, concentration = 8) {
    const m = Math.min(0.98, Math.max(0.02, mean));
    const a = this.gamma(m * concentration), b = this.gamma((1 - m) * concentration);
    return a / (a + b);
  }
  choice(arr) { return arr[Math.floor(this._next() * arr.length)]; }
  /** Weighted choice from {key: weight} or [[key, weight]]. */
  weighted(weights) {
    const entries = Array.isArray(weights) ? weights : Object.entries(weights);
    let total = 0;
    for (const [, w] of entries) total += w;
    let r = this._next() * total;
    for (const [k, w] of entries) { r -= w; if (r <= 0) return k; }
    return entries[entries.length - 1][0];
  }
  shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this._next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  fork(name) { return new Rng(this.seed, `${this.stream}/${name}`); }
}

/** Common random numbers: one uniform per index, identical for every alternative evaluated. */
export function uniformsFor(seed, stream, n) {
  const r = new Rng(seed, stream);
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = r.next();
  return out;
}
