// SYNTHETIC RESEARCH FIXTURES — used ONLY to demonstrate the evidence-driven learning workflow.
// These are NOT real research results. No real respondents exist. Their provenance is marked accordingly,
// and the learning workflow refuses to classify them as real-world or validated evidence.
export const RESEARCH_FIXTURES = [
  {
    id: 'FX-001', title: 'Synthetic fixture: pilgrim willingness-to-pay interviews', provenance: 'synthetic-fixture',
    label: 'SYNTHETIC FIXTURE — NOT REAL RESEARCH', method: 'Simulated structured interviews (fixture)', preset: 'pilgrims',
    finding: 'Fixture asserts stronger price sensitivity than the default model.',
    proposedUpdates: [{ path: 'beta.price', from: 2.0, to: 2.4, rationale: 'Fixture WTP curve steeper than model.' }],
  },
  {
    id: 'FX-002', title: 'Synthetic fixture: onboarding-language usability test', provenance: 'synthetic-fixture',
    label: 'SYNTHETIC FIXTURE — NOT REAL RESEARCH', method: 'Simulated usability sessions (fixture)', preset: 'pilgrims',
    finding: 'Fixture asserts larger language-mismatch friction.',
    proposedUpdates: [{ path: 'beta.lang', from: 1.3, to: 1.6, rationale: 'Fixture task-failure rate higher for unsupported languages.' }],
  },
];
