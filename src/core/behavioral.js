// MIRAYA Core — Behavioral Engine: interpretable random-utility model, reason codes, utility decomposition
import { clamp } from './stats.js';
import { MULTILINGUAL_PACK } from './model.js';

export const BEHAVIORAL_VERSION = 'behavioral-1.0.0';
export const COMPONENT_KEYS = Object.freeze(['affordability', 'data', 'validity', 'language', 'accessibility', 'activation', 'reliability', 'group', 'predictability', 'switching', 'baseline']);
export const COMPONENT_LABELS = Object.freeze({
  affordability: 'Affordability', data: 'Data sufficiency', validity: 'Validity suitability', language: 'Language support',
  accessibility: 'Accessibility', activation: 'Activation friction / device', reliability: 'Network reliability', group: 'Group convenience',
  predictability: 'Spending predictability', switching: 'Switching cost & loyalty', baseline: 'Alternative-specific constant',
});

export const REASONS = Object.freeze([
  'PRICE_ABOVE_BUDGET', 'INSUFFICIENT_DATA', 'SHARED_POOL_INSUFFICIENT', 'INVALID_VALIDITY', 'DEVICE_INCOMPATIBLE',
  'ACTIVATION_FRICTION', 'LANGUAGE_SUPPORT_MISMATCH', 'GROUP_SIZE_MISMATCH', 'COMPETITOR_MORE_ATTRACTIVE', 'EXISTING_PLAN_PREFERRED',
  'NETWORK_RELIABILITY_CONCERN', 'ACCESSIBILITY_SUPPORT_MISSING', 'OTHER_OWN_OFFER_PREFERRED', 'FALLBACK_PREFERRED', 'DECISION_DELAYED',
  'PRICE_HIGH_RELATIVE_TO_ALTERNATIVE',
]);
export const REASON_INDEX = Object.freeze(Object.fromEntries(REASONS.map((r, i) => [r, i])));
export const REASON_TEXT = Object.freeze({
  PRICE_ABOVE_BUDGET: 'effective price exceeded the configured budget',
  INSUFFICIENT_DATA: 'data allowance was insufficient for modeled demand',
  SHARED_POOL_INSUFFICIENT: 'the shared pool was insufficient for the group\'s modeled demand',
  INVALID_VALIDITY: 'validity was shorter than the stay, forcing renewals',
  DEVICE_INCOMPATIBLE: 'no activation method was compatible with the device',
  ACTIVATION_FRICTION: 'activation friction was high for this customer',
  LANGUAGE_SUPPORT_MISMATCH: 'onboarding was not available in the customer\'s language',
  GROUP_SIZE_MISMATCH: 'the group size was outside the supported range',
  COMPETITOR_MORE_ATTRACTIVE: 'a competing offer had higher modeled utility',
  EXISTING_PLAN_PREFERRED: 'the existing plan was preferred',
  NETWORK_RELIABILITY_CONCERN: 'modeled congestion reduced perceived reliability',
  ACCESSIBILITY_SUPPORT_MISSING: 'required accessibility support was missing',
  OTHER_OWN_OFFER_PREFERRED: 'another offer from the same operator fitted better',
  FALLBACK_PREFERRED: 'home roaming / Wi-Fi fallback was preferred',
  DECISION_DELAYED: 'the customer postponed the decision',
  PRICE_HIGH_RELATIVE_TO_ALTERNATIVE: 'price was within budget but less affordable than the chosen alternative',
});

const SUPPORT_RELIEF = { none: 0, digital: 0.1, hotline: 0.25, in_person: 0.4 };

/**
 * Evaluate one twin against one offer under a market context.
 * ctx: { params, scenario, groupsById: Map, context: 'traveler'|'resident' }
 * Returns utility, additive component decomposition and the facts used (for reason codes and metrics).
 */
export function evaluateOffer(t, o, ctx) {
  const P = ctx.params, b = P.beta, S = ctx.scenario;
  const trip = ctx.context === 'traveler' ? Math.max(1, Math.round(t.tripDays * S.tripDaysMult)) : t.tripDays;
  const need = Math.max(0.05, t.dailyDataGB * S.demandMult * trip);
  const renewals = Math.ceil(trip / o.validityDays);
  const priceMult = o.brand === 'competitor' ? 1 - S.competitorDiscount : S.ownPriceMult;
  const price = o.priceSAR * priceMult;
  let units = 1, perPersonCost, provided, s, groupFit = true, lines = 1;
  if (o.kind === 'group') {
    const g = ctx.groupsById.get(t.groupId); const gs = g.size; lines = gs;
    units = Math.max(1, Math.ceil(gs / o.maxGroupSize));
    groupFit = gs >= o.minGroupSize && gs <= o.maxGroupSize;
    perPersonCost = (price * units * renewals) / gs;
    const providedTotal = (o.sharedPoolGB * units + o.dataGB * gs) * renewals;
    const groupNeed = Math.max(0.05, g.dailyDemandGB * S.demandMult * trip);
    if (o.allocationRule === 'equal') { provided = providedTotal / gs; s = Math.min(1, provided / need); }
    else { s = Math.min(1, providedTotal / groupNeed); provided = providedTotal * (need / groupNeed); }
  } else {
    perPersonCost = price * renewals; provided = o.dataGB * renewals; s = Math.min(1, provided / need);
  }
  const excess = Math.max(0, provided / need - 1);
  const waste = 1 - trip / (o.validityDays * renewals);
  const budget = t.budget * S.budgetMult;
  const ratio = perPersonCost / budget;
  const c = {};
  c.affordability = -b.price * t.taste.price * t.priceSens * ratio - b.overBudget * Math.max(0, ratio - 1);
  c.data = b.data * t.taste.data * 3 * (s - 1) + b.excess * Math.log(1 + Math.min(excess, 2));
  c.validity = -b.validity * 0.7 * (renewals - 1) - b.waste * waste;
  const langOk = o.languages.includes(t.lang) || (o.multilingualOnboarding && MULTILINGUAL_PACK.includes(t.lang));
  c.language = langOk ? 0 : -b.lang * t.taste.lang * (1 - 0.6 * t.digitalLiteracy);
  c.accessibility = t.accessibilityNeed && !o.accessibility ? -b.access : 0;
  const esimPath = o.activation.esim && t.esimCapable;
  const compatible = o.activation.physicalSim || esimPath;
  let friction = 0;
  if (!compatible) c.activation = -b.deviceIncompat;
  else {
    const base = esimPath ? 0.25 : 0.5;
    friction = (base + S.activationDelay) * (1.3 - t.digitalLiteracy);
    friction -= SUPPORT_RELIEF[o.support] * S.supportAvailability * (1 - 0.5 * t.digitalLiteracy);
    friction = Math.max(0, friction + (langOk ? 0 : 0.3));
    c.activation = (-b.activation * friction) / t.activationTolerance;
  }
  const kappa = clamp(S.congestion + (o.brand === 'competitor' ? S.competitorReliabilityDelta : 0), 0, 1);
  c.reliability = -b.reliability * t.reliabilityPref * kappa;
  c.group = 0;
  if (o.kind === 'group') {
    if (!groupFit) c.group = -b.groupMismatch * 0.5;
    else if (t.groupSize > 1) c.group = b.group * t.taste.group * t.sharePreference;
  }
  c.predictability = o.spendingCap ? b.predictability * (1 - t.riskTolerance) : 0;
  c.switching = 0;
  if (t.existingPlan) c.switching = o.brand === 'competitor' ? -b.switching * t.switchingCost - 0.5 * b.loyalty * t.brandLoyalty : -0.4 * b.switching * t.switchingCost;
  c.baseline = 0;
  const u = c.affordability + c.data + c.validity + c.language + c.accessibility + c.activation + c.reliability + c.group + c.predictability + c.switching;
  const fit = s * (renewals === 1 ? 1 : 1 / Math.sqrt(renewals)) * (1 - 0.5 * waste);
  const activationSuccess = compatible ? clamp(1 - 0.25 * friction, 0.5, 1) : 0;
  return { u, c, f: { price, perPersonCost, ratio, need, provided, consumed: Math.min(need, provided), s, excess, renewals, waste, langOk, compatible, esimPath, friction, kappa, units, lines, groupFit, trip, fit, activationSuccess } };
}

/** Outside option for travelers: home roaming / Wi-Fi fallback. Residents: retain existing plan. */
export function evaluateOutside(t, ctx) {
  const P = ctx.params, b = P.beta, S = ctx.scenario;
  if (ctx.context === 'resident' && t.existingPlan) {
    const ep = t.existingPlan;
    const pseudo = { brand: 'own', kind: 'individual', priceSAR: ep.costSAR, dataGB: ep.dataGB, validityDays: 30, activation: { physicalSim: true, esim: false },
      languages: [t.lang], multilingualOnboarding: false, accessibility: true, support: 'digital', spendingCap: false };
    const r = evaluateOffer(t, pseudo, { ...ctx, scenario: { ...S, ownPriceMult: 1 } });
    r.c.activation = 0; r.c.language = 0; r.c.accessibility = 0;
    r.c.switching = b.loyalty * t.brandLoyalty + b.switching * t.switchingCost;
    r.c.baseline = (ep.satisfaction - 0.5) * 1.0;
    r.u = Object.values(r.c).reduce((a, v) => a + v, 0);
    r.f.fit = r.f.s; r.f.activationSuccess = 1;
    return r;
  }
  const trip = Math.max(1, Math.round(t.tripDays * S.tripDaysMult));
  const cost = t.roamingDailySAR * trip * 0.15;
  const ratio = cost / (t.budget * S.budgetMult);
  const c = Object.fromEntries(COMPONENT_KEYS.map((k) => [k, 0]));
  c.affordability = -b.price * t.taste.price * t.priceSens * ratio - b.overBudget * Math.max(0, ratio - 1);
  c.data = -b.roamingNeed * t.roamingNeed * 1.5 * S.demandMult;
  c.baseline = b.fallbackAsc;
  const u = c.affordability + c.data + c.baseline;
  return { u, c, f: { price: cost, perPersonCost: cost, ratio, s: 0.45, fit: 0.45, renewals: 1, waste: 0, langOk: true, compatible: true, friction: 0, activationSuccess: 1, consumed: 0, trip } };
}

export function evaluateDelay(t, outside, ctx) {
  const b = ctx.params.beta;
  const c = Object.fromEntries(COMPONENT_KEYS.map((k) => [k, 0]));
  c.baseline = outside.u - b.delay + 0.8 * t.decisionUncertainty;
  return { u: c.baseline, c, f: { perPersonCost: 0, ratio: 0, s: 0, fit: 0, renewals: 1, waste: 0, langOk: true, compatible: true, friction: 0, activationSuccess: 0, consumed: 0 } };
}

/**
 * Traceable reason codes for a twin that did NOT choose the candidate.
 * Returns { mask, dominant, contributions } — every reason comes from computed utility components or explicit constraints.
 */
export function rejectionReasons(cand, chosen, chosenAlt, candOffer) {
  let mask = 0; const set = (r) => { mask |= 1 << REASON_INDEX[r]; };
  const f = cand.f;
  if (f.ratio > 1) set('PRICE_ABOVE_BUDGET'); else if (chosen.c.affordability - cand.c.affordability > 0.3) set('PRICE_HIGH_RELATIVE_TO_ALTERNATIVE');
  if (f.s < 0.8) set(candOffer.kind === 'group' ? 'SHARED_POOL_INSUFFICIENT' : 'INSUFFICIENT_DATA');
  if (f.renewals > 1) set('INVALID_VALIDITY');
  if (!f.compatible) set('DEVICE_INCOMPATIBLE'); else if (cand.c.activation < -0.6) set('ACTIVATION_FRICTION');
  if (!f.langOk) set('LANGUAGE_SUPPORT_MISMATCH');
  if (candOffer.kind === 'group' && !f.groupFit) set('GROUP_SIZE_MISMATCH');
  if (cand.c.reliability < -0.5) set('NETWORK_RELIABILITY_CONCERN');
  if (cand.c.accessibility < 0) set('ACCESSIBILITY_SUPPORT_MISSING');
  const altCode = chosenAltCode(chosenAlt);
  if (altCode) set(altCode);
  const contributions = COMPONENT_KEYS.map((k) => ({ component: k, delta: chosen.c[k] - cand.c[k] })).filter((d) => d.delta > 0.05).sort((a, b) => b.delta - a.delta);
  let dominant = altCode || 'FALLBACK_PREFERRED';
  if (contributions.length) dominant = componentToReason(contributions[0].component, cand, candOffer) || dominant;
  set(dominant);
  return { mask, dominant, contributions };
}

export function chosenAltCode(alt) {
  if (!alt) return null;
  if (alt.kind === 'outside') return alt.id === 'RETAIN' ? 'EXISTING_PLAN_PREFERRED' : 'FALLBACK_PREFERRED';
  if (alt.kind === 'delay') return 'DECISION_DELAYED';
  if (alt.brand === 'competitor') return 'COMPETITOR_MORE_ATTRACTIVE';
  return 'OTHER_OWN_OFFER_PREFERRED';
}

function componentToReason(comp, cand, o) {
  const f = cand.f;
  switch (comp) {
    case 'affordability': return f.ratio > 1 ? 'PRICE_ABOVE_BUDGET' : 'PRICE_HIGH_RELATIVE_TO_ALTERNATIVE';
    case 'data': return o.kind === 'group' ? 'SHARED_POOL_INSUFFICIENT' : 'INSUFFICIENT_DATA';
    case 'validity': return 'INVALID_VALIDITY';
    case 'language': return 'LANGUAGE_SUPPORT_MISMATCH';
    case 'accessibility': return 'ACCESSIBILITY_SUPPORT_MISSING';
    case 'activation': return f.compatible ? 'ACTIVATION_FRICTION' : 'DEVICE_INCOMPATIBLE';
    case 'reliability': return 'NETWORK_RELIABILITY_CONCERN';
    case 'group': return o.kind === 'group' && !f.groupFit ? 'GROUP_SIZE_MISMATCH' : null;
    case 'switching': return 'EXISTING_PLAN_PREFERRED';
    default: return null;
  }
}

export function decodeReasonMask(mask) { return REASONS.filter((_, i) => mask & (1 << i)); }
