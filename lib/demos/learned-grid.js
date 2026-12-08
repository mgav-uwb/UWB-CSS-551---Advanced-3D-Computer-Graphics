// learned-grid: the L19 ray traced scene as a learned voxel grid, live. An 80 x 48 x 80 grid of density and color, fitted to 48 ray
// traced photos (tools/gen-lecture-figures-learned-scene.mjs), is ray marched in the browser by a WebGL2 fragment shader (a 3D texture,
// the same march the fit was trained through, lib/core/learned-scene.js GRID_FRAG); without WebGL2 the same march runs on the CPU at a
// lower resolution. Two fits: photos from a full ring, and photos from a 120 degree arc only. The camera orbits; "True render" shows
// the Whitted ray tracer's image for the same camera (a JavaScript port, 128 x 128, about 35 ms), "Error" the difference, and the peak
// signal-to-noise ratio (PSNR, decibels) of each fit against the truth is live. The point: from the unseen side of the one-sided
// fit the grid shows fog and floaters, and the mirror is a cloudy ball, because nothing asked the grid to explain those views.
import { SliderRow, ValueTable, makeCard, makeButton, makeRow } from '../core/cockpit.js';
import { makeShell } from '../core/demo-shell.js';
import { resolveControlIds } from './registry.js';
import * as LS from '../core/learned-scene.js';

const ASSETS = new URL('../../media/learned-scene/', import.meta.url);
const RES = 128;          // measurement resolution (truth image, PSNR, error map), as the lecture's held-out views
const DISPLAY = 448;      // the WebGL canvas

const PARAMS = {
  az: { label: 'azimuth', min: -180, max: 180, step: 1, value: 0, format: (v) => `${v.toFixed(0)}°` },
  el: { label: 'elevation', min: 3, max: 85, step: 1, value: 35, format: (v) => `${v.toFixed(0)}°` },
};
const FITS = [['full', 'Full ring'], ['one', 'One-sided arc']];
const PRESETS = [
  { label: 'Seen side', az: 0, el: 35 },
  { label: 'Side', az: 90, el: 35 },
  { label: 'Unseen side', az: 180, el: 35 },
  { label: 'Mirror', az: 20, el: 25, target: LS.MIRROR.c, dist: 1.7 },
];

const HELP_HTML = `
  <h4>What you're seeing</h4>
  <p>A scene of diffuse spheres, a box on a checker floor, a mirror sphere and a glass sphere, ray traced (Whitted style) from 48 cameras. A grid of
  80 × 48 × 80 voxels, each holding a density and a color, was fitted to those photos by differentiable volume rendering and Adam, as in the volume
  lab. Here the fitted grid is ray marched in your browser: for each pixel a ray steps through the grid, reading a trilinearly interpolated density
  and color and compositing front to back (the same sum as NeRF, with a grid in place of a network).</p>
  <h4>Two fits</h4>
  <p><b>Full ring</b>: the 48 photos surround the scene. <b>One-sided arc</b>: all 48 photos come from within 60° of the front; the dial in the rail shows the
  training azimuths in green. Everything the one-sided fit saw looks right, and a camera swung to the unseen side shows fog, floaters and smeared backs of the objects.</p>
  <h4>Show</h4>
  <p><b>Learned</b> is the grid. <b>True render</b> is the ray tracer for the same camera. <b>Error</b> is the largest channel difference, brightened. The
  readouts are the PSNR of each fit against the true render of the current camera, at 128 × 128 pixels (peak signal-to-noise ratio, in decibels; higher is better, 25 is good, 15 is poor).</p>
  <h4>Try this</h4>
  <p>One-sided arc, then <b>Unseen side</b>: the PSNR falls from about 25 dB to 16 dB while the full ring stays near 23 dB. <b>Mirror</b>: both grids show a cloudy ball in place of a sharp
  reflection, because one color per voxel can only store an average of what the mirror showed.</p>
  <h4>Assets</h4>
  <p>media/learned-scene/full.bin and one.bin: 1.2 MB each, 4 bytes per voxel (color feature and raw density, 8 bits each), exported by
  tools/export-learned-scene.mjs. The degree-2 spherical-harmonic fit of the lecture is not shipped.</p>
  <p class="demo-shell-help-panel-hint">Esc, ×, or click outside to close.</p>
`;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const wrap180 = (a) => ((((a + 180) % 360) + 360) % 360) - 180;

/** the max-channel difference as an orange ramp, like the lecture's error panels */
function errorPixels(a, b, out) {
  for (let i = 0; i < a.length / 3; i++) {
    let m = 0;
    for (let c = 0; c < 3; c++) m = Math.max(m, Math.abs(a[3 * i + c] - b[3 * i + c]));
    const v = Math.min(1, m * 2.5);
    out[4 * i] = 255 * v; out[4 * i + 1] = 217 * v; out[4 * i + 2] = 51 * v; out[4 * i + 3] = 255;
  }
}
function toImageData(rgb, id) {
  for (let i = 0; i < rgb.length / 3; i++) {
    id.data[4 * i] = Math.round(255 * rgb[3 * i]); id.data[4 * i + 1] = Math.round(255 * rgb[3 * i + 1]);
    id.data[4 * i + 2] = Math.round(255 * rgb[3 * i + 2]); id.data[4 * i + 3] = 255;
  }
}

export function make(container, { stage = 'embed', controls = [] } = {}) {
  const shell = makeShell(container, {
    stage, help: { html: HELP_HTML }, nav: null,
    legend: 'drag to orbit · wheel to zoom · the presets jump to the seen side, the unseen side, the mirror',
  });
  const sceneEl = shell.sceneEl, railEl = shell.railEl;
  const state = { az: 0, el: 35, dist: LS.CAM_R, target: [...LS.TARGET], fit: 'one', show: 'learned', arc: [-60, 60] };
  const meta = { fits: {} };
  const data = {};               // fit -> { bytes, tex, cpu }
  const truth = { key: '', img: null };
  const psnrs = { full: NaN, one: NaN };
  let gl = null, prog = null, fbo = null, fboTex = null, vao = null, loc = {};
  let measureTimer = 0, ready = false, usingCpu = false;

  // ---- the scene area: the GPU canvas, a 2D canvas for the true render / error / CPU fallback, a caption
  const wrap = document.createElement('div');
  wrap.style.cssText = 'position:relative;width:100%;height:100%;display:flex;align-items:center;justify-content:center;background:#0b0c10;touch-action:none;cursor:grab;';
  const glCanvas = document.createElement('canvas');
  glCanvas.width = glCanvas.height = DISPLAY;
  const imgCanvas = document.createElement('canvas');
  imgCanvas.width = imgCanvas.height = RES;
  imgCanvas.style.display = 'none';
  imgCanvas.style.imageRendering = 'auto';
  for (const c of [glCanvas, imgCanvas]) { c.style.cssText += ';height:100%;width:auto;max-width:100%;aspect-ratio:1/1;'; c.className = 'ls-canvas'; }
  const hud = document.createElement('div');
  hud.style.cssText = 'position:absolute;left:8px;bottom:8px;padding:3px 8px;border-radius:6px;background:rgba(11,12,16,0.78);color:#e7eaf0;font:600 12px/1.3 -apple-system,Segoe UI,Roboto,sans-serif;pointer-events:none;';
  hud.textContent = 'loading the grids…';
  wrap.append(glCanvas, imgCanvas, hud);
  sceneEl.appendChild(wrap);
  const ictx = imgCanvas.getContext('2d');
  const idata = ictx.createImageData(RES, RES);

  // ---- rail
  const fitCard = makeCard(railEl, 'Fit');
  const fitRow = makeRow(fitCard);
  const fitBtns = {};
  for (const [id, label] of FITS) fitBtns[id] = makeButton(fitRow, label, () => { state.fit = id; state.arc = meta.fits[id] ? meta.fits[id].arcDeg : state.arc; refresh(); });
  const showCard = makeCard(railEl, 'Show');
  const showRow = makeRow(showCard);
  const showBtns = {};
  for (const [id, label] of [['learned', 'Learned'], ['truth', 'True render'], ['error', 'Error']]) showBtns[id] = makeButton(showRow, label, () => { state.show = id; refresh(); });
  const viewCard = makeCard(railEl, 'View');
  const presetRow = makeRow(viewCard);
  for (const p of PRESETS) makeButton(presetRow, p.label, () => setView(p));
  const ids = stage === 'full' ? Object.keys(PARAMS) : resolveControlIds(PARAMS, controls, 'learned-grid');
  const sliders = {};
  for (const id of ids) {
    sliders[id] = new SliderRow(viewCard, { id: `learned-grid-${id}`, ...PARAMS[id], value: state[id] });
    sliders[id].onInput((v) => { state[id] = v; schedule(); });
  }
  const readCard = makeCard(railEl, 'PSNR at this camera');
  const table = new ValueTable(readCard, { rows: [
    { id: 'az', label: 'azimuth', className: 'row-v', format: (v) => `${v.toFixed(0)}°` },
    { id: 'full', label: 'full ring', className: 'row-u', format: (v) => (Number.isFinite(v) ? `${v.toFixed(1)} dB` : '…') },
    { id: 'one', label: 'one-sided', className: 'row-w', format: (v) => (Number.isFinite(v) ? `${v.toFixed(1)} dB` : '…') },
    { id: 'seen', label: 'photos here?', className: 'row-h', format: (v) => (v ? 'yes' : 'no') },
  ] });

  const dialCard = makeCard(railEl, 'Photos and camera');
  const dial = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  dial.setAttribute('viewBox', '-60 -60 120 120');
  dial.style.cssText = 'width:112px;height:112px;display:block;margin:0 auto;';
  dialCard.appendChild(dial);

  // ---- the camera
  const camOf = (az, el, dist = state.dist, target = state.target) => LS.camera(az, el, { target, dist });
  const curCam = () => camOf(state.az, state.el);
  const arcHas = (az, arc) => (arc[1] - arc[0] >= 360) || (az >= arc[0] && az <= arc[1]);
  function setView(p) {
    state.az = p.az; state.el = p.el;
    state.target = p.target ? [...p.target] : [...LS.TARGET];
    state.dist = p.dist ?? LS.CAM_R;
    for (const id of ids) sliders[id].set(state[id]);
    schedule();
  }

  // ---- WebGL2
  function initGl() {
    const g = glCanvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
    if (!g) return false;
    const mk = (type, src) => { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s)); return s; };
    prog = g.createProgram();
    g.attachShader(prog, mk(g.VERTEX_SHADER, LS.GRID_VERT)); g.attachShader(prog, mk(g.FRAGMENT_SHADER, LS.GRID_FRAG));
    g.bindAttribLocation(prog, 0, 'p');
    g.linkProgram(prog);
    if (!g.getProgramParameter(prog, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(prog));
    for (const n of ['uVol', 'uO', 'uF', 'uR', 'uU', 'uTan', 'uRes', 'uFeat', 'uRaw', 'uBmin', 'uBmax', 'uSky', 'uDim', 'uStep', 'uSig']) loc[n] = g.getUniformLocation(prog, n);
    vao = g.createVertexArray(); g.bindVertexArray(vao);
    const buf = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, buf);
    g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
    g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
    fboTex = g.createTexture(); g.bindTexture(g.TEXTURE_2D, fboTex);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, RES, RES, 0, g.RGBA, g.UNSIGNED_BYTE, null);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST);
    fbo = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fbo);
    g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, fboTex, 0);
    g.bindFramebuffer(g.FRAMEBUFFER, null);
    gl = g;
    return true;
  }
  function uploadGrid(name) {
    const d = data[name], m = meta.fits[name];
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, tex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, LS.NX, LS.NY, LS.NZ, 0, gl.RGBA, gl.UNSIGNED_BYTE, d.bytes);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
    d.tex = tex; d.m = m;
  }
  /** draw one fit from the camera into the current framebuffer at res x res */
  function drawGrid(name, cam, res) {
    const d = data[name];
    gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, d.tex);
    gl.uniform1i(loc.uVol, 0);
    gl.uniform3fv(loc.uO, cam.o); gl.uniform3fv(loc.uF, cam.f); gl.uniform3fv(loc.uR, cam.r); gl.uniform3fv(loc.uU, cam.u);
    gl.uniform1f(loc.uTan, cam.tan); gl.uniform1f(loc.uRes, res);
    gl.uniform2f(loc.uFeat, d.m.featLo, d.m.featHi); gl.uniform2f(loc.uRaw, d.m.rawLo, d.m.rawHi);
    gl.uniform3fv(loc.uBmin, LS.BMIN); gl.uniform3fv(loc.uBmax, LS.BMAX); gl.uniform3fv(loc.uSky, LS.SKY);
    gl.uniform3f(loc.uDim, LS.NX, LS.NY, LS.NZ); gl.uniform1f(loc.uStep, LS.STEP); gl.uniform1f(loc.uSig, LS.SIG_SCALE);
    gl.viewport(0, 0, res, res);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** the fit's image at RES x RES, rgb floats, top row first (read back from the GPU, or marched on the CPU) */
  function learnedImage(name, cam) {
    if (usingCpu) return LS.renderGrid(data[name].cpu, cam, RES);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    drawGrid(name, cam, RES);
    const px = new Uint8Array(RES * RES * 4);
    gl.readPixels(0, 0, RES, RES, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const img = new Float32Array(RES * RES * 3);
    for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) {
      const s = 4 * ((RES - 1 - j) * RES + i), o = 3 * (j * RES + i);
      img[o] = px[s] / 255; img[o + 1] = px[s + 1] / 255; img[o + 2] = px[s + 2] / 255;
    }
    return img;
  }
  function truthImage(cam) {
    const key = [state.az, state.el, state.dist, ...state.target].join('|');
    if (truth.key !== key) { truth.img = LS.traceImage(cam, RES, RES); truth.key = key; }
    return truth.img;
  }

  // ---- drawing
  function drawDial() {
    const R = 44, pt = (a, r = R) => [r * Math.sin(a * Math.PI / 180), r * Math.cos(a * Math.PI / 180)];
    const [a0, a1] = state.arc, full = a1 - a0 >= 360;
    let arc = '';
    if (full) arc = `<circle r="${R}" fill="none" stroke="#2fbf71" stroke-width="5"/>`;
    else { const p0 = pt(a0), p1 = pt(a1); arc = `<path d="M${p0[0]},${p0[1]} A${R},${R} 0 ${a1 - a0 > 180 ? 1 : 0} 0 ${p1[0]},${p1[1]}" fill="none" stroke="#2fbf71" stroke-width="5" stroke-linecap="round"/>`; }
    const c = pt(state.az), seen = arcHas(wrap180(state.az), state.arc);
    dial.innerHTML = `<circle r="${R}" fill="none" stroke="#3a4152" stroke-width="1"/>${arc}<circle r="5" fill="#8b93a7"/>
      <line x1="0" y1="0" x2="${c[0]}" y2="${c[1]}" stroke="${seen ? '#e7eaf0' : '#ff6b5b'}" stroke-width="1.5"/>
      <circle cx="${c[0]}" cy="${c[1]}" r="5.5" fill="${seen ? '#e7eaf0' : '#ff6b5b'}"/>
      <text x="0" y="57" text-anchor="middle" font-size="8" fill="#8b93a7">front (azimuth 0)</text>`;
  }
  function refresh() {
    for (const [id, b] of Object.entries(fitBtns)) b.classList.toggle('on', state.fit === id);
    for (const [id, b] of Object.entries(showBtns)) b.classList.toggle('on', state.show === id);
    if (!ready) return;
    const cam = curCam();
    const az = wrap180(state.az);
    table.update('az', az);
    table.update('seen', arcHas(az, state.arc));
    drawDial();
    if (state.show === 'learned' && !usingCpu) {
      imgCanvas.style.display = 'none'; glCanvas.style.display = '';
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      drawGrid(state.fit, cam, DISPLAY);
    } else {
      glCanvas.style.display = 'none'; imgCanvas.style.display = '';
      const t = truthImage(cam);
      if (state.show === 'truth') toImageData(t, idata);
      else {
        const l = learnedImage(state.fit, cam);
        if (state.show === 'error') errorPixels(l, t, idata.data); else toImageData(l, idata);
      }
      ictx.putImageData(idata, 0, 0);
    }
    clearTimeout(measureTimer);
    measureTimer = setTimeout(measure, usingCpu ? 250 : 120);
    paintHud();
  }
  function paintHud() {
    const name = (FITS.find((f) => f[0] === state.fit) || [])[1];
    const what = { learned: 'learned grid', truth: 'true render (ray traced)', error: 'error vs the true render' }[state.show];
    const both = Number.isFinite(psnrs.full) ? `   |   PSNR full ring ${psnrs.full.toFixed(1)} dB, one-sided ${psnrs.one.toFixed(1)} dB` : '';
    hud.textContent = `${name}: ${what}${both}`;
  }
  /** PSNR of both fits against the true render, at RES x RES; runs when the camera has been still for a moment */
  function measure() {
    if (!ready) return;
    const cam = curCam(), t = truthImage(cam);
    for (const [id] of FITS) { psnrs[id] = LS.psnr(learnedImage(id, cam), t); table.update(id, psnrs[id]); }
    container.dataset.lsPsnrFull = psnrs.full.toFixed(2);
    container.dataset.lsPsnrOne = psnrs.one.toFixed(2);
    paintHud();
  }
  let rafPending = false;
  function schedule() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(() => { rafPending = false; for (const id of ids) sliders[id].set(state[id]); refresh(); });
  }

  // ---- pointer: drag orbits (the scene follows the hand), wheel zooms
  let drag = null;
  wrap.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; wrap.setPointerCapture(e.pointerId); wrap.style.cursor = 'grabbing'; });
  wrap.addEventListener('pointermove', (e) => {
    if (!drag) return;
    state.az = wrap180(state.az - 0.4 * (e.clientX - drag.x));
    state.el = clamp(state.el + 0.3 * (e.clientY - drag.y), PARAMS.el.min, PARAMS.el.max);
    drag.x = e.clientX; drag.y = e.clientY;
    schedule();
  });
  const endDrag = () => { drag = null; wrap.style.cursor = 'grab'; };
  wrap.addEventListener('pointerup', endDrag); wrap.addEventListener('pointercancel', endDrag);
  wrap.addEventListener('wheel', (e) => { e.preventDefault(); state.dist = clamp(state.dist * Math.exp(0.001 * e.deltaY), 1.2, 6); schedule(); }, { passive: false });

  refresh();

  // ---- assets
  async function load() {
    try {
      const m = await (await fetch(new URL('meta.json', ASSETS))).json();
      Object.assign(meta, m);
      await Promise.all(FITS.map(async ([id]) => {
        const r = await fetch(new URL(meta.fits[id].file, ASSETS));
        if (!r.ok) throw new Error(`${meta.fits[id].file}: ${r.status}`);
        data[id] = { bytes: new Uint8Array(await r.arrayBuffer()) };
      }));
      let ok = false;
      try { ok = initGl(); } catch (err) { console.warn('learned-grid: WebGL2 setup failed, marching on the CPU', err); }
      if (ok) for (const [id] of FITS) uploadGrid(id);
      else { usingCpu = true; for (const [id] of FITS) data[id].cpu = LS.decodeGrid(data[id].bytes, meta.fits[id]); }
      state.arc = meta.fits[state.fit].arcDeg;
      ready = true;
      container.dataset.lsReady = usingCpu ? 'cpu' : 'gpu';
      refresh();
      measure();
    } catch (err) {
      console.warn('learned-grid: could not load the grids', err);
      hud.textContent = 'the learned grids failed to load (network or asset problem)';
    }
  }
  load();

  const api = { state, setView, refresh, measure, psnrs, ready: () => ready, usingCpu: () => usingCpu };
  return { model: state, sliders, panel: table, api };
}
