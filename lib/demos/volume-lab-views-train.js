// volume-lab-views-train: the Train topic of the volume-lab demo (runtime: lib/core/lab.js): how a learned scene is fit from photos,
// in flatland so it runs live. A scene of circles, a box, a mirror and a glass disc is ray-traced into one-dimensional photos; a grid of
// density and color is trained against them by differentiable volume rendering; the views show the photos and where they reach, the
// grid as it trains, a camera that was not used for training, and the part of the scene no photo reaches. Each view calls the program's
// own functions (lib/programs/volume-lab/webgl/volumelab.js), so the numbers beside the code are that code's output. The training is
// deterministic: the whole training set is used at every step, so a view shows the same numbers every time.
import * as VL from '../programs/volume-lab/webgl/volumelab.js';
import { C, text, el, btn, once, segmented, setupOverlay, leaveOverlay, overlayFor, pill } from './volume-lab-draw.js';
import { f } from './volume-lab-kit.js';
import {
  LR, MAX_ITER, ARRANGEMENTS, ARRANGEMENT_NAME, UNSEEN_DEGREES, deg, sceneOf, ringCamera, trainerFor, advance, measures, reachOf, novelAt, sweepOf, nodeValues,
} from './volume-lab-train-kit.js';
import { sceneMap, photoStack, photoRow, colorImage, densityImage, gridPanel, truthPanel, lossPlot, sweepPlot, NOVEL, CAMERA } from './volume-lab-train-plots.js';

const HOME = { eye: [0, 2, 6], target: [0, 0, 0] };
const INIT = { tArr: 'ring', tCams: 16, tIter: 90, tAng: 100, tSel: 0 };
const PARAM_CAMS = { id: 'tCams', label: 'cameras', min: 2, max: 32, step: 1 };
const PARAM_ITER = { id: 'tIter', label: 'training step', min: 0, max: MAX_ITER, step: 1, play: 'loop', rate: () => 40 };
const PARAM_ANGLE = { id: 'tAng', label: 'novel camera angle', min: 0, max: 359, step: 1, play: 'loop', rate: () => 45 };
const CAMERAS_NOTE = 'cameras sit on a circle of radius 1.7 and look at its center';

function paintOverlay(ctx, painter) {
  if (!ctx.sceneEl) return;
  const ov = overlayFor(ctx);
  ov.painter = (g) => painter(g, ov.area(), ov);
  ov.repaint();
}

let timer = 0;
/** training that did not finish within a view's time budget goes on at the next turn of the page */
function keepGoing(ctx) {
  if (!ctx.update || timer) return;
  timer = setTimeout(() => { timer = 0; ctx.update(); }, 0);
}

const pct = (x, d = 0) => `${f(100 * x, d)} %`;
const db = (x) => (Number.isFinite(x) ? `${f(x, 1)} dB` : 'none');
const label = (m) => ARRANGEMENT_NAME[m.tArr ?? 'ring'];

/** the run of the state, moved toward its training step as far as the time allows */
function runOf(m, ctx) {
  const tr = trainerFor(m);
  const target = Math.max(0, Math.min(MAX_ITER, Math.round(m.tIter)));
  const reached = advance(tr, target, ctx?.update ? 40 : Infinity);
  if (reached < target) keepGoing(ctx);
  return { tr, target, step: reached, done: reached >= target };
}

function edited(m) {
  m.tCams = Math.max(2, Math.min(32, Math.round(m.tCams)));
  m.tIter = Math.max(0, Math.min(MAX_ITER, Math.round(m.tIter)));
  m.tAng = ((Math.round(m.tAng) % 360) + 360) % 360;
  m.tSel = Math.max(0, Math.min(m.tCams - 1, Math.round(m.tSel)));
}

/** the arrangement buttons, and the step buttons where the view trains */
function panelFor(withSteps) {
  return function panel(host, m, r, ctx) {
    once(host, withSteps ? 'train-steps' : 'train', (h) => {
      segmented(h, 'cameras', ARRANGEMENTS, () => ctx.state().tArr, (v) => { ctx.state().tArr = v; edited(ctx.state()); ctx.update(); });
      if (withSteps) {
        const row = el('div', 'lab-btns', h);
        btn(row, 'step', () => { const s = ctx.state(); s.tIter = Math.min(MAX_ITER, s.tIter + 1); ctx.update(); }, 'One more step of training');
        btn(row, '+ 10', () => { const s = ctx.state(); s.tIter = Math.min(MAX_ITER, s.tIter + 10); ctx.update(); }, 'Ten more steps');
        btn(row, 'restart', () => { ctx.state().tIter = 0; ctx.update(); }, 'Back to the starting grid');
        btn(row, 'train fully', () => { ctx.state().tIter = MAX_ITER; ctx.update(); }, `Train for ${MAX_ITER} steps`);
      }
      el('div', 'vl-tablebox', h);
    });
    const tr = r.tr;
    let t = '<table class="mat-panel lab-values vl-table"><tbody><tr><td class="value-label">camera</td><td class="value-label">angle</td><td class="value-label">train dB</td></tr>';
    const per = withSteps && r.step > 0 && r.done ? measures(tr).perCamera : null;
    for (let c = 0; c < Math.min(tr.count, 12); c++) {
      t += `<tr data-i="${c}" class="${c === r.sel ? 'on' : ''}"><td>${c + 1}</td><td>${f(deg(Math.atan2(tr.cams[3 * c + 1], tr.cams[3 * c])), 0)}°</td><td>${per ? f(per[c], 1) : ''}</td></tr>`;
    }
    if (tr.count > 12) t += `<tr><td colspan="3" class="value-label">${tr.count - 12} more cameras</td></tr>`;
    host.querySelector('.vl-tablebox').innerHTML = `${t}</tbody></table>`;
  };
}

export function makeTrainViews() {
  // ============================================================ the photos
  const photos = {
    id: 'train.photos', group: 'train', topic: 'train', label: 'Photos', inputTitle: 'How many', home: HOME, grid: 'none', axes: false,
    init: { ...INIT },
    params: [PARAM_CAMS],
    panelTitle: 'The cameras',
    presets: [
      { label: 'a full ring, 16 photos', set: { tArr: 'ring', tCams: 16 } },
      { label: 'one side only, 16 photos', set: { tArr: 'half', tCams: 16 } },
      { label: 'three clusters, 15 photos', set: { tArr: 'clusters', tCams: 15 } },
      { label: 'a full ring, 6 photos', set: { tArr: 'ring', tCams: 6 } },
      { label: 'a full ring, 32 photos', set: { tArr: 'ring', tCams: 32 } },
    ],
    regions: ['A flatland scene', 'Photos from a camera', 'Where the photos reach'],
    setup(ctx) {
      this.ctx = ctx;
      const pick = (x, y) => {
        const map = this.layout?.map;
        if (!map) return;
        const m = ctx.state(), tr = trainerFor(m);
        let best = -1, bestD = 16;
        for (let c = 0; c < tr.count; c++) {
          const d = Math.hypot(map.sx(tr.cams[3 * c]) - x, map.sy(tr.cams[3 * c + 1]) - y);
          if (d < bestD) { bestD = d; best = c; }
        }
        if (best >= 0) { m.tSel = best; ctx.update(); }
      };
      setupOverlay(ctx, { down: pick });
    },
    leave(ctx) { leaveOverlay(ctx); },
    edited,
    run(m, ctx) {
      const tr = trainerFor(m), sc = sceneOf();
      const sel = Math.max(0, Math.min(tr.count - 1, Math.round(m.tSel)));
      const reach = reachOf(tr);
      const mid = Math.floor(VL.PIXELS / 2);
      const ray = VL.pixelRay(tr.cams, sel, mid, VL.PIXELS, VL.FOV);
      const hit = VL.intersectShapes(sc.shapes, ray[0], ray[1], ray[2], ray[3], VL.SKIN);
      const o = hit.index * VL.SHAPE_STRIDE;
      const materials = ['diffuse', 'mirror', 'glass'];
      const out = {
        tr, step: 0, sel, cameraCount: tr.count, rays: tr.set.rays, rayCount: tr.set.rays.length / 4, targets: tr.set.targets, ray,
        photo: tr.set.targets.slice(sel * 3 * VL.PIXELS, (sel + 1) * 3 * VL.PIXELS), reach: tr.reach, reachInfo: reach, hit,
        material: hit.index >= 0 ? sc.shapes[o + 1] : -1, materialName: hit.index >= 0 ? materials[sc.shapes[o + 1]] : 'nothing',
        tint: hit.index >= 0 ? [sc.shapes[o + 6], sc.shapes[o + 7], sc.shapes[o + 8]] : sc.background,
        px: ray[0] + (hit.index >= 0 ? hit.t : 0) * ray[2], py: ray[1] + (hit.index >= 0 ? hit.t : 0) * ray[3],
        inside: hit.index >= 0 && ray[2] * hit.nx + ray[3] * hit.ny > 0,
        angle: deg(Math.atan2(tr.cams[3 * sel + 1], tr.cams[3 * sel])),
      };
      return out;
    },
    draw(v, m, r, ctx) { paintOverlay(ctx, (g, area) => this.paint(g, area, m, r)); },
    paint(g, area, m, r) {
      const sc = sceneOf(), tr = r.tr, narrow = area.w < 620;
      this.layout = {};
      const side = narrow ? Math.min(area.w, area.h * 0.58) : Math.min(area.h, area.w * 0.54);
      this.layout.map = sceneMap(g, { x: area.x + (narrow ? (area.w - side) / 2 : 0), y: area.y, w: side, h: side }, {
        half: 2.0, shapes: sc.shapes, light: sc.light, cams: tr.cams, selected: r.sel, fan: 'edges', coverage: tr.reach, fov: VL.FOV, title: 'cameras, and rays reaching each node',
      });
      const box = narrow ? { x: area.x, y: area.y + side + 22, w: area.w, h: area.h - side - 22 } : { x: area.x + side + 14, y: area.y + 22, w: area.w - side - 14, h: Math.min(area.h - 22, side - 22) };
      photoStack(g, box, Array.from({ length: tr.count }, (_, c) => r.targets.slice(c * 3 * VL.PIXELS, (c + 1) * 3 * VL.PIXELS)), r.sel);
    },
    explain(m, r) {
      const status = r.tr.arr === 'ring' ? { text: `rays from every side cross ${pct(r.reachInfo.fraction)} of the grid's nodes`, tone: 'ok' }
        : { text: `${label(m)}: rays cross ${pct(r.reachInfo.fraction)} of the nodes; the other ${pct(1 - r.reachInfo.fraction)} are never photographed`, tone: 'warn' };
      return {
        hud: `{train|${r.cameraCount} photos}, ${label(m)}: ${r.rayCount} training rays reach ${pct(r.reachInfo.fraction)} of the grid`,
        rows: [
          `a photo is a row of ${VL.PIXELS} pixels; pixel i is the color along one ray, from a pinhole camera with a ${f(VL.FOV * 180 / Math.PI, 0)}° field of view; ${CAMERAS_NOTE}`,
          `camera ${r.sel + 1}, middle pixel: origin ${f(r.ray[0], 2)}, ${f(r.ray[1], 2)}, direction ${f(r.ray[2], 3)}, ${f(r.ray[3], 3)}; it first hits ${r.materialName === 'nothing' ? 'nothing (the background)' : `a ${r.materialName} surface`}`,
          `the color is ray-traced: a diffuse hit asks the light for a shadow ray, so the shadows are hard; the mirror and the glass disc send on a reflected and a refracted ray, up to ${VL.MAX_DEPTH} bounces`,
          `a node is reached when it is one of the four around a sample of some ray: ${r.reachInfo.reached} of ${VL.GRID * VL.GRID} nodes, ${r.reachInfo.median} rays at the median reached node`,
          'a node that no ray sees (every ray crossing it is already stopped by a surface) gets almost no gradient, so nothing checks what the field holds there',
        ],
        status,
        values: [['cameras', String(r.cameraCount), 'train'], ['training rays', String(r.rayCount)], ['pixels per photo', String(VL.PIXELS)], ['nodes reached', pct(r.reachInfo.fraction), 'fit'], ['median rays', String(r.reachInfo.median)], ['max bounces', String(VL.MAX_DEPTH)]],
        fact: 'The coverage map counts, for each node of the grid, the training rays that can see it: the ones that pass through its neighborhood before a surface stops them. A field is only checked where photos reach.',
      };
    },
    panel: panelFor(false),
  };

  // ============================================================ the fit
  const fit = {
    id: 'train.fit', group: 'train', topic: 'train', label: 'Fit the field', inputTitle: 'How far to train', home: HOME, grid: 'none', axes: false,
    init: { ...INIT },
    params: [PARAM_ITER, PARAM_CAMS],
    panelTitle: 'The cameras',
    presets: [
      { label: 'a full ring, 16 photos, 90 steps', set: { tArr: 'ring', tCams: 16, tIter: 90 } },
      { label: 'before training: step 0', set: { tIter: 0 } },
      { label: 'step 10: a blur', set: { tArr: 'ring', tCams: 16, tIter: 10 } },
      { label: 'one side only, 90 steps', set: { tArr: 'half', tCams: 16, tIter: 90 } },
      { label: 'six photos, 90 steps', set: { tArr: 'ring', tCams: 6, tIter: 90 } },
    ],
    regions: ['A grid of density and color', 'Rendering the grid', 'The gradient of the loss', 'Adam'],
    setup(ctx) { setupOverlay(ctx, { hover() {} }); },
    leave(ctx) { leaveOverlay(ctx); },
    edited,
    run(m, ctx) {
      const run = runOf(m, ctx), tr = run.tr, sc = sceneOf();
      const mea = measures(tr, run.done);
      const sel = Math.max(0, Math.min(tr.count - 1, Math.round(m.tSel)));
      const ray = VL.pixelRay(tr.cams, sel, Math.floor(VL.PIXELS / 2), VL.PIXELS, VL.FOV);
      const at = [ray[0] + 1.7 * ray[2], ray[1] + 1.7 * ray[3]];
      const mid = VL.squareSpan(ray[0], ray[1], ray[2], ray[3]);
      const nodes = nodeValues(tr);
      return {
        ...run, sc, mea, sel, loss: mea.loss, trainPsnr: mea.trainPsnr, history: tr.history, rayCount: tr.set.rays.length / 4, scale: 2 / (3 * (tr.set.rays.length / 4)),
        params: tr.state.grid.length, lr: LR, cell: VL.gridCell(at[0], at[1]), span: mid, delta: mid[1] > mid[0] ? (mid[1] - mid[0]) / VL.SAMPLES : 0, nodes,
        cameraCount: tr.count, step: run.step,
      };
    },
    draw(v, m, r, ctx) { paintOverlay(ctx, (g, area) => this.paint(g, area, m, r)); },
    paint(g, area, m, r) {
      const compact = area.h < 300, narrow = area.w < 620;
      const side = Math.min((area.w - 24) / 3, compact ? area.h : area.h * 0.58);
      const top = { y: area.y, h: side };
      truthPanel(g, { x: area.x, ...top, w: side, h: side }, r.sc.shapes, r.sc.light, 'true scene');
      gridPanel(g, { x: area.x + side + 12, ...top, w: side, h: side }, colorImage(r.nodes), { title: 'learned color' });
      gridPanel(g, { x: area.x + 2 * side + 24, ...top, w: side, h: side }, densityImage(r.nodes), { title: 'learned density' });
      if (!r.done) pill(g, `training: step ${r.step} of ${r.target}`, area.x + area.w, area.y + side + 18, C.alpha, { size: 12, align: 'right' });
      if (compact) return;
      const lower = { x: area.x, y: area.y + side + 14, w: narrow ? area.w : area.w * 0.58, h: area.h - side - 14 };
      lossPlot(g, lower, { history: r.history, step: r.step, max: MAX_ITER });
      const lines = [
        [`step ${r.step} of ${MAX_ITER}`, C.ink], [`loss ${f(r.loss, 5)}`, C.alpha], [`train PSNR ${db(r.trainPsnr)} (${r.cameraCount} photos)`, C.coarse],
        [`${r.params} raw numbers, Adam step ${LR}`, C.dim],
      ];
      lines.forEach(([t, col], i) => (narrow
        ? text(g, t, lower.x + lower.w - 10, lower.y + 52 + i * 18, { size: 12, color: col, weight: 600, halo: false, align: 'right' })
        : text(g, t, area.x + area.w * 0.62, lower.y + 34 + i * 20, { size: 12.5, color: col, weight: 600, halo: false })));
    },
    explain(m, r) {
      const status = r.step === 0 ? { text: 'before training: a faint gray haze everywhere, the loss is that of an empty scene', tone: 'info' }
        : !r.done ? { text: `training: step ${r.step} of ${r.target}`, tone: 'info' }
          : r.trainPsnr > 30 ? { text: `the training photos are reproduced to ${db(r.trainPsnr)}`, tone: 'ok' }
            : { text: `after ${r.step} steps the training photos are at ${db(r.trainPsnr)}; more steps would still lower the loss`, tone: 'warn' };
      return {
        hud: `step ${r.step}: {train|loss ${f(r.loss, 5)}}, {fit|training PSNR ${db(r.trainPsnr)}}`,
        rows: [
          `a node holds 4 raw numbers; a point takes the bilinear blend of the 4 nodes around it: nodes ${r.cell.slice(0, 4).join(', ')}, weights ${r.cell.slice(4).map((x) => f(x, 2)).join(', ')}`,
          `{sigma|σ} = ${VL.SIGMA_SCALE} · softplus(raw), color = sigmoid(raw): any raw number gives a density above 0 and a color between 0 and 1`,
          `a ray takes ${VL.SAMPLES} samples across the square; {C|C} = Σ {w|wᵢ}cᵢ + {T|T_end} · background, as for one ray above, with the grid as the field`,
          `loss = mean over ${r.rayCount} rays and 3 colors of (C − photo)² = {train|${f(r.loss, 5)}}`,
          `the gradient goes back through the sum, the activations and the blend to the raw numbers (each ray's share is scaled by ${f(r.scale, 6)})`,
          `Adam (Kingma and Ba, 2015) moves each of the ${r.params} raw numbers by about {train|${LR}} per step, against its gradient`,
        ],
        status,
        values: [['step', String(r.step), 'train'], ['loss', f(r.loss, 5), 'train'], ['train PSNR', db(r.trainPsnr), 'fit'], ['photos', String(r.cameraCount)], ['raw numbers', String(r.params)], ['learning rate', String(LR)]],
        fact: 'The same sum as one ray, run backwards: the pixel error says how much each sample should change, and each sample passes that to the four nodes around it. Press ▶ to watch the field form from a haze.',
      };
    },
    panel: panelFor(true),
  };

  // ============================================================ a new view
  const novel = {
    id: 'train.novel', group: 'train', topic: 'train', label: 'A new view', inputTitle: 'The novel camera', home: HOME, grid: 'none', axes: false,
    init: { ...INIT },
    params: [PARAM_ANGLE, PARAM_ITER, PARAM_CAMS],
    panelTitle: 'The cameras',
    presets: [
      { label: 'a full ring, camera between photos', set: { tArr: 'ring', tCams: 16, tIter: 90, tAng: 100 } },
      { label: 'a full ring, 6 photos', set: { tArr: 'ring', tCams: 6, tIter: 90, tAng: 120 } },
      { label: 'one side only: a view from the unseen side', set: { tArr: 'half', tCams: 16, tIter: 90, tAng: 90 } },
      { label: 'one side only: a view among the photos', set: { tArr: 'half', tCams: 16, tIter: 90, tAng: 270 } },
      { label: 'three clusters', set: { tArr: 'clusters', tCams: 15, tIter: 90, tAng: 30 } },
    ],
    regions: ['Photos from a camera', 'Rendering the grid'],
    setup(ctx) {
      const aim = (x, y) => {
        const map = this.layout?.map;
        if (!map) return;
        ctx.state().tAng = Math.round(deg(Math.atan2(map.wy(y), map.wx(x))));
        ctx.update();
      };
      setupOverlay(ctx, { down: aim, move: aim });
    },
    leave(ctx) { leaveOverlay(ctx); },
    edited,
    run(m, ctx) {
      const run = runOf(m, ctx), tr = run.tr, sc = sceneOf();
      const mea = measures(tr, run.done);
      const angle = Math.round(m.tAng);
      const nov = novelAt(tr, angle);
      const sweep = run.done ? sweepOf(tr) : null;
      const cam = ringCamera(angle);
      const ray = VL.pixelRay(cam, 0, Math.floor(VL.PIXELS / 2), VL.PIXELS, VL.FOV);
      const span = VL.squareSpan(ray[0], ray[1], ray[2], ray[3]);
      const cameraAngles = Array.from({ length: tr.count }, (_, c) => deg(Math.atan2(tr.cams[3 * c + 1], tr.cams[3 * c])));
      return {
        ...run, sc, mea, sweep, nov, angle, cam, ray, span, delta: span[1] > span[0] ? (span[1] - span[0]) / VL.SAMPLES : 0, trainPsnr: mea.trainPsnr, cameraAngles,
        cameraCount: tr.count, photo: nov.truth, psnrValue: nov.psnr,
      };
    },
    draw(v, m, r, ctx) { paintOverlay(ctx, (g, area) => this.paint(g, area, m, r)); },
    paint(g, area, m, r) {
      const compact = area.h < 300, narrow = area.w < 620;
      this.layout = {};
      const side = narrow ? Math.min(area.w * 0.36, area.h * 0.34) : Math.min(compact ? area.h : area.h * 0.5, area.w * 0.34);
      this.layout.map = sceneMap(g, { x: area.x, y: area.y, w: side, h: side }, {
        half: 2.0, shapes: r.sc.shapes, light: r.sc.light, cams: r.tr.cams, novel: r.cam, fan: 'edges', coverage: r.tr.reach, fov: VL.FOV, title: narrow ? 'drag to aim' : 'drag to move the novel camera',
      });
      const x0 = area.x + side + 16, w = area.w - side - 16, rowH = narrow ? 18 : Math.min(34, (side - 56) / 3), gap = narrow ? 16 : 22;
      const rows = [['true photo', r.nov.truth, C.exact], ['learned grid', r.nov.learned, C.coarse], ['difference', r.nov.error.map((e) => Math.min(1, 3 * e)), C.bad]];
      rows.forEach(([name, photo, color], i) => {
        const y = area.y + gap + i * (rowH + gap);
        text(g, name, x0, y - 4, { size: 11, color, weight: 600, halo: false });
        photoRow(g, x0, y, w, rowH, photo);
        g.strokeStyle = C.axis;
        g.strokeRect(x0 + 0.5, y + 0.5, w - 1, rowH - 1);
      });
      const textY = area.y + gap + 3 * (rowH + gap) - 2;
      if (compact) return;
      text(g, `novel camera at ${f(r.angle, 0)}°: ${db(r.nov.psnr)}`, x0, textY, { size: 12.5, color: NOVEL, weight: 700, halo: false });
      text(g, `training photos: ${db(r.trainPsnr)}`, x0, textY + 17, { size: 11.5, color: CAMERA, weight: 600, halo: false });
      const below = Math.max(side, textY + 24 - area.y) + 12;
      if (!r.done) pill(g, `training: step ${r.step} of ${r.target}`, area.x + area.w, area.y + below + 14, C.alpha, { size: 12, align: 'right' });
      sweepPlot(g, { x: area.x, y: area.y + below, w: area.w, h: area.h - below }, {
        sweep: r.sweep, angle: r.angle, trainPsnr: r.trainPsnr, cameraAngles: r.cameraAngles, unseenDegrees: UNSEEN_DEGREES,
      });
    },
    explain(m, r) {
      const gap = r.trainPsnr - r.nov.psnr;
      const status = r.step === 0 ? { text: 'the field has not been trained: every new view is the haze', tone: 'info' }
        : r.nov.degrees > UNSEEN_DEGREES ? { text: `no training camera is within ${UNSEEN_DEGREES}° of this view (the nearest is ${f(r.nov.degrees, 0)}° away): the grid is drawing something it has not seen, ${db(r.nov.psnr)}`, tone: 'bad' }
          : gap > 6 ? { text: `${f(gap, 1)} dB below the training photos: a view between the photos is not a view the grid was fit to`, tone: 'warn' }
            : { text: `close to the training photos (${f(gap, 1)} dB below): the nearest training camera is ${f(r.nov.degrees, 0)}° away`, tone: 'ok' };
      const s = r.sweep;
      return {
        hud: `novel camera at ${f(r.angle, 0)}°: {fit|${db(r.nov.psnr)}} on a new view, {train|${db(r.trainPsnr)}} on the training photos`,
        rows: [
          `PSNR = 10 log10(1 / mean squared error) = 10 log10(1 / ${f(10 ** (-r.nov.psnr / 10), 5)}) = {fit|${db(r.nov.psnr)}} for the learned photo against the true one`,
          `the true photo is ray-traced from the scene; the learned one is ${VL.PIXELS} rays through the grid, ${VL.SAMPLES} samples each, with nothing from the training photos`,
          `the nearest training camera is ${f(r.nov.degrees, 0)}° away (camera ${r.nov.camera + 1})`,
          s ? `over ${s.angles.length} novel cameras all round the ring: mean {fit|${db(s.mean)}}, worst ${db(s.worst)} at ${f(s.worstAt, 0)}°` : 'the sweep is shown when training reaches the chosen step',
          `the middle pixel's ray enters the square at s = ${f(r.span[0], 2)} and leaves at ${f(r.span[1], 2)}; δ = ${f(r.delta, 4)}`,
        ],
        status,
        values: [['novel angle', `${f(r.angle, 0)}°`, 'ray'], ['novel PSNR', db(r.nov.psnr), 'fit'], ['training PSNR', db(r.trainPsnr), 'train'], ['nearest photo', `${f(r.nov.degrees, 0)}°`], ['mean over ring', s ? db(s.mean) : 'none', 'fit'], ['step', String(r.step)]],
        fact: 'Training photos are matched closely; the test is a camera that was not used. The more photos, and the more directions they cover, the smaller the gap.',
      };
    },
    panel: panelFor(true),
  };

  // ============================================================ where no photo reaches
  const unseen = {
    id: 'train.unseen', group: 'train', topic: 'train', label: 'No photo reaches', inputTitle: 'The unseen side', home: HOME, grid: 'none', axes: false,
    init: { ...INIT },
    params: [PARAM_ANGLE, PARAM_CAMS],
    panelTitle: 'The cameras',
    presets: [
      { label: 'one side only, 16 photos', set: { tArr: 'half', tCams: 16, tIter: 90, tAng: 90 } },
      { label: 'one side only, 32 photos', set: { tArr: 'half', tCams: 32, tIter: 90, tAng: 90 } },
      { label: 'three clusters', set: { tArr: 'clusters', tCams: 15, tIter: 90, tAng: 30 } },
      { label: 'a full ring, for comparison', set: { tArr: 'ring', tCams: 16, tIter: 90, tAng: 90 } },
    ],
    regions: ['Where the photos reach', 'Rendering the grid'],
    setup(ctx) {
      const aim = (x, y) => {
        const map = this.layout?.map;
        if (!map) return;
        ctx.state().tAng = Math.round(deg(Math.atan2(map.wy(y), map.wx(x))));
        ctx.update();
      };
      setupOverlay(ctx, { down: aim, move: aim });
    },
    leave(ctx) { leaveOverlay(ctx); },
    edited,
    run(m, ctx) {
      const run = runOf(m, ctx), tr = run.tr, sc = sceneOf();
      const mea = measures(tr, run.done), angle = Math.round(m.tAng), nov = novelAt(tr, angle);
      const sweep = run.done ? sweepOf(tr) : null;
      const unreached = tr.reach.map((c) => c === 0);
      const cameraAngles = Array.from({ length: tr.count }, (_, c) => deg(Math.atan2(tr.cams[3 * c + 1], tr.cams[3 * c])));
      return {
        ...run, sc, mea, sweep, nov, angle, cam: ringCamera(angle), trainPsnr: mea.trainPsnr, cameraAngles, unreached, nodes: nodeValues(tr), reach: tr.reach,
        reachInfo: reachOf(tr), rayCount: tr.set.rays.length / 4, cameraCount: tr.count, photo: nov.truth,
      };
    },
    draw(v, m, r, ctx) { paintOverlay(ctx, (g, area) => this.paint(g, area, m, r)); },
    paint(g, area, m, r) {
      const compact = area.h < 300;
      this.layout = {};
      const side = Math.min(compact ? area.h : area.h * 0.52, (area.w - 24) / 3);
      this.layout.map = sceneMap(g, { x: area.x, y: area.y, w: side, h: side }, {
        half: 2.0, shapes: r.sc.shapes, light: r.sc.light, cams: r.tr.cams, novel: r.cam, fan: 'edges', coverage: r.reach, unseen: true, fov: VL.FOV, title: 'coverage',
      });
      gridPanel(g, { x: area.x + side + 12, y: area.y, w: side, h: side }, densityImage(r.nodes), { title: 'learned density', hatch: r.unreached });
      gridPanel(g, { x: area.x + 2 * side + 24, y: area.y, w: side, h: side }, colorImage(r.nodes), { title: 'learned color', hatch: r.unreached });
      text(g, 'shaded: no photo sees these nodes', area.x, area.y + side + 14, { size: 11, color: '#d97ac0', weight: 600, halo: false });
      if (!r.done) pill(g, `training: step ${r.step} of ${r.target}`, area.x + area.w, area.y + side + 16, C.alpha, { size: 12, align: 'right' });
      if (compact) return;
      sweepPlot(g, { x: area.x, y: area.y + side + 22, w: area.w, h: area.h - side - 22 }, {
        sweep: r.sweep, angle: r.angle, trainPsnr: r.trainPsnr, cameraAngles: r.cameraAngles, unseenDegrees: UNSEEN_DEGREES,
      });
    },
    explain(m, r) {
      const s = r.sweep, haze = r.mea.hazeUnseen, seen = r.mea.hazeSeen;
      const unreached = 1 - r.reachInfo.fraction;
      const status = unreached < 0.02 ? { text: `rays reach ${pct(r.reachInfo.fraction)} of the nodes: there is no unseen side here, and the worst novel view is ${s ? db(s.worst) : 'still being computed'}`, tone: 'ok' }
        : s && s.farCount > 0 ? { text: `${pct(unreached)} of the nodes are never reached; novel cameras more than ${UNSEEN_DEGREES}° from every photo average ${db(s.far)}, against ${db(s.near)} near a photo`, tone: 'bad' }
          : { text: `${pct(unreached)} of the nodes are never reached`, tone: 'warn' };
      return {
        hud: `{fit|${pct(unreached)} of the nodes are reached by no photo}: ${s && s.farCount ? `novel views from the unseen side average ${db(s.far)}` : 'every novel view has a photo near it'}`,
        rows: [
          `a node that no ray sees gets almost no gradient, so nothing checks it: it starts as a gray haze, density {sigma|σ} = ${VL.SIGMA_SCALE} · softplus(${VL.DENSITY_START}) = ${f(VL.SIGMA_SCALE * VL.softplus(VL.DENSITY_START), 2)}, and drifts with whatever tiny gradients reach it`,
          `mean density in empty space (true density 0): {fit|${Number.isFinite(seen) ? f(seen, 3) : 'none'}} where rays reach (${r.mea.emptySeen} nodes), {error|${Number.isFinite(haze) ? f(haze, 3) : 'none'}} where none does (${r.mea.emptyUnseen} nodes)`,
          'a ray from a camera on the unseen side crosses those nodes and meets the surfaces from the side no photo showed; nothing ties either to the true scene',
          s ? `${s.farCount} of ${s.angles.length} sampled novel cameras are more than ${UNSEEN_DEGREES}° from every photo${s.farCount ? `: mean ${db(s.far)}; the others average ${db(s.near)}` : ''}` : 'the sweep is shown when training reaches the chosen step',
          `novel camera at ${f(r.angle, 0)}°: ${db(r.nov.psnr)}, ${f(r.nov.degrees, 0)}° from the nearest photo`,
        ],
        status,
        values: [['unreached nodes', pct(unreached), 'error'], ['empty space, seen', Number.isFinite(seen) ? f(seen, 3) : 'none', 'fit'], ['empty space, unseen', Number.isFinite(haze) ? f(haze, 3) : 'none', 'error'], ['training PSNR', db(r.trainPsnr), 'train'], ['far-side PSNR', s && s.farCount ? db(s.far) : 'none', 'error'], ['novel PSNR', db(r.nov.psnr), 'fit']],
        fact: 'A learned scene is only as good as its photos. Where none looks, the field is a guess, and rays from a new camera pass through that guess.',
      };
    },
    panel: panelFor(false),
  };

  return [photos, fit, novel, unseen];
}
