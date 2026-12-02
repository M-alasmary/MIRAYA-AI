// Source-aware contextual knowledge layer (Saudi market first).
// IMPORTANT: no content or statistics have been imported from these sources in this prototype.
// Each record is a provenance-ready POINTER for future, approved retrieval. Nothing here calibrates the model.
const pointer = (id, title, url, organization, scope, relevance) => ({
  id, title, url, organization, publicationDate: null, retrievalDate: null, retrieved: false, geographicScope: scope,
  relevantInformation: 'Not imported in this prototype — pointer only.', potentialRelevance: relevance,
  dataLimitations: 'Population or market statistics do not establish individual telecom purchasing preferences.',
  intendedUse: 'Market context only, after approved retrieval and review.', evidenceClass: 'EXTERNAL_CONTEXT_POINTER',
});

export const SOURCES = [
  pointer('SRC-CST', 'Communications, Space and Technology Commission', 'https://www.cst.gov.sa/', 'CST', 'Saudi Arabia', 'Telecommunications regulatory context and market indicators.'),
  pointer('SRC-SDAIA', 'Saudi Data and AI Authority', 'https://sdaia.gov.sa/', 'SDAIA', 'Saudi Arabia', 'AI governance and personal-data-protection context.'),
  pointer('SRC-GASTAT', 'General Authority for Statistics', 'https://www.stats.gov.sa/', 'GASTAT', 'Saudi Arabia', 'Population and visitor statistics (context only).'),
  pointer('SRC-MOHU', 'Ministry of Hajj and Umrah', 'https://www.haj.gov.sa/', 'Ministry of Hajj and Umrah', 'Saudi Arabia', 'Pilgrim journey and seasonal context.'),
  pointer('SRC-V2030', 'Saudi Vision 2030', 'https://www.vision2030.gov.sa/', 'Vision 2030', 'Saudi Arabia', 'Strategic digital-transformation context.'),
  pointer('SRC-ITU', 'International Telecommunication Union', 'https://www.itu.int/', 'ITU', 'Global', 'International telecom indicators and standards.'),
  pointer('SRC-GSMA', 'GSMA', 'https://www.gsma.com/', 'GSMA', 'Global', 'Mobile industry and eSIM ecosystem context.'),
];

export const GOVERNANCE_FRAMEWORKS = [
  { id: 'NIST-AI-RMF', title: 'NIST AI Risk Management Framework', url: 'https://www.nist.gov/itl/ai-risk-management-framework', use: 'Design principles (Govern, Map, Measure, Manage). No conformity claimed.' },
  { id: 'ISO-42001', title: 'ISO/IEC 42001', url: 'https://www.iso.org/standard/81230.html', use: 'AI management-system design principles. No certification claimed.' },
  { id: 'ISO-23894', title: 'ISO/IEC 23894', url: 'https://www.iso.org/standard/77304.html', use: 'AI risk-management guidance principles. No conformity claimed.' },
  { id: 'KSA-PDPL', title: 'Saudi Personal Data Protection Law', url: 'https://sdaia.gov.sa/', use: 'Privacy-by-design principles; prototype processes no personal data. Not a legal compliance assessment.' },
];
