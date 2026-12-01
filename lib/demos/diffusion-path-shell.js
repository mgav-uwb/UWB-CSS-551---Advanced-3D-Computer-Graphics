// diffusion-path-shell: view e of the diffusion-path lab, "Digits on the shell". Each of the 2,000 training digits is noised to time t with
// its own fixed noise and drawn at its true distance from the all-zero image (the radius), in the direction its noised image takes in the
// digits' two main directions of variation (the angle: principal component analysis, a flat shadow of 400 directions); 400 pure-noise
// images in light gray. Hover or click a dot: its picture, the dot drawn beside it on the page and how far apart the two really are, and
// its nearest training digit. The math, the noise and the numbers are those of tools/gen-lecture-figures-shell.mjs, figure 3
// (textbook/figures/diff-shell-digits.svg, in L17): Marcel, 2026-12-01, "radius stays distance, angle is from PCA".
import { alphaBar } from '../core/diffusion.js';
import { D, needs, digits } from './diffusion-path-core.js';
import { AXIS0, AXIS1 } from './diffusion-path-shell-axes.js';
import {
  text, f, areaOf, head, INK, isNarrow, segmented, once, el, setupOverlay, leaveOverlay, paintWith, overlayFor, paintLoading, loadingExplain, drawDigit,
} from './diffusion-path-draw.js';

/** the class colours of the course's figures (tools/textbook-fig-helpers.mjs, CLASS10) */
export const CLASS10 = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#7f7f7f', '#bcbd22', '#17becf'];
export const NOISE_GRAY = '#c9cdd5';
export const N_NOISE = 400;
export const NOISE_ID = 10000;     // a dot's id: a training digit's index, or NOISE_ID + k for noise image k; -1 for none
export const RANGE = 23;           // the plot spans -23 to 23 on both axes
const NOISE_SEED = 401, EPS_SEED = 409;

/** the figure generator's random numbers (tools/gen-lecture-figures-shell.mjs, rng): a linear congruential generator and Box-Muller */
function gaussOf(seed) {
  let s = seed >>> 0;
  const u = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
  return () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
}

/** the digits the figure draws: 50 of each class (the set is interleaved, label = index mod 10, so every fourth run of ten) */
export const inFigure = (i) => Math.floor(i / 10) % 4 === 0;
export const isNoise = (id) => id >= NOISE_ID;

let base = null;
/** what does not depend on t, once per dataset: the digits in double precision, their mean, each digit's noise and the dot products */
export function shellBase() {
  const data = digits();
  if (!data) return null;
  if (base?.data === data) return base;
  const n = data.n, y = data.y;
  const X = new Float64Array(n * D);
  for (let k = 0; k < n * D; k++) X[k] = (Math.round(((data.x[k] + 1) / 2) * 255) / 255) * 2 - 1;
  const MU = new Float64Array(D);
  for (let i = 0; i < n; i++) for (let j = 0; j < D; j++) MU[j] += X[i * D + j] / n;
  // each digit's own noise, fixed, so the dots move smoothly with t; and the numbers x_t's length and direction are made of
  const g1 = gaussOf(EPS_SEED), eps = new Float32Array(n * D);
  const xx = new Float64Array(n), xe = new Float64Array(n), ee = new Float64Array(n);
  const c0 = new Float64Array(n), c1 = new Float64Array(n), e0 = new Float64Array(n), e1 = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < D; j++) {
      const e = g1(), x = X[i * D + j], dx = x - MU[j];
      eps[i * D + j] = e;
      xx[i] += x * x; xe[i] += x * e; ee[i] += e * e;
      c0[i] += dx * AXIS0[j]; c1[i] += dx * AXIS1[j]; e0[i] += e * AXIS0[j]; e1[i] += e * AXIS1[j];
    }
  }
  // 400 pure-noise images, at their length, in their direction
  const g2 = gaussOf(NOISE_SEED), noise = new Float64Array(N_NOISE * D);
  const nn = new Float64Array(N_NOISE), nx = new Float64Array(N_NOISE), ny = new Float64Array(N_NOISE);
  for (let k = 0; k < N_NOISE; k++) {
    let q = 0, p0 = 0, p1 = 0;
    for (let j = 0; j < D; j++) { const e = g2(); noise[k * D + j] = e; q += e * e; p0 += e * AXIS0[j]; p1 += e * AXIS1[j]; }
    const r = Math.sqrt(q), th = Math.atan2(p1, p0);
    nn[k] = q; nx[k] = r * Math.cos(th); ny[k] = r * Math.sin(th);
  }
  const shown = [];
  for (let i = 0; i < n; i++) if (inFigure(i)) shown.push(i);
  base = { data, n, y, X, MU, eps, xx, xe, ee, c0, c1, e0, e1, noise, nn, nx, ny, noiseRadius: mean(Array.from(nn, Math.sqrt)), shown };
  atCache.clear(); inspectCache.clear();
  return base;
}
const mean = (a) => { let s = 0; for (const v of a) s += v; return s / a.length; };
const dotRow = (A, i, B, k) => { let s = 0; for (let j = 0; j < D; j++) s += A[i * D + j] * B[k * D + j]; return s; };

const atCache = new Map();
/**
 * The picture at time t: every digit's radius |x_t| and angle, its dot on the page, the mean radius, how often a digit's nearest digit by
 * angle has its class (the generator's rule: the nearer of its two neighbours in angle order), and, for each digit, the noise dot drawn
 * nearest to it on the page and how far apart the two are in 400 numbers.
 */
export function shellAt(t) {
  const B = shellBase();
  const key = t.toFixed(4);
  if (atCache.has(key)) return atCache.get(key);
  const { n, y } = B;
  const a = alphaBar(t), s = Math.sqrt(a), c = Math.sqrt(1 - a);
  const r = new Float64Array(n), th = new Float64Array(n), px = new Float64Array(n), py = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    r[i] = Math.sqrt(Math.max(0, s * s * B.xx[i] + 2 * s * c * B.xe[i] + c * c * B.ee[i]));
    th[i] = Math.atan2(s * B.c1[i] + c * B.e1[i], s * B.c0[i] + c * B.e0[i]);
    px[i] = r[i] * Math.cos(th[i]); py[i] = r[i] * Math.sin(th[i]);
  }
  const order = Array.from({ length: n }, (_, i) => i).sort((p, q) => th[p] - th[q]);
  let same = 0;
  order.forEach((i, k) => {
    const prev = order[(k - 1 + n) % n], next = order[(k + 1) % n];
    const nb = Math.abs(th[prev] - th[i]) < Math.abs(th[next] - th[i]) ? prev : next;
    if (y[nb] === y[i]) same++;
  });
  let pageSum = 0, realSum = 0, realMin = Infinity;
  for (let i = 0; i < n; i++) {
    let best = -1, bd = Infinity;
    for (let k = 0; k < N_NOISE; k++) { const dx = B.nx[k] - px[i], dy = B.ny[k] - py[i], d = dx * dx + dy * dy; if (d < bd) { bd = d; best = k; } }
    const cross = s * dotRow(B.X, i, B.noise, best) + c * dotRow(B.eps, i, B.noise, best);
    const real = Math.sqrt(Math.max(0, r[i] * r[i] + B.nn[best] - 2 * cross));
    pageSum += Math.sqrt(bd); realSum += real; realMin = Math.min(realMin, real);
  }
  const out = { t, a, s, c, r, th, px, py, radius: mean(r), same: same / n, gap: { page: pageSum / n, real: realSum / n, realMin } };
  atCache.set(key, out);
  if (atCache.size > 24) atCache.delete(atCache.keys().next().value);
  return out;
}

/** a dot's place on the page and its 400 numbers at time t */
export function pointOf(id, S) {
  const B = shellBase();
  if (isNoise(id)) { const k = id - NOISE_ID; return { x: B.nx[k], y: B.ny[k], r: Math.sqrt(B.nn[k]) }; }
  return { x: S.px[id], y: S.py[id], r: S.r[id] };
}
export function vecOf(id, S) {
  const B = shellBase(), v = new Float64Array(D);
  if (isNoise(id)) { const k = id - NOISE_ID; for (let j = 0; j < D; j++) v[j] = B.noise[k * D + j]; return v; }
  for (let j = 0; j < D; j++) v[j] = S.s * B.X[id * D + j] + S.c * B.eps[id * D + j];
  return v;
}
const validId = (id, B) => Number.isInteger(id) && ((id >= 0 && id < B.n) || (id >= NOISE_ID && id < NOISE_ID + N_NOISE));

/** the dots on the page: the figure's 500 digits (or one class's 50 of them) and the 400 noise images */
export function drawnIds(cls) {
  const B = shellBase(), ids = [];
  for (let k = 0; k < N_NOISE; k++) ids.push(NOISE_ID + k);
  for (const i of B.shown) if (cls === 'all' || String(B.y[i]) === String(cls)) ids.push(i);
  return ids;
}

const inspectCache = new Map();
/**
 * What a picked dot is: its picture at time t and its length; the dot drawn nearest to it on the page, how far apart the two are on the
 * page and in 400 numbers; its nearest training digit (another digit, for a digit) and the distance to it.
 */
export function inspect(id, t, cls) {
  const B = shellBase();
  if (!validId(id, B)) return null;
  const key = `${id}|${t.toFixed(4)}|${cls}`;
  if (inspectCache.has(key)) return inspectCache.get(key);
  const S = shellAt(t), P = pointOf(id, S), v = vecOf(id, S);
  let best = -1, bd = Infinity;
  for (const o of drawnIds(cls)) {
    if (o === id) continue;
    const Q = pointOf(o, S), d = Math.hypot(Q.x - P.x, Q.y - P.y);
    if (d < bd) { bd = d; best = o; }
  }
  const w = vecOf(best, S);
  let apart = 0; for (let j = 0; j < D; j++) apart += (v[j] - w[j]) ** 2;
  let near = -1, nd = Infinity;
  for (let i = 0; i < B.n; i++) {
    if (i === id) continue;
    let q = 0; for (let j = 0; j < D && q < nd; j++) q += (v[j] - B.X[i * D + j]) ** 2;
    if (q < nd) { nd = q; near = i; }
  }
  const out = {
    id, noise: isNoise(id), label: isNoise(id) ? null : B.y[id], r: P.r, at: P, v,
    page: { id: best, noise: isNoise(best), label: isNoise(best) ? null : B.y[best], onPage: bd, apart: Math.sqrt(apart), at: pointOf(best, S), v: w },
    nearest: { id: near, label: B.y[near], d: Math.sqrt(nd), v: B.X.subarray(near * D, (near + 1) * D) },
  };
  inspectCache.set(key, out);
  if (inspectCache.size > 40) inspectCache.delete(inspectCache.keys().next().value);
  return out;
}
export const dotName = (id, B = shellBase()) => (isNoise(id) ? `noise #${id - NOISE_ID}` : `digit #${id} (a ${B.y[id]})`);

// ---------------------------------------------------------------- the picture

/** the plot square and the inspect area: beside the plot, or under it when that leaves the plot bigger (a slide is tall and narrow) */
export function shellGeo(w, h, ov) {
  const a = areaOf(ov, w, h), nar = isNarrow(w);
  const headH = nar ? 22 : 50, gap = nar ? 10 : 20, under = nar ? 82 : 120;   // under: the inspect row and the legend
  const colW = nar ? 122 : Math.min(320, Math.max(220, a.w * 0.32));
  const beside = Math.min(a.h - headH, a.w - colW - gap), below = Math.min(a.w, a.h - headH - under - 8);
  const row = below > beside + 16;
  const side = Math.max(120, row ? below : beside);
  const plot = { x: a.x, y: a.y + headH, w: side, h: side };
  const col = row ? { x: a.x, y: plot.y + side + 8, w: a.w, h: a.y + a.h - (plot.y + side + 8) }
    : { x: plot.x + side + gap, y: plot.y, w: a.x + a.w - (plot.x + side + gap), h: Math.max(side, a.h - headH) };
  return { a, nar, row, head: { x: a.x, y: a.y, w: a.w }, plot, col };
}
const toPage = (L) => ({ X: (x) => L.plot.x + ((x + RANGE) / (2 * RANGE)) * L.plot.w, Y: (y) => L.plot.y + ((RANGE - y) / (2 * RANGE)) * L.plot.h });

/** the drawn dot nearest to the pointer, within 9 px, or -1 */
export function hitDot(L, S, cls, x, y, pick = -1) {
  const { X, Y } = toPage(L);
  let best = -1, bd = 81;
  const ids = drawnIds(cls);
  if (pick >= 0 && !ids.includes(pick)) ids.push(pick);
  for (const id of ids) { const P = pointOf(id, S), dx = X(P.x) - x, dy = Y(P.y) - y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = id; } }
  return best;
}

function dot(g, x, y, rad, color, alpha = 1) {
  g.globalAlpha = alpha; g.fillStyle = color;
  g.beginPath(); g.arc(x, y, rad, 0, 2 * Math.PI); g.fill();
  g.globalAlpha = 1;
}
function ring(g, x, y, rad, color, width = 2, dash = []) {
  g.strokeStyle = color; g.lineWidth = width; g.setLineDash(dash);
  g.beginPath(); g.arc(x, y, rad, 0, 2 * Math.PI); g.stroke(); g.setLineDash([]);
}

export function paintShell(g, w, h, ov, m, r) {
  if (r.loading) { paintLoading(g, w, h, ov, r.loading); return; }
  const L = shellGeo(w, h, ov), { S } = r, B = shellBase(), { X, Y } = toPage(L), hk = ov?.hoverKey ?? null;
  if (L.nar) head(g, 'Digits on the noise shell', '', L.head, 0);
  else head(g, 'Digits on the noise shell', 'Radius: the true distance from the all-zero image (red). Angle: the digits\' two main directions of variation, a flat shadow of 400 directions. Gray: pure noise.', L.head, 2);
  // the plot: a square, the noise shell at 20 and, when its term is hovered, the digits' mean radius
  const P = L.plot, cx = X(0), cy = Y(0), unit = P.w / (2 * RANGE);
  g.fillStyle = '#0f1117'; g.fillRect(P.x, P.y, P.w, P.h);
  g.strokeStyle = INK.frame; g.lineWidth = 1; g.strokeRect(P.x + 0.5, P.y + 0.5, P.w, P.h);
  g.save(); g.beginPath(); g.rect(P.x, P.y, P.w, P.h); g.clip();
  ring(g, cx, cy, 20 * unit, hk === 'shell' ? INK.cursor : '#3a4152', hk === 'shell' ? 2 : 1, [4, 4]);
  if (hk === 'radius') ring(g, cx, cy, S.radius * unit, INK.cursor, 2, [6, 3]);
  for (let k = 0; k < N_NOISE; k++) dot(g, X(B.nx[k]), Y(B.ny[k]), L.nar ? 1.3 : 1.6, NOISE_GRAY, 0.55);
  for (const i of B.shown) if (m.cls === 'all' || String(B.y[i]) === String(m.cls)) dot(g, X(S.px[i]), Y(S.py[i]), L.nar ? 2 : 2.4, CLASS10[B.y[i]]);
  dot(g, cx, cy, L.nar ? 3 : 3.5, INK.red);
  const id = r.hover >= 0 ? r.hover : m.pick, info = id >= 0 ? inspect(id, m.t, m.cls) : null;
  if (info) {
    const a = { x: X(info.at.x), y: Y(info.at.y) }, b = { x: X(info.page.at.x), y: Y(info.page.at.y) };
    g.strokeStyle = INK.cursor; g.lineWidth = 1.5; g.setLineDash([3, 3]);
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.setLineDash([]);
    if (!info.noise) dot(g, a.x, a.y, L.nar ? 2.4 : 2.8, CLASS10[info.label]);
    ring(g, b.x, b.y, 5, '#e7eaf0', 1.5);
    ring(g, a.x, a.y, 6.5, '#0b0c10', 4); ring(g, a.x, a.y, 6.5, INK.cursor, 2);
  }
  g.restore();
  // the radius scale along the bottom edge
  for (const v of [-20, 0, 20]) text(g, String(v), X(v), P.y + P.h - 5, { size: 10, align: 'center', color: INK.note, halo: false });
  text(g, '20', X(20 / Math.SQRT2) + 3, Y(20 / Math.SQRT2) - 3, { size: 10, color: hk === 'shell' ? INK.cursor : INK.note, halo: false });
  paintColumn(g, L, m, info);
}

/** beside the plot (a column) or under it (a row): the picked dot, the dot beside it on the page, its nearest training digit; then the legend */
function paintColumn(g, L, m, info) {
  const C = L.col, nar = L.nar, side = nar ? 40 : 56, gapY = nar ? 8 : 12, size = nar ? 10.5 : 11;
  let y = C.y;
  const cellW = L.row ? C.w / 3 : C.w;
  const block = (k, title, vec, lines, frame) => {
    const x = L.row ? C.x + k * cellW : C.x, y0 = L.row ? C.y : y;
    text(g, title, x, y0 + 11, { size: nar ? 11 : 12, color: INK.title, weight: 700, halo: false });
    const top = y0 + (nar ? 17 : 19);
    drawDigit(g, vec, { x, y: top, w: side, h: side }, { frame, width: frame === INK.frame ? 1 : 2 });
    lines.forEach((s, j) => text(g, s, x + side + 7, top + 11 + j * 13, { size, color: j === 0 ? '#c7cdda' : INK.axis, halo: false }));
    const bottom = top + Math.max(side, lines.length * 13) + gapY;
    if (L.row) y = Math.max(y, bottom); else y = bottom;
  };
  const who = (x) => (x.noise ? `noise #${x.id - NOISE_ID}` : `#${x.id}, a ${x.label}`);
  if (!info) {
    const hint = L.row ? ['Hover over a dot to see its picture and the dot beside it on the page; click to keep it.']
      : nar ? ['Hover over a dot', 'to see it; click', 'to keep it.'] : ['Hover over a dot to see its picture,', 'the dot beside it on the page and', 'how far apart they really are.', 'Click to keep it.'];
    hint.forEach((s, k) => text(g, s, C.x, y + 12 + k * 14, { size: nar ? 10.5 : 11.5, color: INK.note, halo: false }));
    y += hint.length * 14 + 14;
  } else {
    block(0, nar ? 'picked' : 'the picked dot', info.v, [who(info), `length ${f(info.r, 1)}`], INK.cursor);
    block(1, nar ? 'beside it' : 'beside it on the page', info.page.v, [who(info.page), `page: ${f(info.page.onPage, 1)}`, `in fact: ${f(info.page.apart, 1)}`], '#e7eaf0');
    block(2, nar ? 'nearest digit' : 'nearest training digit', info.nearest.v, [`#${info.nearest.id}, a ${info.nearest.label}`, `${f(info.nearest.d, 1)} away`], INK.frame);
  }
  // the legend: ten class colours, the noise, the all-zero image (one line under the plot, a block in a column)
  const pitch = nar ? 23 : 26;
  if (L.row) {
    if (y + 14 > C.y + C.h + 4) return;
    for (let c = 0; c < 10; c++) { const lx = C.x + 5 + c * pitch; dot(g, lx, y + 2, 4.5, CLASS10[c]); text(g, String(c), lx + 7, y + 6, { size, color: INK.axis, halo: false }); }
    const lx = C.x + 5 + 10 * pitch + 6;
    dot(g, lx, y + 2, 4.5, NOISE_GRAY, 0.8); text(g, 'noise', lx + 9, y + 6, { size, color: INK.axis, halo: false });
    dot(g, lx + 52, y + 2, 4, INK.red); text(g, 'all-zero', lx + 61, y + 6, { size, color: INK.axis, halo: false });
    return;
  }
  if (y + 60 > C.y + C.h) return;
  for (let c = 0; c < 10; c++) {
    const lx = C.x + 5 + (c % 5) * pitch, ly = y + 6 + Math.floor(c / 5) * 17;
    dot(g, lx, ly, 4.5, CLASS10[c]);
    text(g, String(c), lx + 7, ly + 4, { size, color: INK.axis, halo: false });
  }
  y += 38;
  dot(g, C.x + 5, y, 4.5, NOISE_GRAY, 0.8); text(g, 'pure noise', C.x + 14, y + 4, { size, color: INK.axis, halo: false });
  dot(g, C.x + 5, y + 16, 4, INK.red); text(g, 'all-zero image', C.x + 14, y + 20, { size, color: INK.axis, halo: false });
}

// ---------------------------------------------------------------- the rail

export function runShell(m, ctx) {
  const what = needs('exact', () => ctx?.refresh?.());
  if (what) return { loading: what };
  shellBase();
  const t = Math.max(0, Math.min(1, Math.round(m.t * 100) / 100));
  return { S: shellAt(t), t, hover: -1, info: m.pick >= 0 ? inspect(m.pick, t, m.cls) : null };
}

export function explainShell(m, r) {
  if (r.loading) return loadingExplain(r.loading);
  const { S, info } = r, B = shellBase();
  const rows = [
    `t = {t|${f(r.t, 2)}}, so {abar|ᾱ (alpha bar) = ${f(S.a, 3)}}: x_t = √ᾱ x₀ + √(1 − ᾱ) ε (epsilon), and each digit keeps its own noise ε, so the dots move smoothly`,
    `radius: the true distance from the all-zero image (red), in 400 numbers. Digits at {radius|${f(S.radius, 2)}} on average; pure noise at {shell|${f(B.noiseRadius, 1)}}`,
    'angle: the direction of x_t − √ᾱ · (the mean digit) in the digits\' two main directions of variation (principal component analysis, PCA), a flat shadow of 400 directions',
    `a digit's nearest digit by angle has the same class {same|${f(S.same, 2)}} of the time (chance: 0.10)`,
    `side by side on the page, far apart in fact: a digit and the noise dot drawn nearest to it are {gap|${f(S.gap.real, 1)}} apart in 400 numbers on average (the closest such pair ${f(S.gap.realMin, 1)})`,
  ];
  if (info) {
    rows.push(`picked: ${dotName(info.id, B)}, length ${f(info.r, 1)}; beside it on the page: ${dotName(info.page.id, B)}, ${f(info.page.onPage, 1)} apart on the page and {gap|${f(info.page.apart, 1)}} apart in fact; nearest training digit #${info.nearest.id} (a ${info.nearest.label}), ${f(info.nearest.d, 1)} away`);
  }
  let status;
  if (r.t <= 0.05) status = { text: `clean digits sit inside the noise shell (${f(S.radius, 2)} against ${f(B.noiseRadius, 1)}), and their classes cluster by angle: a nearest neighbour by angle has the same class ${f(S.same, 2)} of the time`, tone: 'ok' };
  else if (r.t >= 0.95) status = { text: `the digits have reached the noise shell (${f(S.radius, 2)}), and the angle hardly tells the classes apart any more (${f(S.same, 2)}, chance 0.10)`, tone: 'info' };
  else status = { text: `the digits move out toward the noise shell (${f(S.radius, 2)}) and their arcs blur: same-class neighbours ${f(S.same, 2)} of the time`, tone: 'info' };
  return {
    hud: `t {t|${f(r.t, 2)}}   radius {radius|${f(S.radius, 2)}}   same class {same|${f(S.same, 2)}}   beside {gap|${f(S.gap.real, 1)}} apart`,
    rows, status,
    fact: `Radius is true distance; the angle is a flat shadow of 400 directions. A digit and the noise dot beside it on the page are about ${f(S.gap.real, 0)} apart in fact, farther than either is from the all-zero image.`,
    values: [['t', f(r.t, 2), 't'], ['mean digit radius', f(S.radius, 2), 'radius'], ['same-class neighbour', f(S.same, 2), 'same'], ['beside on the page, apart in fact', f(S.gap.real, 1), 'gap']],
  };
}

export const SHELL_INIT = { t: 0, cls: 'all', pick: -1 };
const CLASSES = [['all', 'all'], ...Array.from({ length: 10 }, (_, c) => [String(c), String(c)])];

export function shellView() {
  let last = null;
  const geo = (ctx) => { const ov = overlayFor(ctx); return { ov, L: shellGeo(ov.w, ov.h, ov) }; };
  const hover = (ctx, x, y) => {
    if (!last || last.r.loading) return;
    const { ov, L } = geo(ctx), id = hitDot(L, last.r.S, last.m.cls, x, y, last.m.pick);
    if (id !== last.r.hover) { last.r.hover = id; ov.repaint(); }
  };
  const down = (ctx, x, y) => {
    if (!last || last.r.loading) return;
    const { L } = geo(ctx), m = ctx.state(), id = hitDot(L, last.r.S, m.cls, x, y, m.pick);
    if (id !== m.pick) { m.pick = id; ctx.refresh(); }
  };
  return {
    id: 'shell', topic: 'shell', label: 'Digits on the shell', init: SHELL_INIT, presets: SHELL_PRESETS, home: { eye: [0, 0, 8], target: [0, 0, 0] }, grid: 'none', axes: false,
    params: [{ id: 't', label: 'time t', min: 0, max: 1, step: 0.01, play: 'loop', rate: () => 0.12, format: (v) => `t = ${v.toFixed(2)}` }], inputTitle: 'Noise level',
    regions: [], keys: {}, panelTitle: 'Which digits',
    setup(ctx) { setupOverlay(ctx, { down: (x, y) => down(ctx, x, y), hover: (x, y) => hover(ctx, x, y) }); },
    leave: leaveOverlay,
    run: runShell,
    paint: paintShell,
    draw(v, m, r, ctx) { last = { m, r }; paintWith(ctx, (g, w, h, ov) => paintShell(g, w, h, ov, m, r)); },
    explain: explainShell,
    panel(host, m, r, ctx) {
      once(host, 'shell', (h) => {
        h.refreshers.push(segmented(h, 'class', CLASSES, () => m.cls, (v) => { m.cls = v; ctx.update(); }));
        h.note = el('p', 'lab-note', h, '');
      });
      host.refreshers.forEach((s) => s());
      host.note.textContent = r.loading ? 'Loading the 2,000 digits.'
        : `Showing ${m.cls === 'all' ? 'the 500 digits of the figure (50 of each class)' : `the 50 digits of class ${m.cls}`} and 400 noise images; the numbers count all 2,000 digits. Hover over a dot to inspect it; click to keep it. Play t and follow a class's arc.`;
    },
  };
}

// digit #961 (a 1, in the figure's 500): at t = 0 the dot drawn beside it is a noise image, 0.06 away on the page and 25.6 in fact, while its
// nearest training digit is 5.2 away. lib/tests/diffusion-path-views.test.mjs checks it.
export const SIDE_BY_SIDE = 961;
const SHELL_PRESETS = [
  { label: 't = 0, clean', set: { t: 0 } },
  { label: 't = 0.5', set: { t: 0.5 } },
  { label: 't = 0.8', set: { t: 0.8 } },
  { label: 't = 1, all noise', set: { t: 1 } },
  { label: 'side by side, far apart', set: { t: 0, cls: 'all', pick: SIDE_BY_SIDE } },
  { label: 'only the 1s', set: { cls: '1', t: 0, pick: -1 } },
  { label: 'all classes, nothing picked', set: { cls: 'all', pick: -1 } },
];
