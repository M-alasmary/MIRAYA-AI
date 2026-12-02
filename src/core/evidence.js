// MIRAYA Core — Evidence Assessment, Uncertainty and Research Prioritisation Engine (TRUTH)
// TRUTH is independent of the optimiser: it re-runs its own seeded experiments and cannot be overridden.
import { generatePopulation } from './population.js';
import { runMarket, decisionDraws, groupSubsample } from './simulation.js';
import { getParam, withParam, PARAM_UNCERTAINTY } from './model.js';
import { round, mean, sd, quantile } from './stats.js';
import { SOURCES } from '../../data/sources.js';

export const TRUTH_VERSION = 'truth-1.0.0';
export const HOLD_LABEL = 'HOLD FOR CUSTOMER VALIDATION';

export const EVIDENCE_CLASSES = Object.freeze({
  SYNTHETIC_SIMULATION: 'Synthetic simulation evidence',
  ILLUSTRATIVE_ASSUMPTION: 'Illustrative assumption',
  EXTERNAL_CONTEXT: 'External contextual evidence',
  REAL_WORLD_OBSERVATION: 'Real-world observation',
  VALIDATED_EXPERIMENT: 'Validated experimental evidence',
});

export const DECISION_STATUSES = Object.freeze({
  FURTHER_SYNTHETIC: 'Eligible for further synthetic exploration',
  CONTROLLED_RESEARCH: 'Eligible for controlled customer research',
  REVISE_CONFIGURATION: 'Requires configuration revision',
  ADDITIONAL_EVIDENCE: 'Requires additional evidence',
  HOLD: HOLD_LABEL,
  COMMERCIAL_AUTHORIZATION: 'Commercial authorization (never issued from synthetic results)',
});

const SENSITIVITY_PARAMS = [
  { path: 'beta.price', question: 'What would real customers in this segment be willing to pay?', method: 'Controlled pricing experiment / WTP survey', effort: 3 },
  { path: 'beta.data', question: 'How strongly does data sufficiency drive plan choice?', method: 'Conjoint survey', effort: 3 },
  { path: 'beta.lang', question: 'Which activation languages matter most, and how much?', method: 'Language-preference survey + comprehension testing', effort: 2 },
  { path: 'beta.activation', question: 'How much does activation friction deter purchase?', method: 'Moderated usability testing', effort: 2 },
  { path: 'beta.group', question: 'Does group connectivity improve the actual customer experience?', method: 'Group interviews + concept test', effort: 3 },
  { path: 'beta.fallbackAsc', question: 'How attractive are roaming / Wi-Fi fallbacks in practice?', method: 'Observational research (approved)', effort: 4 },
  { path: 'beta.reliability', question: 'How sensitive are customers to congestion during peak seasons?', method: 'Approved field study', effort: 4 },
  { path: 'cost.perGB', question: 'What is the true marginal connectivity cost during peak demand?', method: 'Internal cost-model review (operator)', effort: 2 },
  { path: 'beta.validity', question: 'How sensitive are customers to trip-duration validity?', method: 'Trip-duration survey', effort: 2 },
];

/** Monte-Carlo variability across independently seeded cohorts (sampling variability, not real-world uncertainty). */
export function cohortVariability(cfg, catalog, candidate, params, { replicates = 5, maxSize = 1500 } = {}) {
  const size = Math.min(cfg.size, maxSize);
  const rows = [];
  for (let k = 0; k < replicates; k++) {
    const popl = generatePopulation({ ...cfg, size, seed: `${cfg.seed}-rep${k}` });
    const r = runMarket(popl, [...catalog, candidate], 'normal', params, { candidateId: candidate.id });
    rows.push({ seed: popl.meta.seed, adoption: r.candidate.expectedShare, realized: r.candidate.realizedShare, contributionPer1k: r.candidate.contributionPer1k, affordableShare: r.candidate.affordableShare });
  }
  const s = (k) => { const v = rows.map((r) => r[k]); return { mean: round(mean(v), 4), sd: round(sd(v), 4), min: round(Math.min(...v), 4), max: round(Math.max(...v), 4), p05: round(quantile(v, 0.05), 4), p95: round(quantile(v, 0.95), 4) }; };
  return { replicates, cohortSize: size, rows, adoption: s('adoption'), realized: s('realized'), contributionPer1k: s('contributionPer1k'), affordableShare: s('affordableShare'),
    label: 'Simulation variability across seeded synthetic cohorts — NOT a real-world prediction interval.' };
}

/** One-at-a-time sensitivity (±25%) of candidate adoption and contribution to behavioral/cost parameters. */
export function parameterSensitivity(popl, catalog, candidate, params, { delta = 0.25, maxTwins = 1500 } = {}) {
  const filter = groupSubsample(popl, maxTwins) || undefined;
  const draws = decisionDraws(popl.meta.seed, popl.twins.length, 0);
  const run = (p) => runMarket(popl, [...catalog, candidate], 'normal', p, { candidateId: candidate.id, draws, groupFilter: filter }).candidate;
  const base = run(params);
  const rows = SENSITIVITY_PARAMS.map((sp) => {
    const v0 = getParam(params, sp.path);
    const lo = run(withParam(params, sp.path, v0 * (1 - delta))), hi = run(withParam(params, sp.path, v0 * (1 + delta)));
    return { ...sp, baseValue: v0, adoptionLow: lo.expectedShare, adoptionHigh: hi.expectedShare, adoptionSwing: round(Math.abs(hi.expectedShare - lo.expectedShare), 4),
      contributionLow: lo.contributionPer1k, contributionHigh: hi.contributionPer1k, contributionSwing: round(Math.abs(hi.contributionPer1k - lo.contributionPer1k), 2), uncertainty: PARAM_UNCERTAINTY[sp.path] || 2 };
  }).sort((a, b) => b.adoptionSwing - a.adoptionSwing);
  return { delta, baseAdoption: base.expectedShare, baseContributionPer1k: base.contributionPer1k, rows, label: 'Sensitivity to illustrative assumptions (one-at-a-time ±25%).' };
}

/**
 * Full TRUTH assessment. approvedEvidence: evidence records from the governance registry (real or fixture).
 */
export function assessEvidence({ cfg, popl, catalog, candidate, primaryRun, multiverse, arena, evolution, radar, params, approvedEvidence = [], options = {} }) {
  const variability = cohortVariability(cfg, catalog, candidate, params, options.variability);
  const sensitivity = parameterSensitivity(popl, catalog, candidate, params, options.sensitivity);
  const subgroups = primaryRun.candidate.subgroups;
  const coverage = Object.entries(subgroups).map(([dim, rows]) => ({ dimension: dim, groups: rows.length, lowCoverage: rows.filter((r) => r.n < 30).map((r) => ({ key: r.key, n: r.n })) }));
  const disparity = Object.entries(subgroups).map(([dim, rows]) => {
    const ok = rows.filter((r) => r.n >= 30);
    if (ok.length < 2) return { dimension: dim, gap: 0, insufficient: true };
    const hi = ok.reduce((a, b) => (b.adoption > a.adoption ? b : a)), lo = ok.reduce((a, b) => (b.adoption < a.adoption ? b : a));
    return { dimension: dim, gap: round(hi.adoption - lo.adoption, 4), highest: { key: hi.key, adoption: hi.adoption, n: hi.n }, lowest: { key: lo.key, adoption: lo.adoption, n: lo.n } };
  }).sort((a, b) => b.gap - a.gap);
  const realWorld = approvedEvidence.filter((e) => e.evidenceClass === 'REAL_WORLD_OBSERVATION' || e.evidenceClass === 'VALIDATED_EXPERIMENT');
  const fixtures = approvedEvidence.filter((e) => e.provenance === 'synthetic-fixture');
  const inventory = [
    { item: `Synthetic cohort (${popl.meta.size} twins, seed ${popl.meta.seed}, ${popl.meta.generator})`, evidenceClass: 'SYNTHETIC_SIMULATION' },
    { item: 'Market simulations, counterfactuals, stress tests, optimisation', evidenceClass: 'SYNTHETIC_SIMULATION' },
    { item: `Behavioral parameters ${params.modelId} v${params.modelVersion}`, evidenceClass: 'ILLUSTRATIVE_ASSUMPTION' },
    { item: 'Preset distributions, catalog fixtures, cost model, scenario magnitudes', evidenceClass: 'ILLUSTRATIVE_ASSUMPTION' },
    ...SOURCES.map((s) => ({ item: `${s.title} — pointer, not retrieved`, evidenceClass: 'EXTERNAL_CONTEXT', url: s.url })),
    ...fixtures.map((f) => ({ item: `${f.title} (${f.label})`, evidenceClass: 'ILLUSTRATIVE_ASSUMPTION' })),
    ...realWorld.map((r) => ({ item: r.title, evidenceClass: r.evidenceClass })),
  ];
  const criticalFailures = (arena?.failures || []).filter((f) => f.failed && (f.severity === 'critical' || f.severity === 'high'));
  const secondary = [];
  const contributionOk = primaryRun.candidate.contributionPer1k > 0;
  if (criticalFailures.length) secondary.push({ status: 'REVISE_CONFIGURATION', label: DECISION_STATUSES.REVISE_CONFIGURATION, reason: `${criticalFailures.length} high/critical ARENA failure(s): ${[...new Set(criticalFailures.map((f) => f.failureMode))].join(', ')}.` });
  if (coverage.some((c) => c.lowCoverage.length) || variability.adoption.sd > 0.03) secondary.push({ status: 'ADDITIONAL_EVIDENCE', label: DECISION_STATUSES.ADDITIONAL_EVIDENCE, reason: 'Low-coverage subgroups or material cohort variability.' });
  if (contributionOk && (arena?.robustnessIndex?.mean ?? 0) >= 0.6) secondary.push({ status: 'CONTROLLED_RESEARCH', label: DECISION_STATUSES.CONTROLLED_RESEARCH, reason: 'Positive modeled contribution and mean robustness ≥ 0.6 — suitable for designing approved customer research.' });
  secondary.push({ status: 'FURTHER_SYNTHETIC', label: DECISION_STATUSES.FURTHER_SYNTHETIC, reason: 'Synthetic exploration can continue at no customer risk.' });
  const hold = realWorld.length === 0;
  const decision = {
    hold, label: hold ? HOLD_LABEL : 'Evidence review required',
    primaryStatus: hold ? 'HOLD' : 'ADDITIONAL_EVIDENCE',
    secondary,
    commercialAuthorization: { issued: false, reason: 'Commercial authorization is never issued from synthetic results. Requires validated real-world evidence and human approval.' },
    rationale: hold
      ? `All decision evidence is synthetic or illustrative (${inventory.filter((i) => i.evidenceClass === 'SYNTHETIC_SIMULATION' || i.evidenceClass === 'ILLUSTRATIVE_ASSUMPTION').length} items); no approved real-world observation or validated experiment exists. This hold cannot be overridden by optimisation results or executive preference.`
      : 'Some real-world evidence is registered; a human evidence review is required before any status change.',
    overridable: false,
  };
  // Research prioritisation
  const maxA = Math.max(...sensitivity.rows.map((r) => r.adoptionSwing), 1e-9), maxC = Math.max(...sensitivity.rows.map((r) => r.contributionSwing), 1e-9);
  const needShare = (path) => {
    const map = { 'beta.price': 'PRICE_BURDEN', 'beta.lang': 'LANGUAGE_BARRIER', 'beta.activation': 'ACTIVATION_COMPLEXITY', 'beta.group': 'GROUP_SHARING_GAP', 'beta.data': 'DATA_SHORTFALL', 'beta.validity': 'VALIDITY_MISFIT', 'beta.reliability': 'RELIABILITY_CONCERN' };
    return radar?.needs.find((n) => n.code === map[path])?.frequency ?? 0.3;
  };
  const research = sensitivity.rows.map((r) => {
    const sens = r.adoptionSwing / maxA, impact = r.contributionSwing / maxC, unc = r.uncertainty / 3, affected = Math.min(1, needShare(r.path));
    const score = (0.35 * sens + 0.2 * unc + 0.25 * affected + 0.2 * impact) / Math.pow(r.effort, 0.3);
    return { parameter: r.path, question: r.question, method: r.method, priorityScore: round(score, 3), components: { sensitivity: round(sens, 3), uncertainty: round(unc, 3), affectedPopulation: round(affected, 3), decisionImpact: round(impact, 3), effort: r.effort },
      rationale: `±25% on ${r.path} swings modeled adoption by ${(r.adoptionSwing * 100).toFixed(1)} pp and contribution by ${r.contributionSwing.toFixed(0)} SAR/1k; prior uncertainty ${r.uncertainty}/3; illustrative effort ${r.effort}/5.` };
  }).sort((a, b) => b.priorityScore - a.priorityScore).map((r, i) => ({ ...r, rank: i + 1 }));
  const limitations = [
    'No real customer data: every twin, preference and decision is synthetic.',
    'Behavioral coefficients are illustrative and uncalibrated; sensitivity shows which ones matter most.',
    'Catalog offers, prices and costs are fictional fixtures; contribution is not profit (fixed costs, spectrum, marketing, tax excluded).',
    'Group decision rule (influence-weighted two-stage logit) is a modeling hypothesis.',
    'Scenario magnitudes are assumptions, not forecasts or network measurements.',
    `Variability intervals reflect ${variability.replicates} seeded cohorts only, not real-world prediction uncertainty.`,
  ];
  return { version: TRUTH_VERSION, decision, inventory, variability, sensitivity, coverage, disparity, research, limitations,
    governanceWarnings: [
      ...disparity.filter((d) => d.gap > 0.2).map((d) => `Subgroup disparity on ${d.dimension}: ${d.highest.key} ${(d.highest.adoption * 100).toFixed(0)}% vs ${d.lowest.key} ${(d.lowest.adoption * 100).toFixed(0)}% modeled adoption.`),
      ...(fixtures.length ? ['Synthetic research fixtures are registered; they never count as real-world evidence.'] : []),
      'Human approval is required for any model-parameter change and for any research launch.',
    ],
    humanApprovalRequired: ['Launching customer research', 'Changing model parameters', 'Any commercial decision'],
    modelVersion: `${params.modelId} ${params.modelVersion}` };
}
