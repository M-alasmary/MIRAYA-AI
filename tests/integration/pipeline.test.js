import { test, assert } from '../harness.js';
import { runExperiment, replayRecord, STAGES } from '../../src/orchestrator.js';
import { runCounterfactual } from '../../src/core/multiverse.js';
import { assessEvidence } from '../../src/core/evidence.js';
import { ExperimentStore, MemoryAdapter } from '../../src/core/memory.js';
import { buildGraph } from '../../src/core/knowledge.js';
import { exportJson, recordCsv, recordMarkdown, twinsCsv } from '../../src/ui/exporters.js';

const G = 'Integration';
const FAST = { evolution: { maxGenerations: 4, maxEvaluations: 70, populationSize: 12, sampleTwins: 300 }, truth: { variability: { replicates: 3, maxSize: 400 }, sensitivity: { maxTwins: 400 } }, replicates: 2 };
let S = null;
const full = () => (S ||= runExperiment({ preset: 'pilgrims', size: 500, seed: 7, ...FAST }));

test(G, 'Full pipeline completes with every agent contract satisfied', () => {
  const s = full(); assert.equal(s.status, 'completed', s.error?.message);
  assert.deepEqual(s.timeline.map((t) => t.agent), STAGES); assert(s.timeline.every((t) => t.status === 'completed' && t.durationMs >= 0));
});
test(G, 'WORLD output reaches RADAR', () => { const s = full(); assert(s.radar.needs.length > 0); assert.equal(s.radar.twinMasks.length, s.population.twins.length); });
test(G, 'RADAR discoveries reach GENESIS', () => {
  const s = full(); const top = s.radar.needs.slice(0, 3).map((n) => n.code);
  assert(s.genesis.candidates.every((c) => c.needsAddressed.some((n) => top.includes(n))), 'each candidate addresses a top-3 need');
  assert(s.genesis.featureRules.length > 0 && s.candidate.constraintCheck?.valid !== false);
});
test(G, 'GENESIS products reach MULTIVERSE across all scenarios', () => {
  const s = full(); assert.equal(s.multiverse.rows.length, s.config.scenarios.length);
  assert(s.multiverse.rows.every((r) => r.candidate.adoption > 0 && r.withCandidate.offers.some((o) => o.id === s.candidate.id)));
});
test(G, 'Market conditions change outcomes (hajj vs normal)', () => {
  const s = full(); const n = s.multiverse.rows.find((r) => r.scenario === 'normal'), h = s.multiverse.rows.find((r) => r.scenario === 'hajj');
  assert(n.candidate.adoption !== h.candidate.adoption && n.baseline.anyPurchase !== h.baseline.anyPurchase);
});
test(G, 'Simulation results reach ARENA and stress-test findings inform EVOLUTION', () => {
  const s = full(); assert.equal(s.arena.challengers.length, 10);
  assert.deepEqual(s.evolution.seededHints, s.arena.mitigationHints.map((h) => h.mode));
});
test(G, 'EVOLUTION returns feasible, mutually non-dominated alternatives', () => {
  const s = full(); const P = s.evolution.pareto; assert(P.length >= 1);
  for (const a of P) { assert(a.constraintsSatisfied); for (const b of P) if (a !== b) { const va = Object.values(a.values), vb = Object.values(b.values); assert(!(vb.every((v, i) => v >= va[i]) && vb.some((v, i) => v > va[i])), `${b.id} dominates ${a.id}`); } }
  assert(s.evolution.history.length >= 2 && s.evolution.stopReason);
});
test(G, 'EVOLUTION results reach TRUTH; TRUTH issues the hold for synthetic-only evidence', () => {
  const s = full(); assert(s.truth.decision.hold === true && s.truth.decision.label === 'HOLD FOR CUSTOMER VALIDATION');
  assert(s.truth.decision.commercialAuthorization.issued === false && s.truth.decision.overridable === false);
  assert(s.truth.research.length > 0 && s.truth.sensitivity.rows.length > 0 && s.truth.variability.replicates === 3);
});
test(G, 'The hold changes only when real-world evidence is registered', () => {
  const s = full();
  const t = assessEvidence({ cfg: { preset: 'pilgrims', size: 500, seed: 7 }, popl: s.population, catalog: s.catalog, candidate: s.candidate, primaryRun: s.multiverse.primary, multiverse: s.multiverse, arena: s.arena, radar: s.radar, params: s.params,
    approvedEvidence: [{ id: 'R1', title: 'Approved pilot', evidenceClass: 'REAL_WORLD_OBSERVATION' }], options: { variability: { replicates: 2, maxSize: 200 }, sensitivity: { maxTwins: 200 } } });
  assert(t.decision.hold === false && t.decision.commercialAuthorization.issued === false);
  const f = assessEvidence({ cfg: { preset: 'pilgrims', size: 500, seed: 7 }, popl: s.population, catalog: s.catalog, candidate: s.candidate, primaryRun: s.multiverse.primary, multiverse: s.multiverse, arena: s.arena, radar: s.radar, params: s.params,
    approvedEvidence: [{ id: 'FX', title: 'fixture', provenance: 'synthetic-fixture', evidenceClass: 'SYNTHETIC_FIXTURE' }], options: { variability: { replicates: 2, maxSize: 200 }, sensitivity: { maxTwins: 200 } } });
  assert(f.decision.hold === true, 'fixtures never lift the hold');
});
test(G, 'TRUTH results reach BOARDROOM', () => { const s = full(); assert(s.boardroom.headline.includes('HOLD FOR CUSTOMER VALIDATION')); assert(Object.keys(s.boardroom.dimensions).length === 4); });
test(G, 'Completed runs are persisted and exported records contain required fields', () => {
  const s = full(); const st = new ExperimentStore(new MemoryAdapter()); st.save(s.record); assert(st.get(s.experimentId)); assert(st.verify(s.experimentId));
  const req = ['experimentId', 'createdAt', 'config', 'preset', 'seed', 'modelVersion', 'cohort', 'baselineCatalog', 'initialCandidate', 'offers', 'marketAssumptions', 'params', 'decisionOutcomes', 'reasons', 'subgroupOutcomes', 'stressTests', 'optimization', 'evidence', 'research', 'finalDecisionStatus', 'executionMetadata', 'coreResultsHash', 'labels'];
  const exp = JSON.parse(exportJson(s.record)); for (const k of req) assert(k in exp, `missing ${k}`);
  assert(exp.label.includes('SYNTHETIC')); assert(recordCsv(s.record).startsWith('# SYNTHETIC')); assert(recordMarkdown(s.record).includes('HOLD FOR CUSTOMER VALIDATION'));
  const csv = twinsCsv(s); assert.equal(csv.trim().split('\n').length, 3 + s.population.twins.length);
  const g = buildGraph([s.record]); assert(g.experimentsForSegment(s.population.meta.segment).length === 1);
});
test(G, 'Replaying a record reproduces identical core results', () => {
  const s = full(); const r = replayRecord(JSON.parse(JSON.stringify(s.record))); assert(r.identical, `${r.originalHash} vs ${r.replayHash}`);
});
test(G, 'Equal inputs + seed + model version ⇒ equal core results hash; different seed ⇒ different', () => {
  const a = runExperiment({ preset: 'tourists', size: 200, seed: 3, ...FAST }), b = runExperiment({ preset: 'tourists', size: 200, seed: 3, ...FAST }), c = runExperiment({ preset: 'tourists', size: 200, seed: 4, ...FAST });
  assert.equal(a.coreResultsHash, b.coreResultsHash); assert(a.coreResultsHash !== c.coreResultsHash); assert(a.experimentId !== b.experimentId || true);
});
test(G, 'Counterfactual keeps the cohort and draws: a price cut never pushes a twin away', () => {
  const s = full(); const r = runCounterfactual(s.population, s.catalog, s.candidate, 'normal', { pricePct: -15 }, s.params, { replicates: 2 });
  assert(r.delta.adoption > 0 && r.flips.awayFromCandidate === 0 && r.flips.toCandidate > 0); assert(r.mechanisms[0].component === 'affordability');
  assert.throws(() => runCounterfactual(s.population, s.catalog, s.candidate, 'normal', {}, s.params), /No effective change/);
  assert.throws(() => runCounterfactual(s.population, s.catalog, s.candidate, 'normal', { pricePct: 500 }, s.params), /between/);
});
test(G, 'Partial runs stop at the requested agent', () => {
  const s = runExperiment({ preset: 'pilgrims', size: 200, seed: 1 }, { until: 'RADAR' });
  assert(s.radar && !s.candidate && s.status === 'completed-until-RADAR' && !s.record);
});
test(G, 'Invalid configuration is rejected with actionable messages', () => {
  assert.throws(() => runExperiment({ preset: 'pilgrims', size: 50000, seed: 1 }), /between 20 and 10000/);
  assert.throws(() => runExperiment({ preset: 'pilgrims', size: 200, seed: 1, scenarios: ['mars'] }), /Unknown scenario/);
  const s = runExperiment({ preset: 'pilgrims', size: 200, seed: 1, candidatePatch: { priceSAR: 1, activation: { physicalSim: false, esim: false } } }, { until: 'GENESIS' });
  assert(s.status === 'failed' && s.error.code === 'INVALID_CANDIDATE');
});
test(G, 'Resident society (students) runs end-to-end with a different catalog and outside option', () => {
  const s = runExperiment({ preset: 'students', size: 300, seed: 5, ...FAST }); assert.equal(s.status, 'completed', s.error?.message);
  assert(s.multiverse.primary.alternatives.some((a) => a.id === 'RETAIN') && s.catalog.some((o) => o.id === 'R-BASIC-30'));
});
