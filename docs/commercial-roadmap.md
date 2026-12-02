# Commercial strategy, roadmap & independent critical review

## Positioning
MIRAYA is an **Autonomous Telecom Innovation Laboratory**: a decision-experimentation platform that sits *before* expensive customer research and pilots. It narrows the set of hypotheses and tells teams what to validate first.

**Potential customers:**
- telecom product development teams
- customer experience departments
- market research teams
- commercial strategy departments
- digital transformation teams
- innovation labs
- responsible-AI offices

**Proposed revenue models:**
- enterprise licensing or private deployment
- simulation-as-a-service
- seasonal connectivity research packages (Hajj, Ramadan, major events)
- custom customer societies
- approved data integration and model calibration services
- decision-intelligence subscriptions

*These are proposals only. There are no customers, revenue, contracts or operator partnerships.*

**Value proposition (to be quantified only after validation):**
- surface overlooked needs and subgroup gaps
- compare alternatives systematically, with explicit trade-offs
- expose every assumption
- identify failure modes before pilots
- prioritise research by its decision impact

## Roadmap
| Stage | Goal | Exit criterion |
|---|---|---|
| 1 | Competition prototype (**this repository**) | Verified judge journey, 73 passing tests |
| 2 | Research validation | Approved interviews, surveys and usability tests on the top-ranked TRUTH questions |
| 3 | Calibrated behavioural models | Coefficients estimated from consented data, with out-of-sample validation |
| 4 | Controlled enterprise pilot | One operator team, one seasonal use case, governance sign-off |
| 5 | Approved integration with operator research systems | Privacy and security review, data-minimised pipelines |
| 6 | Scalable enterprise deployment | Server API, auth/RBAC, observability, SQL persistence |
| 7 | Additional telecom markets | New presets calibrated per market |

## Independent critical review (internal scoring, not official Telethon criteria)

| Category (max) | Score | Strengths (evidence) | Weaknesses → action taken / remaining |
|---|---|---|---|
| Customer needs analysis (15) | 11 | RADAR finds 9–11 need types per run, with bootstrap intervals, segment lift and SMD drivers. Hypotheses link to research. | The needs are only as good as the assumed distributions, and need definitions are rule-based. **Remaining:** calibrate on real research (stage 2–3). |
| Innovation & differentiation (15) | 11 | One integrated loop: society → needs → product grammar → multiverse → adversary → NSGA-II → evidence gate → memory. | Each technique is established on its own; the differentiation is the integration. No competitive research was done, so no uniqueness is claimed. |
| Genuine AI implementation (15) | 11 | Discrete-choice ABM, constrained NSGA-II beating a random-search baseline, k-means, bootstrap, sensitivity analysis, and a knowledge graph used for retrieval. Nothing is hard-coded. | No model is learned from real data, and the assistant is rule-based. **Remaining:** calibrated ML once data exists. |
| Technical architecture (10) | 7 | Pure core with contracts and versions, worker isolation, deterministic replay, and zero dependencies. | No TypeScript, HTTP API or SQL, because the machine had no Node or Python. **Remaining:** port the core behind FastAPI or Next.js when tooling is available. |
| Working demonstration (15) | 13 | 13-step presentation mode verified, all views computed live, and 10,000 twins in under 4 s. | One browser engine verified. |
| Commercial feasibility (10) | 6 | Clear buyer, use case and staged roadmap. | No validated willingness-to-pay or cost data. All value claims are deferred to validation. |
| User experience (5) | 4 | Brand-kit identity, Executive/Technical modes, inspector, table alternatives for every chart, mobile-safe layout. | Arabic covers the shell only. Dense technical views. |
| Responsible AI (5) | 4 | Non-overridable hold, evidence classes, fixtures blocked from counting as evidence, subgroup objective, disparity warnings, audit logs. | No external audit. Screen-reader testing not done. |
| Reproducibility & testing (5) | 4 | 73 executed tests, hash-verified replay, common random numbers. | No CI, and the Node runner was not executed. |
| Saudi market relevance (5) | 3 | Pilgrim flagship with Hajj and Ramadan scenarios, SAR pricing, and a Saudi source registry. | No official statistics were retrieved or used; the source registry holds pointers only. |
| **Total (100)** | **74** | | |

### Corrections made during the review
- Competitor validity was failing a constraint, so the policy now includes 15-day validity.
- Mobile overflow was fixed.
- The assistant now handles "already enabled" features with a reverse counterfactual.
- Arabic bidi garbling was fixed.
- Chart label overlaps were fixed.

### Highest-value next steps
1. Retrieve and register official Saudi context through the source registry. This needs approval and must stay classified as context, not calibration.
2. Run the top-3 TRUTH research questions with real participants.
3. Port to TypeScript, add a server API and CI.
4. Localise engine narratives into Arabic.
