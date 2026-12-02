// MIRAYA Core — Institutional Memory Engine: append-only, versioned experiment store
// Records are immutable once saved. Synthetic findings, external context and approved evidence are kept in
// separate collections. Storage is pluggable (browser localStorage, or in-memory for tests / Node).
import { hashValue } from './rng.js';

export const MEMORY_VERSION = 'memory-1.0.0';
export const MAX_RECORDS = 40;

export class MemoryAdapter { constructor() { this.m = new Map(); } getItem(k) { return this.m.has(k) ? this.m.get(k) : null; } setItem(k, v) { this.m.set(k, String(v)); } removeItem(k) { this.m.delete(k); } }

const KEYS = { experiments: 'miraya.memory.experiments.v1', evidence: 'miraya.memory.evidence.v1', context: 'miraya.memory.context.v1', audit: 'miraya.memory.audit.v1' };

export class ExperimentStore {
  constructor(adapter = new MemoryAdapter()) { this.a = adapter; }
  _read(key) { try { const v = this.a.getItem(key); const parsed = v ? JSON.parse(v) : []; return Array.isArray(parsed) ? parsed : []; } catch { return []; } }
  _write(key, arr) { this.a.setItem(key, JSON.stringify(arr)); }
  list() { return this._read(KEYS.experiments).map((r) => ({ ...r })); }
  get(id) { return this.list().find((r) => r.experimentId === id) || null; }
  findByPreset(preset) { return this.list().filter((r) => r.preset === preset); }
  /** Append a record. Refuses to overwrite (immutability) and refuses when full (no silent deletion). */
  save(record) {
    const all = this._read(KEYS.experiments);
    if (all.some((r) => r.experimentId === record.experimentId)) throw new Error(`Experiment ${record.experimentId} already exists; records are immutable.`);
    if (all.length >= MAX_RECORDS) throw new Error(`Institutional memory is full (${MAX_RECORDS} records). Export and delete older experiments explicitly in Settings.`);
    const sealed = { ...record, memoryVersion: MEMORY_VERSION, integrity: hashValue(record) };
    all.push(sealed); this._write(KEYS.experiments, all); this.audit('EXPERIMENT_SAVED', { experimentId: record.experimentId });
    return sealed;
  }
  verify(id) { const r = this.get(id); if (!r) return null; const { integrity, memoryVersion, ...rest } = r; return hashValue(rest) === integrity; }
  /** Explicit, user-initiated deletion only (audited). */
  delete(id) { const all = this._read(KEYS.experiments); const next = all.filter((r) => r.experimentId !== id); this._write(KEYS.experiments, next); this.audit('EXPERIMENT_DELETED', { experimentId: id }); return all.length - next.length; }
  /** Retrieval for agents: most recent same-preset experiment's preference pick, plus recurring reasons. */
  digestFor(preset) {
    const prior = this.findByPreset(preset).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    if (!prior.length) return null;
    const last = prior[0];
    const pick = last.offers?.find((o) => o.role === 'preference_pick');
    return { experimentId: last.experimentId, config: pick?.config || null, priorExperiments: prior.length, lastTopNeeds: (last.needs || []).slice(0, 3).map((n) => n.code) };
  }
  // Separate evidence collections (never merged with synthetic findings)
  listEvidence() { return this._read(KEYS.evidence); }
  addEvidence(e) {
    const allowed = ['REAL_WORLD_OBSERVATION', 'VALIDATED_EXPERIMENT', 'SYNTHETIC_FIXTURE'];
    if (!allowed.includes(e.evidenceClass)) throw new Error('Unsupported evidence class.');
    if (e.provenance === 'synthetic-fixture' && e.evidenceClass !== 'SYNTHETIC_FIXTURE') throw new Error('Synthetic fixtures cannot be registered as real-world evidence.');
    const all = this._read(KEYS.evidence); if (all.some((x) => x.id === e.id)) return all.find((x) => x.id === e.id);
    const rec = { ...e, registeredAt: new Date().toISOString() }; all.push(rec); this._write(KEYS.evidence, all); this.audit('EVIDENCE_REGISTERED', { id: e.id, evidenceClass: e.evidenceClass }); return rec;
  }
  audit(action, details) { const log = this._read(KEYS.audit); log.push({ at: new Date().toISOString(), action, details }); this._write(KEYS.audit, log.slice(-500)); }
  auditLog() { return this._read(KEYS.audit); }
  clearAll() { for (const k of Object.values(KEYS)) this.a.removeItem(k); }
}

/** In-session cache for identical deterministic computations. */
export class ResultCache {
  constructor(limit = 8) { this.limit = limit; this.m = new Map(); this.hits = 0; this.misses = 0; }
  get(key) { if (this.m.has(key)) { this.hits++; const v = this.m.get(key); this.m.delete(key); this.m.set(key, v); return v; } this.misses++; return undefined; }
  set(key, v) { this.m.set(key, v); if (this.m.size > this.limit) this.m.delete(this.m.keys().next().value); }
}
