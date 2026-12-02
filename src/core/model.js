// MIRAYA Core — behavioral model parameters (MIRAYA-BHV) and illustrative cost model (MIRAYA-FIN)
// Every coefficient here is an ILLUSTRATIVE ASSUMPTION. None has been calibrated on real customer data.

export const CORE_VERSION = '1.0.0';
export const BEHAVIORAL_MODEL_ID = 'MIRAYA-BHV';

/** Languages covered when an offer enables "multilingual onboarding". Hausa and Swahili are deliberately absent. */
export const MULTILINGUAL_PACK = Object.freeze(['ar', 'en', 'ur', 'hi', 'bn', 'id', 'ms', 'fr', 'tr', 'fa', 'ru']);

export const LANGUAGE_NAMES = Object.freeze({
  ar: 'Arabic', en: 'English', ur: 'Urdu', hi: 'Hindi', bn: 'Bengali', id: 'Indonesian', ms: 'Malay',
  fr: 'French', tr: 'Turkish', fa: 'Persian', ru: 'Russian', ha: 'Hausa', sw: 'Swahili', tl: 'Filipino',
});

export const DEFAULT_PARAMS = Object.freeze({
  modelId: BEHAVIORAL_MODEL_ID,
  modelVersion: '1.0.0',
  beta: Object.freeze({
    price: 2.0,          // weight on cost-to-budget ratio (scaled by individual price sensitivity)
    overBudget: 3.0,     // additional penalty per unit of cost above budget
    data: 1.5,           // weight on data sufficiency shortfall
    excess: 0.25,        // diminishing value of surplus data
    validity: 0.8,       // inconvenience per extra renewal
    waste: 0.4,          // penalty on unused validity
    lang: 1.3,           // onboarding-language mismatch
    access: 1.1,         // missing accessibility support for customers who need it
    activation: 1.0,     // activation friction
    deviceIncompat: 6.0, // no compatible activation path (effectively excludes the offer)
    reliability: 1.2,    // modeled congestion concern
    group: 0.9,          // shared-connectivity convenience for group members
    groupMismatch: 1.2,  // group size outside the product's supported range
    predictability: 0.5, // value of a spending cap for risk-averse customers
    loyalty: 0.6,        // incumbent plan loyalty (residents)
    switching: 0.8,      // switching cost (residents)
    delay: 1.0,          // base disutility of postponing a decision
    fallbackAsc: -0.3,   // alternative-specific constant for roaming/Wi-Fi fallback
    roamingNeed: 1.0,    // how strongly unmet roaming need penalises the fallback
  }),
  cost: Object.freeze({
    perGB: 1.0,            // SAR per GB actually consumed (modeled connectivity cost)
    simActivation: 6.0,    // SAR per physical SIM line
    esimActivation: 2.0,   // SAR per eSIM line
    multilingual: 1.5,     // SAR per line for multilingual onboarding
    accessibility: 1.0,    // SAR per line for accessibility support
    spendingCap: 0.4,      // SAR per line for spending-cap tooling
    support: Object.freeze({ none: 0, digital: 1, hotline: 3, in_person: 7 }), // SAR per line, scaled by literacy
    paymentFeePct: 0.025,  // share of revenue
  }),
  policy: Object.freeze({
    minMarginPct: 0.10,    // declared commercial policy: design-point contribution margin
    maxDailyGBPerLine: 10, // resource assumption
    minPricePerLine: 5,    // declared illustrative price floor per line
    maxPrice: 5000,
    maxGroupSize: 20,
    validityOptions: Object.freeze([1, 3, 7, 10, 14, 15, 21, 30, 45, 60, 90]),
  }),
});

/** Prior uncertainty of each parameter (1 = narrow, 3 = wide) used by TRUTH research prioritisation. */
export const PARAM_UNCERTAINTY = Object.freeze({
  'beta.price': 3, 'beta.data': 2, 'beta.lang': 3, 'beta.activation': 3, 'beta.group': 3,
  'beta.reliability': 2, 'beta.fallbackAsc': 3, 'beta.access': 2, 'cost.perGB': 2, 'beta.validity': 2,
});

export function cloneParams(p = DEFAULT_PARAMS) { return JSON.parse(JSON.stringify(p)); }

/** Read / write a dotted parameter path, e.g. "beta.price". Returns a new params object on set. */
export function getParam(params, path) { return path.split('.').reduce((o, k) => (o == null ? o : o[k]), params); }
export function withParam(params, path, value) {
  const p = cloneParams(params); const keys = path.split('.'); let o = p;
  for (let i = 0; i < keys.length - 1; i++) o = o[keys[i]];
  o[keys[keys.length - 1]] = value; return p;
}

export const MODEL_EQUATIONS = Object.freeze({
  utility: 'U_ij = A_ij + D_ij + V_ij + L_ij + X_ij + F_ij + R_ij + G_ij + P_ij + S_ij',
  affordability: 'A_ij = -β_price·τ_i·σ_i·(c_ij / b_i) − β_over·max(0, c_ij / b_i − 1)',
  data: 'D_ij = β_data·τ_i·3·(s_ij − 1) + β_excess·ln(1 + min(e_ij, 2))',
  validity: 'V_ij = −β_validity·0.7·(r_ij − 1) − β_waste·w_ij',
  language: 'L_ij = −β_lang·τ_i·(1 − 0.6·λ_i) if onboarding language unsupported, else 0',
  accessibility: 'X_ij = −β_access if accessibility needed and not offered, else 0',
  activation: 'F_ij = −β_deviceIncompat if no compatible path, else −β_activation·f_ij / α_i',
  reliability: 'R_ij = −β_reliability·ρ_i·κ_j',
  group: 'G_ij = β_group·τ_i·π_i (group offer, size fits) − β_groupMismatch·0.5 (size outside range)',
  predictability: 'P_ij = β_predictability·(1 − θ_i) if spending cap',
  switching: 'S_ij = residents: retain +β_loyalty·ℓ_i + β_switching·k_i; competitor −β_switching·k_i; own new plan −0.4·β_switching·k_i',
  choice: 'P(i chooses j) = exp(U_ij) / Σ_k exp(U_ik)  (computed via log-sum-exp)',
  group_choice: 'Group stage: V_g = Σ_m w_m·U_mg ; V_ind = Σ_m w_m·ln Σ_k∈I exp(U_mk) ; P(g) = exp(V_g) / (Σ_g′ exp(V_g′) + exp(V_ind))',
  contribution: 'Contribution = Revenue − Connectivity cost − Activation cost − Support cost − Feature costs − Payment fees',
});
