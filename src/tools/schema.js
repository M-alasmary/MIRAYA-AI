// Minimal strict JSON-schema validator for MIRAYA tool arguments (subset: type, enum, min/max, items, required, additionalProperties:false).
export function validate(schema, value, path = 'arguments') {
  const errors = [];
  const t = schema.type;
  const typeOf = (v) => (Array.isArray(v) ? 'array' : v === null ? 'null' : Number.isInteger(v) ? 'integer' : typeof v);
  const vt = typeOf(value);
  const ok = t === undefined || t === vt || (t === 'number' && vt === 'integer');
  if (!ok) { errors.push(`${path}: expected ${t}, got ${vt}`); return errors; }
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${path}: must be one of ${schema.enum.join(', ')}`);
  if ((t === 'number' || t === 'integer')) {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path}: must be ≥ ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path}: must be ≤ ${schema.maximum}`);
  }
  if (t === 'string') {
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push(`${path}: longer than ${schema.maxLength}`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${path}: invalid format`);
  }
  if (t === 'array') {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path}: needs ≥ ${schema.minItems} items`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${path}: needs ≤ ${schema.maxItems} items`);
    if (schema.items) value.forEach((v, i) => errors.push(...validate(schema.items, v, `${path}[${i}]`)));
  }
  if (t === 'object') {
    const props = schema.properties || {};
    for (const r of schema.required || []) if (!(r in value)) errors.push(`${path}.${r}: required`);
    for (const [k, v] of Object.entries(value)) {
      if (!props[k]) { if (schema.additionalProperties === false) errors.push(`${path}.${k}: unknown argument`); continue; }
      errors.push(...validate(props[k], v, `${path}.${k}`));
    }
  }
  return errors;
}
