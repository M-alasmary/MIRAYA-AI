// MIRAYA Core — Alternative Market Simulation (MULTIVERSE) and Counterfactual Engine
import { runMarket, decisionDraws, buildContext } from './simulation.js';
import { evaluateOffer, COMPONENT_KEYS, COMPONENT_LABELS } from './behavioral.js';
import { normalizeOffer, validateOffer } from './products.js';
import { resolveScenario } from '../../data/scenarios.js';
import { round, mean, sd } from './stats.js';

export const MULTIVERSE_VERSION = 'multiverse-1.0.0';

/**
 * Compare baseline catalog vs catalog + candidate across scenarios, with the SAME cohort and
 * the SAME decision draws (common random numbers) for every alternative and scenario.
 */
export function compareScenarios(popl, catalog, candidate, scenarioIds, params, { replicates = 3 } = {}) {
  const rows = [];
  let primaryDetail = null;
  for (const sid of scenarioIds) {
    const S = resolveScenario(sid);
    const reps = [];
    for (let r = 0; r < replicates; r++) {
      const draws = decisionDraws(popl.meta.seed, popl.twins.length, r);
      const base = runMarket(popl, catalog, S, params, { draws });
      const withC = runMarket(popl, [...catalog, candidate], S, params, { candidateId: candidate.id, draws, detail: r === 0 && sid === scenarioIds[0] });
      if (r === 0 && sid === scenarioIds[0]) primaryDetail = withC;
      reps.push({ base, withC });
    }
    const real = reps.map((x) => x.withC.candidate.realizedShare);
    const b0 = reps[0].base, w0 = reps[0].withC;
    rows.push({
      scenario: S.id, label: S.label,
      baseline: { anyPurchase: b0.market.anyPurchase, ownShare: b0.market.ownShare, ownContributionPer1k: b0.market.ownContributionPer1k, planFit: b0.market.planFit, outsideRate: b0.market.outsideRate, competitorShare: b0.market.competitorShare, offers: b0.offers },
      withCandidate: { anyPurchase: w0.market.anyPurchase, ownShare: w0.market.ownShare, ownContributionPer1k: w0.market.ownContributionPer1k, planFit: w0.market.planFit, outsideRate: w0.market.outsideRate, competitorShare: w0.market.competitorShare, groupAdoption: w0.market.groupAdoption, offers: w0.offers },
      candidate: { adoption: w0.candidate.expectedShare, realizedMean: round(mean(real), 4), realizedSd: round(sd(real), 4), replicates,
        contributionPer1k: w0.candidate.contributionPer1k, revenuePer1k: w0.candidate.revenuePer1k, costPer1k: w0.candidate.costPer1k,
        affordableShare: w0.candidate.affordableShare, planFit: w0.candidate.planFit, dataSufficiency: w0.candidate.dataSufficiency,
        exhaustionRate: w0.candidate.exhaustionRate, activationSuccess: w0.candidate.activationSuccess, satisfactionProxy: w0.candidate.satisfactionProxy },
      delta: { anyPurchase: round(w0.market.anyPurchase - b0.market.anyPurchase, 4), ownShare: round(w0.market.ownShare - b0.market.ownShare, 4),
        ownContributionPer1k: round(w0.market.ownContributionPer1k - b0.market.ownContributionPer1k, 2), planFit: round(w0.market.planFit - b0.market.planFit, 4),
        cannibalisedOwnShare: round(b0.market.ownShare - (w0.market.ownShare - w0.candidate.expectedShare), 4) },
    });
  }
  const adoptions = rows.map((r) => r.candidate.adoption);
  return { version: MULTIVERSE_VERSION, rows, primary: primaryDetail, robustness: { min: round(Math.min(...adoptions), 4), max: round(Math.max(...adoptions), 4), ratio: round(Math.min(...adoptions) / Math.max(1e-9, Math.max(...adoptions)), 3),
    worstScenario: rows[adoptions.indexOf(Math.min(...adoptions))].scenario }, crn: 'Identical cohort and decision draws across baseline, candidate and every scenario.' };
}

export const COUNTERFACTUAL_LIMITS = Object.freeze({
  pricePct: [-60, 100], sharedPoolGB: [-500, 1000], dataGB: [-200, 500], maxGroupSize: [2, 20], competitorDiscount: [0, 0.6], congestion: [0, 1], tripDaysMult: [0.3, 3], validityDays: [1, 90],
});

/** Apply a typed, bounded change set. Returns { offer, scenario, applied[] } or throws on invalid change. */
export function applyChanges(offer, scenario, changes) {
  const o = JSON.parse(JSON.stringify(offer)); const s = { ...scenario }; const applied = [];
  const L = COUNTERFACTUAL_LIMITS;
  const num = (v, [lo, hi], name) => { const x = Number(v); if (!Number.isFinite(x) || x < lo || x > hi) throw new Error(`Counterfactual "${name}" must be between ${lo} and ${hi}.`); return x; };
  if (changes.pricePct !== undefined && changes.pricePct !== 0) { const p = num(changes.pricePct, L.pricePct, 'pricePct'); o.priceSAR = round(o.priceSAR * (1 + p / 100), 2); applied.push(`price ${p > 0 ? '+' : ''}${p}% → ${o.priceSAR} SAR`); }
  if (changes.sharedPoolGB !== undefined && changes.sharedPoolGB !== 0 && o.kind === 'group') { const d = num(changes.sharedPoolGB, L.sharedPoolGB, 'sharedPoolGB'); o.sharedPoolGB = Math.max(0, o.sharedPoolGB + d); applied.push(`shared pool ${d > 0 ? '+' : ''}${d} GB → ${o.sharedPoolGB} GB`); }
  if (changes.dataGB !== undefined && changes.dataGB !== 0 && o.kind === 'individual') { const d = num(changes.dataGB, L.dataGB, 'dataGB'); o.dataGB = Math.max(0, o.dataGB + d); applied.push(`data ${d > 0 ? '+' : ''}${d} GB → ${o.dataGB} GB`); }
  if (changes.multilingual !== undefined && changes.multilingual !== o.multilingualOnboarding) { o.multilingualOnboarding = !!changes.multilingual; applied.push(`multilingual onboarding ${o.multilingualOnboarding ? 'enabled' : 'disabled'}`); }
  if (changes.support && changes.support !== o.support) { o.support = changes.support; applied.push(`support → ${o.support}`); }
  if (changes.esim !== undefined && changes.esim !== o.activation.esim) { o.activation.esim = !!changes.esim; applied.push(`eSIM ${o.activation.esim ? 'enabled' : 'disabled'}`); }
  if (changes.maxGroupSize !== undefined && o.kind === 'group' && changes.maxGroupSize !== o.maxGroupSize) { o.maxGroupSize = Math.round(num(changes.maxGroupSize, L.maxGroupSize, 'maxGroupSize')); applied.push(`max group size → ${o.maxGroupSize}`); }
  if (changes.validityDays !== undefined && changes.validityDays !== o.validityDays) { o.validityDays = Math.round(num(changes.validityDays, L.validityDays, 'validityDays')); applied.push(`validity → ${o.validityDays} days`); }
  if (changes.competitorDiscount !== undefined && changes.competitorDiscount !== s.competitorDiscount) { s.competitorDiscount = num(changes.competitorDiscount, L.competitorDiscount, 'competitorDiscount'); applied.push(`competitor discount → ${(s.competitorDiscount * 100).toFixed(0)}%`); }
  if (changes.congestion !== undefined && changes.congestion !== s.congestion) { s.congestion = num(changes.congestion, L.congestion, 'congestion'); applied.push(`network congestion → ${s.congestion}`); }
  if (changes.tripDaysMult !== undefined && changes.tripDaysMult !== s.tripDaysMult) { s.tripDaysMult = num(changes.tripDaysMult, L.tripDaysMult, 'tripDaysMult'); applied.push(`trip duration ×${s.tripDaysMult}`); }
  return { offer: normalizeOffer(o), scenario: s, applied };
}

/**
 * Counterfactual experiment: same cohort, same decision draws, one or more modified variables.
 */
export function runCounterfactual(popl, catalog, candidate, scenarioId, changes, params, { replicates = 5 } = {}) {
  const S0 = resolveScenario(scenarioId);
  const { offer: o1, scenario: S1, applied } = applyChanges(candidate, S0, changes);
  if (!applied.length) throw new Error('No effective change was specified.');
  const validity = validateOffer(o1, params);
  const reps = [];
  let flipsIn = 0, flipsOut = 0;
  for (let r = 0; r < replicates; r++) {
    const draws = decisionDraws(popl.meta.seed, popl.twins.length, r);
    const a = runMarket(popl, [...catalog, candidate], S0, params, { candidateId: candidate.id, draws, detail: r === 0 });
    const b = runMarket(popl, [...catalog, o1], S1, params, { candidateId: o1.id, draws, detail: r === 0 });
    if (r === 0) {
      const ci = a.alternatives.findIndex((x) => x.id === candidate.id);
      for (let i = 0; i < popl.twins.length; i++) {
        const was = a.detail.chosen[i] === ci, now = b.detail.chosen[i] === ci;
        if (!was && now) flipsIn++; if (was && !now) flipsOut++;
      }
    }
    reps.push({ a, b });
  }
  const m = (x) => ({ adoption: x.candidate.expectedShare, realized: x.candidate.realizedShare, affordableShare: x.candidate.affordableShare, planFit: x.candidate.planFit,
    contributionPer1k: x.candidate.contributionPer1k, ownContributionPer1k: x.market.ownContributionPer1k, anyPurchase: x.market.anyPurchase, exhaustionRate: x.candidate.exhaustionRate, groupAdoption: x.market.groupAdoption });
  const before = m(reps[0].a), after = m(reps[0].b);
  const delta = Object.fromEntries(Object.keys(before).map((k) => [k, before[k] == null ? null : round(after[k] - before[k], 4)]));
  const realizedDeltas = reps.map((x) => x.b.candidate.realizedShare - x.a.candidate.realizedShare);
  // Mechanism: mean change of each utility component of the candidate across the cohort
  const ctxA = buildContext(popl, S0, params), ctxB = buildContext(popl, S1, params);
  const compDelta = Object.fromEntries(COMPONENT_KEYS.map((k) => [k, 0]));
  const step = Math.max(1, Math.floor(popl.twins.length / 2000));
  let cnt = 0;
  for (let i = 0; i < popl.twins.length; i += step) {
    const t = popl.twins[i]; const ea = evaluateOffer(t, candidate, ctxA), eb = evaluateOffer(t, o1, ctxB);
    for (const k of COMPONENT_KEYS) compDelta[k] += eb.c[k] - ea.c[k]; cnt++;
  }
  const mechanisms = COMPONENT_KEYS.map((k) => ({ component: k, label: COMPONENT_LABELS[k], meanDelta: round(compDelta[k] / cnt, 4) })).filter((x) => Math.abs(x.meanDelta) > 0.0005).sort((a, b) => Math.abs(b.meanDelta) - Math.abs(a.meanDelta));
  // Subgroup deltas
  const subDelta = {};
  for (const dim of Object.keys(reps[0].a.candidate.subgroups)) {
    subDelta[dim] = reps[0].a.candidate.subgroups[dim].map((row) => { const r2 = reps[0].b.candidate.subgroups[dim].find((x) => x.key === row.key); return { key: row.key, n: row.n, before: row.adoption, after: r2?.adoption ?? 0, delta: round((r2?.adoption ?? 0) - row.adoption, 4) }; });
  }
  return {
    version: MULTIVERSE_VERSION, applied, changes, scenario: S0.id, modifiedOffer: o1, constraintCheck: validity,
    before, after, delta, flips: { toCandidate: flipsIn, awayFromCandidate: flipsOut },
    realizedDelta: { mean: round(mean(realizedDeltas), 4), sd: round(sd(realizedDeltas), 4), replicates },
    mechanisms, subgroupDeltas: subDelta,
    explanation: explainCounterfactual(applied, delta, mechanisms, flipsIn, flipsOut),
    caveat: 'Synthetic counterfactual difference under model assumptions — not a validated causal effect.',
  };
}

function explainCounterfactual(applied, d, mech, fi, fo) {
  const top = mech.slice(0, 2).map((m) => `${m.label.toLowerCase()} (${m.meanDelta > 0 ? '+' : ''}${m.meanDelta.toFixed(3)} utility)`).join(' and ');
  return `Applying ${applied.join(', ')} changed modeled candidate adoption by ${(d.adoption * 100).toFixed(1)} pp and candidate contribution by ${d.contributionPer1k.toFixed(0)} SAR per 1,000 twins. `
    + `The main modeled mechanism${mech.length > 1 ? 's were' : ' was'} ${top || 'negligible'}. With identical random draws, ${fi} twins switched to the candidate and ${fo} switched away.`;
}
