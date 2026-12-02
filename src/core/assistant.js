// MIRAYA Intelligence — deterministic, tool-based executive assistant (no LLM required).
// Questions are mapped to a whitelist of structured tools; every number comes from the engine state or a fresh,
// bounded engine run. User text is never executed, never used as a tool name and never rendered as HTML.
import { REASON_TEXT } from './behavioral.js';
import { NEED_DEFS } from './needs.js';

export const ASSISTANT_VERSION = 'assistant-1.0.0';
export const MAX_QUESTION = 500;
const pct = (x) => `${(x * 100).toFixed(1)}%`;

export const SUGGESTIONS = [
  'Why did customers reject this offer?', 'What is the largest unmet need?', 'Which segment is underserved?',
  'What happens if we decrease the price by 10%?', 'What happens if we improve activation support?',
  'Which candidate produces the strongest modeled contribution?', 'Which products remain robust under congestion?',
  'Why is the recommended option on the Pareto frontier?', 'What should we validate with real customers?', 'How has this product evolved?',
  'What are the model assumptions?', 'Explain twin T-00001',
];

/** Sanitise free text: strip control characters, bound length. */
export function sanitize(q) { return String(q ?? '').replace(/[\u0000-\u001F\u007F]/g, ' ').slice(0, MAX_QUESTION).trim(); }

/** Deterministic intent router. Returns { intent, args }. */
export function route(question) {
  const q = sanitize(question).toLowerCase();
  const num = q.match(/(-?\d+(?:\.\d+)?)\s*%/);
  const twin = q.match(/t-\d{5}/i);
  if (twin) return { intent: 'explain_twin', args: { twinId: twin[0].toUpperCase() } };
  if (/(reject|why.*(not|didn)|refus)/.test(q)) return { intent: 'rejection_reasons', args: {} };
  if (/(price|cheaper|discount|pricing)/.test(q) && /(what if|what happens|decrease|increase|reduce|raise|lower|cut|\d+\s*%)/.test(q)) {
    let p = num ? Number(num[1]) : 10; if (/(decrease|reduce|lower|cut|cheaper|discount)/.test(q) && p > 0) p = -p;
    return { intent: 'counterfactual', args: { changes: { pricePct: Math.max(-60, Math.min(100, p)) } } };
  }
  if (/(multilingual|language)/.test(q) && /(what if|what happens|enable|add|improve)/.test(q)) return { intent: 'counterfactual', args: { changes: { multilingual: true } } };
  if (/(activation|support)/.test(q) && /(what if|what happens|improve|better|add)/.test(q)) return { intent: 'counterfactual', args: { changes: { support: 'in_person' } } };
  if (/(pool|data)/.test(q) && /(what if|what happens|increase|more|add)/.test(q)) return { intent: 'counterfactual', args: { changes: { sharedPoolGB: num ? Number(num[1]) : 50 } } };
  if (/(unmet|largest need|biggest need|top need|needs?)/.test(q) && !/validat/.test(q)) return { intent: 'top_need', args: {} };
  if (/(underserved|left behind|worst.*(segment|group)|segment)/.test(q)) return { intent: 'underserved', args: {} };
  if (/(contribution|profit|margin|revenue)/.test(q)) return { intent: 'best_contribution', args: {} };
  if (/(robust|congestion|stress|resilien|fail)/.test(q)) return { intent: 'robustness', args: {} };
  if (/(pareto|frontier|trade-?off|dominat)/.test(q)) return { intent: 'pareto', args: {} };
  if (/(validat|research|real customer|survey|study)/.test(q)) return { intent: 'research', args: {} };
  if (/(evolv|history|generation|optimi)/.test(q)) return { intent: 'evolution', args: {} };
  if (/(assum|parameter|coefficient|model)/.test(q)) return { intent: 'assumptions', args: {} };
  return { intent: 'help', args: {} };
}

/**
 * Answer a question. tools: { counterfactual(changes) => Promise<result>, explainTwin(id) => result }
 * Returns { text, intent, toolCalls[], sources[] }.
 */
export async function answer(question, s, tools) {
  const { intent, args } = route(question);
  const calls = []; const src = [];
  if (!s || s.status !== 'completed') {
    if (intent === 'help') return help();
    return { intent, text: 'No completed experiment is loaded. Run the simulation first (Overview → Run Simulation); I only answer from computed results.', toolCalls: [], sources: [] };
  }
  const c = s.multiverse.primary.candidate;
  switch (intent) {
    case 'rejection_reasons': {
      const rs = c.reasons.slice(0, 4); src.push('MULTIVERSE.primary.candidate.reasons');
      return { intent, toolCalls: [{ tool: 'read_experiment', path: 'multiverse.primary.candidate.reasons' }], sources: src,
        text: `In the ${s.multiverse.rows[0].label.toLowerCase()}, ${c.rejections} of ${s.population.meta.size} synthetic twins did not choose "${s.candidate.name}". Dominant modeled reasons:\n${rs.map((r, i) => `${i + 1}. ${r.code} — ${REASON_TEXT[r.code] || ''} (dominant for ${pct(r.dominantShare)} of non-adopters; contributing for ${pct(r.share)})`).join('\n')}\nThese come from utility-component differences and explicit constraints, not from a language model.` };
    }
    case 'top_need': {
      const n = s.radar.needs[0]; src.push('RADAR.needs[0]');
      return { intent, toolCalls: [{ tool: 'read_experiment', path: 'radar.needs' }], sources: src,
        text: `Largest modeled opportunity: ${n.label} — ${pct(n.frequency)} of twins affected (90% bootstrap ${pct(n.ci.lo)}–${pct(n.ci.hi)}), mean severity ${n.severity}. Most affected: ${n.affectedSegment}. ${n.contributingVariables[0] ? `Strongest contributing variable: ${n.contributingVariables[0].variable} (${n.contributingVariables[0].direction}).` : ''}\nSuggested next action: ${n.recommendedAction}\nStatus: synthetic simulation only.` };
    }
    case 'underserved': {
      const rows = Object.entries(c.subgroups).flatMap(([dim, r]) => r.filter((x) => x.n >= 30).map((x) => ({ dim, ...x }))).sort((a, b) => a.adoption - b.adoption).slice(0, 3);
      src.push('MULTIVERSE.primary.candidate.subgroups');
      return { intent, toolCalls: [{ tool: 'read_experiment', path: 'subgroups' }], sources: src,
        text: `Lowest modeled candidate adoption among subgroups with n ≥ 30:\n${rows.map((r) => `• ${r.dim} = ${r.key}: ${pct(r.adoption)} adoption, ${pct(r.anyPurchase)} buy anything (n = ${r.n})`).join('\n')}\nOverall candidate adoption: ${pct(c.expectedShare)}.` };
    }
    case 'counterfactual': {
      let changes = { ...args.changes }, prefix = '';
      // If the requested improvement is already in the candidate, quantify its value by removing it instead.
      if (changes.support === 'in_person' && s.candidate.support === 'in_person') {
        if (!s.candidate.multilingualOnboarding) { changes = { multilingual: true }; prefix = 'The candidate already has in-person support, so I tested enabling multilingual onboarding instead.\n'; }
        else { changes = { support: 'digital' }; prefix = 'The candidate already includes in-person support and multilingual onboarding. To quantify their value, I tested downgrading support to digital-only (reverse counterfactual).\n'; }
      }
      if (changes.multilingual === true && s.candidate.multilingualOnboarding) { changes = { multilingual: false }; prefix = 'Multilingual onboarding is already enabled; this reverse counterfactual disables it to show its modeled value.\n'; }
      calls.push({ tool: 'run_counterfactual', args: changes });
      const r = await tools.counterfactual(changes);
      return { intent, toolCalls: calls, sources: ['MULTIVERSE.counterfactual (fresh run, same seed & draws)'],
        text: `${prefix}${r.explanation}\nAdoption ${pct(r.before.adoption)} → ${pct(r.after.adoption)}; affordable share ${pct(r.before.affordableShare)} → ${pct(r.after.affordableShare)}; candidate contribution ${r.before.contributionPer1k.toFixed(0)} → ${r.after.contributionPer1k.toFixed(0)} SAR / 1k twins.\nRealised-share delta across ${r.realizedDelta.replicates} decision replicates: ${(r.realizedDelta.mean * 100).toFixed(1)} ± ${(r.realizedDelta.sd * 100).toFixed(1)} pp.${r.constraintCheck.valid ? '' : `\n⚠ The modified offer violates constraints: ${r.constraintCheck.violations.map((v) => v.code).join(', ')}.`}\n${r.caveat}` };
    }
    case 'best_contribution': {
      if (!s.evolution?.pareto.length) return { intent, text: 'EVOLUTION has not produced a Pareto set yet.', toolCalls: [], sources: [] };
      const best = s.evolution.pareto.slice().sort((a, b) => b.values.contribution - a.values.contribution)[0];
      src.push('EVOLUTION.pareto');
      return { intent, toolCalls: [{ tool: 'read_experiment', path: 'evolution.pareto' }], sources: src,
        text: `Highest modeled candidate contribution on the Pareto set: ${best.id} at ${best.values.contribution.toFixed(0)} SAR per 1,000 twins (adoption ${pct(best.values.adoption)}, affordable share ${pct(best.values.affordability)}). Changes vs. GENESIS: ${best.changes.map((d) => `${d.field} ${d.from}→${d.to}`).join(', ') || 'none'}. Sacrifices: ${best.sacrifices.map((x) => x.label).join(', ') || 'none'}.\nContribution is illustrative revenue minus modeled variable costs — not profit.` };
    }
    case 'robustness': {
      const rows = s.multiverse.rows.slice().sort((a, b) => a.candidate.adoption - b.candidate.adoption);
      const net = s.arena?.challengers.find((x) => x.id === 'network_capacity');
      src.push('MULTIVERSE.rows', 'ARENA.challengers');
      return { intent, toolCalls: [{ tool: 'read_experiment', path: 'multiverse.rows' }, { tool: 'read_experiment', path: 'arena' }], sources: src,
        text: `Scenario robustness for "${s.candidate.name}": worst ${rows[0].label} (${pct(rows[0].candidate.adoption)}), best ${rows[rows.length - 1].label} (${pct(rows[rows.length - 1].candidate.adoption)}); ratio ${s.multiverse.robustness.ratio}.${net ? `\nNetwork-capacity challenger (congestion 0.85, demand +30%): adoption ${pct(net.metrics.baselineAdoption)} → ${pct(net.metrics.stressedAdoption)}, exhaustion ${pct(net.metrics.exhaustionRate)} — ${net.passed ? 'passed' : 'FAILED'}.` : ''}\nARENA robustness index: mean ${s.arena?.robustnessIndex.mean}, min ${s.arena?.robustnessIndex.min}.` };
    }
    case 'pareto': {
      const pick = s.evolution?.pareto.find((p) => p.id === s.preference?.pickId);
      if (!pick) return { intent, text: 'No Pareto set is available yet.', toolCalls: [], sources: [] };
      const ranks = s.evolution.objectives.map((o) => { const sorted = s.evolution.pareto.map((p) => p.values[o.key]).sort((a, b) => b - a); return `${o.label}: rank ${sorted.indexOf(pick.values[o.key]) + 1}/${sorted.length}`; });
      return { intent, toolCalls: [{ tool: 'read_experiment', path: 'evolution.pareto' }], sources: ['EVOLUTION.pareto', 'preferencePick'],
        text: `${pick.id} is non-dominated: no other feasible evaluated configuration is at least as good on all five objectives and strictly better on one (checked by direct dominance comparison over ${s.evolution.evaluations} feasible evaluations).\n${ranks.join('; ')}.\nIt is the current preference pick only because of the stated weights; ${s.evolution.pareto.length - 1} other Pareto alternatives remain valid trade-offs.` };
    }
    case 'research': {
      const r = s.truth.research.slice(0, 3);
      return { intent, toolCalls: [{ tool: 'read_experiment', path: 'truth.research' }], sources: ['TRUTH.research'],
        text: `${s.truth.decision.label}. Highest-priority validation research:\n${r.map((x) => `${x.rank}. ${x.question}\n   Method: ${x.method}. ${x.rationale}`).join('\n')}` };
    }
    case 'evolution': {
      const e = s.evolution; if (!e) return { intent, text: 'EVOLUTION has not run.', toolCalls: [], sources: [] };
      const h0 = e.history[0], hN = e.history[e.history.length - 1];
      return { intent, toolCalls: [{ tool: 'read_experiment', path: 'evolution.history' }], sources: ['EVOLUTION.history'],
        text: `EVOLUTION ran ${e.generations} generations (${e.evaluations} feasible evaluations, ${e.cacheHits} cache hits, ${e.rejected.length} sampled infeasible configurations rejected). Stop reason: ${e.stopReason}.\nBest adoption ${pct(h0.best.adoption)} → ${pct(hN.best.adoption)}; best contribution ${h0.best.contribution.toFixed(0)} → ${hN.best.contribution.toFixed(0)} SAR/1k. Pareto set: ${e.pareto.length}. Seeded ARENA hints: ${e.seededHints.join(', ') || 'none'}.\nHypervolume (adoption × contribution) NSGA-II ${e.baselineComparison.hypervolume2D.nsga2} vs random search ${e.baselineComparison.hypervolume2D.randomSearch}.` };
    }
    case 'assumptions': {
      const p = s.params;
      return { intent, toolCalls: [{ tool: 'read_assumptions' }], sources: ['params', 'population.meta.assumptions'],
        text: `Model ${p.modelId} v${p.modelVersion} (illustrative, uncalibrated). Key coefficients: β_price ${p.beta.price}, β_data ${p.beta.data}, β_lang ${p.beta.lang}, β_activation ${p.beta.activation}, β_group ${p.beta.group}, fallback ASC ${p.beta.fallbackAsc}. Cost per GB ${p.cost.perGB} SAR.\nPopulation assumptions:\n${s.population.meta.assumptions.map((a) => `• ${a}`).join('\n')}` };
    }
    case 'explain_twin': {
      calls.push({ tool: 'inspect_decision', args });
      const r = tools.explainTwin(args.twinId);
      return { intent, toolCalls: calls, sources: ['Explainability engine'], text: r.narrative };
    }
    default: return help();
  }
}

function help() {
  return { intent: 'help', toolCalls: [], sources: [], text: `I answer from MIRAYA's computed results using a fixed set of tools: read experiment results, inspect a twin's decision, run a bounded counterfactual (price ±%, multilingual, support, data pool), and read assumptions, evolution history and research priorities.\nTry: ${SUGGESTIONS.slice(0, 5).join(' · ')}` };
}

export { NEED_DEFS };
