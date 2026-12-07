// MIRAYA structured tool registry — the ONLY interface through which MIRAYA-LLM (or any client) can act.
// Every tool: strict JSON schema, agent ownership, deterministic handler that calls the verified MIRAYA Core.
// Results are compact (LLM context budget) and every number in them is computed by the engine.
import { validate } from './schema.js';
import { generatePopulation, summarizePopulation } from '../core/population.js';
import { discoverNeeds, generateHypotheses, NEED_DEFS } from '../core/needs.js';
import { generateProducts } from '../core/genesis.js';
import { normalizeOffer, validateOffer, describeOffer, designPointEconomics, componentsOf } from '../core/products.js';
import { runMarket, decisionDraws } from '../core/simulation.js';
import { compareScenarios, runCounterfactual } from '../core/multiverse.js';
import { runArena, buildChallengers } from '../core/adversarial.js';
import { evolve, preferencePick } from '../core/optimization.js';
import { assessEvidence, HOLD_LABEL } from '../core/evidence.js';
import { explainTwin } from '../core/explain.js';
import { DEFAULT_PARAMS, LANGUAGE_NAMES } from '../core/model.js';
import { runExperiment, replayRecord } from '../orchestrator.js';
import { getCatalog } from '../../data/catalog.js';
import { PRESETS } from '../../data/presets.js';
import { SCENARIOS } from '../../data/scenarios.js';
import { recordMarkdown, recordCsv, exportJson } from '../ui/exporters.js';
import { REASON_TEXT } from '../core/behavioral.js';

export const TOOLS_VERSION = 'tools-1.0.0';
const r = (x, d = 4) => (typeof x === 'number' ? Math.round(x * 10 ** d) / 10 ** d : x);
const pctv = (x) => r(x * 100, 1); // percentages as numbers with 1 decimal (e.g. 41.1)
const PRESET_IDS = Object.keys(PRESETS), SCENARIO_IDS = Object.keys(SCENARIOS);
const CHALLENGERS = ['price_sensitive', 'high_data', 'low_literacy', 'traveler', 'accessibility', 'competitor', 'financial_analyst', 'cx_specialist', 'network_capacity', 'consumer_protection'];
const id = { type: 'string', maxLength: 40, pattern: '^[A-Za-z0-9_\\-]+$' };
const CHANGE_PROPS = {
  price_pct: { type: 'number', minimum: -60, maximum: 100 }, shared_pool_gb: { type: 'number', minimum: -500, maximum: 1000 }, data_gb: { type: 'number', minimum: -200, maximum: 500 },
  max_group_size: { type: 'integer', minimum: 2, maximum: 20 }, multilingual: { type: 'boolean' }, support: { type: 'string', enum: ['digital', 'hotline', 'in_person'] },
  competitor_discount: { type: 'number', minimum: 0, maximum: 0.6 }, congestion: { type: 'number', minimum: 0, maximum: 1 }, trip_days_mult: { type: 'number', minimum: 0.3, maximum: 3 },
};
const PRODUCT_PROPS = {
  kind: { type: 'string', enum: ['individual', 'group'] }, price_sar: { type: 'number', minimum: -100000, maximum: 100000 }, data_gb: { type: 'number', minimum: -1000, maximum: 100000 },
  shared_pool_gb: { type: 'number', minimum: -1000, maximum: 100000 }, min_group_size: { type: 'integer', minimum: 0, maximum: 100 }, max_group_size: { type: 'integer', minimum: 0, maximum: 100 },
  validity_days: { type: 'integer', minimum: 0, maximum: 365 }, physical_sim: { type: 'boolean' }, esim: { type: 'boolean' }, multilingual: { type: 'boolean' }, accessibility: { type: 'boolean' },
  support: { type: 'string', enum: ['none', 'digital', 'hotline', 'in_person'] }, spending_cap: { type: 'boolean' }, allocation: { type: 'string', enum: ['free', 'equal'] },
};

/** Per-client mutable workspace. Nothing here can change historical records or governance rules. */
export class ToolSession {
  constructor() { this.societies = new Map(); this.products = new Map(); this.optimizations = new Map(); this.experiments = new Map(); this.n = 0; this.params = DEFAULT_PARAMS; }
  next(prefix) { this.n++; return `${prefix}_${this.n}`; }
  society(sid) { const s = this.societies.get(sid); if (!s) throw toolError('NOT_FOUND', `Unknown society_id "${sid}". Call generate_society first.`); return s; }
  product(pid) { const p = this.products.get(pid); if (!p) throw toolError('NOT_FOUND', `Unknown product_id "${pid}". Call generate_product or modify_product first.`); return p; }
}
const toolError = (code, message) => Object.assign(new Error(message), { code });

function ensureRadar(S, soc, scenario = 'normal') {
  soc.radar ||= {};
  if (!soc.radar[scenario]) soc.radar[scenario] = discoverNeeds(soc.popl, soc.catalog, scenario, S.params);
  return soc.radar[scenario];
}
const productOut = (p) => ({ product_id: p.id, name: p.name, kind: p.kind, summary: describeOffer(p), price_sar: p.priceSAR, ...(p.kind === 'group' ? { shared_pool_gb: p.sharedPoolGB, group_size: `${p.minGroupSize}-${p.maxGroupSize}` } : { data_gb: p.dataGB }), validity_days: p.validityDays });
function cacheKey(...a) { return JSON.stringify(a); }
function simulate(S, soc, prod, scenario = 'normal') {
  soc.sims ||= new Map(); const k = cacheKey(prod.id, scenario, prod.priceSAR, prod.sharedPoolGB, prod.dataGB);
  if (!soc.sims.has(k)) {
    const draws = decisionDraws(soc.popl.meta.seed, soc.popl.twins.length, 0);
    const base = runMarket(soc.popl, soc.catalog, scenario, S.params, { draws });
    const withC = runMarket(soc.popl, [...soc.catalog, prod], scenario, S.params, { candidateId: prod.id, draws, detail: true });
    soc.sims.set(k, { base, withC });
  }
  return soc.sims.get(k);
}
function arenaFor(S, soc, prod) { soc.arena ||= new Map(); if (!soc.arena.has(prod.id)) soc.arena.set(prod.id, runArena(soc.popl, soc.catalog, prod, S.params, { baseScenario: 'normal' })); return soc.arena.get(prod.id); }
function truthFor(S, soc, prod) {
  soc.truth ||= new Map();
  if (!soc.truth.has(prod.id)) {
    const { withC } = simulate(S, soc, prod);
    soc.truth.set(prod.id, assessEvidence({ cfg: soc.cfg, popl: soc.popl, catalog: soc.catalog, candidate: prod, primaryRun: withC, arena: arenaFor(S, soc, prod), radar: ensureRadar(S, soc), params: S.params,
      approvedEvidence: S.approvedEvidence || [], options: { variability: { replicates: 3, maxSize: 600 }, sensitivity: { maxTwins: 600 } } }));
  }
  return soc.truth.get(prod.id);
}
function toEngineChanges(c) {
  const m = { price_pct: 'pricePct', shared_pool_gb: 'sharedPoolGB', data_gb: 'dataGB', max_group_size: 'maxGroupSize', multilingual: 'multilingual', support: 'support', competitor_discount: 'competitorDiscount', congestion: 'congestion', trip_days_mult: 'tripDaysMult' };
  return Object.fromEntries(Object.entries(c).map(([k, v]) => [m[k], v]));
}
function productFromConfig(c, idv = 'P-CHECK') {
  return normalizeOffer({ id: idv, name: 'Proposed configuration', kind: c.kind || 'group', priceSAR: c.price_sar, dataGB: c.data_gb ?? 0, sharedPoolGB: c.shared_pool_gb ?? 0, minGroupSize: c.min_group_size ?? 2, maxGroupSize: c.max_group_size ?? 6,
    validityDays: c.validity_days ?? 30, activation: { physicalSim: c.physical_sim ?? true, esim: c.esim ?? true }, languages: ['ar', 'en'], multilingualOnboarding: !!c.multilingual,
    accessibility: !!c.accessibility, support: c.support || 'digital', spendingCap: !!c.spending_cap, allocationRule: c.allocation || 'free' });
}
const evidenceStatus = { evidence_status: HOLD_LABEL, evidence_basis: 'synthetic simulation only' };

export const TOOLS = [
  // ---------------- WORLD
  { name: 'generate_society', agent: 'WORLD', description: 'Create a seeded synthetic customer society.', parameters: { type: 'object', additionalProperties: false, required: ['preset'],
      properties: { preset: { type: 'string', enum: PRESET_IDS }, size: { type: 'integer', minimum: 100, maximum: 10000 }, seed: { type: 'integer', minimum: 0, maximum: 1e9 }, budget_mult: { type: 'number', minimum: 0.5, maximum: 2 },
        group_size_mean: { type: 'number', minimum: 1, maximum: 20 }, trip_days_mean: { type: 'number', minimum: 1, maximum: 90 } } },
    run(S, a) {
      const cfg = { preset: a.preset, size: a.size ?? 1000, seed: a.seed ?? 2026, overrides: { ...(a.budget_mult ? { budgetMult: a.budget_mult } : {}), ...(a.group_size_mean ? { groupSizeMean: a.group_size_mean } : {}), ...(a.trip_days_mean && PRESETS[a.preset].trip ? { tripDaysMean: a.trip_days_mean } : {}) } };
      const popl = generatePopulation(cfg); const sm = summarizePopulation(popl); const sid = S.next('soc');
      S.societies.set(sid, { id: sid, cfg, popl, catalog: getCatalog(popl.meta.catalog).map(normalizeOffer), summary: sm });
      return { society_id: sid, preset: a.preset, size: sm.n, seed: cfg.seed, groups: sm.groups, median_budget_sar: sm.budget.p50, median_daily_gb: sm.dailyData.p50, esim_capable_pct: pctv(sm.esimShare), low_literacy_pct: pctv(sm.lowLiteracyShare), official_digital_profile_pct: sm.officialDigitalProfile ? Object.fromEntries(Object.entries(sm.officialDigitalProfile).map(([k,v])=>[k,pctv(v)])) : null, evidence_source_dataset_id: sm.officialDigitalProfile ? PRESETS[a.preset].officialDigitalProfile.sourceDatasetId : null, synthetic: true };
    } },
  { name: 'summarize_population', agent: 'WORLD', description: 'Describe markets, languages, ages and groups of a society.', parameters: { type: 'object', additionalProperties: false, required: ['society_id'], properties: { society_id: id } },
      run(S, a) { const society = S.society(a.society_id), sm = society.summary; const top = (o) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => ({ key: k, pct: pctv(v / sm.n) }));
        return { society_id: a.society_id, top_markets: top(sm.markets), top_languages: top(sm.languages).map((x) => ({ ...x, language: LANGUAGE_NAMES[x.key] || x.key })), age_bands: top(sm.ageBands), median_trip_days: sm.tripDays.p50, solo_pct: pctv(sm.groupSize.soloShare), accessibility_need_pct: pctv(sm.accessibilityShare), official_digital_profile_pct: sm.officialDigitalProfile ? Object.fromEntries(Object.entries(sm.officialDigitalProfile).map(([k,v]) => [k,pctv(v)])) : null, evidence_source_dataset_id: sm.officialDigitalProfile ? PRESETS[society.cfg.preset].officialDigitalProfile.sourceDatasetId : null, synthetic: true }; } },
  { name: 'inspect_customer', agent: 'WORLD', description: 'Explain one synthetic twin and its computed decision.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'twin_id'], properties: { society_id: id, twin_id: { type: 'string', pattern: '^T-\\d{5}$' }, product_id: id } },
    run(S, a) { const soc = S.society(a.society_id); const prod = a.product_id ? S.product(a.product_id) : null;
      const ex = explainTwin(soc.popl, prod ? [...soc.catalog, prod] : soc.catalog, 'normal', S.params, a.twin_id, prod?.id ?? null); const t = ex.twin;
      return { twin_id: t.id, synthetic: true, market: t.market, language: LANGUAGE_NAMES[t.lang] || t.lang, age_band: t.ageBand, budget_sar: t.budget, daily_gb: t.dailyDataGB, group_size: t.groupSize, esim_capable: t.esimCapable, digital_literacy: t.digitalLiteracy,
        chosen: ex.chosenName, dominant_reason: ex.reasons?.dominant || null, reasons: ex.reasons?.all || [], narrative: ex.narrative }; } },
  { name: 'inspect_group', agent: 'WORLD', description: 'Describe one synthetic customer group.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'group_id'], properties: { society_id: id, group_id: { type: 'string', pattern: '^G-\\d{4}$' } } },
    run(S, a) { const soc = S.society(a.society_id); const g = soc.popl.groups.find((x) => x.id === a.group_id); if (!g) throw toolError('NOT_FOUND', `Unknown group ${a.group_id}`);
      const m = g.members.map((i) => soc.popl.twins[i]); return { group_id: g.id, size: g.size, market: g.market, trip_days: g.tripDays, daily_demand_gb: g.dailyDemandGB, shared_budget_sar: g.sharedBudget, languages: [...new Set(m.map((t) => LANGUAGE_NAMES[t.lang] || t.lang))], esim_capable: m.filter((t) => t.esimCapable).length, synthetic: true }; } },
  // ---------------- RADAR
  { name: 'discover_needs', agent: 'RADAR', description: 'Find potential unmet needs vs the baseline catalog.', parameters: { type: 'object', additionalProperties: false, required: ['society_id'], properties: { society_id: id, scenario: { type: 'string', enum: SCENARIO_IDS } } },
    run(S, a) { const R = ensureRadar(S, S.society(a.society_id), a.scenario || 'normal');
      return { society_id: a.society_id, scenario: a.scenario || 'normal', needs_found: R.needs.length, top_needs: R.needs.slice(0, 5).map((n) => ({ code: n.code, label: n.label, frequency_pct: pctv(n.frequency), severity: r(n.severity, 2), affected: n.affectedSegment })), evidence_basis: 'synthetic simulation only' }; } },
  { name: 'rank_opportunities', agent: 'RADAR', description: 'Rank needs by opportunity score (frequency x severity).', parameters: { type: 'object', additionalProperties: false, required: ['society_id'], properties: { society_id: id, top_k: { type: 'integer', minimum: 1, maximum: 10 } } },
    run(S, a) { const R = ensureRadar(S, S.society(a.society_id)); return { society_id: a.society_id, ranking: R.needs.slice(0, a.top_k ?? 5).map((n) => ({ rank: n.rank, code: n.code, opportunity: r(n.opportunity, 3), frequency_pct: pctv(n.frequency) })) }; } },
  { name: 'inspect_need', agent: 'RADAR', description: 'Evidence behind one discovered need.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'need_code'], properties: { society_id: id, need_code: { type: 'string', enum: Object.keys(NEED_DEFS) } } },
    run(S, a) { const n = ensureRadar(S, S.society(a.society_id)).needs.find((x) => x.code === a.need_code); if (!n) return { need_code: a.need_code, found: false, note: 'This need was not observed in the synthetic society.' };
      return { need_code: n.code, found: true, label: n.label, frequency_pct: pctv(n.frequency), ci_pct: [pctv(n.ci.lo), pctv(n.ci.hi)], severity: r(n.severity, 2), top_market: n.breakdown.market[0]?.key, contributing: n.contributingVariables.slice(0, 2).map((c) => `${c.variable} ${c.direction}`), example_twins: n.exampleTwinIds.slice(0, 3), research_method: n.researchMethod }; } },
  { name: 'generate_hypothesis', agent: 'RADAR', description: 'Turn a discovered need into a research hypothesis.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'need_code'], properties: { society_id: id, need_code: { type: 'string', enum: Object.keys(NEED_DEFS) } } },
    run(S, a) { const soc = S.society(a.society_id); const R = ensureRadar(S, soc); const h = generateHypotheses(R, soc.popl, 12).find((x) => x.code === a.need_code);
      if (!h) return { need_code: a.need_code, generated: false, note: 'Need not observed with sufficient opportunity; no hypothesis generated.' };
      return { need_code: a.need_code, generated: true, hypothesis: h.description, intervention: h.proposedIntervention, research_method: h.suggestedResearchMethod, alternative_explanation: h.alternativeExplanations[0], status: h.evidenceStatus }; } },
  // ---------------- GENESIS
  { name: 'generate_product', agent: 'GENESIS', description: 'Design feasible candidate products from discovered needs.', parameters: { type: 'object', additionalProperties: false, required: ['society_id'], properties: { society_id: id } },
    run(S, a) { const soc = S.society(a.society_id); const R = ensureRadar(S, soc); const G = generateProducts({ popl: soc.popl, radar: R, catalog: soc.catalog, params: S.params });
      const out = G.candidates.map((c) => { const pid = S.next('prd'); const p = normalizeOffer({ ...c, id: pid }); S.products.set(pid, { ...p, needsAddressed: c.needsAddressed }); return { ...productOut(p), needs_addressed: c.needsAddressed }; });
      return { society_id: a.society_id, candidates: out, rejected: G.rejected.length, constraint_engine: '13 rules checked' }; } },
  { name: 'validate_product', agent: 'GENESIS', description: 'Check a product configuration against the 13 constraints.', parameters: { type: 'object', additionalProperties: false, required: ['product'], properties: { product: { type: 'object', additionalProperties: false, required: ['price_sar'], properties: PRODUCT_PROPS } } },
    run(S, a) { const p = productFromConfig(a.product); const v = validateOffer(p, S.params); return { valid: v.valid, violations: v.violations.map((x) => x.code), messages: v.violations.map((x) => x.message), design_margin_pct: pctv(designPointEconomics(p, S.params).marginPct) }; } },
  { name: 'inspect_product', agent: 'GENESIS', description: 'Show configuration, components and design economics.', parameters: { type: 'object', additionalProperties: false, required: ['product_id'], properties: { product_id: id } },
    run(S, a) { const p = S.product(a.product_id); const e = designPointEconomics(p, S.params); return { ...productOut(p), components: componentsOf(p), multilingual: p.multilingualOnboarding, accessibility: p.accessibility, support: p.support, spending_cap: p.spendingCap, design_cost_sar: e.cost, design_margin_pct: pctv(e.marginPct), illustrative: true }; } },
  { name: 'modify_product', agent: 'GENESIS', description: 'Create a modified copy of a product (validated).', parameters: { type: 'object', additionalProperties: false, required: ['product_id', 'changes'], properties: { product_id: id, changes: { type: 'object', additionalProperties: false,
      properties: { price_sar: { type: 'number', minimum: 1, maximum: 5000 }, price_pct: CHANGE_PROPS.price_pct, shared_pool_gb: { type: 'number', minimum: 0, maximum: 5000 }, data_gb: { type: 'number', minimum: 0, maximum: 2000 }, max_group_size: CHANGE_PROPS.max_group_size,
        validity_days: { type: 'integer', minimum: 1, maximum: 90 }, multilingual: { type: 'boolean' }, accessibility: { type: 'boolean' }, support: { type: 'string', enum: ['none', 'digital', 'hotline', 'in_person'] }, esim: { type: 'boolean' }, spending_cap: { type: 'boolean' } } } } },
    run(S, a) { const p = S.product(a.product_id); const c = a.changes; const pid = S.next('prd');
      const n = normalizeOffer({ ...p, id: pid, name: `${p.name} (modified)`, parentId: p.id, priceSAR: c.price_sar ?? (c.price_pct ? r(p.priceSAR * (1 + c.price_pct / 100), 2) : p.priceSAR), sharedPoolGB: c.shared_pool_gb ?? p.sharedPoolGB, dataGB: c.data_gb ?? p.dataGB,
        maxGroupSize: c.max_group_size ?? p.maxGroupSize, validityDays: c.validity_days ?? p.validityDays, multilingualOnboarding: c.multilingual ?? p.multilingualOnboarding, accessibility: c.accessibility ?? p.accessibility, support: c.support ?? p.support,
        activation: { ...p.activation, ...(c.esim !== undefined ? { esim: c.esim } : {}) }, spendingCap: c.spending_cap ?? p.spendingCap });
      const v = validateOffer(n, S.params); if (v.valid) S.products.set(pid, n);
      return { product_id: v.valid ? pid : null, parent_id: p.id, valid: v.valid, violations: v.violations.map((x) => x.code), ...(v.valid ? { summary: describeOffer(n), price_sar: n.priceSAR } : { note: 'Modified configuration rejected by the constraint engine; no product was created.' }) }; } },
  // ---------------- MULTIVERSE
  { name: 'run_simulation', agent: 'MULTIVERSE', description: 'Simulate the market with baseline catalog plus a product.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'product_id'], properties: { society_id: id, product_id: id, scenario: { type: 'string', enum: SCENARIO_IDS } } },
    run(S, a) { const soc = S.society(a.society_id), p = S.product(a.product_id); const { base, withC } = simulate(S, soc, p, a.scenario || 'normal'); const c = withC.candidate;
      return { product_id: p.id, scenario: a.scenario || 'normal', adoption_pct: pctv(c.expectedShare), baseline_purchase_pct: pctv(base.market.anyPurchase), with_product_purchase_pct: pctv(withC.market.anyPurchase), affordable_pct: pctv(c.affordableShare), plan_fit: r(c.planFit, 3),
        contribution_per_1k_sar: Math.round(c.contributionPer1k), top_rejection_reasons: c.reasons.slice(0, 3).map((x) => ({ code: x.code, dominant_pct: pctv(x.dominantShare) })), ...evidenceStatus }; } },
  { name: 'compare_offers', agent: 'MULTIVERSE', description: 'Compare 2-4 products on the same cohort and draws.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'product_ids'], properties: { society_id: id, product_ids: { type: 'array', minItems: 2, maxItems: 4, items: id }, scenario: { type: 'string', enum: SCENARIO_IDS } } },
    run(S, a) { const soc = S.society(a.society_id); return { scenario: a.scenario || 'normal', results: a.product_ids.map((pid) => { const p = S.product(pid); const c = simulate(S, soc, p, a.scenario || 'normal').withC.candidate; return { product_id: pid, name: p.name, adoption_pct: pctv(c.expectedShare), affordable_pct: pctv(c.affordableShare), contribution_per_1k_sar: Math.round(c.contributionPer1k) }; }), common_random_numbers: true }; } },
  { name: 'run_counterfactual', agent: 'MULTIVERSE', description: 'Change variables with the same cohort and random draws.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'product_id', 'changes'], properties: { society_id: id, product_id: id, scenario: { type: 'string', enum: SCENARIO_IDS }, changes: { type: 'object', additionalProperties: false, properties: CHANGE_PROPS } } },
    run(S, a) { const soc = S.society(a.society_id), p = S.product(a.product_id); const cf = runCounterfactual(soc.popl, soc.catalog, p, a.scenario || 'normal', toEngineChanges(a.changes), S.params, { replicates: 2 });
      return { product_id: p.id, applied: cf.applied, adoption_before_pct: pctv(cf.before.adoption), adoption_after_pct: pctv(cf.after.adoption), adoption_change_pp: r(cf.delta.adoption * 100, 1), affordable_before_pct: pctv(cf.before.affordableShare), affordable_after_pct: pctv(cf.after.affordableShare),
        contribution_before_per_1k_sar: Math.round(cf.before.contributionPer1k), contribution_after_per_1k_sar: Math.round(cf.after.contributionPer1k), switched_to_product: cf.flips.toCandidate, switched_away: cf.flips.awayFromCandidate,
        main_mechanism: cf.mechanisms[0]?.label || 'none', constraints_valid: cf.constraintCheck.valid, caveat: 'Synthetic counterfactual under model assumptions, not a validated causal effect.' }; } },
  { name: 'compare_scenarios', agent: 'MULTIVERSE', description: 'Run a product across several market scenarios.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'product_id', 'scenarios'], properties: { society_id: id, product_id: id, scenarios: { type: 'array', minItems: 1, maxItems: 6, items: { type: 'string', enum: SCENARIO_IDS } } } },
    run(S, a) { const soc = S.society(a.society_id), p = S.product(a.product_id); const mv = compareScenarios(soc.popl, soc.catalog, p, a.scenarios, S.params, { replicates: 1 });
      return { product_id: p.id, rows: mv.rows.map((x) => ({ scenario: x.scenario, adoption_pct: pctv(x.candidate.adoption), baseline_purchase_pct: pctv(x.baseline.anyPurchase), with_product_purchase_pct: pctv(x.withCandidate.anyPurchase), contribution_per_1k_sar: Math.round(x.candidate.contributionPer1k) })), worst_scenario: mv.robustness.worstScenario, robustness_ratio: mv.robustness.ratio }; } },
  // ---------------- ARENA
  { name: 'run_stress_test', agent: 'ARENA', description: 'Run all 10 adversarial challengers on a product.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'product_id'], properties: { society_id: id, product_id: id } },
    run(S, a) { const A = arenaFor(S, S.society(a.society_id), S.product(a.product_id));
      return { product_id: a.product_id, challengers_passed: A.passed, challengers_failed: A.failed, robustness_mean: A.robustnessIndex.mean, robustness_min: A.robustnessIndex.min, failures: A.failures.filter((f) => f.failed).slice(0, 3).map((f) => ({ mode: f.failureMode, severity: f.severity, challenger: f.challenger, value: r(f.value, 3), threshold: f.threshold, mitigation: f.mitigation })) }; } },
  { name: 'challenge_product', agent: 'ARENA', description: 'Run one named adversarial challenger.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'product_id', 'challenger'], properties: { society_id: id, product_id: id, challenger: { type: 'string', enum: CHALLENGERS } } },
    run(S, a) { const soc = S.society(a.society_id); const ch = buildChallengers(soc.popl).filter((c) => c.id === a.challenger); const A = runArena(soc.popl, soc.catalog, S.product(a.product_id), S.params, { challengers: ch }); const c = A.challengers[0];
      return { challenger: c.id, role: c.role, passed: c.passed, ...(c.metrics ? { baseline_adoption_pct: pctv(c.metrics.baselineAdoption), stressed_adoption_pct: pctv(c.metrics.stressedAdoption), exhaustion_pct: pctv(c.metrics.exhaustionRate) } : {}), failures: c.failures.map((f) => ({ mode: f.failureMode, severity: f.severity })) }; } },
  { name: 'inspect_failure', agent: 'ARENA', description: 'Explain one failure mode found by ARENA.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'product_id', 'failure_mode'], properties: { society_id: id, product_id: id, failure_mode: { type: 'string', maxLength: 40 } } },
    run(S, a) { const f = arenaFor(S, S.society(a.society_id), S.product(a.product_id)).failures.find((x) => x.failureMode === a.failure_mode); if (!f) return { failure_mode: a.failure_mode, found: false };
      return { failure_mode: f.failureMode, found: true, severity: f.severity, calculation: f.supportingCalculation, trigger: f.triggeringConditions, mitigation: f.mitigation, remaining_risk: f.remainingRisk }; } },
  { name: 'evaluate_robustness', agent: 'ARENA', description: 'Summarise robustness across scenarios and challengers.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'product_id'], properties: { society_id: id, product_id: id } },
    run(S, a) { const soc = S.society(a.society_id), p = S.product(a.product_id); const A = arenaFor(S, soc, p); const mv = compareScenarios(soc.popl, soc.catalog, p, ['normal', 'hajj', 'peak_congestion', 'competitor_discount'], S.params, { replicates: 1 });
      return { product_id: p.id, scenario_robustness_ratio: mv.robustness.ratio, worst_scenario: mv.robustness.worstScenario, worst_adoption_pct: pctv(mv.robustness.min), arena_robustness_mean: A.robustnessIndex.mean, challengers_failed: A.failed }; } },
  // ---------------- EVOLUTION
  { name: 'optimize_product', agent: 'EVOLUTION', description: 'Bounded NSGA-II search for better feasible variants.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'product_id'], properties: { society_id: id, product_id: id, max_generations: { type: 'integer', minimum: 1, maximum: 12 } } },
    run(S, a) { const soc = S.society(a.society_id), p = S.product(a.product_id); const A = arenaFor(S, soc, p);
      const E = evolve({ popl: soc.popl, catalog: soc.catalog, base: p, params: S.params, hints: A.mitigationHints, budget: { maxGenerations: a.max_generations ?? 6, populationSize: 14, maxEvaluations: 160, sampleTwins: 400, timeLimitMs: 60000 } });
      const pick = preferencePick(E.pareto, {}); const oid = S.next('opt'); S.optimizations.set(oid, { E, pick, base: p, society: soc.id });
      const best = E.pareto.find((x) => x.id === pick?.pickId);
      E.pareto.forEach((x) => { S.products.set(`${oid}_${x.id}`, normalizeOffer({ ...x.offer, id: `${oid}_${x.id}`, name: `${p.name} · ${x.id}` })); });
      return { optimization_id: oid, generations: E.generations, evaluations: E.evaluations, pareto_size: E.pareto.length, stop_reason: E.stopReason, evaluated_on: 'subsample of ~400 twins (whole groups)', base_adoption_pct: pctv(E.base.values.adoption), base_contribution_per_1k_sar: Math.round(E.base.values.contribution),
        recommended: best ? { product_id: `${oid}_${best.id}`, adoption_pct: pctv(best.values.adoption), contribution_per_1k_sar: Math.round(best.values.contribution), affordable_pct: pctv(best.values.affordability), changes: best.changes.map((c) => `${c.field}: ${c.from} -> ${c.to}`) } : null,
        hypervolume_vs_random: [E.baselineComparison.hypervolume2D.nsga2, E.baselineComparison.hypervolume2D.randomSearch] }; } },
  { name: 'get_pareto_frontier', agent: 'EVOLUTION', description: 'List non-dominated alternatives of an optimisation.', parameters: { type: 'object', additionalProperties: false, required: ['optimization_id'], properties: { optimization_id: id, top_k: { type: 'integer', minimum: 1, maximum: 10 } } },
    run(S, a) { const o = S.optimizations.get(a.optimization_id); if (!o) throw toolError('NOT_FOUND', `Unknown optimization_id ${a.optimization_id}`);
      return { optimization_id: a.optimization_id, alternatives: o.E.pareto.slice().sort((x, y) => y.values.adoption - x.values.adoption).slice(0, a.top_k ?? 5).map((x) => ({ product_id: `${a.optimization_id}_${x.id}`, adoption_pct: pctv(x.values.adoption), contribution_per_1k_sar: Math.round(x.values.contribution), affordable_pct: pctv(x.values.affordability), robustness_pct: pctv(x.values.robustness) })) }; } },
  { name: 'compare_candidates', agent: 'EVOLUTION', description: 'Compare Pareto candidates objective by objective.', parameters: { type: 'object', additionalProperties: false, required: ['optimization_id', 'candidate_ids'], properties: { optimization_id: id, candidate_ids: { type: 'array', minItems: 2, maxItems: 4, items: id } } },
    run(S, a) { const o = S.optimizations.get(a.optimization_id); if (!o) throw toolError('NOT_FOUND', `Unknown optimization_id ${a.optimization_id}`);
      return { candidates: a.candidate_ids.map((cid) => { const x = o.E.pareto.find((p) => `${a.optimization_id}_${p.id}` === cid || p.id === cid); if (!x) return { product_id: cid, found: false };
        return { product_id: cid, found: true, adoption_pct: pctv(x.values.adoption), contribution_per_1k_sar: Math.round(x.values.contribution), affordable_pct: pctv(x.values.affordability), low_literacy_adoption_pct: pctv(x.values.underserved), gains: x.gains.map((g) => g.objective), sacrifices: x.sacrifices.map((g) => g.objective) }; }) }; } },
  { name: 'inspect_evolution_history', agent: 'EVOLUTION', description: 'Show generations, rejections and stop reason.', parameters: { type: 'object', additionalProperties: false, required: ['optimization_id'], properties: { optimization_id: id } },
    run(S, a) { const o = S.optimizations.get(a.optimization_id); if (!o) throw toolError('NOT_FOUND', `Unknown optimization_id ${a.optimization_id}`); const H = o.E.history;
      return { generations: o.E.generations, stop_reason: o.E.stopReason, first_best_adoption_pct: pctv(H[0].best.adoption), last_best_adoption_pct: pctv(H[H.length - 1].best.adoption), rejected_configurations: o.E.rejected.length, common_violations: [...new Set(o.E.rejected.flatMap((x) => x.violations))].slice(0, 4) }; } },
  // ---------------- TRUTH
  { name: 'evaluate_evidence', agent: 'TRUTH', description: 'Independent evidence assessment and decision status.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'product_id'], properties: { society_id: id, product_id: id } },
    run(S, a) { const T = truthFor(S, S.society(a.society_id), S.product(a.product_id));
      return { product_id: a.product_id, decision_status: T.decision.label, hold: T.decision.hold, commercial_authorization: 'not issued', real_world_evidence_items: T.inventory.filter((i) => ['REAL_WORLD_OBSERVATION', 'VALIDATED_EXPERIMENT'].includes(i.evidenceClass)).length,
        secondary: T.decision.secondary.map((x) => x.status), adoption_variability_sd_pp: r(T.variability.adoption.sd * 100, 1), top_research: T.research[0]?.question }; } },
  { name: 'inspect_assumptions', agent: 'TRUTH', description: 'List population and behavioural model assumptions.', parameters: { type: 'object', additionalProperties: false, required: ['society_id'], properties: { society_id: id } },
    run(S, a) { const soc = S.society(a.society_id); const p = S.params; return { model: `${p.modelId} ${p.modelVersion}`, calibrated: false, beta_price: p.beta.price, beta_lang: p.beta.lang, beta_group: p.beta.group, cost_per_gb_sar: p.cost.perGB, population_assumptions: soc.popl.meta.assumptions.slice(0, 3), all_values: 'illustrative assumptions' }; } },
  { name: 'assess_uncertainty', agent: 'TRUTH', description: 'Cohort variability and parameter sensitivity.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'product_id'], properties: { society_id: id, product_id: id } },
    run(S, a) { const T = truthFor(S, S.society(a.society_id), S.product(a.product_id)); const v = T.variability.adoption;
      return { adoption_mean_pct: pctv(v.mean), adoption_sd_pp: r(v.sd * 100, 1), adoption_range_pct: [pctv(v.min), pctv(v.max)], cohorts: T.variability.replicates, most_sensitive: T.sensitivity.rows.slice(0, 2).map((x) => ({ parameter: x.path, adoption_swing_pp: r(x.adoptionSwing * 100, 1) })), label: 'simulation variability, not a real-world prediction interval' }; } },
  { name: 'recommend_validation', agent: 'TRUTH', description: 'Rank the real-customer research needed.', parameters: { type: 'object', additionalProperties: false, required: ['society_id', 'product_id'], properties: { society_id: id, product_id: id, top_k: { type: 'integer', minimum: 1, maximum: 6 } } },
    run(S, a) { const T = truthFor(S, S.society(a.society_id), S.product(a.product_id)); return { decision_status: T.decision.label, research: T.research.slice(0, a.top_k ?? 3).map((x) => ({ rank: x.rank, question: x.question, method: x.method })) }; } },
  // ---------------- BOARDROOM
  { name: 'run_experiment', agent: 'BOARDROOM', description: 'Run the full 8-agent pipeline and store the experiment.', parameters: { type: 'object', additionalProperties: false, required: ['preset'], properties: { preset: { type: 'string', enum: PRESET_IDS }, size: { type: 'integer', minimum: 100, maximum: 10000 }, seed: { type: 'integer', minimum: 0, maximum: 1e9 }, scenario: { type: 'string', enum: SCENARIO_IDS } } },
    run(S, a) { const st = runExperiment({ preset: a.preset, size: a.size ?? 1000, seed: a.seed ?? 2026, primaryScenario: a.scenario || 'normal', evolution: { maxGenerations: 6, maxEvaluations: 140, populationSize: 14, sampleTwins: 400 }, truth: { variability: { replicates: 3, maxSize: 600 }, sensitivity: { maxTwins: 600 } } });
      if (st.status !== 'completed') throw toolError('EXPERIMENT_FAILED', st.error?.message || st.status); const eid = st.experimentId; S.experiments.set(eid, st.record); const r0 = st.multiverse.rows[0];
      return { experiment_id: eid, candidate: st.candidate.name, top_need: st.radar.needs[0].label, adoption_pct: pctv(r0.candidate.adoption), baseline_purchase_pct: pctv(r0.baseline.anyPurchase), with_product_purchase_pct: pctv(r0.withCandidate.anyPurchase), challengers_failed: st.arena.failed, pareto_size: st.evolution.pareto.length, decision_status: st.truth.decision.label, core_results_hash: st.coreResultsHash }; } },
  { name: 'retrieve_experiment', agent: 'BOARDROOM', description: 'Fetch a stored experiment summary.', parameters: { type: 'object', additionalProperties: false, required: ['experiment_id'], properties: { experiment_id: { type: 'string', maxLength: 40 } } },
    run(S, a) { const rec = S.experiments.get(a.experiment_id); if (!rec) throw toolError('NOT_FOUND', `Unknown experiment_id ${a.experiment_id}`); const c = rec.offers.find((o) => o.role === 'candidate');
      return { experiment_id: rec.experimentId, preset: rec.preset, size: rec.size, seed: rec.seed, candidate: c.name, adoption_pct: pctv(c.adoption), decision_status: rec.finalDecisionStatus, core_results_hash: rec.coreResultsHash }; } },
  { name: 'summarize_experiment', agent: 'BOARDROOM', description: 'Executive summary of a stored experiment.', parameters: { type: 'object', additionalProperties: false, required: ['experiment_id'], properties: { experiment_id: { type: 'string', maxLength: 40 } } },
    run(S, a) { const rec = S.experiments.get(a.experiment_id); if (!rec) throw toolError('NOT_FOUND', `Unknown experiment_id ${a.experiment_id}`);
      return { experiment_id: rec.experimentId, top_needs: rec.needs.slice(0, 3).map((n) => `${n.label} ${pctv(n.frequency)}%`), scenarios: rec.scenarios.slice(0, 4).map((s) => ({ scenario: s.id, adoption_pct: pctv(s.adoption) })), top_reasons: rec.reasons.slice(0, 2).map((x) => x.code), research: rec.research.slice(0, 2).map((q) => q.question), decision_status: rec.finalDecisionStatus }; } },
  { name: 'compare_runs', agent: 'BOARDROOM', description: 'Compare two stored experiments.', parameters: { type: 'object', additionalProperties: false, required: ['experiment_ids'], properties: { experiment_ids: { type: 'array', minItems: 2, maxItems: 2, items: { type: 'string', maxLength: 40 } } } },
    run(S, a) { return { runs: a.experiment_ids.map((e) => { const rec = S.experiments.get(e); if (!rec) return { experiment_id: e, found: false }; const c = rec.offers.find((o) => o.role === 'candidate'); return { experiment_id: e, found: true, preset: rec.preset, seed: rec.seed, adoption_pct: pctv(c.adoption), contribution_per_1k_sar: Math.round(c.contributionPer1k), hash: rec.coreResultsHash }; }) }; } },
  { name: 'replay_experiment', agent: 'BOARDROOM', description: 'Replay a stored experiment and verify its hash.', parameters: { type: 'object', additionalProperties: false, required: ['experiment_id'], properties: { experiment_id: { type: 'string', maxLength: 40 } } },
    run(S, a) { const rec = S.experiments.get(a.experiment_id); if (!rec) throw toolError('NOT_FOUND', `Unknown experiment_id ${a.experiment_id}`); const rp = replayRecord(rec); return { experiment_id: a.experiment_id, identical: rp.identical, original_hash: rp.originalHash, replay_hash: rp.replayHash }; } },
  { name: 'export_experiment', agent: 'BOARDROOM', description: 'Export a stored experiment (json, csv or markdown).', parameters: { type: 'object', additionalProperties: false, required: ['experiment_id'], properties: { experiment_id: { type: 'string', maxLength: 40 }, format: { type: 'string', enum: ['json', 'csv', 'markdown'] } } },
    run(S, a) { const rec = S.experiments.get(a.experiment_id); if (!rec) throw toolError('NOT_FOUND', `Unknown experiment_id ${a.experiment_id}`); const f = a.format || 'json';
      const content = f === 'csv' ? recordCsv(rec) : f === 'markdown' ? recordMarkdown(rec) : exportJson(rec); return { experiment_id: a.experiment_id, format: f, bytes: content.length, content_ref: `export:${a.experiment_id}:${f}`, _content: content, labeled_synthetic: true }; } },
  // ---------------- KNOWLEDGE (executed by the Python RAG service; listed here so the catalog is complete)
  { name: 'search_knowledge', agent: 'KNOWLEDGE', remote: true, description: 'Search cited knowledge (telecom, Saudi context, governance, MIRAYA docs).', parameters: { type: 'object', additionalProperties: false, required: ['query'], properties: { query: { type: 'string', maxLength: 300 }, top_k: { type: 'integer', minimum: 1, maximum: 5 } } } },
];
export const TOOL_INDEX = Object.fromEntries(TOOLS.map((t) => [t.name, t]));

/** Validate and execute one tool call. Unknown tools and malformed arguments are rejected (never executed). */
export function callTool(session, name, args) {
  const t = Object.prototype.hasOwnProperty.call(TOOL_INDEX, name) ? TOOL_INDEX[name] : null;
  if (!t) return { ok: false, error: { code: 'UNKNOWN_TOOL', message: `Tool "${String(name).slice(0, 60)}" does not exist.` } };
  if (t.remote) return { ok: false, error: { code: 'REMOTE_TOOL', message: `${name} is executed by the knowledge service.` } };
  if (args === null || typeof args !== 'object' || Array.isArray(args)) return { ok: false, error: { code: 'INVALID_ARGUMENTS', message: 'arguments must be an object' } };
  const errs = validate(t.parameters, args);
  if (errs.length) return { ok: false, error: { code: 'INVALID_ARGUMENTS', message: errs.slice(0, 5).join('; ') } };
  try { const result = t.run(session, args); return { ok: true, agent: t.agent, result }; }
  catch (e) { return { ok: false, error: { code: e.code || 'TOOL_ERROR', message: e.message } }; }
}

/** Compact tool catalog for the LLM system prompt (official schemas are served via list_tools). */
export function catalogText() {
  const sig = (t) => { const p = t.parameters.properties; const req = new Set(t.parameters.required || []);
    return `${t.name}(${Object.keys(p).map((k) => `${k}${req.has(k) ? '' : '?'}`).join(', ')})`; };
  const groups = {}; for (const t of TOOLS) (groups[t.agent] ||= []).push(sig(t));
  return Object.entries(groups).map(([a, list]) => `${a}: ${list.join('; ')}`).join('\n');
}
export function toolSchemas() { return TOOLS.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters }, agent: t.agent })); }
export const ENUMS = { presets: PRESET_IDS, scenarios: SCENARIO_IDS, challengers: CHALLENGERS, needs: Object.keys(NEED_DEFS), reasons: Object.keys(REASON_TEXT) };
