// MIRAYA Core — Telecom Product Grammar, Product Constraint Engine and illustrative cost model
// TELECOM PRODUCT = TARGET SEGMENT + CONNECTIVITY MODEL + PRICING MODEL + VALIDITY + ACTIVATION + SUPPORT + SHARING POLICY + OPTIONAL SERVICES
import { round } from './stats.js';
import { DEFAULT_PARAMS } from './model.js';

export const PRODUCT_GRAMMAR_VERSION = 'grammar-1.0.0';
export const SUPPORT_LEVELS = Object.freeze(['none', 'digital', 'hotline', 'in_person']);
export const ALLOCATION_RULES = Object.freeze(['none', 'free', 'equal']);

/** Typed product components and the customer needs each one is designed to address (knowledge-graph ADDRESSES edges). */
export const COMPONENTS = Object.freeze({
  shared_pool: { slot: 'connectivity', label: 'Shared data pool', addresses: ['GROUP_SHARING_GAP', 'DATA_SHORTFALL'], applies: (o) => o.kind === 'group' && o.sharedPoolGB > 0 },
  group_pack: { slot: 'pricing', label: 'Group pack pricing', addresses: ['GROUP_SHARING_GAP', 'PRICE_BURDEN'], applies: (o) => o.kind === 'group' },
  trip_validity: { slot: 'validity', label: 'Trip-length validity', addresses: ['VALIDITY_MISFIT'], applies: (o) => ![30].includes(o.validityDays) },
  right_sized_data: { slot: 'connectivity', label: 'Right-sized allowance', addresses: ['DATA_EXCESS', 'PRICE_BURDEN'], applies: (o) => o.kind === 'individual' && o.dataGB <= 25 },
  esim_activation: { slot: 'activation', label: 'eSIM activation', addresses: ['ACTIVATION_COMPLEXITY'], applies: (o) => o.activation.esim },
  physical_sim: { slot: 'activation', label: 'Physical SIM activation', addresses: ['DEVICE_INCOMPATIBILITY'], applies: (o) => o.activation.physicalSim },
  multilingual_onboarding: { slot: 'activation', label: 'Multilingual onboarding', addresses: ['LANGUAGE_BARRIER', 'ACTIVATION_COMPLEXITY'], applies: (o) => o.multilingualOnboarding },
  accessibility_support: { slot: 'support', label: 'Accessibility support', addresses: ['ACCESSIBILITY_BARRIER'], applies: (o) => o.accessibility },
  assisted_support: { slot: 'support', label: 'Hotline / in-person support', addresses: ['ACTIVATION_COMPLEXITY'], applies: (o) => o.support === 'hotline' || o.support === 'in_person' },
  spending_cap: { slot: 'optional', label: 'Spending cap', addresses: ['UNPREDICTABLE_SPENDING'], applies: (o) => o.spendingCap },
  equal_allocation: { slot: 'sharing', label: 'Equal per-member allocation', addresses: ['GROUP_SHARING_GAP'], applies: (o) => o.allocationRule === 'equal' },
});

export function componentsOf(o) { return Object.entries(COMPONENTS).filter(([, c]) => c.applies(o)).map(([id]) => id); }

export function normalizeOffer(o) {
  const kind = o.kind === 'group' ? 'group' : 'individual';
  return {
    id: String(o.id), name: String(o.name || o.id), brand: o.brand === 'competitor' ? 'competitor' : 'own', kind,
    targetSegment: o.targetSegment || null,
    priceSAR: Number(o.priceSAR), dataGB: Number(o.dataGB || 0), sharedPoolGB: kind === 'group' ? Number(o.sharedPoolGB || 0) : 0,
    minGroupSize: kind === 'group' ? Math.round(Number(o.minGroupSize || 2)) : 1,
    maxGroupSize: kind === 'group' ? Math.round(Number(o.maxGroupSize || 6)) : 1,
    validityDays: Math.round(Number(o.validityDays)), voiceMin: Number(o.voiceMin || 0),
    activation: { physicalSim: !!o.activation?.physicalSim, esim: !!o.activation?.esim },
    languages: Array.isArray(o.languages) ? o.languages.slice() : ['ar', 'en'],
    multilingualOnboarding: !!o.multilingualOnboarding, accessibility: !!o.accessibility,
    support: SUPPORT_LEVELS.includes(o.support) ? o.support : 'digital',
    spendingCap: !!o.spendingCap, allocationRule: kind === 'group' ? (ALLOCATION_RULES.includes(o.allocationRule) && o.allocationRule !== 'none' ? o.allocationRule : 'free') : 'none',
    roaming: !!o.roaming, addOns: Array.isArray(o.addOns) ? o.addOns.slice() : [],
    illustrative: true, origin: o.origin || 'catalog', parentId: o.parentId || null,
  };
}

/**
 * Illustrative modeled cost for ONE line of an offer.
 * consumedGB: data actually consumed by that line; literacy: line holder's digital literacy (support load).
 */
export function lineCost(o, { consumedGB, literacy = 0.5, esimCapable = false, revenue = 0, scenario = null }, params = DEFAULT_PARAMS) {
  const c = params.cost; const perGB = c.perGB * (scenario?.costPerGBMult ?? 1);
  const connectivity = perGB * consumedGB;
  const activation = (o.activation.esim && (esimCapable || !o.activation.physicalSim)) ? c.esimActivation : c.simActivation;
  const support = c.support[o.support] * (1.5 - literacy) * (scenario ? 2 - scenario.supportAvailability : 1);
  const features = (o.multilingualOnboarding ? c.multilingual : 0) + (o.accessibility ? c.accessibility : 0) + (o.spendingCap ? c.spendingCap : 0);
  const fees = c.paymentFeePct * revenue;
  return { connectivity, activation, support, features, fees, total: connectivity + activation + support + features + fees };
}

/** Design-point cost: every supported line consumes 80% of its allowance; average literacy 0.5. */
export function designPointEconomics(o, params = DEFAULT_PARAMS) {
  const lines = o.kind === 'group' ? o.maxGroupSize : 1;
  const totalGB = o.kind === 'group' ? o.sharedPoolGB + o.dataGB * lines : o.dataGB;
  const perLineGB = (totalGB / lines) * 0.8;
  const perLineRevenue = o.priceSAR / lines;
  const lc = lineCost(o, { consumedGB: perLineGB, literacy: 0.5, esimCapable: false, revenue: perLineRevenue }, params);
  const cost = lc.total * lines;
  return { lines, revenue: o.priceSAR, cost: round(cost, 2), contribution: round(o.priceSAR - cost, 2), marginPct: o.priceSAR > 0 ? round((o.priceSAR - cost) / o.priceSAR, 3) : -1,
    breakdown: Object.fromEntries(Object.entries(lc).map(([k, v]) => [k, round(v * lines, 2)])) };
}

/** Product Constraint Engine: returns every violated rule (symbolic AI — explicit, inspectable rules). */
export const CONSTRAINT_RULES = Object.freeze([
  { code: 'C01_PRICE_RANGE', text: 'Price must be positive and ≤ policy maximum.', check: (o, p) => o.priceSAR > 0 && o.priceSAR <= p.policy.maxPrice && Number.isFinite(o.priceSAR) },
  { code: 'C02_DATA_VALID', text: 'Data allowances must be non-negative and total data positive.', check: (o) => o.dataGB >= 0 && o.sharedPoolGB >= 0 && (o.dataGB + o.sharedPoolGB) > 0 },
  { code: 'C03_GROUP_BOUNDS', text: 'Group offers need 2 ≤ min group size ≤ max group size ≤ policy maximum.', check: (o, p) => o.kind !== 'group' || (o.minGroupSize >= 2 && o.minGroupSize <= o.maxGroupSize && o.maxGroupSize <= p.policy.maxGroupSize) },
  { code: 'C04_INDIVIDUAL_NO_POOL', text: 'Individual offers cannot carry a shared pool or group size > 1.', check: (o) => o.kind !== 'individual' || (o.sharedPoolGB === 0 && o.maxGroupSize === 1) },
  { code: 'C05_ACTIVATION_PATH', text: 'At least one activation method (physical SIM or eSIM) is required.', check: (o) => o.activation.physicalSim || o.activation.esim },
  { code: 'C06_VALIDITY_OPTION', text: 'Validity must be one of the supported validity periods.', check: (o, p) => p.policy.validityOptions.includes(o.validityDays) },
  { code: 'C07_SUPPORT_ENUM', text: 'Support level must be none, digital, hotline or in_person.', check: (o) => SUPPORT_LEVELS.includes(o.support) },
  { code: 'C08_MULTILINGUAL_CHANNEL', text: 'Multilingual onboarding requires a support channel (not "none").', check: (o) => !o.multilingualOnboarding || o.support !== 'none' },
  { code: 'C09_ACCESSIBILITY_CHANNEL', text: 'Accessibility support requires hotline or in-person support.', check: (o) => !o.accessibility || o.support === 'hotline' || o.support === 'in_person' },
  { code: 'C10_MIN_MARGIN', text: 'Design-point contribution margin must meet the declared minimum.', check: (o, p) => designPointEconomics(o, p).marginPct >= p.policy.minMarginPct },
  { code: 'C11_RESOURCE_CAP', text: 'Data per line per day must stay within the declared resource assumption.', check: (o, p) => {
    const lines = o.kind === 'group' ? o.maxGroupSize : 1; const total = o.kind === 'group' ? o.sharedPoolGB + o.dataGB * lines : o.dataGB;
    return total / lines / Math.max(1, o.validityDays) <= p.policy.maxDailyGBPerLine; } },
  { code: 'C12_ALLOCATION_RULE', text: 'Allocation rules apply only to group offers.', check: (o) => (o.kind === 'group') === (o.allocationRule !== 'none') },
  { code: 'C13_PRICE_FLOOR', text: 'Price per supported line must meet the declared illustrative floor.', check: (o, p) => o.priceSAR / (o.kind === 'group' ? o.maxGroupSize : 1) >= p.policy.minPricePerLine },
]);

export function validateOffer(o, params = DEFAULT_PARAMS) {
  const violations = [];
  for (const r of CONSTRAINT_RULES) {
    let ok = false;
    try { ok = !!r.check(o, params); } catch { ok = false; }
    if (!ok) violations.push({ code: r.code, message: r.text });
  }
  return { valid: violations.length === 0, violations };
}

export function describeOffer(o) {
  const parts = [];
  parts.push(o.kind === 'group' ? `${o.sharedPoolGB} GB shared pool for ${o.minGroupSize}–${o.maxGroupSize} people${o.dataGB ? ` + ${o.dataGB} GB each` : ''}` : `${o.dataGB} GB`);
  parts.push(`${o.validityDays} days`, `${o.priceSAR} SAR`);
  const act = [o.activation.physicalSim && 'SIM', o.activation.esim && 'eSIM'].filter(Boolean).join(' + ');
  parts.push(act);
  if (o.multilingualOnboarding) parts.push('multilingual onboarding');
  if (o.accessibility) parts.push('accessibility support');
  if (o.spendingCap) parts.push('spending cap');
  parts.push(`${o.support.replace('_', '-')} support`);
  if (o.kind === 'group') parts.push(`${o.allocationRule} allocation`);
  return parts.join(' · ');
}

const DIFF_FIELDS = ['priceSAR', 'dataGB', 'sharedPoolGB', 'minGroupSize', 'maxGroupSize', 'validityDays', 'multilingualOnboarding', 'accessibility', 'support', 'spendingCap', 'allocationRule'];
export function diffOffers(a, b) {
  const d = [];
  for (const f of DIFF_FIELDS) if (JSON.stringify(a[f]) !== JSON.stringify(b[f])) d.push({ field: f, from: a[f], to: b[f] });
  for (const f of ['physicalSim', 'esim']) if (a.activation[f] !== b.activation[f]) d.push({ field: `activation.${f}`, from: a.activation[f], to: b.activation[f] });
  return d;
}
