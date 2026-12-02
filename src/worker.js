// MIRAYA compute worker — runs MIRAYA Core off the UI thread. Cancellation = worker termination by the UI.
// Only whitelisted message types are accepted; payloads are validated by the orchestrator/core.
import { runExperiment, replayRecord } from './orchestrator.js';
import { runCounterfactual } from './core/multiverse.js';
import { runArena } from './core/adversarial.js';
import { runMarket } from './core/simulation.js';
import { normalizeOffer, validateOffer } from './core/products.js';
import { ResultCache, } from './core/memory.js';
import { hashValue } from './core/rng.js';

let last = null;
const cache = new ResultCache(6);
const reply = (id, type, body) => self.postMessage({ id, type, ...body });

const HANDLERS = {
  run(p, id) {
    const key = hashValue([p.config, p.params, p.until, p.memoryHint ?? null, (p.approvedEvidence || []).map((e) => e.id)]);
    const cached = cache.get(key);
    if (cached) { last = cached; return { state: cached, cached: true }; }
    const state = runExperiment(p.config, { params: p.params, until: p.until, memoryHint: p.memoryHint, approvedEvidence: p.approvedEvidence,
      onProgress: (evt) => reply(id, 'progress', { evt }) });
    if (state.status !== 'failed') { cache.set(key, state); last = state; }
    return { state };
  },
  counterfactual(p) {
    if (!last?.candidate) throw new Error('Run a simulation first.');
    return { result: runCounterfactual(last.population, last.catalog, last.candidate, p.scenarioId || last.config.primaryScenario, p.changes, last.params, { replicates: Math.min(5, p.replicates || 5) }) };
  },
  arena(p) {
    if (!last?.population) throw new Error('Run a simulation first.');
    const offer = normalizeOffer(p.offer || last.candidate);
    const v = validateOffer(offer, last.params); if (!v.valid) throw Object.assign(new Error('Offer violates constraints.'), { violations: v.violations });
    return { result: runArena(last.population, last.catalog, offer, last.params, { baseScenario: last.primaryScenario }) };
  },
  compare() {
    if (!last?.genesis) throw new Error('Run GENESIS first.');
    const offers = [...last.genesis.candidates, ...(last.candidate.origin === 'user-configured' ? [last.candidate] : [])];
    return { result: offers.map((o) => { const r = runMarket(last.population, [...last.catalog, o], last.primaryScenario, last.params, { candidateId: o.id }).candidate;
      return { id: o.id, name: `${o.name}${o.origin === 'user-configured' ? ' (user-configured)' : ''}`, adoption: r.expectedShare, affordableShare: r.affordableShare, planFit: r.planFit, contributionPer1k: r.contributionPer1k }; }) };
  },
  replay(p) { const r = replayRecord(p.record, { onProgress: () => {} }); return { result: { identical: r.identical, originalHash: r.originalHash, replayHash: r.replayHash, note: r.note, status: r.state.status, timeline: r.state.timeline } }; },
  compareParams(p) {
    if (!last?.candidate) throw new Error('Run a simulation first.');
    const run = (params) => runMarket(last.population, [...last.catalog, last.candidate], last.primaryScenario, params, { candidateId: last.candidate.id });
    const a = run(p.paramsA), b = run(p.paramsB);
    const pick = (x) => ({ adoption: x.candidate.expectedShare, contributionPer1k: x.candidate.contributionPer1k, affordableShare: x.candidate.affordableShare, anyPurchase: x.market.anyPurchase, topReason: x.candidate.reasons[0]?.code });
    return { result: { previous: pick(a), proposed: pick(b), note: 'Same cohort, same decision draws; only parameters differ.' } };
  },
};

self.onmessage = (e) => {
  const { id, type, payload } = e.data || {};
  const h = Object.prototype.hasOwnProperty.call(HANDLERS, type) ? HANDLERS[type] : null;
  if (!h) { reply(id, 'error', { error: { message: `Unsupported request "${String(type).slice(0, 40)}".`, code: 'UNSUPPORTED' } }); return; }
  const t0 = performance.now();
  try { const out = h(payload || {}, id); reply(id, 'result', { ...out, ms: Math.round(performance.now() - t0) }); }
  catch (err) { reply(id, 'error', { error: { message: err.message, code: err.code || 'ERROR', violations: err.violations || null } }); }
};
