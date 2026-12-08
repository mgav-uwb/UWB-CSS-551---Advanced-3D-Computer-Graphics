// volume-lab-train-kit: what the Train topic's views share: the flatland scene, the cameras of an arrangement, a training run that can
// be moved to any step (it keeps a snapshot every SNAP steps and trains forward from the nearest one, so going back is cheap and every
// step is the same numbers each time), and the measurements of a trained grid. No volume-rendering result is computed here; every
// number comes from lib/programs/volume-lab/webgl/volumelab.js.
import * as VL from '../programs/volume-lab/webgl/volumelab.js';

export const LR = 0.2;
export const SNAP = 10;
export const MAX_ITER = 150;
export const ARRANGEMENTS = [['ring', 'full ring'], ['half', 'one side'], ['clusters', 'three clusters']];
export const ARRANGEMENT_NAME = { ring: 'a full ring', half: 'one side only', clusters: 'three clusters' };
export const SWEEP = 72;               // the novel cameras of the error curve: every 5 degrees, offset by 2.5
export const UNSEEN_DEGREES = 45;      // a novel camera this far from every training camera looks from an unseen side
export const EMPTY_DISTANCE = 0.1;     // a node this far from every surface, and not inside a solid, is empty space

const TAU = 2 * Math.PI;
export const deg = (rad) => ((rad * 180 / Math.PI) % 360 + 360) % 360;

let sceneCache = null;
/** the scene, its light and the nodes that are empty space */
export function sceneOf() {
  if (!sceneCache) {
    const shapes = VL.flatlandShapes();
    const empty = [];
    for (let k = 0; k < VL.GRID * VL.GRID; k++) {
      const [x, y] = nodePoint(k);
      empty.push(VL.surfaceDistance(shapes, x, y) > EMPTY_DISTANCE && !VL.insideSolid(shapes, x, y));
    }
    sceneCache = { shapes, light: VL.LIGHT, background: VL.BACKGROUND, empty };
  }
  return sceneCache;
}

/** the position of node k of the grid */
export function nodePoint(k) {
  const ix = k % VL.GRID, iy = Math.floor(k / VL.GRID);
  return [-VL.HALF + (2 * VL.HALF * ix) / (VL.GRID - 1), -VL.HALF + (2 * VL.HALF * iy) / (VL.GRID - 1)];
}

/** the camera at an angle on the ring, looking at the center */
export function ringCamera(angleDeg) {
  const a = (angleDeg * Math.PI) / 180;
  return [VL.RING * Math.cos(a), VL.RING * Math.sin(a), a + Math.PI];
}

// ---------------------------------------------------------------- the training runs

const runs = new Map();

/** the training run of the state's arrangement and camera count; made once and kept (the last few) */
export function trainerFor(m) {
  const arr = m.tArr ?? 'ring', count = Math.max(2, Math.round(m.tCams ?? 16));
  const key = `${arr}|${count}`;
  if (!runs.has(key)) {
    if (runs.size >= 6) runs.delete(runs.keys().next().value);
    const sc = sceneOf();
    const cams = VL.cameraLayout(arr, count, VL.RING);
    const set = VL.photoSet(sc.shapes, sc.light, sc.background, cams, VL.PIXELS, VL.FOV);
    const state = VL.newTraining();
    const tr = { key, arr, count, cams, set, reach: VL.coverageMap(sc.shapes, set.rays, VL.SAMPLES), state, snaps: new Map(), history: [], cache: new Map() };
    tr.snaps.set(0, snapshot(state));
    runs.set(key, tr);
  }
  return runs.get(key);
}

const snapshot = (st) => ({ grid: st.grid.slice(), m: st.m.slice(), v: st.v.slice() });

/**
 * Moves the run to step target (going back restores the nearest snapshot at or before it), working for at most budget milliseconds.
 * Returns the step it reached, which is the target unless the budget ran out.
 */
export function advance(tr, target, budget = Infinity) {
  const st = tr.state;
  if (target < st.step) {
    const at = Math.floor(target / SNAP) * SNAP, s = tr.snaps.get(at);
    st.grid = s.grid.slice();
    st.m = s.m.slice();
    st.v = s.v.slice();
    st.step = at;
    st.losses = tr.history.slice(0, at);
  }
  const t0 = Date.now();
  while (st.step < target) {
    VL.trainSteps(st, tr.set.rays, tr.set.targets, VL.SAMPLES, VL.BACKGROUND, 1, LR);
    if (st.step % SNAP === 0) tr.snaps.set(st.step, snapshot(st));
    if (st.losses.length > tr.history.length) tr.history.push(st.losses[st.losses.length - 1]);
    if (Date.now() - t0 > budget) break;
  }
  return st.step;
}

// ---------------------------------------------------------------- what a trained grid does

const cachedAt = (tr, key, make) => {
  const k = `${tr.state.step}|${key}`;
  if (!tr.cache.has(k)) {
    if (tr.cache.size > 60) tr.cache.delete(tr.cache.keys().next().value);
    tr.cache.set(k, make());
  }
  return tr.cache.get(k);
};

/** how many nodes some ray reaches, and the median number of rays at a reached node */
export function reachOf(tr) {
  const counts = [];
  for (let k = 0; k < tr.reach.length; k++) if (tr.reach[k] > 0) counts.push(tr.reach[k]);
  counts.sort((a, b) => a - b);
  return { reached: counts.length, fraction: counts.length / tr.reach.length, median: counts.length ? counts[Math.floor(counts.length / 2)] : 0 };
}

/** the training photos' PSNR, camera by camera, and their mean; the density in empty space where a ray reaches and where none does */
export function measures(tr, done = true) {
  // while training is still going on, only the loss: the rest is measured once the step is reached
  if (!done) return { trainPsnr: NaN, perCamera: tr.cams.map(() => NaN).slice(0, tr.count), hazeSeen: NaN, hazeUnseen: NaN, emptySeen: 0, emptyUnseen: 0, loss: tr.state.step > 0 ? tr.state.losses[tr.state.step - 1] : NaN };
  return cachedAt(tr, 'measures', () => {
    const st = tr.state, sc = sceneOf(), per = [];
    for (let c = 0; c < tr.count; c++) {
      const photo = VL.renderGridPhoto(st.grid, sc.background, tr.cams, c, VL.PIXELS, VL.FOV, VL.SAMPLES);
      per.push(VL.psnr(photo, tr.set.targets.slice(c * 3 * VL.PIXELS, (c + 1) * 3 * VL.PIXELS)));
    }
    let seen = 0, seenN = 0, dark = 0, darkN = 0;
    for (let k = 0; k < VL.GRID * VL.GRID; k++) {
      if (!sc.empty[k]) continue;
      const [x, y] = nodePoint(k);
      const sigma = VL.sampleGrid(st.grid, x, y)[0];
      if (tr.reach[k] > 0) { seen += sigma; seenN += 1; } else { dark += sigma; darkN += 1; }
    }
    return {
      trainPsnr: per.reduce((a, b) => a + b, 0) / Math.max(1, per.length), perCamera: per,
      hazeSeen: seenN ? seen / seenN : NaN, hazeUnseen: darkN ? dark / darkN : NaN, emptySeen: seenN, emptyUnseen: darkN,
      loss: st.step > 0 ? st.losses[st.step - 1] : NaN,
    };
  });
}

const truths = new Map();
/** the true photo of the novel camera at an angle in degrees (kept: the scene never changes) */
export function truthAt(angleDeg) {
  const key = Math.round(angleDeg * 100);
  if (!truths.has(key)) {
    if (truths.size > 400) truths.delete(truths.keys().next().value);
    const sc = sceneOf();
    truths.set(key, VL.renderPhoto(sc.shapes, sc.light, sc.background, ringCamera(angleDeg), 0, VL.PIXELS, VL.FOV));
  }
  return truths.get(key);
}

/** the angle from a novel camera to the nearest training camera, in degrees */
export function nearestCamera(tr, angleDeg) {
  let best = 180, at = 0;
  for (let c = 0; c < tr.count; c++) {
    const a = deg(Math.atan2(tr.cams[3 * c + 1], tr.cams[3 * c]));
    const d = Math.abs(((angleDeg - a + 540) % 360) - 180);
    if (d < best) { best = d; at = c; }
  }
  return { degrees: best, camera: at };
}

/** the novel camera at an angle: its true photo, the grid's photo, the difference, and the PSNR */
export function novelAt(tr, angleDeg) {
  return cachedAt(tr, `novel|${angleDeg}`, () => {
    const sc = sceneOf(), truth = truthAt(angleDeg);
    const learned = VL.renderGridPhoto(tr.state.grid, sc.background, ringCamera(angleDeg), 0, VL.PIXELS, VL.FOV, VL.SAMPLES);
    const error = [];
    for (let i = 0; i < truth.length; i++) error.push(Math.abs(truth[i] - learned[i]));
    return { truth, learned, error, psnr: VL.psnr(learned, truth), ...nearestCamera(tr, angleDeg) };
  });
}

/** the PSNR of novel cameras all round the ring, and the means over the angles near a training camera and far from every one */
export function sweepOf(tr) {
  return cachedAt(tr, 'sweep', () => {
    const angles = [], values = [], away = [];
    for (let k = 0; k < SWEEP; k++) {
      const a = (360 * (k + 0.5)) / SWEEP;
      angles.push(a);
      const n = novelAt(tr, a);
      values.push(n.psnr);
      away.push(n.degrees);
    }
    const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : NaN);
    const near = values.filter((v, i) => away[i] <= UNSEEN_DEGREES), far = values.filter((v, i) => away[i] > UNSEEN_DEGREES);
    const worst = Math.min(...values);
    return { angles, values, away, mean: mean(values), near: mean(near), far: mean(far), farCount: far.length, worst, worstAt: angles[values.indexOf(worst)] };
  });
}

/** the grid as images: [density, color] at each node, rows from the bottom (y up) */
export function nodeValues(tr) {
  return cachedAt(tr, 'nodes', () => {
    const out = [];
    for (let k = 0; k < VL.GRID * VL.GRID; k++) {
      const [x, y] = nodePoint(k);
      out.push(VL.sampleGrid(tr.state.grid, x, y));
    }
    return out;
  });
}

export { TAU };
