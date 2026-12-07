// MIRAYA synthetic customer society presets.
// ALL distributions below are ILLUSTRATIVE ASSUMPTIONS chosen to make societies structurally different.
// They are NOT statistics about real pilgrims, students, or any real population.

export const PRESETS = {
  pilgrims: {
    id: 'pilgrims', label: 'International Pilgrims (Hajj & Umrah)', labelAr: 'الحجاج والمعتمرون',
    segment: 'international_pilgrim', context: 'traveler', catalog: 'visitor',
    description: 'Short-stay international visitors travelling mostly in groups, with diverse languages, devices and digital literacy.',
    markets: [
      { id: 'south_asia', label: 'South Asia', weight: 0.30, langs: { ur: 0.45, bn: 0.25, hi: 0.15, en: 0.15 }, budgetMedian: 115, esimRate: 0.35, literacyMean: 0.48, roamingDailySAR: 28 },
      { id: 'southeast_asia', label: 'Southeast Asia', weight: 0.22, langs: { id: 0.62, ms: 0.28, en: 0.10 }, budgetMedian: 150, esimRate: 0.45, literacyMean: 0.58, roamingDailySAR: 32 },
      { id: 'mena', label: 'Middle East & North Africa', weight: 0.18, langs: { ar: 0.88, fr: 0.12 }, budgetMedian: 175, esimRate: 0.5, literacyMean: 0.62, roamingDailySAR: 30 },
      { id: 'sub_saharan_africa', label: 'Sub-Saharan Africa', weight: 0.15, langs: { ha: 0.32, fr: 0.30, en: 0.23, sw: 0.15 }, budgetMedian: 85, esimRate: 0.22, literacyMean: 0.42, roamingDailySAR: 35 },
      { id: 'europe_americas', label: 'Europe & Americas', weight: 0.10, langs: { en: 0.62, fr: 0.18, tr: 0.20 }, budgetMedian: 320, esimRate: 0.85, literacyMean: 0.8, roamingDailySAR: 45 },
      { id: 'central_asia', label: 'Central Asia & Türkiye', weight: 0.05, langs: { tr: 0.55, ru: 0.30, fa: 0.15 }, budgetMedian: 190, esimRate: 0.55, literacyMean: 0.62, roamingDailySAR: 38 },
    ],
    ageBands: { '18-34': 0.22, '35-54': 0.40, '55-69': 0.29, '70+': 0.09 },
    group: { soloProb: 0.14, sizeMin: 2, sizeMax: 14, sizeMean: 6.5, sameLangProb: 0.85, sharePrefMean: 0.62 },
    trip: { mixture: [{ w: 0.4, mean: 27, sd: 6 }, { w: 0.6, mean: 11, sd: 4 }], min: 4, max: 45 },
    data: { dailyMedianGB: 1.1, sigma: 0.55 }, voiceDailyMin: 12, videoShareMean: 0.45, gamingProb: 0.03,
    budget: { sigma: 0.42 }, priceSensMean: 0.62, reliabilityPrefMean: 0.6, roamingNeedMean: 0.8,
    accessibilityByAge: { '18-34': 0.03, '35-54': 0.06, '55-69': 0.14, '70+': 0.32 }, basicPhoneRate: 0.06,
    existingPlan: null, brandLoyaltyMean: 0.2, switchingCostMean: 0.1, riskTolMean: 0.4, decisionUncertaintyMean: 0.45,
    competitorSensMean: 0.5, activationTolMean: 0.85,
    naming: { group: 'Pilgrim Connect', individual: 'Pilgrim Flex Pass', lite: 'Pilgrim Connect Lite', groupNoun: 'pilgrim group' },
  },
  tourists: {
    id: 'tourists', label: 'International Tourists', labelAr: 'السياح الدوليون',
    segment: 'international_tourist', context: 'traveler', catalog: 'visitor',
    description: 'Leisure visitors: shorter trips, higher eSIM readiness, smaller travel parties, higher data demand for maps and video.',
    markets: [
      { id: 'gcc', label: 'GCC', weight: 0.30, langs: { ar: 0.92, en: 0.08 }, budgetMedian: 220, esimRate: 0.7, literacyMean: 0.75, roamingDailySAR: 25 },
      { id: 'europe', label: 'Europe', weight: 0.25, langs: { en: 0.45, fr: 0.2, ru: 0.15, tr: 0.2 }, budgetMedian: 260, esimRate: 0.88, literacyMean: 0.82, roamingDailySAR: 45 },
      { id: 'east_asia', label: 'East & Southeast Asia', weight: 0.25, langs: { en: 0.4, id: 0.3, ms: 0.3 }, budgetMedian: 200, esimRate: 0.8, literacyMean: 0.8, roamingDailySAR: 40 },
      { id: 'south_asia', label: 'South Asia', weight: 0.20, langs: { hi: 0.4, ur: 0.3, en: 0.3 }, budgetMedian: 140, esimRate: 0.5, literacyMean: 0.65, roamingDailySAR: 30 },
    ],
    ageBands: { '18-34': 0.42, '35-54': 0.40, '55-69': 0.15, '70+': 0.03 },
    group: { soloProb: 0.35, sizeMin: 2, sizeMax: 5, sizeMean: 2.6, sameLangProb: 0.95, sharePrefMean: 0.45 },
    trip: { mixture: [{ w: 1, mean: 7, sd: 3 }], min: 2, max: 21 },
    data: { dailyMedianGB: 1.8, sigma: 0.5 }, voiceDailyMin: 6, videoShareMean: 0.55, gamingProb: 0.08,
    budget: { sigma: 0.45 }, priceSensMean: 0.45, reliabilityPrefMean: 0.65, roamingNeedMean: 0.75,
    accessibilityByAge: { '18-34': 0.02, '35-54': 0.04, '55-69': 0.1, '70+': 0.25 }, basicPhoneRate: 0.01,
    existingPlan: null, brandLoyaltyMean: 0.15, switchingCostMean: 0.1, riskTolMean: 0.55, decisionUncertaintyMean: 0.35,
    competitorSensMean: 0.6, activationTolMean: 0.7,
    naming: { group: 'Travel Party Share', individual: 'Explorer Pass', lite: 'Travel Party Lite', groupNoun: 'travel party' },
  },
  students: {
    id: 'students', label: 'University Students', labelAr: 'طلاب الجامعات',
    segment: 'student', context: 'resident', catalog: 'resident',
    description: 'Budget-constrained residents with high social-video usage, flexible validity needs and an existing plan to compare against.',
    markets: [
      { id: 'riyadh', label: 'Riyadh region', weight: 0.4, langs: { ar: 0.85, en: 0.15 }, budgetMedian: 70, esimRate: 0.6, literacyMean: 0.85 },
      { id: 'makkah_region', label: 'Makkah region', weight: 0.3, langs: { ar: 0.85, en: 0.15 }, budgetMedian: 65, esimRate: 0.55, literacyMean: 0.83 },
      { id: 'eastern', label: 'Eastern region', weight: 0.2, langs: { ar: 0.8, en: 0.2 }, budgetMedian: 72, esimRate: 0.6, literacyMean: 0.85 },
      { id: 'international_students', label: 'International students', weight: 0.1, langs: { en: 0.4, ur: 0.2, id: 0.2, fr: 0.2 }, budgetMedian: 55, esimRate: 0.5, literacyMean: 0.8 },
    ],
    ageBands: { '18-34': 1 },
    group: { soloProb: 0.55, sizeMin: 2, sizeMax: 5, sizeMean: 3, sameLangProb: 0.9, sharePrefMean: 0.4 },
    trip: null,
    data: { dailyMedianGB: 1.8, sigma: 0.5 }, voiceDailyMin: 10, videoShareMean: 0.7, gamingProb: 0.25,
    budget: { sigma: 0.3 }, priceSensMean: 0.78, reliabilityPrefMean: 0.5, roamingNeedMean: 0,
    accessibilityByAge: { '18-34': 0.03 }, basicPhoneRate: 0,
    existingPlan: { costMedian: 65, dataGB: 12, satisfactionMean: 0.55 }, brandLoyaltyMean: 0.35, switchingCostMean: 0.3, riskTolMean: 0.5,
    decisionUncertaintyMean: 0.35, competitorSensMean: 0.65, activationTolMean: 1.2,
    naming: { group: 'Campus Squad Share', individual: 'Student Flex', lite: 'Campus Squad Lite', groupNoun: 'friend group' },
  },
  gamers: {
    id: 'gamers', label: 'Mobile Gamers', labelAr: 'اللاعبون',
    segment: 'gamer', context: 'resident', catalog: 'resident',
    description: 'High-data, latency- and reliability-sensitive residents with higher willingness to pay and low tolerance for congestion.',
    markets: [
      { id: 'riyadh', label: 'Riyadh region', weight: 0.45, langs: { ar: 0.8, en: 0.2 }, budgetMedian: 160, esimRate: 0.75, literacyMean: 0.9 },
      { id: 'makkah_region', label: 'Makkah region', weight: 0.3, langs: { ar: 0.8, en: 0.2 }, budgetMedian: 150, esimRate: 0.7, literacyMean: 0.88 },
      { id: 'eastern', label: 'Eastern region', weight: 0.25, langs: { ar: 0.75, en: 0.25 }, budgetMedian: 165, esimRate: 0.75, literacyMean: 0.9 },
    ],
    ageBands: { '18-34': 0.8, '35-54': 0.2 },
    group: { soloProb: 0.8, sizeMin: 2, sizeMax: 4, sizeMean: 2.5, sameLangProb: 0.95, sharePrefMean: 0.25 },
    trip: null,
    data: { dailyMedianGB: 4.5, sigma: 0.55 }, voiceDailyMin: 8, videoShareMean: 0.5, gamingProb: 1,
    budget: { sigma: 0.35 }, priceSensMean: 0.4, reliabilityPrefMean: 0.9, roamingNeedMean: 0,
    accessibilityByAge: { '18-34': 0.02, '35-54': 0.03 }, basicPhoneRate: 0,
    existingPlan: { costMedian: 140, dataGB: 60, satisfactionMean: 0.5 }, brandLoyaltyMean: 0.3, switchingCostMean: 0.35, riskTolMean: 0.6,
    decisionUncertaintyMean: 0.25, competitorSensMean: 0.7, activationTolMean: 1.3,
    naming: { group: 'Squad Data Share', individual: 'Low-Latency Plus', lite: 'Squad Share Lite', groupNoun: 'gaming squad' },
  },
  families: {
    id: 'families', label: 'Families', labelAr: 'العائلات',
    segment: 'family', context: 'resident', catalog: 'resident',
    description: 'Households sharing a budget across multiple devices with very different usage levels and a need for spending control.',
    markets: [
      { id: 'riyadh', label: 'Riyadh region', weight: 0.35, langs: { ar: 0.85, en: 0.15 }, budgetMedian: 95, esimRate: 0.5, literacyMean: 0.7 },
      { id: 'makkah_region', label: 'Makkah region', weight: 0.3, langs: { ar: 0.85, en: 0.15 }, budgetMedian: 85, esimRate: 0.45, literacyMean: 0.68 },
      { id: 'eastern', label: 'Eastern region', weight: 0.2, langs: { ar: 0.8, en: 0.2 }, budgetMedian: 95, esimRate: 0.5, literacyMean: 0.7 },
      { id: 'expat_families', label: 'Expatriate families', weight: 0.15, langs: { ur: 0.3, hi: 0.25, tl: 0.2, en: 0.25 }, budgetMedian: 70, esimRate: 0.4, literacyMean: 0.62 },
    ],
    ageBands: { '18-34': 0.3, '35-54': 0.5, '55-69': 0.15, '70+': 0.05 },
    group: { soloProb: 0.05, sizeMin: 2, sizeMax: 8, sizeMean: 4.2, sameLangProb: 0.97, sharePrefMean: 0.75 },
    trip: null,
    data: { dailyMedianGB: 1.4, sigma: 0.75 }, voiceDailyMin: 15, videoShareMean: 0.5, gamingProb: 0.15,
    budget: { sigma: 0.35 }, priceSensMean: 0.65, reliabilityPrefMean: 0.55, roamingNeedMean: 0,
    accessibilityByAge: { '18-34': 0.03, '35-54': 0.05, '55-69': 0.12, '70+': 0.3 }, basicPhoneRate: 0.05,
    existingPlan: { costMedian: 90, dataGB: 20, satisfactionMean: 0.55 }, brandLoyaltyMean: 0.45, switchingCostMean: 0.45, riskTolMean: 0.3,
    decisionUncertaintyMean: 0.4, competitorSensMean: 0.5, activationTolMean: 1.0,
    naming: { group: 'Family Share Pool', individual: 'Family Member Flex', lite: 'Family Share Lite', groupNoun: 'household' },
  },
  small_business: {
    id: 'small_business', label: 'Small Businesses', labelAr: 'المنشآت الصغيرة',
    segment: 'small_business', context: 'resident', catalog: 'resident',
    description: 'Teams of employees needing predictable costs, central administration, reliability and multilingual staff support.',
    markets: [
      { id: 'retail', label: 'Retail & hospitality', weight: 0.4, langs: { ar: 0.4, ur: 0.2, hi: 0.15, bn: 0.1, en: 0.15 }, budgetMedian: 80, esimRate: 0.4, literacyMean: 0.6 },
      { id: 'services', label: 'Professional services', weight: 0.35, langs: { ar: 0.6, en: 0.4 }, budgetMedian: 130, esimRate: 0.7, literacyMean: 0.85 },
      { id: 'logistics', label: 'Logistics & field work', weight: 0.25, langs: { ur: 0.3, bn: 0.2, ar: 0.3, tl: 0.2 }, budgetMedian: 75, esimRate: 0.3, literacyMean: 0.5 },
    ],
    ageBands: { '18-34': 0.5, '35-54': 0.45, '55-69': 0.05 },
    group: { soloProb: 0.03, sizeMin: 3, sizeMax: 18, sizeMean: 8, sameLangProb: 0.6, sharePrefMean: 0.7 },
    trip: null,
    data: { dailyMedianGB: 1.6, sigma: 0.6 }, voiceDailyMin: 35, videoShareMean: 0.25, gamingProb: 0.02,
    budget: { sigma: 0.3 }, priceSensMean: 0.55, reliabilityPrefMean: 0.85, roamingNeedMean: 0,
    accessibilityByAge: { '18-34': 0.02, '35-54': 0.04, '55-69': 0.08 }, basicPhoneRate: 0.04,
    existingPlan: { costMedian: 85, dataGB: 25, satisfactionMean: 0.5 }, brandLoyaltyMean: 0.4, switchingCostMean: 0.5, riskTolMean: 0.25,
    decisionUncertaintyMean: 0.4, competitorSensMean: 0.55, activationTolMean: 0.9,
    naming: { group: 'Business Team Pool', individual: 'Business Line Flex', lite: 'Team Pool Lite', groupNoun: 'business team' },
  },
};

// A Saudi national reference configuration. Only these explicitly named
// digital-use marginals come from GASTAT 2025. They are sampled independently:
// no age, gender, income, region or household correlations are inferred.
// All other customer, budget, group, language and choice parameters remain
// illustrative assumptions inherited from the existing family research preset.
const saudi = JSON.parse(JSON.stringify(PRESETS.families));
Object.assign(saudi, {
  id: 'saudi_general_consumers',
  label: 'Saudi General Consumers · official digital-use margins',
  labelAr: 'المستهلكون في السعودية · مؤشرات الاستخدام الرقمية الرسمية',
  segment: 'saudi_general_consumer',
  description: 'Synthetic national research cohort with independent GASTAT 2025 digital-use marginals. All non-digital traits remain illustrative assumptions.',
  markets: [{ id: 'saudi_national', label: 'Saudi national reference (equal geographic weighting not asserted)', weight: 1,
    langs: { ar: 0.85, en: 0.15 }, budgetMedian: 90, esimRate: 0.5, literacyMean: 0.7 }],
  // Scenario assumptions only; official public distributions were not acquired.
  group: { ...PRESETS.families.group, sizeMean: 3.6 },
  data: { ...PRESETS.families.data, dailyMedianGB: 1.5 },
  officialDigitalProfile: {
    sourceDatasetId: 'DS03', reportingPeriod: '2025', population: 'individuals aged 15–74',
    independentMarginals: {
      internetUse: 0.990, homeInternetUse: 0.987, internetOnTheMove: 0.487,
      dailyInternetUse: 0.968, mobilePhoneInternetUse: 0.984,
      onlineVideoUse: 0.794, internetGaming: 0.115,
      socialMediaUseAmongInternetUsers: 0.962, onlinePurchasing: 0.710,
    },
  },
});
PRESETS.saudi_general_consumers = saudi;

export const PRESET_LIST = Object.values(PRESETS).map((p) => ({ id: p.id, label: p.label, labelAr: p.labelAr, context: p.context, description: p.description }));
