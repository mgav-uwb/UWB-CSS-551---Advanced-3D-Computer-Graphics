// diffusion-path-starts: view f of the diffusion-path lab, "Other starts". The sampler is built to start from Gaussian noise; here it starts
// from other noise (uniform, salt and pepper, smooth), from an image (a training digit, a scene) or from a flat image (all white, all black,
// all zeros), optionally prescaled to variance 1 (or to mean 0 and variance 1) when the start has any spread. Both denoisers walk from the
// same start: the exact lookup always ends on a training digit; the trained network ends as near a digit as from Gaussian noise only when
// the start looks like noise to it: length about 20 and no structure. Marcel, 2026-12-01: "what happens if we start with something
// different than gaussian noise ... allow selecting a prescaling step (to make variance 1, when possible)".
import { makeRng, randn } from '../core/diffusion.js';
import { makeScene } from '../programs/image-lab/webgl/imagelab.js';
import { STEPS, D, SIDE, needs, walk, digits, network, networkFailed, lowShare } from './diffusion-path-core.js';
import {
  text, f, areaOf, head, INK, isNarrow, segmented, once, el, drawChart, strip, stripHeight, stripHitFor, drawDigit, outline,
  setupOverlay, leaveOverlay, paintWith, overlayFor, paintLoading, loadingExplain,
} from './diffusion-path-draw.js';

export const SOURCES = [
  ['gauss', 'Gaussian', 'Gaussian noise'], ['uniform', 'uniform', 'uniform noise'], ['salt', 'salt & pepper', 'salt-and-pepper noise'],
  ['smooth', 'smooth', 'smooth (blurred) noise'], ['digit', 'a digit', 'a training digit'], ['scene', 'a scene', 'a scene (not a digit)'],
  ['white', 'white', 'all white'], ['black', 'black', 'all black'], ['zero', 'zeros', 'all zeros (mid gray)'],
];
export const PRESCALES = [['none', 'as is'], ['scale', 'variance 1'], ['std', 'mean 0, variance 1']];
const SEEDED = new Set(['gauss', 'uniform', 'salt', 'smooth', 'digit']);
export const sourceName = (id) => (SOURCES.find((s) => s[0] === id) ?? SOURCES[0])[2];
export const prescaleName = (id) => (PRESCALES.find((p) => p[0] === id) ?? PRESCALES[0])[1];
export const digitOf = (seed) => (seed * 811) % 2000;      // the training digit a seed starts from
const BLUR = 1.5;                                          // the smooth noise: Gaussian noise blurred with a Gaussian of 1.5 pixels

/** the start before prescaling: 400 numbers in course units (pixels -1 to 1) */
export function makeSource(src, seed) {
  const r = makeRng(seed * 7 + 3), v = new Float32Array(D);
  if (src === 'gauss') for (let j = 0; j < D; j++) v[j] = randn(r);
  else if (src === 'uniform') for (let j = 0; j < D; j++) v[j] = 2 * r() - 1;
  else if (src === 'salt') for (let j = 0; j < D; j++) v[j] = r() < 0.5 ? -1 : 1;
  else if (src === 'smooth') {
    const g = Array.from({ length: D }, () => randn(r));
    for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
      let s = 0, w = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const yy = y + dy, xx = x + dx;
        if (yy < 0 || yy >= SIDE || xx < 0 || xx >= SIDE) continue;
        const k = Math.exp(-(dx * dx + dy * dy) / (2 * BLUR * BLUR));
        s += k * g[yy * SIDE + xx]; w += k;
      }
      v[y * SIDE + x] = s / w;
    }
  } else if (src === 'digit') { const i = digitOf(seed), x = digits().x; for (let j = 0; j < D; j++) v[j] = x[i * D + j]; }
  else if (src === 'scene') { const sc = makeScene(SIDE); for (let j = 0; j < D; j++) v[j] = 2 * sc[j] - 1; }
  else if (src === 'white') v.fill(1);
  else if (src === 'black') v.fill(-1);
  return v;   // 'zero': all zeros
}

/** mean, spread (the standard deviation) and length of 400 numbers */
export function statsOf(v) {
  let m = 0; for (const x of v) m += x / v.length;
  let q = 0, n2 = 0; for (const x of v) { q += (x - m) ** 2 / v.length; n2 += x * x; }
  return { mean: m, sd: Math.sqrt(q), len: Math.sqrt(n2) };
}
/** the prescaling: 'scale' divides by the spread (variance 1), 'std' also subtracts the mean first; a flat start (no spread) stays as it is */
export function prescale(v, how) {
  const s = statsOf(v);
  const possible = s.sd > 1e-9;
  if (how === 'none' || !possible) return { v, possible, factor: 1, shift: 0 };
  const shift = how === 'std' ? s.mean : 0, factor = 1 / s.sd;
  return { v: v.map((x) => (x - shift) * factor), possible, factor, shift };
}

const cache = new Map();
const keyOf = (src, pre, seed) => `${src}|${pre}|${SEEDED.has(src) ? seed : 1}`;
/** the start, its numbers, and the two walks from it (the network's is null while it loads; the exact one stands in if it failed) */
export function startCase(src, pre, seed) {
  const key = keyOf(src, pre, seed);
  if (cache.has(key) && (cache.get(key).net || !network())) return cache.get(key);
  const raw = makeSource(src, seed), p = prescale(raw, pre), v = Float32Array.from(p.v);
  const out = {
    src, pre, seed, raw, v, possible: p.possible, factor: p.factor, shift: p.shift, before: statsOf(raw), after: statsOf(v), low: lowShare(v),
    exact: walk(v, 'exact'), net: network() ? walk(v, 'net') : null, digit: src === 'digit' ? digitOf(seed) : -1,
  };
  cache.set(key, out);
  if (cache.size > 30) cache.delete(cache.keys().next().value);
  return out;
}

let baselineMemo = null;
/** where the trained network's walks from twelve Gaussian starts end: their distances to the nearest training digit */
export function netBaseline() {
  if (!network()) return null;
  if (baselineMemo?.net === network()) return baselineMemo;
  const d = [];
  for (let seed = 1; seed <= 12; seed++) d.push(startCase('gauss', 'none', seed).net.finalDist);
  const s = [...d].sort((a, b) => a - b);
  baselineMemo = { net: network(), d, min: s[0], max: s[s.length - 1], median: (s[5] + s[6]) / 2, n: d.length };
  return baselineMemo;
}

// ---------------------------------------------------------------- the picture

/** the start and its histogram on top, the two walks' filmstrips, then one row per walk: the guess at step k, the end, its nearest training digit */
export function startsGeo(w, h, ov) {
  const a = areaOf(ov, w, h), nar = isNarrow(w);
  const titleH = nar ? 18 : 22;
  const startSide = nar ? 76 : Math.round(Math.max(70, Math.min(130, a.h * 0.2)));
  const top = { x: a.x, y: a.y + titleH, w: a.w, h: startSide };
  const statsW = nar ? 132 : 210;
  const hist = { x: a.x + startSide + 10 + statsW, y: top.y - 8, w: a.w - startSide - 10 - statsW, h: startSide + 22 };
  const side = stripHeight(a.w, STEPS + 1), stripHead = nar ? 16 : 20;
  const s1 = top.y + startSide + 26 + stripHead, s2 = s1 + side + 10 + stripHead;
  const strips = [{ x: a.x, y: s1, w: a.w, h: side }, { x: a.x, y: s2, w: a.w, h: side }];
  const capY = s2 + side + (nar ? 22 : 28), rowGap = nar ? 10 : 14, textW = nar ? 118 : 200;
  const room = a.y + a.h - (capY + 6) - rowGap;
  const tile = Math.max(28, Math.min(room / 2, (a.w - textW - 3 * 8) / 3, nar ? 90 : 150));
  const rows = [0, 1].map((i) => ({ x: a.x, y: capY + 6 + i * (tile + rowGap), tile }));
  return { a, nar, title: { x: a.x, y: a.y, w: a.w }, start: { x: a.x, y: top.y, w: startSide, h: startSide }, stats: { x: a.x + startSide + 10, y: top.y, w: statsW }, hist, strips, stripHead, capY, rows, tile };
}

const BINS = 24, LO = -3, HI = 3, BW = (HI - LO) / BINS;
const bell = (x) => (D * BW * Math.exp(-x * x / 2)) / Math.sqrt(2 * Math.PI);
function histogram(v) {
  const c = new Array(BINS).fill(0);
  for (const x of v) c[Math.max(0, Math.min(BINS - 1, Math.floor((x - LO) / BW)))]++;
  return c;
}

export function paintStarts(g, w, h, ov, m, r) {
  if (r.loading) { paintLoading(g, w, h, ov, r.loading); return; }
  const L = startsGeo(w, h, ov), { c, k } = r, nar = L.nar;
  head(g, nar ? 'The start (after prescaling)' : `The start: ${sourceName(c.src)}, ${prescaleName(c.pre)}${c.possible ? '' : ' (flat: nothing to scale)'}`, '', L.title, 0);
  drawDigit(g, c.v, L.start);
  const st = c.after, lines = [
    nar || c.pre === 'none' || !c.possible ? sourceName(c.src).replace(' (mid gray)', '').replace(' (not a digit)', '') : `before prescaling: length ${f(c.before.len, 1)}`,
    `mean ${f(st.mean, 2)}, spread ${f(st.sd, 2)}`,
    `length ${f(st.len, 1)} (noise: 20)`,
    `coarse share ${f(c.low, 2)} (noise: 0.06)`,
  ];
  if (!c.possible && c.pre !== 'none') lines.push(nar ? 'flat: cannot scale' : 'every pixel the same: cannot scale');
  lines.forEach((s, i) => text(g, s, L.stats.x, L.stats.y + 11 + i * 14, { size: nar ? 10.5 : 11.5, color: i === 0 ? '#c7cdda' : INK.axis, halo: false }));
  // the pixel values against the bell of Gaussian noise
  if (L.hist.w > 90) {
    const counts = histogram(c.v), top = Math.max(bell(0) * 1.15, Math.max(...counts) * 1.05);
    drawChart(g, L.hist, {
      x: [LO, HI], y: [0, top], xTicks: [-2, 0, 2], yTicks: [], xLabel: nar ? 'gold: noise' : 'pixel value (gold: Gaussian noise)',
      bars: counts.map((n, b) => ({ x0: LO + b * BW, x1: LO + (b + 1) * BW, y: n, color: 'rgba(121,192,255,0.55)' })),
      series: [{ fn: bell, color: INK.cursor, width: 1.6 }],
    });
  }
  // the two walks, every step
  const net = c.net, rows = [['exact lookup', c.exact], [net ? 'trained network' : (r.netState === 'failed' ? 'trained network (did not load)' : 'trained network (loading)'), net]];
  rows.forEach(([name, tr], i) => {
    const S = L.strips[i];
    text(g, `${name}: x_t at every step`, S.x, S.y - 6, { size: nar ? 11 : 12, color: INK.title, weight: 700, halo: false });
    if (tr) strip(g, tr.xs, S, k);
  });
  // at step k and at the end, one row per walk: column captions once, the result beside each row
  const B = digits(), T = L.tile;
  const colX = (j) => L.a.x + j * (T + 8);
  [`guess, step ${k}`, 'the end', nar ? 'nearest digit' : 'nearest training digit'].forEach((cap, j) => text(g, cap, colX(j), L.capY, { size: nar ? 10 : 11, color: INK.axis, halo: false }));
  rows.forEach(([name, tr], i) => {
    const R0 = L.rows[i], tx = colX(3) + 2, bad = i === 1 && r.bad;
    text(g, name, tx, R0.y + 12, { size: nar ? 11 : 12, color: INK.title, weight: 700, halo: false });
    if (!tr) return;
    [tr.x0[k], tr.xs[STEPS], B.x.subarray(tr.final * D, (tr.final + 1) * D)].forEach((vec, j) => {
      const R = { x: colX(j), y: R0.y, w: T, h: T };
      drawDigit(g, vec, R);
      if (j === 1) outline(g, R, bad ? INK.red : INK.guess, 2);
    });
    text(g, `ends near #${tr.final}, a ${B.y[tr.final]}`, tx, R0.y + 28, { size: nar ? 10.5 : 11.5, color: INK.axis, halo: false });
    text(g, i === 0 ? 'lands on it' : `${f(tr.finalDist, 1)} away${bad ? ': unlike any digit' : ''}`, tx, R0.y + 43, { size: nar ? 10.5 : 11.5, color: bad ? INK.red : INK.guess, halo: false });
  });
}

// ---------------------------------------------------------------- the rail

export function runStarts(m, ctx) {
  const what = needs('net', () => ctx?.refresh?.());
  if (what === 'digits') return { loading: what };
  const c = startCase(m.src, m.pre, m.seed);
  const k = Math.max(0, Math.min(STEPS, Math.round(m.k)));
  const base = netBaseline();
  const bad = !!(c.net && base && c.net.finalDist > base.max);
  return { c, k, base, bad, netState: network() ? null : (networkFailed() ? 'failed' : 'loading') };
}

export function explainStarts(m, r) {
  if (r.loading) return loadingExplain(r.loading);
  const { c, k, base } = r, B = digits(), st = c.after, ex = c.exact, nt = c.net;
  const name = (i) => `#${i} (a ${B.y[i]})`;
  const rows = [
    `start: ${sourceName(c.src)}${SEEDED.has(c.src) ? ` (draw ${c.seed})` : ''}; prescaling: ${prescaleName(c.pre)}${c.pre !== 'none' && !c.possible ? ', not possible: every pixel is the same, so there is no spread to scale' : ''}`,
    `mean ${f(st.mean, 2)}, spread (the standard deviation σ (sigma)) {spread|${f(st.sd, 2)}}, length {len|${f(st.len, 1)}}${c.pre !== 'none' && c.possible ? `; before prescaling ${f(c.before.mean, 2)}, ${f(c.before.sd, 2)} and ${f(c.before.len, 1)}` : ''}. Gaussian noise: mean 0, spread 1, length about 20`,
    `coarse share {low|${f(c.low, 2)}}: the part of its energy in the lowest 5 × 5 block of discrete cosine transform (DCT) coefficients. Gaussian noise about 0.06; a smooth or flat image, most of it`,
    `exact lookup: ends on training digit {final|${name(ex.final)}}${c.digit >= 0 && ex.final === c.digit ? ', the digit it started from' : ''}`,
    nt ? `trained network: ends {dist|${f(nt.finalDist, 1)}} from the nearest training digit ${name(nt.final)}${base ? `; from Gaussian noise its walks end ${f(base.min, 1)} to ${f(base.max, 1)} away (median ${f(base.median, 1)}, ${base.n} draws)` : ''}`
      : `trained network: ${r.netState === 'failed' ? 'it did not load here, so only the exact lookup is shown' : 'loading'}`,
    `step {k|${k}} of ${STEPS}: the gold frames in the strips, and the guesses below`,
  ];
  let status;
  if (!nt) status = { text: 'the exact lookup ends on a training digit, as it does from any start', tone: 'info' };
  else if (r.bad) status = { text: `the trained network ends ${f(nt.finalDist, 1)} from every training digit, farther than any of its walks from Gaussian noise (at most ${f(base.max, 1)}): unlike every training digit`, tone: 'warn' };
  else status = { text: `the trained network ends ${f(nt.finalDist, 1)} from the nearest training digit, within the range of its walks from Gaussian noise (${f(base.min, 1)} to ${f(base.max, 1)})`, tone: 'ok' };
  let fact;
  if (!c.possible) fact = 'Every pixel is the same, so there is no spread to scale: prescaling cannot make this start look like noise. The exact lookup still ends on some training digit.';
  else if (c.low > 0.3) fact = `This start has structure: ${f(c.low, 2)} of its energy sits in coarse patterns, against about 0.06 for noise. Prescaling changes its length, not its structure.`;
  else if (Math.abs(st.len - 20) > 3) fact = `Its length is ${f(st.len, 1)}, not about 20. Prescaling to mean 0 and variance 1 brings any start with some spread to length 20.`;
  else fact = 'Length about 20 and no structure: to the sampler this start looks like Gaussian noise, whatever the shape of the histogram of its pixel values.';
  return {
    hud: `step {k|${k}}   length {len|${f(st.len, 1)}}   coarse share {low|${f(c.low, 2)}}   network ends {dist|${nt ? f(nt.finalDist, 1) : 'n/a'}} away`,
    rows, status, fact,
    values: [['length', f(st.len, 1), 'len'], ['spread', f(st.sd, 2), 'spread'], ['coarse share', f(c.low, 2), 'low'], ['network ends', nt ? `${f(nt.finalDist, 1)} away` : 'n/a', 'dist']],
  };
}

export const STARTS_INIT = { src: 'gauss', pre: 'none', seed: 1, k: STEPS };
const STARTS_PRESETS = [
  { label: 'Gaussian noise (the usual start)', set: { src: 'gauss', pre: 'none', seed: 1, k: STEPS } },
  { label: 'uniform noise, as is', set: { src: 'uniform', pre: 'none', k: STEPS } },
  { label: 'uniform noise, mean 0, variance 1', set: { src: 'uniform', pre: 'std', k: STEPS } },
  { label: 'salt and pepper', set: { src: 'salt', pre: 'none', k: STEPS } },
  { label: 'smooth noise, mean 0, variance 1', set: { src: 'smooth', pre: 'std', k: STEPS } },
  { label: 'a training digit', set: { src: 'digit', pre: 'none', k: STEPS } },
  { label: 'a scene, mean 0, variance 1', set: { src: 'scene', pre: 'std', k: STEPS } },
  { label: 'all white', set: { src: 'white', pre: 'none', k: STEPS } },
  { label: 'all black', set: { src: 'black', pre: 'none', k: STEPS } },
  { label: 'all zeros', set: { src: 'zero', pre: 'none', k: STEPS } },
];

export function startsView() {
  let last = null;
  const hit = (ctx, x, y) => {
    if (!last || last.loading) return;
    const ov = overlayFor(ctx), m = ctx.state(), L = startsGeo(ov.w, ov.h, ov);
    const row = L.strips.find((s) => y >= s.y - 4 && y <= s.y + s.h + 4);
    if (!row) return;
    const st = stripHitFor(row, STEPS + 1, x);
    if (st !== m.k) { m.k = st; ctx.refresh(); }
  };
  return {
    id: 'starts', topic: 'starts', label: 'Other starts', init: STARTS_INIT, presets: STARTS_PRESETS, home: { eye: [0, 0, 8], target: [0, 0, 0] }, grid: 'none', axes: false,
    params: [{ id: 'k', label: 'step k', min: 0, max: STEPS, step: 1, play: 'loop', rate: () => 3, format: (v) => `${v} of ${STEPS}` }], inputTitle: 'Step of the walks',
    regions: [], keys: {}, panelTitle: 'The start',
    setup(ctx) { setupOverlay(ctx, { down: (x, y) => hit(ctx, x, y), move: (x, y) => hit(ctx, x, y) }); },
    leave: leaveOverlay,
    run: runStarts,
    paint: paintStarts,
    draw(v, m, r, ctx) { last = r; paintWith(ctx, (g, w, h, ov) => paintStarts(g, w, h, ov, m, r)); },
    explain: explainStarts,
    panel(host, m, r, ctx) {
      once(host, 'starts', (hst) => {
        hst.refreshers.push(segmented(hst, 'start', SOURCES.map(([id, label]) => [id, label]), () => m.src, (v) => { m.src = v; ctx.update(); }));
        hst.refreshers.push(segmented(hst, 'prescale', PRESCALES, () => m.pre, (v) => { m.pre = v; ctx.update(); }));
        hst.refreshers.push(segmented(hst, 'draw', [1, 2, 3, 4].map((s) => [String(s), String(s)]), () => m.seed, (v) => { m.seed = Number(v); ctx.update(); }));
        hst.note = el('p', 'lab-note', hst, '');
      });
      host.refreshers.forEach((s) => s());
      host.note.textContent = r.loading ? 'Loading the 2,000 digits.'
        : `Prescaling divides by the spread (variance 1), or first subtracts the mean (mean 0, variance 1); a flat image has no spread and stays as it is. "draw" picks another random start (noise or digit). Both denoisers walk ${STEPS} steps from the same start.`;
    },
  };
}
