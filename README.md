# MIRAYA AI | مرايا
https://drive.google.com/drive/folders/1qfC1vFuBc6D9ye8bmgTPPK4KeHFVWqJP?usp=drive_link

https://miraya1.netlify.app/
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
