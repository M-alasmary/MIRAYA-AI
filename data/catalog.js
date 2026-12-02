// Illustrative baseline telecom catalogs. Every name, price and allowance is a FICTIONAL FIXTURE.
// They do not describe any real operator's products. "competitor" marks an illustrative rival offer.

const base = { minGroupSize: 1, maxGroupSize: 1, sharedPoolGB: 0, allocationRule: 'none', spendingCap: false,
  multilingualOnboarding: false, accessibility: false, roaming: false, addOns: [], illustrative: true };

export const CATALOGS = {
  visitor: [
    { ...base, id: 'B-IND-30', name: 'Individual Prepaid 30 (illustrative)', brand: 'own', kind: 'individual', priceSAR: 90, dataGB: 20, validityDays: 30, voiceMin: 100,
      activation: { physicalSim: true, esim: false }, languages: ['ar', 'en'], support: 'digital' },
    { ...base, id: 'B-VIS-14', name: 'Visitor Short Stay 14 (illustrative)', brand: 'own', kind: 'individual', priceSAR: 55, dataGB: 8, validityDays: 14, voiceMin: 50,
      activation: { physicalSim: true, esim: false }, languages: ['ar', 'en'], support: 'in_person' },
    { ...base, id: 'B-HD-30', name: 'Higher-Data Individual 30 (illustrative)', brand: 'own', kind: 'individual', priceSAR: 160, dataGB: 75, validityDays: 30, voiceMin: 300,
      activation: { physicalSim: true, esim: true }, languages: ['ar', 'en'], support: 'digital' },
    { ...base, id: 'C-VIS-15', name: 'Competitor Visitor 15 (illustrative)', brand: 'competitor', kind: 'individual', priceSAR: 65, dataGB: 10, validityDays: 15, voiceMin: 60,
      activation: { physicalSim: true, esim: true }, languages: ['ar', 'en', 'ur'], support: 'digital' },
  ],
  resident: [
    { ...base, id: 'R-BASIC-30', name: 'Basic Monthly (illustrative)', brand: 'own', kind: 'individual', priceSAR: 65, dataGB: 10, validityDays: 30, voiceMin: 300,
      activation: { physicalSim: true, esim: true }, languages: ['ar', 'en'], support: 'digital' },
    { ...base, id: 'R-PLUS-30', name: 'Plus Monthly (illustrative)', brand: 'own', kind: 'individual', priceSAR: 120, dataGB: 50, validityDays: 30, voiceMin: 1000,
      activation: { physicalSim: true, esim: true }, languages: ['ar', 'en'], support: 'digital' },
    { ...base, id: 'R-MAX-30', name: 'Max Monthly (illustrative)', brand: 'own', kind: 'individual', priceSAR: 250, dataGB: 200, validityDays: 30, voiceMin: 3000,
      activation: { physicalSim: true, esim: true }, languages: ['ar', 'en'], support: 'hotline' },
    { ...base, id: 'C-RES-30', name: 'Competitor Monthly (illustrative)', brand: 'competitor', kind: 'individual', priceSAR: 99, dataGB: 35, validityDays: 30, voiceMin: 800,
      activation: { physicalSim: true, esim: true }, languages: ['ar', 'en'], support: 'digital' },
  ],
};

export function getCatalog(name) { return JSON.parse(JSON.stringify(CATALOGS[name] || CATALOGS.visitor)); }
