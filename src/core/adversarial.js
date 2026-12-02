// MIRAYA Core — Adversarial Intelligence Engine (ARENA)
// Structured computational challengers: each defines a stressed sub-population and/or market condition,
// explicit evaluation criteria and thresholds. Every finding is backed by a simulation run.
import { runMarket, decisionDraws, buildContext } from './simulation.js';
import { evaluateOffer } from './behavioral.js';
import { resolveScenario } from '../../data/scenarios.js';
import { quantile, round, mean } from './stats.js';

export const ARENA_VERSION = 'arena-1.0.0';

export const MITIGATIONS = Object.freeze({
  ADOPTION_COLLAPSE: { text: 'Introduce a lower-priced tier or reduce per-person price.', hint: { field: 'priceSAR', direction: -1 } },
  POOL_EXHAUSTION: { text: 'Increase pool size, switch to equal allocation, or add a top-up add-on.', hint: { field: 'sharedPoolGB', direction: 1 } },
  ACTIVATION_FAILURE: { text: 'Add in-person or hotline support and eSIM pre-activation.', hint: { field: 'support', value: 'in_person' } },
  ACCESSIBILITY_DISPARITY: { text: 'Enable accessibility support (requires hotline / in-person channel).', hint: { field: 'accessibility', value: true } },
  COMPETITIVE_EROSION: { text: 'Strengthen differentiation (group convenience, language) or adjust price.', hint: { field: 'priceSAR', direction: -1 } },
  NEGATIVE_CONTRIBUTION: { text: 'Raise price or reduce pool size to restore modeled contribution.', hint: { field: 'priceSAR', direction: 1 } },
  AFFORDABILITY_HARM: { text: 'Add a spending cap and lower per-person price for low-budget twins.', hint: { field: 'spendingCap', value: true } },
  LANGUAGE_DISPARITY: { text: 'Enable multilingual onboarding; review languages outside the pack.', hint: { field: 'multilingualOnboarding', value: true } },
});

export function buildChallengers(popl) {
  const tw = popl.twins;
  const ps75 = quantile(tw.map((t) => t.priceSens), 0.75), d75 = quantile(tw.map((t) => t.dailyDataGB), 0.75);
  const trav = popl.meta.context === 'traveler';
  return [
    { id: 'price_sensitive', role: 'Price-sensitive customer', subset: (t) => t.priceSens >= ps75, stress: { ownPriceMult: 1.15 }, description: 'Top-quartile price sensitivity facing a 15% price increase.',
      criteria: [{ metric: 'relAdoptionDrop', max: 0.3, failure: 'ADOPTION_COLLAPSE' }] },
    { id: 'high_data', role: 'High-data customer', subset: (t) => t.dailyDataGB >= d75, stress: { demandMult: 1.5 }, description: 'Top-quartile data users with 50% higher demand.',
      criteria: [{ metric: 'exhaustionRate', max: 0.4, failure: 'POOL_EXHAUSTION' }, { metric: 'relAdoptionDrop', max: 0.3, failure: 'ADOPTION_COLLAPSE' }] },
    { id: 'low_literacy', role: 'Low-digital-literacy customer', subset: (t) => t.digitalLiteracy < 0.4, stress: { activationDelay: 0.3, supportAvailability: 0.6 }, description: 'Digital literacy < 0.4 with activation delays and reduced support.',
      criteria: [{ metric: 'activationSuccess', min: 0.85, failure: 'ACTIVATION_FAILURE' }, { metric: 'relAdoptionDrop', max: 0.3, failure: 'ADOPTION_COLLAPSE' }] },
    { id: 'traveler', role: trav ? 'International traveler (extended stay)' : 'High-mobility customer', subset: null, stress: trav ? { tripDaysMult: 1.6 } : { demandMult: 1.25 }, description: trav ? 'Stays 60% longer than planned.' : 'Mobility increases demand by 25%.',
      criteria: [{ metric: 'relAdoptionDrop', max: 0.3, failure: 'ADOPTION_COLLAPSE' }, { metric: 'exhaustionRate', max: 0.4, failure: 'POOL_EXHAUSTION' }] },
    { id: 'accessibility', role: 'Accessibility-sensitive customer', subset: (t) => t.accessibilityNeed, stress: {}, description: 'Twins with an accessibility need, compared with the whole cohort.',
      criteria: [{ metric: 'relativeToOverall', min: 0.7, failure: 'ACCESSIBILITY_DISPARITY' }] },
    { id: 'competitor', role: 'Competitor', subset: null, stress: { competitorDiscount: 0.3 }, description: 'Competitor cuts prices by 30%.',
      criteria: [{ metric: 'relAdoptionDrop', max: 0.25, failure: 'COMPETITIVE_EROSION' }] },
    { id: 'financial_analyst', role: 'Operator financial analyst', subset: null, stress: { costPerGBMult: 1.5, demandMult: 1.2 }, description: 'Connectivity cost +50% and demand +20%.',
      criteria: [{ metric: 'contributionPer1k', min: 0, failure: 'NEGATIVE_CONTRIBUTION' }, { metric: 'relContributionDrop', max: 0.5, failure: 'NEGATIVE_CONTRIBUTION' }] },
    { id: 'cx_specialist', role: 'Customer experience specialist', subset: null, stress: { activationDelay: 0.5, supportAvailability: 0.4 }, description: 'Severe activation delays and support shortages.',
      criteria: [{ metric: 'activationSuccess', min: 0.85, failure: 'ACTIVATION_FAILURE' }] },
    { id: 'network_capacity', role: 'Network capacity specialist', subset: null, stress: { congestion: 0.85, demandMult: 1.3 }, description: 'Peak congestion with 30% higher demand.',
      criteria: [{ metric: 'relAdoptionDrop', max: 0.3, failure: 'ADOPTION_COLLAPSE' }, { metric: 'exhaustionRate', max: 0.4, failure: 'POOL_EXHAUSTION' }] },
    { id: 'consumer_protection', role: 'Consumer protection reviewer', subset: null, stress: {}, description: 'Checks over-budget adoption and language disparity under normal conditions.',
      criteria: [{ metric: 'overBudgetAdopterShare', max: 0.1, failure: 'AFFORDABILITY_HARM' }, { metric: 'languageGap', max: 0.2, failure: 'LANGUAGE_DISPARITY' }] },
  ];
}

function subsetMetrics(popl, run, offer, ctx, idx) {
  let pSum = 0, exh = 0, act = 0, over = 0;
  for (const i of idx) {
    const p = run.detail.pCand[i]; const e = evaluateOffer(popl.twins[i], offer, ctx);
    pSum += p; exh += p * (e.f.s < 0.999 ? 1 : 0); act += p * e.f.activationSuccess; over += p * (e.f.ratio > 1 ? 1 : 0);
  }
  const n = idx.length || 1, e = pSum || 1e-12;
  return { n: idx.length, adoption: pSum / n, exhaustionRate: exh / e, activationSuccess: act / e, overBudgetAdopterShare: over / e };
}

export function runArena(popl, catalog, candidate, params, { baseScenario = 'normal', challengers = null } = {}) {
  const S0 = resolveScenario(baseScenario);
  const draws = decisionDraws(popl.meta.seed, popl.twins.length, 0);
  const base = runMarket(popl, [...catalog, candidate], S0, params, { candidateId: candidate.id, draws, detail: true });
  const ctx0 = buildContext(popl, S0, params);
  const all = popl.twins.map((_, i) => i);
  const overall = subsetMetrics(popl, base, candidate, ctx0, all);
  const list = (challengers || buildChallengers(popl));
  const results = [];
  for (const ch of list) {
    const S1 = resolveScenario(S0.id, { ...S0, ...ch.stress });
    const stressed = Object.keys(ch.stress).length ? runMarket(popl, [...catalog, candidate], S1, params, { candidateId: candidate.id, draws, detail: true }) : base;
    const ctx1 = buildContext(popl, S1, params);
    const idx = ch.subset ? all.filter((i) => ch.subset(popl.twins[i])) : all;
    if (!idx.length) { results.push({ id: ch.id, role: ch.role, description: ch.description, skipped: true, reason: 'No twins in this sub-population', failures: [], passed: true }); continue; }
    const b = subsetMetrics(popl, base, candidate, ctx0, idx), s = subsetMetrics(popl, stressed, candidate, ctx1, idx);
    const metrics = {
      n: idx.length, baselineAdoption: round(b.adoption, 4), stressedAdoption: round(s.adoption, 4),
      relAdoptionDrop: round(b.adoption > 0 ? 1 - s.adoption / b.adoption : 0, 4),
      exhaustionRate: round(s.exhaustionRate, 4), activationSuccess: round(s.activationSuccess, 4), overBudgetAdopterShare: round(s.overBudgetAdopterShare, 4),
      relativeToOverall: round(overall.adoption > 0 ? s.adoption / overall.adoption : 1, 4),
      contributionPer1k: stressed.candidate.contributionPer1k, baselineContributionPer1k: base.candidate.contributionPer1k,
      relContributionDrop: round(base.candidate.contributionPer1k > 0 ? 1 - stressed.candidate.contributionPer1k / base.candidate.contributionPer1k : 0, 4),
      languageGap: (() => { const L = stressed.candidate.subgroups.language || []; return L.length > 1 ? round(Math.max(...L.map((x) => x.adoption)) - Math.min(...L.map((x) => x.adoption)), 4) : 0; })(),
    };
    const failures = [];
    for (const c of ch.criteria) {
      const v = metrics[c.metric];
      const breach = c.max !== undefined ? v - c.max : c.min - v;
      const scale = Math.max(Math.abs(c.max ?? c.min), 0.05);
      const severity = breach > scale ? 'critical' : breach > 0 ? 'high' : breach > -0.3 * scale ? 'medium' : 'low';
      if (breach > 0 || severity === 'medium') failures.push({
        failureMode: c.failure, failed: breach > 0, severity: breach > 0 ? severity : 'watch', metric: c.metric, value: v, threshold: c.max ?? c.min, comparator: c.max !== undefined ? '≤' : '≥',
        triggeringConditions: ch.description, affectedSegment: ch.role, supportingCalculation: `${c.metric} = ${v} vs threshold ${c.max !== undefined ? '≤' : '≥'} ${c.max ?? c.min} on n = ${idx.length} twins`,
        mitigation: MITIGATIONS[c.failure].text, hint: MITIGATIONS[c.failure].hint, remainingRisk: 'Thresholds and stress magnitudes are illustrative; real failure modes require field validation.',
      });
    }
    results.push({ id: ch.id, role: ch.role, description: ch.description, stress: ch.stress, metrics, failures, passed: !failures.some((f) => f.failed),
      robustness: round(Math.min(1, b.adoption > 0 ? s.adoption / b.adoption : 1), 3) });
  }
  const sevRank = { critical: 4, high: 3, medium: 2, watch: 1, low: 0 };
  const allFailures = results.flatMap((r) => r.failures.map((f) => ({ ...f, challenger: r.id }))).sort((a, b) => sevRank[b.severity] - sevRank[a.severity]);
  const rob = results.filter((r) => !r.skipped).map((r) => r.robustness);
  return { version: ARENA_VERSION, candidateId: candidate.id, overall: { adoption: round(overall.adoption, 4), contributionPer1k: base.candidate.contributionPer1k },
    challengers: results, failures: allFailures, robustnessIndex: { min: round(Math.min(...rob), 3), mean: round(mean(rob), 3) },
    passed: results.filter((r) => r.passed).length, failed: results.filter((r) => !r.passed).length,
    mitigationHints: [...new Map(allFailures.filter((f) => f.failed).map((f) => [f.failureMode, f.hint])).entries()].map(([mode, hint]) => ({ mode, ...hint })) };
}
