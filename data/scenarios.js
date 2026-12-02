// Illustrative market scenarios (MULTIVERSE). Values are configurable assumptions, not forecasts.
// demandMult: data-demand multiplier · budgetMult: purchasing-power multiplier · congestion: 0..1 modeled network load
// competitorDiscount: price cut on competitor offers · activationDelay: added activation friction
// supportAvailability: 0..1 multiplier on support relief · tripDaysMult: trip-length multiplier
// ownPriceMult: price multiplier on own offers · costPerGBMult: multiplier on modeled connectivity cost
export const SCENARIO_DEFAULTS = Object.freeze({ demandMult: 1, budgetMult: 1, congestion: 0.15, competitorDiscount: 0,
  activationDelay: 0, supportAvailability: 1, competitorReliabilityDelta: 0, tripDaysMult: 1, ownPriceMult: 1, costPerGBMult: 1 });

export const SCENARIOS = {
  normal: { id: 'normal', label: 'Normal market' },
  hajj: { id: 'hajj', label: 'Hajj-season demand', demandMult: 1.25, congestion: 0.6, activationDelay: 0.25, supportAvailability: 0.8, costPerGBMult: 1.15 },
  ramadan: { id: 'ramadan', label: 'Ramadan demand', demandMult: 1.15, congestion: 0.38, activationDelay: 0.1, supportAvailability: 0.9 },
  peak_congestion: { id: 'peak_congestion', label: 'Peak congestion', congestion: 0.8, costPerGBMult: 1.2 },
  competitor_discount: { id: 'competitor_discount', label: 'Competitor discounts (−25%)', competitorDiscount: 0.25 },
  reduced_purchasing_power: { id: 'reduced_purchasing_power', label: 'Reduced purchasing power (−20%)', budgetMult: 0.8 },
  increased_data_demand: { id: 'increased_data_demand', label: 'Increased data demand (+40%)', demandMult: 1.4 },
  activation_delays: { id: 'activation_delays', label: 'Activation delays', activationDelay: 0.5 },
  reliability_drop: { id: 'reliability_drop', label: 'Network reliability decline', congestion: 0.5, competitorReliabilityDelta: -0.1 },
  support_reduced: { id: 'support_reduced', label: 'Reduced support availability', supportAvailability: 0.4 },
  short_travel: { id: 'short_travel', label: 'Short-term travel (−40% days)', tripDaysMult: 0.6 },
  extended_travel: { id: 'extended_travel', label: 'Extended travel (+60% days)', tripDaysMult: 1.6 },
};

export function resolveScenario(idOrObj, overrides = {}) {
  const s = typeof idOrObj === 'string' ? SCENARIOS[idOrObj] : idOrObj;
  if (!s) throw new Error(`Unknown scenario: ${idOrObj}`);
  return { ...SCENARIO_DEFAULTS, ...s, ...overrides, illustrative: true };
}
