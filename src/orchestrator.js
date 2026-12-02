// MIRAYA Orchestrator — bounded, auditable state machine coordinating the eight agents.
// WORLD → RADAR → GENESIS → MULTIVERSE → ARENA → EVOLUTION → TRUTH → BOARDROOM
import { AGENTS, AGENT_INDEX } from './agents/index.js';
import { validatePopulationConfig } from './core/population.js';
import { SCENARIOS, resolveScenario } from '../data/scenarios.js';
import { PRESETS } from '../data/presets.js';
import { DEFAULT_PARAMS, CORE_VERSION } from './core/model.js';
import { hashValue } from './core/rng.js';
import { round } from './core/stats.js';
import { componentsOf } from './core/products.js';

export const ORCHESTRATOR_VERSION = 'orchestrator-1.0.0';
export const STAGES = AGENTS.map((a) => a.id);
export const DEFAULT_CONFIG = Object.freeze({
  preset: 'pilgrims', size: 1000, seed: 2026, overrides: {}, primaryScenario: 'normal', marketOverrides: {},
  scenarios: ['normal', 'hajj', 'ramadan', 'peak_congestion', 'competitor_discount', 'reduced_purchasing_power'],
  replicates: 3, candidateId: null, candidatePatch: null,
  evolution: { populationSize: 20, maxGenerations: 12, maxEvaluations: 260, timeLimitMs: 60000, patience: 4, sampleTwins: 500 },
  truth: { variability: { replicates: 5, maxSize: 1500 }, sensitivity: { delta: 0.25, maxTwins: 1500 } },
  weights: { adoption: 1, contribution: 1, affordability: 1, robustness: 1, underserved: 1 },
});
export const LIMITS = Object.freeze({ maxPopulation: 10000, maxScenarios: 12, maxReplicates: 5, maxGenerations: 30, maxEvaluations: 600, maxTimeLimitMs: 120000, maxPopulationSize: 40 });

export function normalizeConfig(input = {}) {
  const c = { ...DEFAULT_CONFIG, ...input, overrides: { ...(input.overrides || {}) }, evolution: { ...DEFAULT_CONFIG.evolution, ...(input.evolution || {}) },
    truth: { ...DEFAULT_CONFIG.truth, ...(input.truth || {}) }, weights: { ...DEFAULT_CONFIG.weights, ...(input.weights || {}) }, marketOverrides: { ...(input.marketOverrides || {}) } };
  c.size = Number(c.size); c.replicates = Number(c.replicates);
  c.seed = typeof c.seed === 'number' ? c.seed : String(c.seed).trim();
  c.scenarios = [...new Set(c.scenarios)];
  return c;
}

export function validateConfig(c) {
  const errors = validatePopulationConfig(c);
  if (!SCENARIOS[c.primaryScenario]) errors.push(`Unknown primary scenario "${c.primaryScenario}".`);
  for (const s of c.scenarios) if (!SCENARIOS[s]) errors.push(`Unknown scenario "${s}".`);
  if (c.scenarios.length > LIMITS.maxScenarios) errors.push(`At most ${LIMITS.maxScenarios} scenarios.`);
  if (!(c.replicates >= 1 && c.replicates <= LIMITS.maxReplicates)) errors.push(`Replicates must be 1–${LIMITS.maxReplicates}.`);
  const e = c.evolution;
  if (!(e.maxGenerations >= 1 && e.maxGenerations <= LIMITS.maxGenerations)) errors.push(`Generations must be 1–${LIMITS.maxGenerations}.`);
  if (!(e.maxEvaluations >= 10 && e.maxEvaluations <= LIMITS.maxEvaluations)) errors.push(`Evaluation budget must be 10–${LIMITS.maxEvaluations}.`);
  if (!(e.populationSize >= 6 && e.populationSize <= LIMITS.maxPopulationSize)) errors.push(`Optimisation population must be 6–${LIMITS.maxPopulationSize}.`);
  if (!(e.timeLimitMs >= 1000 && e.timeLimitMs <= LIMITS.maxTimeLimitMs)) errors.push('Time limit must be 1–120 s.');
  const m = c.marketOverrides;
  if (m.competitorDiscount !== undefined && !(m.competitorDiscount >= 0 && m.competitorDiscount <= 0.6)) errors.push('Competitor discount must be 0–60%.');
  if (m.congestion !== undefined && !(m.congestion >= 0 && m.congestion <= 1)) errors.push('Congestion must be 0–1.');
  for (const [k, w] of Object.entries(c.weights)) if (!(w >= 0 && w <= 10)) errors.push(`Weight ${k} must be 0–10.`);
  if (c.candidatePatch) {
    const p = c.candidatePatch;
    if (p.priceSAR !== undefined && !(p.priceSAR > 0 && p.priceSAR <= 5000)) errors.push('Offer price must be 1–5000 SAR.');
    if (p.sharedPoolGB !== undefined && !(p.sharedPoolGB >= 0 && p.sharedPoolGB <= 5000)) errors.push('Shared pool must be 0–5000 GB.');
    if (p.dataGB !== undefined && !(p.dataGB >= 0 && p.dataGB <= 2000)) errors.push('Data allowance must be 0–2000 GB.');
    if (p.maxGroupSize !== undefined && !(Number.isInteger(p.maxGroupSize) && p.maxGroupSize >= 2 && p.maxGroupSize <= 20)) errors.push('Supported group size must be an integer 2–20.');
  }
  return errors;
}

function checkContract(agent, state, phase) {
  const keys = phase === 'pre' ? agent.requires : agent.produces;
  const missing = keys.filter((k) => state[k] === undefined || state[k] === null);
  if (missing.length) throw Object.assign(new Error(`${agent.id} contract violation (${phase}): missing ${missing.join(', ')}`), { code: 'CONTRACT_VIOLATION' });
}

/** Core results hash: equal inputs + seed + model version ⇒ equal hash (timestamps excluded). */
export function coreResultsHash(s) {
  const r = (x) => (typeof x === 'number' ? round(x, 6) : x);
  return hashValue({
    cohort: s.population?.meta.cohortHash,
    needs: s.radar?.needs.map((n) => [n.code, r(n.frequency), r(n.severity)]),
    candidate: s.candidate && [s.candidate.id, s.candidate.priceSAR, s.candidate.sharedPoolGB, s.candidate.dataGB, s.candidate.maxGroupSize, s.candidate.validityDays],
    multiverse: s.multiverse?.rows.map((x) => [x.scenario, r(x.candidate.adoption), r(x.candidate.contributionPer1k), r(x.baseline.anyPurchase)]),
    arena: s.arena?.challengers.map((c) => [c.id, r(c.metrics?.stressedAdoption ?? 0)]),
    pareto: s.evolution?.pareto.map((p) => p.values && Object.values(p.values).map(r)),
    truth: s.truth && [s.truth.decision.label, r(s.truth.variability.adoption.mean)],
  });
}

/**
 * Run (part of) the pipeline.
 * options: { params, until, onProgress(evt), shouldStop(), memoryHint, approvedEvidence, prev, from }
 */
export function runExperiment(inputConfig, options = {}) {
  const config = normalizeConfig(inputConfig);
  // The memory hint is frozen into the config so replays reuse exactly what the original run retrieved.
  if (options.memoryHint !== undefined) config.memoryHint = options.memoryHint;
  const errors = validateConfig(config);
  if (errors.length) throw Object.assign(new Error(errors.join(' ')), { code: 'INVALID_CONFIG', errors });
  const params = options.params || DEFAULT_PARAMS;
  const until = options.until && STAGES.includes(options.until) ? options.until : 'BOARDROOM';
  const from = options.from && STAGES.includes(options.from) ? options.from : 'WORLD';
  const startIdx = STAGES.indexOf(from), endIdx = STAGES.indexOf(until);
  const createdAt = new Date().toISOString();
  const primaryScenario = resolveScenario(config.primaryScenario, { ...SCENARIOS[config.primaryScenario], ...config.marketOverrides });
  const state = {
    ...(startIdx > 0 && options.prev ? options.prev : {}),
    experimentId: `EXP-${Date.now().toString(36).toUpperCase()}-${hashValue([config, params.modelVersion]).slice(0, 4).toUpperCase()}`,
    createdAt, config, params, primaryScenario, memoryHint: config.memoryHint || null, approvedEvidence: options.approvedEvidence || [],
    modelVersion: `${params.modelId} ${params.modelVersion}`, coreVersion: CORE_VERSION, orchestrator: ORCHESTRATOR_VERSION,
    synthetic: true, timeline: [], status: 'running',
  };
  if (startIdx > 0) state.timeline = (options.prev?.timeline || []).filter((t) => STAGES.indexOf(t.agent) < startIdx).map((t) => ({ ...t, reused: true }));
  const shouldStop = options.shouldStop || (() => false);
  const t0 = Date.now();
  for (let k = startIdx; k <= endIdx; k++) {
    const agent = AGENTS[k];
    if (shouldStop()) { state.status = 'cancelled'; break; }
    const started = Date.now();
    options.onProgress?.({ type: 'stage-start', agent: agent.id, index: k, total: STAGES.length });
    try {
      checkContract(agent, state, 'pre');
      const { out, summary } = agent.run(state, { shouldStop });
      Object.assign(state, out);
      checkContract(agent, state, 'post');
      const rec = { agent: agent.id, name: agent.name, version: agent.version, startedAt: new Date(started).toISOString(), durationMs: Date.now() - started, status: 'completed', summary, outputs: agent.produces };
      state.timeline.push(rec);
      options.onProgress?.({ type: 'stage-done', ...rec, index: k, total: STAGES.length });
    } catch (err) {
      const rec = { agent: agent.id, name: agent.name, version: agent.version, startedAt: new Date(started).toISOString(), durationMs: Date.now() - started, status: 'failed', summary: err.message, code: err.code || 'AGENT_ERROR' };
      state.timeline.push(rec); state.status = 'failed'; state.error = { agent: agent.id, message: err.message, code: err.code || 'AGENT_ERROR', violations: err.violations };
      options.onProgress?.({ type: 'stage-failed', ...rec, index: k, total: STAGES.length });
      break;
    }
  }
  if (state.status === 'running') state.status = endIdx === STAGES.length - 1 ? 'completed' : `completed-until-${until}`;
  state.execution = { totalMs: Date.now() - t0, stagesRun: state.timeline.filter((t) => !t.reused).length, environment: typeof navigator !== 'undefined' ? navigator.userAgent : 'non-browser' };
  if (state.status === 'completed') { state.coreResultsHash = coreResultsHash(state); state.record = buildRecord(state); }
  return state;
}

/** Compact, persistable, export-friendly experiment record (no per-twin arrays). */
export function buildRecord(s) {
  const pick = s.evolution?.pareto.find((p) => p.id === s.preference?.pickId);
  const r0 = s.multiverse.rows[0];
  const offerEntry = (o, role, m = {}) => ({ id: o.id, name: o.name, role, config: stripOffer(o), components: componentsOf(o), feasible: true, ...m });
  return {
    schema: 'miraya.experiment.v1', experimentId: s.experimentId, createdAt: s.createdAt, synthetic: true,
    labels: ['SYNTHETIC DATA', 'ILLUSTRATIVE ASSUMPTIONS', 'NOT VALIDATED CUSTOMER BEHAVIOUR'],
    preset: s.config.preset, segment: s.population.meta.segment, segmentLabel: s.population.meta.presetLabel, seed: s.config.seed, size: s.config.size,
    config: s.config, modelVersion: s.modelVersion, coreVersion: s.coreVersion, params: s.params,
    cohort: { generator: s.population.meta.generator, cohortHash: s.population.meta.cohortHash, assumptions: s.population.meta.assumptions },
    populationSummary: s.populationSummary,
    baselineCatalog: s.catalog.map(stripOffer),
    needs: s.radar.needs.map((n) => ({ code: n.code, label: n.label, frequency: n.frequency, severity: n.severity, opportunity: n.opportunity, ci: n.ci, affectedSegment: n.affectedSegment })),
    hypotheses: s.hypotheses,
    candidateId: s.candidate.id, initialCandidate: stripOffer(s.candidate),
    offers: [
      offerEntry(s.candidate, 'candidate', { adoption: r0.candidate.adoption, contributionPer1k: r0.candidate.contributionPer1k }),
      ...s.genesis.candidates.filter((c) => c.id !== s.candidate.id).map((c) => offerEntry(c, 'genesis')),
      ...(s.evolution?.pareto || []).slice(0, 12).map((p) => offerEntry(p.offer, 'pareto', { adoption: p.values.adoption, contributionPer1k: p.values.contribution })),
      ...(pick ? [offerEntry(pick.offer, 'preference_pick', { adoption: pick.values.adoption, contributionPer1k: pick.values.contribution })] : []),
    ],
    marketAssumptions: { primaryScenario: s.primaryScenario, scenarios: s.config.scenarios },
    scenarios: s.multiverse.rows.map((x) => ({ id: x.scenario, label: x.label, adoption: x.candidate.adoption, contributionPer1k: x.candidate.contributionPer1k, baselineAnyPurchase: x.baseline.anyPurchase, withCandidateAnyPurchase: x.withCandidate.anyPurchase })),
    decisionOutcomes: { offers: r0.withCandidate.offers, baselineOffers: r0.baseline.offers },
    reasons: s.multiverse.primary.candidate.reasons.slice(0, 10),
    subgroupOutcomes: s.multiverse.primary.candidate.subgroups,
    stressTests: s.arena ? { robustnessIndex: s.arena.robustnessIndex, challengers: s.arena.challengers.map((c) => ({ id: c.id, role: c.role, passed: c.passed, metrics: c.metrics, failures: c.failures.map((f) => ({ mode: f.failureMode, severity: f.severity, value: f.value, threshold: f.threshold })) })) } : null,
    optimization: s.evolution ? { generations: s.evolution.generations, stopReason: s.evolution.stopReason, evaluations: s.evolution.evaluations, history: s.evolution.history, baselineComparison: s.evolution.baselineComparison,
      pareto: s.evolution.pareto.map((p) => ({ id: p.id, values: p.values, changes: p.changes })), preference: s.preference, rejectedSample: s.evolution.rejected.slice(0, 10) } : null,
    violations: [...new Set((s.evolution?.rejected || []).flatMap((r) => r.violations))],
    evidence: s.truth ? { decision: s.truth.decision, variability: { adoption: s.truth.variability.adoption, contributionPer1k: s.truth.variability.contributionPer1k, label: s.truth.variability.label }, sensitivity: s.truth.sensitivity.rows.map((r) => ({ path: r.path, adoptionSwing: r.adoptionSwing, contributionSwing: r.contributionSwing })), disparity: s.truth.disparity, limitations: s.truth.limitations } : null,
    research: s.truth?.research.slice(0, 6) || [],
    finalDecisionStatus: s.truth?.decision.label,
    executionMetadata: { timeline: s.timeline, totalMs: s.execution.totalMs, environment: s.execution.environment, orchestrator: s.orchestrator },
    coreResultsHash: s.coreResultsHash,
  };
}

export function stripOffer(o) {
  const keys = ['id', 'name', 'brand', 'kind', 'priceSAR', 'dataGB', 'sharedPoolGB', 'minGroupSize', 'maxGroupSize', 'validityDays', 'voiceMin', 'activation', 'languages', 'multilingualOnboarding', 'accessibility', 'support', 'spendingCap', 'allocationRule', 'origin', 'parentId', 'illustrative'];
  return Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
}

/** Replay a stored record: same inputs + same stored parameter version ⇒ compare core hashes. */
export function replayRecord(record, options = {}) {
  const { memoryHint, ...rest } = options;
  const state = runExperiment(record.config, { ...rest, params: record.params });
  return { state, originalHash: record.coreResultsHash, replayHash: state.coreResultsHash, identical: state.coreResultsHash === record.coreResultsHash,
    note: 'Replay reuses the stored config (including the frozen memory hint) and the stored parameter version; later experiments cannot change historical results.' };
}

export { PRESETS, SCENARIOS, AGENT_INDEX };
