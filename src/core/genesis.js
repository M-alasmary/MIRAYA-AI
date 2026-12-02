// MIRAYA Core — Product Generation Engine (GENESIS)
// Rule-based need→component reasoning + constraint satisfaction + grid search over price, evaluated by simulation.
import { normalizeOffer, validateOffer, designPointEconomics, componentsOf, COMPONENTS, describeOffer } from './products.js';
import { runMarket, groupSubsample, decisionDraws } from './simulation.js';
import { quantile, round, clamp } from './stats.js';

export const GENESIS_VERSION = 'genesis-1.0.0';

const nearestValidity = (days, options) => options.find((v) => v >= days) ?? options[options.length - 1];
const round5 = (x) => Math.max(5, Math.round(x / 5) * 5);

function needFreq(radar) { return Object.fromEntries(radar.needs.map((n) => [n.code, n.frequency])); }

/** Rule base: which features to switch on, with the rule that fired (traceable rationale). */
export function featureRules(radar, popl) {
  const f = needFreq(radar); const rules = [];
  const on = (cond, feature, why) => { rules.push({ feature, enabled: !!cond, rule: why }); return !!cond; };
  const groupy = popl.groups.filter((g) => g.size >= 2).length / Math.max(1, popl.groups.length);
  return {
    group: on((f.GROUP_SHARING_GAP || 0) >= 0.08 || groupy >= 0.5, 'group_pack + shared_pool', `GROUP_SHARING_GAP frequency ${pct(f.GROUP_SHARING_GAP)} ≥ 8% or ≥50% of units are groups (${pct(groupy)})`),
    multilingual: on((f.LANGUAGE_BARRIER || 0) >= 0.05, 'multilingual_onboarding', `LANGUAGE_BARRIER frequency ${pct(f.LANGUAGE_BARRIER)} ≥ 5%`),
    accessibility: on((f.ACCESSIBILITY_BARRIER || 0) >= 0.03, 'accessibility_support', `ACCESSIBILITY_BARRIER frequency ${pct(f.ACCESSIBILITY_BARRIER)} ≥ 3%`),
    spendingCap: on((f.UNPREDICTABLE_SPENDING || 0) >= 0.05 || (f.PRICE_BURDEN || 0) >= 0.2, 'spending_cap', `UNPREDICTABLE_SPENDING ${pct(f.UNPREDICTABLE_SPENDING)} ≥ 5% or PRICE_BURDEN ${pct(f.PRICE_BURDEN)} ≥ 20%`),
    inPerson: on((f.ACTIVATION_COMPLEXITY || 0) >= 0.25, 'in_person support', `ACTIVATION_COMPLEXITY ${pct(f.ACTIVATION_COMPLEXITY)} ≥ 25% (else hotline)`),
    esim: on(true, 'esim_activation + physical_sim', 'Dual activation paths always kept to avoid DEVICE_INCOMPATIBILITY'),
    tripValidity: on((f.VALIDITY_MISFIT || 0) >= 0.1, 'trip_validity', `VALIDITY_MISFIT ${pct(f.VALIDITY_MISFIT)} ≥ 10%`),
    rules,
  };
}
const pct = (x) => `${((x || 0) * 100).toFixed(1)}%`;

/** Evaluate a candidate on a bounded group subsample (shared by GENESIS grid search). */
export function quickEvaluate(popl, catalog, offer, params, scenario = 'normal', maxTwins = 800) {
  const filter = groupSubsample(popl, maxTwins);
  const draws = decisionDraws(popl.meta.seed, popl.twins.length, 0);
  const r = runMarket(popl, [...catalog, offer], scenario, params, { candidateId: offer.id, draws, groupFilter: filter || undefined });
  return { adoption: r.candidate.expectedShare, contributionPer1k: r.candidate.contributionPer1k, affordableShare: r.candidate.affordableShare, planFit: r.candidate.planFit, ownContributionPer1k: r.market.ownContributionPer1k };
}

function priceSearch(popl, catalog, template, params, perPersonGrid, lines, log) {
  const tried = [];
  for (const pp of perPersonGrid) {
    const o = normalizeOffer({ ...template, priceSAR: Math.round(pp * lines) });
    const v = validateOffer(o, params);
    if (!v.valid) { tried.push({ priceSAR: o.priceSAR, feasible: false, violations: v.violations.map((x) => x.code) }); continue; }
    const q = quickEvaluate(popl, catalog, o, params);
    tried.push({ priceSAR: o.priceSAR, feasible: true, ...q });
  }
  const feas = tried.filter((t) => t.feasible && t.contributionPer1k > 0);
  if (!feas.length) { log.push(`${template.name}: no feasible price on grid.`); return { best: null, tried }; }
  const maxA = Math.max(...feas.map((t) => t.adoption));
  const eligible = feas.filter((t) => t.adoption >= 0.85 * maxA);
  const best = eligible.sort((a, b) => b.contributionPer1k - a.contributionPer1k)[0];
  log.push(`${template.name}: ${tried.length} price points, ${feas.length} feasible; selected ${best.priceSAR} SAR (max contribution among points within 85% of best adoption).`);
  return { best, tried };
}

/**
 * Generate candidate telecom products from RADAR needs.
 * memoryHint: optional { config, experimentId } recalled from institutional memory.
 */
export function generateProducts({ popl, radar, catalog, params, memoryHint = null }) {
  const naming = popl.meta.naming || { group: 'Group Connect', individual: 'Flex Pass', lite: 'Group Connect Lite' };
  const rulesOut = featureRules(radar, popl);
  const log = [];
  const twins = popl.twins;
  const isTraveler = popl.meta.context === 'traveler';
  const multiGroups = popl.groups.filter((g) => g.size >= 2).map((g) => g.size);
  const trip75 = quantile(twins.map((t) => t.tripDays), 0.75), trip50 = quantile(twins.map((t) => t.tripDays), 0.5);
  const daily60 = quantile(twins.map((t) => t.dailyDataGB), 0.6);
  const budgets = twins.map((t) => t.budget);
  const opts = params.policy.validityOptions;
  const validityG = isTraveler ? nearestValidity(trip75, opts) : 30;
  const validityI = isTraveler ? nearestValidity(trip50, opts) : 30;
  const langs = ['ar', 'en'];
  const support = rulesOut.inPerson ? 'in_person' : 'hotline';
  const perPersonGrid = [0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.9].map((q) => round(quantile(budgets, q) * 0.85, 1));
  const candidates = []; const rejected = []; const searches = [];
  const mk = (template, lines) => {
    const { best, tried } = priceSearch(popl, catalog, template, params, perPersonGrid, lines, log);
    searches.push({ productId: template.id, grid: tried });
    if (!best) { rejected.push({ id: template.id, reason: 'No feasible price point with positive modeled contribution', tried }); return; }
    candidates.push(normalizeOffer({ ...template, priceSAR: best.priceSAR }));
  };
  if (rulesOut.group && multiGroups.length) {
    const maxG = clamp(Math.round(quantile(multiGroups, 0.75)), 4, params.policy.maxGroupSize);
    const pool = round5(daily60 * validityG * maxG * 0.9);
    mk({ id: 'P-GRP-01', name: naming.group, kind: 'group', origin: 'genesis', targetSegment: popl.meta.segment, sharedPoolGB: pool, dataGB: 0, minGroupSize: 2, maxGroupSize: maxG,
      validityDays: validityG, activation: { physicalSim: true, esim: true }, languages: langs, multilingualOnboarding: rulesOut.multilingual,
      accessibility: rulesOut.accessibility, support, spendingCap: rulesOut.spendingCap, allocationRule: 'free', voiceMin: 60 }, maxG);
    mk({ id: 'P-GRP-02', name: naming.lite, kind: 'group', origin: 'genesis', targetSegment: popl.meta.segment, sharedPoolGB: round5(pool * 0.65), dataGB: 0, minGroupSize: 2, maxGroupSize: maxG,
      validityDays: validityG, activation: { physicalSim: true, esim: true }, languages: langs, multilingualOnboarding: rulesOut.multilingual,
      accessibility: false, support: 'digital', spendingCap: true, allocationRule: 'equal', voiceMin: 30 }, maxG);
  }
  mk({ id: 'P-IND-01', name: naming.individual, kind: 'individual', origin: 'genesis', targetSegment: popl.meta.segment, dataGB: round5(daily60 * validityI), validityDays: validityI,
    activation: { physicalSim: true, esim: true }, languages: langs, multilingualOnboarding: rulesOut.multilingual, accessibility: rulesOut.accessibility,
    support, spendingCap: rulesOut.spendingCap, voiceMin: 60 }, 1);
  if (memoryHint?.config) {
    const recalled = normalizeOffer({ ...memoryHint.config, id: 'P-MEM-01', name: `${memoryHint.config.name} (recalled)`, origin: 'memory', parentId: memoryHint.experimentId });
    const v = validateOffer(recalled, params);
    if (v.valid) { candidates.push(recalled); log.push(`Recalled feasible configuration from experiment ${memoryHint.experimentId}.`); }
    else rejected.push({ id: 'P-MEM-01', reason: 'Recalled configuration violates current constraints', violations: v.violations });
  }
  const catalogComponents = new Set(catalog.flatMap(componentsOf));
  const enriched = candidates.map((o) => enrichCandidate(o, radar, catalogComponents, params, popl, searches.find((s) => s.productId === o.id)));
  return { version: GENESIS_VERSION, candidates: enriched, rejected, featureRules: rulesOut.rules, searchLog: log,
    method: 'Need→component rule base (symbolic), constraint engine validation, price grid search scored by seeded simulation on a group subsample.' };
}

export function enrichCandidate(o, radar, catalogComponents, params, popl, search) {
  const comps = componentsOf(o);
  const addressed = radar.needs.filter((n) => comps.some((c) => COMPONENTS[c].addresses.includes(n.code)));
  const econ = designPointEconomics(o, params);
  const unaddressed = radar.needs.filter((n) => n.opportunity >= 0.02 && !addressed.includes(n));
  const v = validateOffer(o, params);
  return {
    ...o,
    productId: o.id,
    needsAddressed: addressed.map((n) => n.code),
    components: comps,
    valueProposition: o.kind === 'group'
      ? `One ${o.validityDays}-day shared plan for ${o.minGroupSize}–${o.maxGroupSize} people: ${o.sharedPoolGB} GB pooled, ${(o.priceSAR / o.maxGroupSize).toFixed(0)} SAR per person at full group${o.spendingCap ? ', capped spending' : ''}${o.multilingualOnboarding ? ', onboarding in 11 languages' : ''}.`
      : `${o.dataGB} GB for ${o.validityDays} days at ${o.priceSAR} SAR${o.multilingualOnboarding ? ' with multilingual onboarding' : ''}${o.spendingCap ? ' and a spending cap' : ''}.`,
    summary: describeOffer(o),
    illustrativePricing: { priceSAR: o.priceSAR, perLineAtCapacity: round(o.priceSAR / (o.kind === 'group' ? o.maxGroupSize : 1), 2), label: 'ILLUSTRATIVE' },
    modeledCosts: econ,
    assumptions: ['Design-point economics assume 80% allowance utilisation and literacy 0.5.', 'Cost coefficients are illustrative (MIRAYA-FIN 1.0.0).', 'Adoption scored on seeded synthetic subsample.'],
    differentiation: comps.filter((c) => !catalogComponents.has(c)).map((c) => COMPONENTS[c].label),
    risks: [
      ...unaddressed.slice(0, 3).map((n) => `Does not address ${n.label.toLowerCase()} (${(n.frequency * 100).toFixed(0)}% of twins).`),
      ...(econ.marginPct < 0.3 ? [`Thin design-point margin (${(econ.marginPct * 100).toFixed(0)}%).`] : []),
      ...(o.kind === 'group' && o.allocationRule === 'free' ? ['Free-for-all pool: heavy users may exhaust shared data for light users.'] : []),
    ],
    validationRequirements: ['Willingness-to-pay research for the per-person price point.', 'Usability test of group activation and pool management.', 'Real usage data to validate pool sizing.'],
    constraintCheck: v,
    priceSearch: search?.grid || [],
    evidenceStatus: 'SYNTHETIC HYPOTHESIS — not an existing operator product',
  };
}
