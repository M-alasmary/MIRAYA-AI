// Minimal accessible SVG charts. Every chart ships a caption and a data-table alternative.
import { esc, table } from './dom.js';

export const PALETTE = ['#00D9C5', '#A796FF', '#F5B649', '#5DB8FF', '#FF7A85', '#8FA3BF', '#33D69F', '#E58BFF'];
const fmtDefault = (v) => (Math.abs(v) >= 1000 ? Math.round(v).toLocaleString('en-US') : Math.abs(v) < 1 ? v.toFixed(2) : v.toFixed(1));

function niceMax(v) { if (v <= 0) return 1; const p = 10 ** Math.floor(Math.log10(v)); const m = v / p; return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p; }
function wrap(svg, caption, dataTable, legend = '') {
  return `<figure class="chart">${svg}${legend}<figcaption>${esc(caption)}</figcaption>${dataTable ? `<details><summary>Data table</summary>${dataTable}</details>` : ''}</figure>`;
}
const legendHtml = (series) => `<div class="legend">${series.map((s, i) => `<span><i style="background:${s.color || PALETTE[i]}"></i>${esc(s.name)}</span>`).join('')}</div>`;

/** Grouped vertical bar chart. categories: string[], series: [{name, values[], color}] */
export function barChart({ categories, series, caption, yFmt = fmtDefault, height = 240, yLabel = '', min = 0 }) {
  const W = 640, H = height, L = 52, R = 10, T = 14, B = 54;
  const all = series.flatMap((s) => s.values);
  const maxV = niceMax(Math.max(...all, 1e-9)), minV = Math.min(min, ...all);
  const y = (v) => T + (H - T - B) * (1 - (v - minV) / (maxV - minV || 1));
  const bw = (W - L - R) / categories.length; const inner = Math.min(42, (bw * 0.78) / series.length);
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = minV + ((maxV - minV) * k) / 4; g += `<g class="grid"><line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/></g><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${esc(yFmt(v))}</text>`; }
  categories.forEach((c, i) => {
    const x0 = L + i * bw + (bw - inner * series.length) / 2;
    series.forEach((s, j) => {
      const v = s.values[i] ?? 0; const yv = y(Math.max(v, minV)), y0 = y(Math.max(0, minV));
      g += `<rect x="${x0 + j * inner}" y="${Math.min(yv, y0)}" width="${inner - 2}" height="${Math.max(1, Math.abs(y0 - yv))}" rx="2" fill="${s.color || PALETTE[j]}"><title>${esc(`${c} — ${s.name}: ${yFmt(v)}`)}</title></rect>`;
    });
    const maxChars = Math.max(6, Math.floor(bw / 6.4));
    const lab = String(c).length > maxChars ? String(c).slice(0, maxChars - 1) + '…' : c;
    g += `<text x="${L + i * bw + bw / 2}" y="${H - B + 16}" text-anchor="middle">${esc(lab)}</text>`;
  });
  if (yLabel) g += `<text x="12" y="${T + 4}" >${esc(yLabel)}</text>`;
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(caption)}"><g class="axis"><line x1="${L}" x2="${W - R}" y1="${y(Math.max(0, minV))}" y2="${y(Math.max(0, minV))}"/></g>${g}</svg>`;
  const dt = table(['Category', ...series.map((s) => ({ label: s.name, num: true }))], categories.map((c, i) => [c, ...series.map((s) => yFmt(s.values[i] ?? 0))]));
  return wrap(svg, caption, dt, series.length > 1 ? legendHtml(series) : '');
}

/** Histogram from {x0,x1,count}[] */
export function histogramChart({ bins, caption, xFmt = fmtDefault, color = PALETTE[0], height = 200 }) {
  const W = 640, H = height, L = 44, R = 10, T = 10, B = 34;
  const maxC = niceMax(Math.max(...bins.map((b) => b.count), 1));
  const bw = (W - L - R) / bins.length; let g = '';
  for (let k = 0; k <= 4; k++) { const v = (maxC * k) / 4, yy = T + (H - T - B) * (1 - v / maxC); g += `<g class="grid"><line x1="${L}" x2="${W - R}" y1="${yy}" y2="${yy}"/></g><text x="${L - 6}" y="${yy + 4}" text-anchor="end">${Math.round(v)}</text>`; }
  bins.forEach((b, i) => {
    const h = (H - T - B) * (b.count / maxC);
    g += `<rect x="${L + i * bw + 1}" y="${H - B - h}" width="${bw - 2}" height="${Math.max(0, h)}" fill="${color}" rx="1"><title>${esc(`${xFmt(b.x0)}–${xFmt(b.x1)}: ${b.count}`)}</title></rect>`;
    if (i % Math.ceil(bins.length / 6) === 0) g += `<text x="${L + i * bw}" y="${H - B + 16}">${esc(xFmt(b.x0))}</text>`;
  });
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(caption)}">${g}</svg>`;
  return wrap(svg, caption, table(['Range', { label: 'Count', num: true }], bins.map((b) => [`${xFmt(b.x0)} – ${xFmt(b.x1)}`, b.count])));
}

/** Scatter: points [{x,y,id,label,color,size,highlight}] */
export function scatterChart({ points, caption, xLabel, yLabel, xFmt = fmtDefault, yFmt = fmtDefault, height = 320, onClickAttr = 'data-point', selectedId = null }) {
  const W = 640, H = height, L = 60, R = 16, T = 30, B = 46;
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const pad = (a, b) => { const d = (b - a) || Math.abs(a) * 0.1 || 1; return [a - d * 0.08, b + d * 0.08]; };
  const [x0, x1] = pad(Math.min(...xs), Math.max(...xs)), [y0, y1] = pad(Math.min(...ys), Math.max(...ys));
  const X = (v) => L + (W - L - R) * ((v - x0) / (x1 - x0)), Y = (v) => T + (H - T - B) * (1 - (v - y0) / (y1 - y0));
  let g = '';
  for (let k = 0; k <= 4; k++) {
    const vx = x0 + ((x1 - x0) * k) / 4, vy = y0 + ((y1 - y0) * k) / 4;
    g += `<g class="grid"><line x1="${X(vx)}" x2="${X(vx)}" y1="${T}" y2="${H - B}"/><line x1="${L}" x2="${W - R}" y1="${Y(vy)}" y2="${Y(vy)}"/></g>`;
    g += `<text x="${X(vx)}" y="${H - B + 16}" text-anchor="middle">${esc(xFmt(vx))}</text><text x="${L - 6}" y="${Y(vy) + 4}" text-anchor="end">${esc(yFmt(vy))}</text>`;
  }
  for (const p of points) {
    const sel = p.id === selectedId;
    g += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${(p.size || 5) + (sel ? 3 : 0)}" fill="${p.color || PALETTE[0]}" fill-opacity="${p.dim ? 0.25 : 0.9}" stroke="${sel ? '#F4F7FA' : p.highlight ? '#F4F7FA' : 'none'}" stroke-width="${sel ? 2.5 : 1.2}" ${p.id ? `${onClickAttr}="${esc(p.id)}" tabindex="0" role="button" style="cursor:pointer"` : ''}><title>${esc(p.label || p.id || '')}</title></circle>`;
  }
  g += `<text x="${(L + W - R) / 2}" y="${H - 8}" text-anchor="middle">${esc(xLabel)}</text><text x="4" y="12">${esc(yLabel)}</text>`;
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(caption)}">${g}</svg>`;
  return wrap(svg, caption, table(['Point', { label: xLabel, num: true }, { label: yLabel, num: true }], points.map((p) => [p.label || p.id, xFmt(p.x), yFmt(p.y)])));
}

/** Multi-series line chart over x categories. */
export function lineChart({ xs, series, caption, yFmt = fmtDefault, height = 220, xLabel = '' }) {
  const W = 640, H = height, L = 56, R = 12, T = 12, B = 40;
  const all = series.flatMap((s) => s.values); const mn = Math.min(...all), mx = Math.max(...all);
  const lo = mn - (mx - mn) * 0.1, hi = mx + (mx - mn) * 0.1 || mx + 1;
  const X = (i) => L + (W - L - R) * (xs.length > 1 ? i / (xs.length - 1) : 0.5), Y = (v) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = lo + ((hi - lo) * k) / 4; g += `<g class="grid"><line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/></g><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${esc(yFmt(v))}</text>`; }
  xs.forEach((x, i) => { if (i % Math.ceil(xs.length / 10) === 0) g += `<text x="${X(i)}" y="${H - B + 16}" text-anchor="middle">${esc(x)}</text>`; });
  series.forEach((s, j) => {
    const c = s.color || PALETTE[j];
    g += `<polyline fill="none" stroke="${c}" stroke-width="2" points="${s.values.map((v, i) => `${X(i)},${Y(v)}`).join(' ')}"/>`;
    s.values.forEach((v, i) => { g += `<circle cx="${X(i)}" cy="${Y(v)}" r="3" fill="${c}"><title>${esc(`${s.name} @ ${xs[i]}: ${yFmt(v)}`)}</title></circle>`; });
  });
  if (xLabel) g += `<text x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">${esc(xLabel)}</text>`;
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(caption)}">${g}</svg>`;
  return wrap(svg, caption, table([xLabel || 'x', ...series.map((s) => ({ label: s.name, num: true }))], xs.map((x, i) => [x, ...series.map((s) => yFmt(s.values[i]))])), legendHtml(series));
}

/** Heatmap rows × cols of values in [0, 1]. */
export function heatmap({ rows, cols, values, caption, fmt = (v) => `${(v * 100).toFixed(0)}%` }) {
  const cw = Math.max(70, Math.min(110, 560 / cols.length)), rh = 26, L = 200, T = 56;
  const W = L + cw * cols.length + 8, H = T + rh * rows.length + 6;
  const mx = Math.max(1e-9, ...values.flat());
  let g = '';
  cols.forEach((c, j) => { g += `<text x="${L + j * cw + cw / 2}" y="${T - 10}" text-anchor="middle" transform="rotate(-18 ${L + j * cw + cw / 2} ${T - 10})">${esc(String(c).replace(/_/g, ' ').slice(0, 18))}</text>`; });
  rows.forEach((r, i) => {
    g += `<text x="${L - 8}" y="${T + i * rh + 17}" text-anchor="end">${esc(String(r).replace(/_/g, ' ').toLowerCase())}</text>`;
    cols.forEach((c, j) => {
      const v = values[i][j] ?? 0; const a = 0.08 + 0.85 * (v / mx);
      g += `<rect x="${L + j * cw + 1}" y="${T + i * rh + 1}" width="${cw - 2}" height="${rh - 2}" rx="3" fill="rgba(0,217,197,${a.toFixed(3)})"><title>${esc(`${r} × ${c}: ${fmt(v)}`)}</title></rect><text x="${L + j * cw + cw / 2}" y="${T + i * rh + 17}" text-anchor="middle" style="fill:${a > 0.55 ? '#04201d' : '#EEF2F7'}">${esc(fmt(v))}</text>`;
    });
  });
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(caption)}">${g}</svg>`;
  return wrap(svg, caption, table(['', ...cols.map((c) => ({ label: c, num: true }))], rows.map((r, i) => [r, ...cols.map((_, j) => fmt(values[i][j] ?? 0))])));
}

/** Tornado: rows [{label, low, high, base}] */
export function tornado({ rows, base, caption, fmt = fmtDefault }) {
  const W = 640, rh = 26, L = 150, R = 60, T = 18, H = T + rows.length * rh + 26;
  const all = rows.flatMap((r) => [r.low, r.high, base]); const mn = Math.min(...all), mx = Math.max(...all); const span = (mx - mn) || 1;
  const X = (v) => L + (W - L - R) * ((v - mn) / span);
  let g = `<line x1="${X(base)}" x2="${X(base)}" y1="${T - 6}" y2="${H - 20}" stroke="#F4F7FA" stroke-dasharray="3 3"/><text x="${X(base)}" y="${T - 8}" text-anchor="middle">base ${esc(fmt(base))}</text>`;
  rows.forEach((r, i) => {
    const y = T + i * rh;
    g += `<text x="${L - 8}" y="${y + 16}" text-anchor="end">${esc(r.label)}</text>`;
    g += `<rect x="${Math.min(X(r.low), X(base))}" y="${y + 4}" width="${Math.abs(X(r.low) - X(base))}" height="${rh - 8}" fill="${PALETTE[4]}"><title>${esc(`${r.label} −25%: ${fmt(r.low)}`)}</title></rect>`;
    g += `<rect x="${Math.min(X(r.high), X(base))}" y="${y + 4}" width="${Math.abs(X(r.high) - X(base))}" height="${rh - 8}" fill="${PALETTE[0]}"><title>${esc(`${r.label} +25%: ${fmt(r.high)}`)}</title></rect>`;
  });
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(caption)}">${g}</svg>`;
  return wrap(svg, caption, table(['Parameter', { label: '−25%', num: true }, { label: '+25%', num: true }], rows.map((r) => [r.label, fmt(r.low), fmt(r.high)])), legendHtml([{ name: 'parameter −25%', color: PALETTE[4] }, { name: 'parameter +25%', color: PALETTE[0] }]));
}

/** Range plot for variability: rows [{label, min, p05, mean, p95, max}] */
export function rangePlot({ rows, caption, fmt = fmtDefault }) {
  const W = 640, rh = 34, L = 150, R = 30, T = 10, H = T + rows.length * rh + 10;
  const mn = Math.min(...rows.map((r) => r.min)), mx = Math.max(...rows.map((r) => r.max)); const span = (mx - mn) || Math.abs(mx) * 0.1 || 1;
  const X = (v) => L + (W - L - R) * ((v - (mn - span * 0.1)) / (span * 1.2));
  let g = '';
  rows.forEach((r, i) => {
    const y = T + i * rh + rh / 2;
    g += `<text x="${L - 8}" y="${y + 4}" text-anchor="end">${esc(r.label)}</text><line x1="${X(r.min)}" x2="${X(r.max)}" y1="${y}" y2="${y}" stroke="#8FA3BF"/><rect x="${X(r.p05)}" y="${y - 7}" width="${Math.max(2, X(r.p95) - X(r.p05))}" height="14" fill="rgba(0,217,197,.35)" stroke="#00D9C5"/><circle cx="${X(r.mean)}" cy="${y}" r="4" fill="#F4F7FA"><title>${esc(`${r.label}: mean ${fmt(r.mean)}, range ${fmt(r.min)}–${fmt(r.max)}`)}</title></circle>`;
  });
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(caption)}">${g}</svg>`;
  return wrap(svg, caption, table(['Metric', { label: 'min', num: true }, { label: 'p05', num: true }, { label: 'mean', num: true }, { label: 'p95', num: true }, { label: 'max', num: true }], rows.map((r) => [r.label, fmt(r.min), fmt(r.p05), fmt(r.mean), fmt(r.p95), fmt(r.max)])));
}
