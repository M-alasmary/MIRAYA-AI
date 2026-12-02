# MIRAYA AI | مرايا

**Autonomous Customer Societies & Self-Evolving Telecom Innovation**
*Discover the Unspoken. Engineer the Future.* · اكتشف ما لم يُقَل، وابتكر ما لم يوجد بعد.

Telethon 2026 · Track: Customer Needs Analysis · Team lead: Mohammed Alasmary · Initial market: Kingdom of Saudi Arabia

MIRAYA is a working **autonomous telecom innovation laboratory**. It generates seeded societies of synthetic customer digital twins. The twins make interpretable discrete-choice decisions about telecom offers. Eight cooperating agents then discover potential unmet needs, design typed products, simulate alternative markets, attack the products adversarially and evolve Pareto-optimal configurations. Finally, an independent evidence engine ranks the research that real customers must answer. Every result is synthetic until real evidence exists, and the system says so: **HOLD FOR CUSTOMER VALIDATION**.

> Research prototype. All customers, groups, offers, prices, costs and outcomes are synthetic or illustrative. Nothing here is validated customer behaviour, a market forecast or commercial advice. Pilgrim Connect is a research hypothesis, not an existing operator product.

---

## Quick start (Windows, no installs)

MIRAYA has **zero runtime dependencies**. It needs no Node.js, Python, API keys, GPU, internet connection or real data.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/serve.ps1 -Port 4173
```

Then open:

| URL | What |
|---|---|
| `http://localhost:4173/` | Public website |
| `http://localhost:4173/lab/` | Interactive Decision Lab (press **Run Simulation** or **Presentation mode**) |
| `http://localhost:4173/tests/` | Unit + behavioural + integration tests (55) |
| `http://localhost:4173/tests/e2e/` | Browser end-to-end judge-journey tests (18) |
| `http://localhost:4173/tests/performance/` | Live performance measurements (100 → 10,000 twins) |

Any static web server works, because the app is plain ES modules served over HTTP; `file://` does not work because browsers block module workers there. For example, if Python or Node are available:

```powershell
python -m http.server 4173
```

```powershell
npx serve -l 4173 .
```

A modern Chromium, Edge, Firefox or Safari browser is required (ES2022 modules and module Web Workers).

## Why no Next.js / FastAPI?

This machine had no Node.js, Python or git, and installing them would have meant downloading runtimes. The spec allows "Option B — a self-contained TypeScript simulation engine… prefer a self-contained deployment". MIRAYA is therefore a **self-contained, standards-based ES-module application**. The core uses JSDoc-documented plain JavaScript (no TypeScript compiler was available). The heavy computation runs in a Web Worker, persistence uses browser storage, and a PowerShell static server is included. MIRAYA Core is environment-agnostic, so the same modules run under Node (`tests/run-node.mjs`). That Node path was **not executed** because Node is absent. See [docs/deployment.md](docs/deployment.md).

## What is implemented

| Area | Status | Where |
|---|---|---|
| Public website (`/`) with all required sections, Arabic slogan, disclaimer | ✅ verified | `index.html` |
| Decision Lab (`/lab/`) with 14 views, Executive / Technical modes, presentation mode | ✅ verified | `lab/`, `src/ui/` |
| MIRAYA Core: 19 engines with versions, interfaces, tests | ✅ | `src/core/` |
| 8 agents with typed contracts + orchestrator state machine | ✅ | `src/agents/`, `src/orchestrator.js` |
| Seeded populations 100–10,000; stream-separated RNG; common random numbers | ✅ tested | `rng.js`, `population.js` |
| 6 genuinely different society presets (pilgrims, tourists, students, gamers, families, small businesses) | ✅ tested | `data/presets.js` |
| Interpretable random-utility model + MNL + two-stage group logit + reason codes | ✅ tested | `behavioral.js`, `simulation.js` |
| Shared pools (free / equal allocation), exhaustion, day-by-day experience simulation | ✅ | `simulation.js` |
| RADAR gap analysis, bootstrap intervals, SMD contributing variables, k-means segmentation, hypotheses | ✅ | `needs.js`, `stats.js` |
| GENESIS product grammar, 13 constraints, simulation-scored price search, memory-recalled candidate | ✅ tested | `products.js`, `genesis.js` |
| MULTIVERSE 12 scenarios, replicates, counterfactuals with mechanism + flip analysis | ✅ tested | `multiverse.js` |
| ARENA 10 challengers, thresholds, severity, mitigations → EVOLUTION hints | ✅ tested | `adversarial.js` |
| EVOLUTION constrained NSGA-II (5 objectives), cache, stopping rules, random-search baseline, hypervolume | ✅ tested | `optimization.js` |
| TRUTH cohort variability, OAT sensitivity, coverage, disparity, non-overridable hold, research prioritisation | ✅ tested | `evidence.js` |
| Knowledge graph with 5 retrieval queries; institutional memory (sealed, append-only); model registry; governance registry | ✅ tested | `knowledge.js`, `memory.js`, `registry.js` |
| Evidence-driven learning workflow (ingest → verify → propose → evaluate → compare → approve → register) with synthetic fixtures | ✅ tested | `registry.js`, TRUTH view |
| MIRAYA Intelligence assistant (deterministic, whitelisted tools, no LLM) | ✅ tested | `assistant.js` |
| History, replay (hash-verified), JSON / CSV / Markdown export, validated import | ✅ verified | lab History |
| Arabic-ready RTL shell (navigation + layout direction) | ⚠️ partial: engine text is English | lab Settings |
| Optional local LLM (Ollama) adapter | ❌ not implemented (planned) | — |
| Node CLI, FastAPI service, PostgreSQL, Docker image, public deployment | ❌ not implemented / not verified | see docs |

## Verified results (this machine, 2026-12-02)

- **Tests:** 55/55 unit, behavioural and integration tests, plus 18/18 browser end-to-end tests, passed in the Chromium-based Claude desktop browser. Details: [docs/test-report.md](docs/test-report.md).
- **Performance:** the full eight-agent pipeline took 2.3 s at 1,000 twins and 3.9 s at 10,000 twins in a Web Worker on a 16-thread Windows machine. See [docs/test-report.md#performance](docs/test-report.md#performance).
- **Reproducibility:** repeated runs and replays of pilgrims / 1,000 / seed 2026 all produced core results hash `669f1d3d`.

## Repository structure

```
miraya-ai/
  index.html                 public website
  lab/index.html             Decision Lab shell
  assets/                    brand kit (supplied MIRAYA identity: fonts, outlined logos, favicon, pattern) + CSS + site JS
  data/                      presets, illustrative catalogs, scenarios, research fixtures, source registry
  src/core/                  MIRAYA Core engines (pure ES modules, no DOM)
  src/agents/index.js        the eight agents and their contracts
  src/orchestrator.js        state machine, config validation, records, replay
  src/worker.js              compute worker (whitelisted message API)
  src/ui/                    lab controller, views, charts, exporters
  tests/                     harness, unit, integration, e2e, performance, smoke
  docs/                      architecture & UML, API, mathematics, model card, governance & security, test report, demo, deployment, commercial
  scripts/serve.ps1          zero-dependency local server
```

## Documentation

- [Architecture & UML diagrams](docs/architecture.md)
- [API: MIRAYA Core and worker protocol](docs/api.md)
- [Mathematical model, twin and product schemas, synthetic-data methodology](docs/mathematics.md)
- [Model card and model registry](docs/model-card.md)
- [AI governance, security & privacy](docs/governance.md)
- [Test execution report & performance](docs/test-report.md)
- [Two-minute judge walkthrough & troubleshooting](docs/demo-walkthrough.md)
- [Deployment](docs/deployment.md)
- [Commercial strategy, roadmap & independent critical review](docs/commercial-roadmap.md)
- [Sample exported experiment](docs/samples/EXP-MX6J9ECO-7271-summary.md)

## Brand assets

The supplied **MIRAYA identity kit** is used throughout: outlined horizontal logo, favicon set, reflection pattern, Space Grotesk / Inter / IBM Plex Sans Arabic (SIL OFL, licences in `assets/brand/fonts/`) and the five brand colours. The kit's application mock-ups (proposal cover, lab hero, boardroom) were **not** used on the site, because they contain illustrative chart figures.

## Known limitations (summary)

All behaviour is synthetic and the coefficients are uncalibrated. Contribution is not profit. The Arabic mode localises only the shell. The assistant is rule-based. There is no server-side persistence or authentication. The time-limit stopping rule in EVOLUTION is a safety guard; if it ever fires, a replay on a slower machine could differ, and the record flags its stop reason. The full list is in [docs/test-report.md](docs/test-report.md#remaining-limitations).
