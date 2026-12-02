// Inspectable exports (JSON / CSV / Markdown). Every export carries synthetic-data and illustrative-assumption labels.
import { REASONS } from '../core/behavioral.js';
import { decodeNeedMask } from '../core/needs.js';

export const LABEL_LINE = 'SYNTHETIC DATA — ILLUSTRATIVE ASSUMPTIONS — NOT VALIDATED CUSTOMER BEHAVIOUR';
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) || /^[=+\-@]/.test(s) ? `"${s.replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"` : s; };
export const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\n');

export function exportJson(record) { return JSON.stringify({ label: LABEL_LINE, ...record }, null, 2); }

/** Twin-level decisions for a live state (full population). */
export function twinsCsv(state) {
  const P = state.population; const det = state.multiverse?.primary?.detail; const alts = state.multiverse?.primary?.alternatives;
  const head = ['twin_id', 'synthetic', 'segment', 'market', 'language', 'age_band', 'group_id', 'group_size', 'budget_sar', 'daily_data_gb', 'trip_days', 'esim_capable', 'digital_literacy', 'accessibility_need', 'chosen_alternative', 'p_candidate', 'dominant_reason', 'discovered_needs'];
  const rows = P.twins.map((t, i) => [t.id, 'true', t.segment, t.market, t.lang, t.ageBand, t.groupId, t.groupSize, t.budget, t.dailyDataGB, t.tripDays, t.esimCapable, t.digitalLiteracy, t.accessibilityNeed,
    det ? alts[det.chosen[i]]?.id : '', det ? det.pCand[i] : '', det && det.dominant[i] >= 0 ? REASONS[det.dominant[i]] : '', state.radar ? decodeNeedMask(state.radar.twinMasks[i]).join('|') : '']);
  return `# ${LABEL_LINE}\n# experiment ${state.experimentId}; seed ${state.config.seed}; model ${state.modelVersion}\n${toCsv([head, ...rows])}\n`;
}

/** Summary CSV for a stored record (no per-twin data is stored). */
export function recordCsv(r) {
  const rows = [['section', 'key', 'metric', 'value']];
  for (const s of r.scenarios || []) { rows.push(['scenario', s.id, 'candidate_adoption', s.adoption], ['scenario', s.id, 'candidate_contribution_per_1k', s.contributionPer1k], ['scenario', s.id, 'baseline_any_purchase', s.baselineAnyPurchase], ['scenario', s.id, 'with_candidate_any_purchase', s.withCandidateAnyPurchase]); }
  for (const n of r.needs || []) rows.push(['need', n.code, 'frequency', n.frequency], ['need', n.code, 'severity', n.severity]);
  for (const x of r.reasons || []) rows.push(['rejection_reason', x.code, 'dominant_share', x.dominantShare]);
  for (const p of r.optimization?.pareto || []) for (const [k, v] of Object.entries(p.values)) rows.push(['pareto', p.id, k, v]);
  for (const q of r.research || []) rows.push(['research', q.rank, q.question, q.priorityScore]);
  rows.push(['evidence', 'decision', 'status', r.finalDecisionStatus]);
  return `# ${LABEL_LINE}\n# experiment ${r.experimentId}; seed ${r.seed}; model ${r.modelVersion}; hash ${r.coreResultsHash}\n${toCsv(rows)}\n`;
}

export function recordMarkdown(r) {
  const p = (x) => (x == null ? '—' : `${(x * 100).toFixed(1)}%`);
  const cand = r.offers.find((o) => o.role === 'candidate');
  const pick = r.offers.find((o) => o.role === 'preference_pick');
  return `# MIRAYA experiment ${r.experimentId}

> **${LABEL_LINE}**
> Final decision status: **${r.finalDecisionStatus}**

- Created: ${r.createdAt}
- Society: ${r.segmentLabel} · ${r.size} synthetic twins · seed \`${r.seed}\`
- Model: ${r.modelVersion} · core ${r.coreVersion} · cohort hash \`${r.cohort.cohortHash}\` · core results hash \`${r.coreResultsHash}\`

## Discovered needs (synthetic)
${r.needs.slice(0, 6).map((n, i) => `${i + 1}. ${n.label} — ${p(n.frequency)} of twins (90% bootstrap ${p(n.ci.lo)}–${p(n.ci.hi)}), severity ${n.severity}`).join('\n')}

## Candidate product
**${cand?.name}** — ${JSON.stringify(cand?.config)}

| Scenario | Baseline any-purchase | With candidate | Candidate adoption | Contribution / 1k twins |
|---|---|---|---|---|
${r.scenarios.map((s) => `| ${s.label} | ${p(s.baselineAnyPurchase)} | ${p(s.withCandidateAnyPurchase)} | ${p(s.adoption)} | ${Math.round(s.contributionPer1k)} SAR |`).join('\n')}

## Leading rejection reasons
${r.reasons.slice(0, 5).map((x) => `- ${x.code}: dominant for ${p(x.dominantShare)} of non-adopters`).join('\n')}

## Stress tests
${r.stressTests ? `Robustness index mean ${r.stressTests.robustnessIndex.mean}, min ${r.stressTests.robustnessIndex.min}.\n${r.stressTests.challengers.map((c) => `- ${c.role}: ${c.passed ? 'passed' : 'FAILED'}${c.failures.length ? ` (${c.failures.map((f) => `${f.mode} ${f.severity}`).join(', ')})` : ''}`).join('\n')}` : 'Not run.'}

## Optimisation
${r.optimization ? `${r.optimization.generations} generations, ${r.optimization.evaluations} feasible evaluations; stop: ${r.optimization.stopReason}. Pareto alternatives: ${r.optimization.pareto.length}. Preference pick: ${pick ? `${pick.id} (adoption ${p(pick.adoption)}, contribution ${Math.round(pick.contributionPer1k)} SAR/1k)` : '—'}.` : 'Not run.'}

## Evidence & research
${r.evidence ? `Cohort variability (adoption): mean ${p(r.evidence.variability.adoption.mean)}, sd ${(r.evidence.variability.adoption.sd * 100).toFixed(1)} pp — ${r.evidence.variability.label}` : ''}

${r.research.map((q) => `${q.rank}. ${q.question} — ${q.method}`).join('\n')}

### Limitations
${(r.evidence?.limitations || []).map((l) => `- ${l}`).join('\n')}
`;
}

/** Validate an imported experiment JSON (defensive: size, schema, types). */
export function validateImported(text) {
  if (typeof text !== 'string' || text.length > 5_000_000) throw new Error('File too large or unreadable (limit 5 MB).');
  let obj; try { obj = JSON.parse(text); } catch { throw new Error('Not valid JSON.'); }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('Expected a JSON object.');
  if (obj.schema !== 'miraya.experiment.v1') throw new Error('Unsupported schema (expected miraya.experiment.v1).');
  for (const k of ['experimentId', 'config', 'params', 'coreResultsHash']) if (!(k in obj)) throw new Error(`Missing field: ${k}.`);
  if (typeof obj.config !== 'object' || typeof obj.params !== 'object' || typeof obj.params.beta !== 'object') throw new Error('Malformed config or params.');
  for (const [k, v] of Object.entries(obj.params.beta)) if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 50) throw new Error(`Parameter beta.${k} out of bounds.`);
  return obj;
}
