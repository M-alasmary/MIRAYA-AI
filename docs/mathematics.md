# Mathematical & behavioral model (MIRAYA-BHV 1.0.0)

All coefficients are **illustrative assumptions**. They are declared in `src/core/model.js` and have not been calibrated on real customers.

## 1. Synthetic data methodology (MIRAYA-POP 1.0.0)

1. **Streams.** Each experiment seed feeds independent named streams (`mulberry32` seeded by FNV-1a of `seed::stream`). The streams are `population`, `preference`, `market`, `decision/r{k}/stage{1,2}`, `optimization`, `evidence`, `experience` and `population/kmeans`.
2. **Groups first.** Each group draws a size. With probability `soloProb` the size is 1. Otherwise it is a rounded log-normal around the preset mean, truncated to `[sizeMin, sizeMax]`. The group also draws a market (weighted), a group language and a trip length. Travellers use a Gaussian mixture of Umrah-like and Hajj-like stays; residents use a 30-day cycle.
3. **Members.** Each member draws an age band, a language (the group language with probability `sameLangProb`), digital literacy (beta, lower with age), device and eSIM capability (market rate, lower with age and for mid-range devices), and a budget. The budget is log-normal around the market median and scaled by trip length for travellers. Price sensitivity is beta-distributed and falls with relative budget. Daily data is log-normal, about 25% lower for older bands. The member also draws behavioural traits (beta), an existing plan (residents only) and taste multipliers (log-normal, mean ≈ 1, from the `preference` stream).
4. **Labels.** Every twin carries `synthetic: true`. A cohort hash fingerprints the cohort so replays can verify it.

The six presets differ in market mix, languages, budgets, group structure, trip model, data demand, reliability preference, existing-plan presence and catalog. A test checks that their budget, data and group signatures are distinct.

## 2. Utility

For twin *i* and offer *j*:

U_ij = A_ij + D_ij + V_ij + L_ij + X_ij + F_ij + R_ij + G_ij + P_ij + S_ij

| Symbol | Definition |
|---|---|
| T | Effective stay. Travellers: round(tripDays · tripDaysMult). Residents: 30. |
| N_i | Need = dailyDataGB · demandMult · T |
| r_ij | Renewals = ⌈T / validity_j⌉ |
| p_j | Price · (1 − competitorDiscount) for competitor offers, or price · ownPriceMult for own offers |
| c_ij | Cost per person: individual p_j·r_ij; group p_j·u·r_ij / g, with g = group size and u = ⌈g / maxGroupSize⌉ |
| s_ij | Data sufficiency ∈ [0,1]. Individual: min(1, data·r / N_i). Free pool: min(1, pool·u·r / Σ_m N_m). Equal allocation: min(1, (pool·u·r / g) / N_i). |
| e_ij | Surplus = max(0, provided / N_i − 1) |
| w_ij | Unused validity = 1 − T / (validity · r) |
| b_i | Budget · budgetMult |

- **Affordability** A = −β_price·τ^price_i·σ_i·(c/b) − β_over·max(0, c/b − 1)
- **Data** D = β_data·τ^data_i·3·(s − 1) + β_excess·ln(1 + min(e, 2))
- **Validity** V = −0.7·β_validity·(r − 1) − β_waste·w
- **Language** L = −β_lang·τ^lang_i·(1 − 0.6·λ_i) if the twin's language is not in the offer languages or the multilingual pack (ar, en, ur, hi, bn, id, ms, fr, tr, fa, ru); otherwise 0
- **Accessibility** X = −β_access if the twin needs accessibility support and the offer lacks it
- **Activation** F = −β_deviceIncompat if there is no compatible path (no physical SIM and the twin cannot use eSIM). Otherwise F = −β_activation·f / α_i, with friction f = max(0, (base + activationDelay)·(1.3 − λ) − relief_support·supportAvailability·(1 − 0.5λ) + 0.3·[language unsupported]). Base is 0.25 for an eSIM path and 0.5 for a kiosk SIM. Relief is none 0, digital 0.1, hotline 0.25, in-person 0.4.
- **Reliability** R = −β_rel·ρ_i·κ_j, where κ = congestion (+ competitor reliability delta for competitor offers)
- **Group** G = β_group·τ^group·π_i for a group offer whose size range fits a multi-member group. If the size is outside the range, G = −0.5·β_groupMismatch.
- **Predictability** P = β_pred·(1 − θ_i) if the offer has a spending cap
- **Switching** (residents) S: competitor −β_sw·k − 0.5·β_loy·ℓ; own new plan −0.4·β_sw·k

**Outside options.** For travellers the outside option is home roaming / Wi-Fi fallback. Its cost is roamingDailySAR·T·0.15, with affordability scored as above, D = −β_roam·roamingNeed·1.5·demandMult and ASC = β_fallbackAsc. For residents the outside option is to retain the existing plan. That uses the same equations with its cost and data, plus loyalty and switching bonuses and (satisfaction − 0.5). **Delay** is U_outside − β_delay + 0.8·decisionUncertainty.

Default coefficients: β_price 2.0, β_over 3.0, β_data 1.5, β_excess 0.25, β_validity 0.8, β_waste 0.4, β_lang 1.3, β_access 1.1, β_activation 1.0, β_deviceIncompat 6, β_rel 1.2, β_group 0.9, β_groupMismatch 1.2, β_pred 0.5, β_loy 0.6, β_sw 0.8, β_delay 1.0, β_fallbackAsc −0.3, β_roam 1.0.

## 3. Choice

Individual choice uses a multinomial logit, P_ij = exp(U_ij) / Σ_k exp(U_ik), computed with log-sum-exp for numerical stability.

Group choice applies when the group has more than one member and at least one group offer exists. It runs in two stages, with influence weights w_m (leader 1.6, members 1, normalised):

- V_g = Σ_m w_m·U_mg for each group offer g
- V_ind = Σ_m w_m·ln Σ_{k∈I} exp(U_mk), where I is the set of individual alternatives
- P(stage = g) = exp(V_g) / (Σ_g′ exp(V_g′) + exp(V_ind))
- P_m(k) = P(ind)·P_m(k | I)

**Realised choices** use inverse-CDF sampling with *common random numbers*. Stage 1 uses the leader's uniform u1, and individual choices use each member's u2. The same uniforms are used for every offer set, scenario and counterfactual. Consequently, raising only the candidate's utility can never move a twin away from it, and a test verifies this. Expected metrics are probability-weighted; realised metrics come from the draws. Replicate *k* uses the streams `decision/r{k}/…`.

## 4. Reason codes

A twin that did not choose the candidate gets reasons in two ways.

**Flags** come from explicit constraints and components:
- `PRICE_ABOVE_BUDGET` when c/b > 1
- `INSUFFICIENT_DATA` / `SHARED_POOL_INSUFFICIENT` when s < 0.8
- `INVALID_VALIDITY` when r > 1
- `DEVICE_INCOMPATIBLE`
- `ACTIVATION_FRICTION` when F < −0.6
- `LANGUAGE_SUPPORT_MISMATCH`
- `GROUP_SIZE_MISMATCH`
- `NETWORK_RELIABILITY_CONCERN` when R < −0.5
- `ACCESSIBILITY_SUPPORT_MISSING`
- the chosen-alternative code: `COMPETITOR_MORE_ATTRACTIVE`, `EXISTING_PLAN_PREFERRED`, `OTHER_OWN_OFFER_PREFERRED`, `FALLBACK_PREFERRED` or `DECISION_DELAYED`

The **dominant reason** is the component with the largest positive difference U_chosen,c − U_cand,c, mapped to its code. If no component favours the chosen alternative, the choice is attributed to modeled preference variation (the Gumbel term), and the chosen-alternative code becomes dominant. No language model is involved.

## 5. Illustrative contribution model (MIRAYA-FIN 1.0.0)

Contribution per line = revenue − connectivity − activation − support − features − fees.

| Item | Definition |
|---|---|
| Connectivity | perGB (1.0 SAR) · costPerGBMult · consumed GB, where consumed = min(need, provided) |
| Activation | eSIM 2 SAR if eSIM is usable, else physical SIM 6 SAR |
| Support | {0, 1, 3, 7} SAR · (1.5 − literacy) · (2 − supportAvailability) |
| Features | multilingual 1.5 + accessibility 1.0 + spending cap 0.4 SAR |
| Fees | 2.5% of revenue |

Market contribution is Σ_i Σ_j P_ij·(revenue − cost), reported per 1,000 twins. **Contribution is not profit.** Fixed, spectrum, marketing, acquisition and tax costs are excluded. The design-point margin used by constraint C10 assumes 80% allowance utilisation and literacy 0.5.

## 6. Metrics

- **Adoption:** expected share choosing the candidate.
- **Affordable share:** share of twins with c/b ≤ 1 for the candidate.
- **Plan fit:** s·r^−½·(1 − 0.5w), probability-weighted over adopters.
- **Exhaustion rate:** share of adopters with s < 1.
- **Activation success assumption:** clamp(1 − 0.25f, 0.5, 1), or 0 if incompatible.
- **Satisfaction proxy:** 0.45s + 0.3·fit + 0.25·activation.
- **Group adoption:** probability that a multi-member group chooses the candidate.
- **Experience simulation:** daily usage with log-normal noise (sd 0.35), congestion events, activation failure on day 1, and exhaustion with a 60% top-up propensity (15 SAR / 5 GB, illustrative).

## 7. RADAR statistics

Per-twin severities are measured against the best-utility catalog offer; thresholds are in `needs.js`.

| Output | Definition |
|---|---|
| Frequency | Share of twins affected |
| Severity | Mean severity among affected twins |
| Opportunity | frequency × severity |
| Interval | 90% percentile bootstrap (200 resamples) |
| Contributing variables | Standardised mean differences between affected and unaffected twins, kept where \|SMD\| ≥ 0.2 |
| Segment lift | Subgroup frequency ÷ overall frequency |
| Segmentation | k-means++ (k = 4) on 7 z-scored features |

## 8. EVOLUTION (MIRAYA-EVO 1.0.0)

- **Genome:** price (real); pool or data (real); max group size (int); allocation (cat); validity (cat); eSIM, physical SIM, multilingual, accessibility, spending cap (bool); support (cat).
- **Objectives (maximise):** adoption, contribution, affordable share, adoption under the adverse composite (congestion 0.7, competitor −20%, demand +20%), and adoption among low-literacy twins.
- **Selection:** NSGA-II with Deb's constraint domination (feasible ≻ infeasible; fewer violations ≻ more), crowding distance and binary tournament.
- **Variation:** SBX crossover (η = 15) for reals, uniform crossover otherwise, and typed mutation at rate 1.5/L.
- **Archive and cache:** all feasible evaluations are archived; the final front is the non-dominated subset of the archive. Evaluations are cached by genome.
- **Stopping:** the first of max generations, evaluation budget, time limit (a safety guard) or the Pareto archive staying unchanged for 4 generations.
- **Baseline:** uniform random search with the same number of feasible evaluations, compared by 2-D hypervolume on min–max-normalised adoption × contribution.

## 9. TRUTH (MIRAYA-TRUTH 1.0.0)

- **Variability:** R independently seeded cohorts (default 5, capped at 1,500 twins), reporting mean, sd, min, max, p05 and p95. Labelled *simulation variability, not a real-world prediction interval*.
- **Sensitivity:** one-at-a-time ±25% on nine parameters, using the same cohort subsample and draws.
- **Coverage and disparity:** subgroups with n < 30 are flagged. The disparity gap is max − min adoption among subgroups with n ≥ 30.
- **Hold:** `hold = (no REAL_WORLD_OBSERVATION or VALIDATED_EXPERIMENT evidence registered)`. The hold cannot be overridden, and commercial authorization is never issued.
- **Research priority:** (0.35·sensitivity + 0.2·uncertainty + 0.25·affected population + 0.2·decision impact) / effort^0.3, each normalised.

## 10. Reproducibility

Core results hash = FNV-1a hash of rounded core outputs: cohort hash, needs, candidate configuration, scenario metrics, ARENA stressed adoptions, Pareto values and TRUTH status. Equal config, seed and parameter version produce an equal hash. Timestamps and timings are excluded.

---

## Customer digital twin schema
See `docs/architecture.md` §6. Field ranges: budget > 0 SAR; priceSens, digitalLiteracy, reliabilityPref, roamingNeed, brandLoyalty, switchingCost, riskTolerance, decisionUncertainty, competitorSensitivity, sharePreference ∈ [0, 1]; activationTolerance ∈ [0.4, 2]; tripDays ∈ preset bounds; device ∈ {smartphone_high, smartphone_mid, basic}.

## Product configuration schema & constraints
See `docs/architecture.md` §7. Constraints C01–C13 are listed in the Model Inspector and in `src/core/products.js`. They cover price range, data validity, group bounds, individual-has-no-pool, activation path, validity options, support enum, multilingual-needs-channel, accessibility-needs-assisted-channel, minimum design-point margin (10%), resource cap (10 GB per line per day), allocation-rule consistency and price floor per line (5 SAR).
