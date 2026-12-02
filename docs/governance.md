# AI governance, security & privacy

MIRAYA applies design principles from the NIST AI RMF (Govern · Map · Measure · Manage), ISO/IEC 42001, ISO/IEC 23894 and the Saudi Personal Data Protection Law. **No certification, regulatory approval or verified legal compliance is claimed.**

## Governance registry (implemented: Model Inspector → Governance registry)
- **AI system inventory:** one system with six registered models (see `docs/model-card.md`), plus owner, status and data processed (synthetic only).
- **Risk assessment:** five risks, each with likelihood, impact and control (`src/core/registry.js`):
  - synthetic results mistaken for real behaviour
  - subgroup harm
  - unvalidated parameter changes
  - prompt injection
  - unbounded compute
- **Incident procedure:** stop using outputs → record the incident → notify the owner → reproduce from seed and version → document the fix.
- **Human oversight:** approver name required to register a parameter version; activation is a separate confirmed step; any research launch or commercial decision is a human decision.

## Evidence classes and decision statuses (TRUTH)
**Evidence classes:**
- synthetic simulation evidence
- illustrative assumption
- external contextual evidence (pointers only)
- real-world observation
- validated experimental evidence

**Statuses:**
- Eligible for further synthetic exploration
- Eligible for controlled customer research
- Requires configuration revision
- Requires additional evidence
- **HOLD FOR CUSTOMER VALIDATION** (primary while no real evidence exists; not overridable)
- Commercial authorization (**never** issued from synthetic results)

Synthetic research fixtures cannot be registered as real-world evidence. `ExperimentStore.addEvidence` refuses this, and a test verifies it.

## Security by design (implemented)
| Control | Implementation |
|---|---|
| Schema validation & safe limits | `validateConfig`, `validatePopulationConfig`, counterfactual limits, builder constraints; population ≤ 10,000; evaluation, generation and time budgets |
| Controlled tool execution | Worker accepts 6 whitelisted message types; assistant maps text to a fixed intent set with clamped arguments; no `eval`/`Function` |
| Safe rendering | All dynamic strings pass `esc()`; chat rendered as text; CSP `default-src 'self'; script-src 'self'` (served by `serve.ps1`) |
| Malformed imports | `validateImported` checks size (5 MB), JSON, schema, required fields and numeric bounds; imports are replayed, never written to memory |
| CSV injection | Cells beginning with `= + - @` are neutralised |
| No secrets | No keys, tokens or credentials exist or are required; `.env.example` documents that |
| Separation of data | Synthetic records, evidence records and audit log are separate collections; no real subscriber data is accepted |
| Auditable changes | Memory audit log; parameter-registry learning log; records sealed with an integrity hash; deletion only by explicit user action |
| Server hardening | `serve.ps1`: GET/HEAD only, localhost binding, path-traversal check, `nosniff`, CSP |

## Privacy
The prototype collects no personal information, sets no cookies, uses no analytics and makes no network calls beyond loading its own files. Everything is stored in the user's browser. If real research is integrated in future, it needs:
- data minimisation and purpose limitation
- role-based access control
- retention limits
- pseudonymisation
- approved research protocols with consent
- a privacy and security review

None of this is built yet, and these provisions are not compliance claims.

## Dependency review
Runtime dependencies: none. Bundled assets: the three fonts are under the SIL Open Font License (licences included).
