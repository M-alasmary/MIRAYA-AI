import { runExperiment } from '../src/orchestrator.js';
const out = {};
try {
  const t0 = performance.now();
  const s = runExperiment({ preset: new URLSearchParams(location.search).get('preset') || 'pilgrims', size: Number(new URLSearchParams(location.search).get('n') || 1000), seed: 2026 });
  out.ms = Math.round(performance.now() - t0);
  out.status = s.status; out.error = s.error;
  out.timeline = s.timeline.map((t) => `${t.agent} ${t.durationMs}ms ${t.status}: ${t.summary}`);
  if (s.status === 'completed') {
    out.needs = s.radar.needs.map((n) => `${n.code} f=${n.frequency} s=${n.severity}`);
    out.candidates = s.genesis.candidates.map((c) => `${c.id} ${c.summary}`);
    out.rows = s.multiverse.rows.map((r) => `${r.scenario} base=${r.baseline.anyPurchase} with=${r.withCandidate.anyPurchase} cand=${r.candidate.adoption} contrib=${r.candidate.contributionPer1k}`);
    out.reasons = s.multiverse.primary.candidate.reasons.slice(0, 6).map((r) => `${r.code} dom=${r.dominantShare}`);
    out.arena = s.arena.challengers.map((c) => `${c.id} pass=${c.passed} ${JSON.stringify(c.failures.map((f) => f.failureMode + ':' + f.severity))}`);
    out.pareto = s.evolution.pareto.map((p) => `${p.id} ${JSON.stringify(p.values)}`);
    out.truth = s.truth.decision; out.research = s.truth.research.slice(0, 3).map((r) => r.question);
    out.experience = { ...s.experience, states: undefined };
    out.hash = s.coreResultsHash; out.board = s.boardroom.headline;
  }
} catch (e) { out.error = e.stack; }
document.getElementById('o').textContent = JSON.stringify(out, null, 1);
window.__out = out;
