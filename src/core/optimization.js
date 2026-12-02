// MIRAYA Core — Evolutionary Optimization Engine (EVOLUTION)
// Constrained NSGA-II (Deb et al., 2002) over a typed product genome, with a random-search baseline
// at equal evaluation budget for comparison. All objectives are maximised.
import { Rng, STREAMS, stableStringify } from './rng.js';
import { normalizeOffer, validateOffer, diffOffers, designPointEconomics } from './products.js';
import { runMarket, decisionDraws, groupSubsample } from './simulation.js';
import { resolveScenario } from '../../data/scenarios.js';
import { round, clamp } from './stats.js';

export const EVOLUTION_VERSION = 'evolution-1.0.0';
export const OBJECTIVES = Object.freeze([
  { key: 'adoption', label: 'Modeled adoption', unit: 'share' },
  { key: 'contribution', label: 'Illustrative contribution', unit: 'SAR / 1k twins' },
  { key: 'affordability', label: 'Affordable share', unit: 'share' },
  { key: 'robustness', label: 'Adverse-market adoption', unit: 'share' },
  { key: 'underserved', label: 'Low-literacy adoption', unit: 'share' },
]);
export const ADVERSE_SCENARIO = Object.freeze({ id: 'adverse_composite', label: 'Adverse composite (congestion 0.7, competitor −20%, demand +20%)', congestion: 0.7, competitorDiscount: 0.2, demandMult: 1.2 });

/** Pareto dominance for maximisation: a dominates b if ≥ on all and > on at least one. */
export function dominates(a, b) {
  let better = false;
  for (let k = 0; k < a.length; k++) { if (a[k] < b[k] - 1e-12) return false; if (a[k] > b[k] + 1e-12) better = true; }
  return better;
}
/** Constraint-domination (Deb): feasible beats infeasible; infeasible compared by violation count. */
function cdominates(x, y) {
  if (x.feasible && !y.feasible) return true;
  if (!x.feasible && !y.feasible) return x.violations.length < y.violations.length;
  if (!x.feasible) return false;
  return dominates(x.obj, y.obj);
}
export function nondominatedSort(pop) {
  const S = pop.map(() => []), n = new Array(pop.length).fill(0), fronts = [[]];
  for (let p = 0; p < pop.length; p++) {
    for (let q = 0; q < pop.length; q++) {
      if (p === q) continue;
      if (cdominates(pop[p], pop[q])) S[p].push(q); else if (cdominates(pop[q], pop[p])) n[p]++;
    }
    if (n[p] === 0) { pop[p].rank = 0; fronts[0].push(p); }
  }
  let i = 0;
  while (fronts[i].length) {
    const next = [];
    for (const p of fronts[i]) for (const q of S[p]) { if (--n[q] === 0) { pop[q].rank = i + 1; next.push(q); } }
    i++; fronts.push(next);
  }
  fronts.pop();
  return fronts;
}
export function crowding(pop, front) {
  for (const i of front) pop[i].crowd = 0;
  if (!front.length || !pop[front[0]].obj) return;
  const M = pop[front[0]].obj.length;
  for (let m = 0; m < M; m++) {
    const s = front.slice().sort((a, b) => (pop[a].obj?.[m] ?? -1e9) - (pop[b].obj?.[m] ?? -1e9));
    const lo = pop[s[0]].obj?.[m] ?? 0, hi = pop[s[s.length - 1]].obj?.[m] ?? 0;
    pop[s[0]].crowd = pop[s[s.length - 1]].crowd = Infinity;
    if (hi - lo < 1e-12) continue;
    for (let k = 1; k < s.length - 1; k++) pop[s[k]].crowd += ((pop[s[k + 1]].obj[m]) - (pop[s[k - 1]].obj[m])) / (hi - lo);
  }
}
export function paretoFilter(items) { return items.filter((a) => !items.some((b) => b !== a && dominates(b.obj, a.obj))); }

/** 2-D hypervolume (maximisation) w.r.t. reference point (0,0) on normalised axes. */
export function hypervolume2D(points) {
  const pts = points.slice().sort((a, b) => b[0] - a[0]);
  let hv = 0, bestY = 0;
  for (const [x, y] of pts) { if (y > bestY) { hv += x * (y - bestY); bestY = y; } }
  return hv;
}

export function buildGenome(base, isTraveler) {
  const g = [
    { key: 'priceSAR', type: 'real', lo: round(base.priceSAR * 0.5, 0), hi: round(base.priceSAR * 1.6, 0), step: 1 },
  ];
  if (base.kind === 'group') {
    g.push({ key: 'sharedPoolGB', type: 'real', lo: Math.max(5, round(base.sharedPoolGB * 0.4, 0)), hi: round(base.sharedPoolGB * 2, 0), step: 5 });
    g.push({ key: 'maxGroupSize', type: 'int', lo: 3, hi: 16 });
    g.push({ key: 'allocationRule', type: 'cat', options: ['free', 'equal'] });
  } else g.push({ key: 'dataGB', type: 'real', lo: Math.max(1, round(base.dataGB * 0.4, 0)), hi: round(base.dataGB * 2.5, 0), step: 1 });
  g.push({ key: 'validityDays', type: 'cat', options: isTraveler ? [7, 10, 14, 21, 30, 45] : [30] });
  g.push({ key: 'esim', type: 'bool' }, { key: 'physicalSim', type: 'bool' }, { key: 'multilingualOnboarding', type: 'bool' },
    { key: 'accessibility', type: 'bool' }, { key: 'support', type: 'cat', options: ['digital', 'hotline', 'in_person'] }, { key: 'spendingCap', type: 'bool' });
  return g;
}
const genesOf = (o) => ({ priceSAR: o.priceSAR, sharedPoolGB: o.sharedPoolGB, maxGroupSize: o.maxGroupSize, allocationRule: o.allocationRule, dataGB: o.dataGB, validityDays: o.validityDays,
  esim: o.activation.esim, physicalSim: o.activation.physicalSim, multilingualOnboarding: o.multilingualOnboarding, accessibility: o.accessibility, support: o.support, spendingCap: o.spendingCap });
function snap(spec, v) {
  if (spec.type === 'real') { const s = spec.step || 1; return clamp(Math.round(v / s) * s, spec.lo, spec.hi); }
  if (spec.type === 'int') return clamp(Math.round(v), spec.lo, spec.hi);
  return v;
}
function randomGene(spec, rng) {
  if (spec.type === 'real') return snap(spec, rng.uniform(spec.lo, spec.hi));
  if (spec.type === 'int') return rng.int(spec.lo, spec.hi);
  if (spec.type === 'cat') return rng.choice(spec.options);
  return rng.bernoulli(0.5);
}
function decode(base, genes, id) {
  return normalizeOffer({ ...base, ...genes, minGroupSize: base.minGroupSize, activation: { physicalSim: genes.physicalSim, esim: genes.esim }, id, name: `${base.name} · ${id}`, origin: 'evolution', parentId: base.id });
}

/**
 * Run bounded NSGA-II. budget: { populationSize, maxGenerations, maxEvaluations, timeLimitMs, patience, sampleTwins }
 * hints: ARENA mitigation hints used to seed directed variants.
 */
export function evolve({ popl, catalog, base, params, budget = {}, hints = [], shouldStop = () => false }) {
  const B = { populationSize: 20, maxGenerations: 12, maxEvaluations: 260, timeLimitMs: 20000, patience: 4, sampleTwins: 500, ...budget };
  const t0 = Date.now();
  const rng = new Rng(popl.meta.seed, STREAMS.OPTIMIZATION);
  const spec = buildGenome(base, popl.meta.context === 'traveler');
  const filter = groupSubsample(popl, B.sampleTwins) || undefined;
  const draws = decisionDraws(popl.meta.seed, popl.twins.length, 0);
  const Sn = resolveScenario('normal'), Sa = resolveScenario('normal', ADVERSE_SCENARIO);
  const cache = new Map(); let evals = 0, cacheHits = 0, idc = 0;
  const rejected = [];
  const evaluate = (genes, meta) => {
    const key = stableStringify(spec.map((s) => genes[s.key]));
    const id = `E${String(++idc).padStart(3, '0')}`;
    if (cache.has(key)) { cacheHits++; return { ...cache.get(key), id, ...meta, cached: true }; }
    const offer = decode(base, genes, id);
    const v = validateOffer(offer, params);
    let r;
    if (!v.valid) {
      r = { key, genes, feasible: false, violations: v.violations.map((x) => x.code), obj: null };
      if (rejected.length < 40) rejected.push({ id, genes, violations: r.violations, generation: meta.generation });
    } else {
      evals++;
      const n = runMarket(popl, [...catalog, offer], Sn, params, { candidateId: offer.id, draws, groupFilter: filter });
      const a = runMarket(popl, [...catalog, offer], Sa, params, { candidateId: offer.id, draws, groupFilter: filter });
      const low = n.candidate.subgroups.literacy?.find((x) => x.key.startsWith('low'));
      const values = { adoption: n.candidate.expectedShare, contribution: n.candidate.contributionPer1k, affordability: n.candidate.affordableShare,
        robustness: a.candidate.expectedShare, underserved: low ? low.adoption : n.candidate.expectedShare };
      r = { key, genes, feasible: true, violations: [], values, obj: OBJECTIVES.map((o) => values[o.key]),
        extras: { planFit: n.candidate.planFit, exhaustionRate: n.candidate.exhaustionRate, activationSuccess: n.candidate.activationSuccess, marginPct: designPointEconomics(offer, params).marginPct } };
    }
    cache.set(key, r);
    return { ...r, id, ...meta };
  };
  const baseGenes = genesOf(base);
  const mutate = (genes, rate) => {
    const g = { ...genes }; const ops = [];
    for (const s of spec) {
      if (!rng.bernoulli(rate)) continue;
      if (s.type === 'real') { const span = s.hi - s.lo; g[s.key] = snap(s, g[s.key] + rng.normal(0, span * 0.12)); }
      else if (s.type === 'int') g[s.key] = snap(s, g[s.key] + (rng.bernoulli(0.5) ? 1 : -1) * rng.int(1, 2));
      else if (s.type === 'cat') g[s.key] = rng.choice(s.options);
      else g[s.key] = !g[s.key];
      ops.push(`mutate:${s.key}`);
    }
    return { g, ops };
  };
  const crossover = (a, b) => {
    const c = {};
    for (const s of spec) {
      if (s.type === 'real') { const u = rng.next(); const beta = u <= 0.5 ? (2 * u) ** (1 / 16) : (1 / (2 * (1 - u))) ** (1 / 16); c[s.key] = snap(s, 0.5 * ((1 + beta) * a[s.key] + (1 - beta) * b[s.key])); }
      else c[s.key] = rng.bernoulli(0.5) ? a[s.key] : b[s.key];
    }
    return c;
  };
  // ---- Initial population: base, ARENA-directed variants, random variants
  let P = [evaluate({ ...baseGenes }, { generation: 0, parents: [], ops: ['base'] })];
  for (const h of hints) {
    const g = { ...baseGenes };
    if (h.field in g) {
      if (h.value !== undefined) g[h.field] = h.value;
      else { const s = spec.find((x) => x.key === h.field); if (s) g[h.field] = snap(s, g[h.field] * (1 + 0.2 * h.direction)); }
      P.push(evaluate(g, { generation: 0, parents: [P[0].id], ops: [`arena-hint:${h.mode}`] }));
    }
  }
  while (P.length < B.populationSize) {
    const { g, ops } = mutate(baseGenes, 0.45);
    P.push(evaluate(g, { generation: 0, parents: [P[0].id], ops: ops.length ? ops : ['clone'] }));
  }
  const archive = new Map(); const addArchive = (ind) => { if (ind.feasible && !archive.has(ind.key)) archive.set(ind.key, ind); };
  P.forEach(addArchive);
  const history = []; let stagnant = 0; let prevFront = '';
  const record = (gen) => {
    const front = paretoFilter([...archive.values()]);
    const sig = front.map((f) => f.key).sort().join('|');
    stagnant = sig === prevFront ? stagnant + 1 : 0; prevFront = sig;
    const feas = P.filter((p) => p.feasible);
    history.push({ generation: gen, populationFeasible: feas.length, populationInfeasible: P.length - feas.length, archiveFeasible: archive.size, paretoSize: front.length, evaluations: evals, cacheHits,
      best: Object.fromEntries(OBJECTIVES.map((o, k) => [o.key, round(Math.max(...[...archive.values()].map((x) => x.obj[k])), 4)])) });
  };
  nondominatedSort(P).forEach((f) => crowding(P, f));
  record(0);
  let gen = 0, stopReason = 'max generations reached';
  const tournament = () => { const a = P[rng.int(0, P.length - 1)], b = P[rng.int(0, P.length - 1)]; if (a.rank !== b.rank) return a.rank < b.rank ? a : b; return (a.crowd ?? 0) >= (b.crowd ?? 0) ? a : b; };
  while (gen < B.maxGenerations) {
    if (shouldStop()) { stopReason = 'cancelled'; break; }
    if (evals >= B.maxEvaluations) { stopReason = `evaluation budget (${B.maxEvaluations}) reached`; break; }
    if (Date.now() - t0 > B.timeLimitMs) { stopReason = `time limit (${B.timeLimitMs} ms) reached`; break; }
    if (stagnant >= B.patience) { stopReason = `converged: Pareto archive unchanged for ${B.patience} generations`; break; }
    gen++;
    const Q = [];
    while (Q.length < B.populationSize) {
      const a = tournament(), b = tournament();
      const child = rng.bernoulli(0.9) ? crossover(a.genes, b.genes) : { ...a.genes };
      const { g, ops } = mutate(child, 1.5 / spec.length);
      Q.push(evaluate(g, { generation: gen, parents: [a.id, b.id], ops: ['crossover', ...ops] }));
    }
    Q.forEach(addArchive);
    const R = [...P, ...Q];
    const fronts = nondominatedSort(R);
    const next = [];
    for (const f of fronts) {
      crowding(R, f);
      if (next.length + f.length <= B.populationSize) next.push(...f.map((i) => R[i]));
      else { next.push(...f.slice().sort((x, y) => R[y].crowd - R[x].crowd).slice(0, B.populationSize - next.length).map((i) => R[i])); break; }
    }
    P = next;
    record(gen);
  }
  const pareto = paretoFilter([...archive.values()]);
  const baseInd = [...archive.values()].find((x) => x.key === stableStringify(spec.map((s) => baseGenes[s.key]))) || P[0];
  const front = pareto.map((ind) => describeIndividual(ind, base, baseInd));
  // ---- Random-search baseline at equal feasible-evaluation budget
  const rsRng = new Rng(popl.meta.seed, `${STREAMS.OPTIMIZATION}/random-search`);
  const rs = []; let rsEvals = 0, guard = 0; const nsgaEvals = evals;
  while (rsEvals < nsgaEvals && guard++ < nsgaEvals * 4 && !shouldStop()) {
    const g = Object.fromEntries(spec.map((s) => [s.key, randomGene(s, rsRng)]));
    const before = evals; const ind = evaluate(g, { generation: -1, parents: [], ops: ['random'] });
    if (ind.feasible) { rs.push(ind); } if (evals > before || ind.cached) rsEvals++;
    if (Date.now() - t0 > B.timeLimitMs * 1.6) break;
  }
  const rsFront = paretoFilter(rs);
  const allPts = [...pareto, ...rsFront];
  const ax = allPts.map((p) => p.obj[0]), cy = allPts.map((p) => p.obj[1]);
  const nx = (v) => (v - Math.min(...ax)) / Math.max(1e-9, Math.max(...ax) - Math.min(...ax));
  const ny = (v) => (v - Math.min(...cy)) / Math.max(1e-9, Math.max(...cy) - Math.min(...cy));
  const hv = (pts) => round(hypervolume2D(pts.map((p) => [nx(p.obj[0]), ny(p.obj[1])])), 4);
  return {
    version: EVOLUTION_VERSION, objectives: OBJECTIVES, genome: spec, base: describeIndividual(baseInd, base, baseInd), pareto: front,
    history, generations: gen, stopReason, evaluations: nsgaEvals, cacheHits, rejected, elapsedMs: Date.now() - t0, budget: B, adverseScenario: ADVERSE_SCENARIO,
    seededHints: hints.map((h) => h.mode),
    baselineComparison: { method: 'Uniform random search, same genome and constraint engine', randomSearchEvaluations: rsEvals, randomParetoSize: rsFront.length, nsgaParetoSize: pareto.length,
      hypervolume2D: { nsga2: hv(pareto), randomSearch: hv(rsFront), axes: 'adoption × contribution, min-max normalised over both fronts' } },
    note: 'Bounded self-evolution of product configuration only. No code, policy, governance gate or model parameter is modified.',
  };
}

function describeIndividual(ind, base, baseInd) {
  const offer = decode(base, ind.genes, ind.id);
  const gains = [], sacrifices = [];
  if (baseInd?.obj && ind.obj) OBJECTIVES.forEach((o, k) => { const d = ind.obj[k] - baseInd.obj[k]; if (Math.abs(d) > 1e-6) (d > 0 ? gains : sacrifices).push({ objective: o.key, label: o.label, delta: round(d, 4) }); });
  const risks = [];
  if (ind.extras?.exhaustionRate > 0.3) risks.push(`Modeled pool/data exhaustion for ${(ind.extras.exhaustionRate * 100).toFixed(0)}% of adopters.`);
  if (ind.extras?.marginPct < 0.25) risks.push(`Thin design-point margin (${(ind.extras.marginPct * 100).toFixed(0)}%).`);
  if (ind.extras?.activationSuccess < 0.9) risks.push(`Activation-success assumption ${(ind.extras.activationSuccess * 100).toFixed(0)}%.`);
  return { id: ind.id, generation: ind.generation, parents: ind.parents, ops: ind.ops, values: ind.values, extras: ind.extras, offer, changes: diffOffers(base, offer), gains, sacrifices, risks, constraintsSatisfied: ind.feasible };
}

/** Transparent preference weighting over a Pareto set (does not hide alternatives). */
export function preferencePick(pareto, weights) {
  if (!pareto.length) return null;
  const keys = OBJECTIVES.map((o) => o.key);
  const mins = keys.map((k) => Math.min(...pareto.map((p) => p.values[k]))), maxs = keys.map((k) => Math.max(...pareto.map((p) => p.values[k])));
  const W = keys.map((k) => Math.max(0, weights[k] ?? 1)); const Ws = W.reduce((a, b) => a + b, 0) || 1;
  const scored = pareto.map((p) => ({ id: p.id, score: round(keys.reduce((s, k, i) => s + (W[i] / Ws) * ((p.values[k] - mins[i]) / Math.max(1e-9, maxs[i] - mins[i])), 0), 4) }));
  scored.sort((a, b) => b.score - a.score);
  return { pickId: scored[0].id, ranking: scored, note: 'Weighted min–max normalised score over the Pareto set only; reflects the stated preference weights, not a universal product score.' };
}
