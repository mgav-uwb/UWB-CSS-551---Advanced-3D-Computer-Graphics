// learned-scene: the L19 test scene and its learned voxel grid, for the browser demos (learned-grid, gsplat-learned) and their
// tests. No DOM, no dependencies.
//   1. the scene and its Whitted ray tracer (diffuse spheres, a box on a checker floor, a mirror sphere, a glass sphere, one point
//      light with shadows, a constant sky), copied from tools/gen-lecture-figures-learned-scene.mjs so the "true" image here is the
//      image the grids were fitted to; the cameras are the generator's (camera, trainCams, ringEvalCams, ...);
//   2. the fitted grid as shipped (media/learned-scene/*.bin, written by tools/export-learned-scene.mjs): per voxel 4 bytes,
//      rgb = the color feature (pre-sigmoid), a = the raw density (pre-softplus), each quantized to 8 bits over a range in meta.json;
//      decodeGrid() undoes that, renderGrid() is the generator's volume renderer (K = 1) on the CPU, GRID_FRAG is the same march as a
//      WebGL2 fragment shader;
//   3. psnr().
const SKY = [0.6, 0.76, 0.95];
const LIGHT = [-1.3, 2.4, 1.4];
const TARGET = [0, -0.7, 0];
const CAM_R = 4.0;
const FOV_TAN = Math.tan((42 / 2) * Math.PI / 180);
const FLOOR_TOP = -1.0;
const spheres = [
  { c: [-0.6, -0.6, 0.1], r: 0.4, kind: 'diffuse', col: [0.82, 0.18, 0.16], name: 'red' },
  { c: [-0.1, -0.8, -0.85], r: 0.2, kind: 'diffuse', col: [0.95, 0.8, 0.15], name: 'yellow' },
  { c: [0.5, -0.6, 0.4], r: 0.4, kind: 'mirror', col: [0.9, 0.9, 0.9], name: 'mirror' },
  { c: [-0.2, -0.72, 0.95], r: 0.28, kind: 'glass', col: [1, 1, 1], name: 'glass' },
];
const boxes = [
  { lo: [-1.35, -1.1, -1.35], hi: [1.35, FLOOR_TOP, 1.35], kind: 'diffuse', floor: true, col: [0.8, 0.8, 0.8] },
  { lo: [0.45, -1.0, -0.95], hi: [1.05, -0.4, -0.35], kind: 'diffuse', col: [0.15, 0.3, 0.8], name: 'box' },
];
const MIRROR = spheres[2];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => mul(a, 1 / Math.hypot(a[0], a[1], a[2]));
const reflect = (d, n) => sub(d, mul(n, 2 * dot(d, n)));

function hitSphere(o, d, s, tmin) {
  const oc = sub(o, s.c);
  const b = dot(oc, d), c = dot(oc, oc) - s.r * s.r, disc = b * b - c;
  if (disc < 0) return Infinity;
  const q = Math.sqrt(disc);
  const t0 = -b - q, t1 = -b + q;
  return t0 > tmin ? t0 : t1 > tmin ? t1 : Infinity;
}
function hitBox(o, d, bx, tmin) {
  let t0 = -Infinity, t1 = Infinity, ax = -1, sg = 1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-12) { if (o[i] < bx.lo[i] || o[i] > bx.hi[i]) return null; continue; }
    let a = (bx.lo[i] - o[i]) / d[i], b = (bx.hi[i] - o[i]) / d[i], s = -1;
    if (a > b) { const t = a; a = b; b = t; s = 1; }
    if (a > t0) { t0 = a; ax = i; sg = s; }
    if (b < t1) t1 = b;
  }
  if (t0 > t1 || t1 < tmin || t0 < tmin) return null; // boxes are never entered from inside
  const n = [0, 0, 0]; n[ax] = sg;
  return { t: t0, n };
}
function nearest(o, d, tmin) {
  let best = { t: Infinity };
  for (const s of spheres) {
    const t = hitSphere(o, d, s, tmin);
    if (t < best.t) best = { t, obj: s, sphere: true };
  }
  for (const b of boxes) {
    const h = hitBox(o, d, b, tmin);
    if (h && h.t < best.t) best = { t: h.t, obj: b, n: h.n };
  }
  if (best.t === Infinity) return null;
  best.p = add(o, mul(d, best.t));
  if (best.sphere) best.n = mul(sub(best.p, best.obj.c), 1 / best.obj.r);
  return best;
}
function shadowFactor(p, n) {
  const L = sub(LIGHT, p), dist = Math.hypot(...L), ld = mul(L, 1 / dist);
  const o = add(p, mul(n, 1e-3));
  let f = 1;
  for (const s of spheres) { const t = hitSphere(o, ld, s, 1e-4); if (t < dist) f *= s.kind === 'glass' ? 0.6 : 0; }
  for (const b of boxes) { const h = hitBox(o, ld, b, 1e-4); if (h && h.t < dist) f = 0; }
  return { f, ld };
}
function localDiffuse(hit, d) {
  const { p, n, obj } = hit;
  let col = obj.col;
  if (obj.floor && n[1] > 0.5) {
    const k = (Math.floor(p[0] / 0.45) + Math.floor(p[2] / 0.45)) & 1;
    col = k ? [0.92, 0.9, 0.84] : [0.16, 0.34, 0.36];
  }
  const { f, ld } = shadowFactor(p, n);
  const lam = Math.max(0, dot(n, ld)) * f;
  const r = reflect(mul(ld, -1), n);
  const spec = Math.pow(Math.max(0, dot(r, mul(d, -1))), 40) * f;
  const amb = 0.22 + 0.06 * n[1];
  const k = amb + 0.85 * lam;
  return [col[0] * k + 0.3 * spec, col[1] * k + 0.3 * spec, col[2] * k + 0.3 * spec];
}
function shade(o, d, depth) {
  const hit = nearest(o, d, 1e-4);
  if (!hit) return SKY;
  let n = hit.n;
  const inside = dot(d, n) > 0;
  if (inside) n = mul(n, -1);
  hit.n = n;
  const k = hit.obj.kind;
  if (k === 'diffuse') return localDiffuse(hit, d);
  if (depth >= 6) return localDiffuse(hit, d);
  if (k === 'mirror') {
    const rc = shade(add(hit.p, mul(n, 1e-3)), norm(reflect(d, n)), depth + 1);
    const spec = Math.pow(Math.max(0, dot(reflect(mul(norm(sub(LIGHT, hit.p)), -1), n), mul(d, -1))), 80) * shadowFactor(hit.p, n).f;
    return [0.9 * rc[0] + 0.5 * spec, 0.9 * rc[1] + 0.5 * spec, 0.9 * rc[2] + 0.5 * spec];
  }
  // glass: Fresnel (Schlick) blend of reflection and refraction, total internal reflection handled
  const eta = inside ? 1.5 : 1 / 1.5;
  const cosi = -dot(d, n);
  const k2 = 1 - eta * eta * (1 - cosi * cosi);
  const r0 = 0.04;
  let F = r0 + (1 - r0) * Math.pow(1 - (inside ? Math.sqrt(Math.max(0, k2)) : cosi), 5);
  const rc = shade(add(hit.p, mul(n, 1e-3)), norm(reflect(d, n)), depth + 1);
  let out;
  if (k2 < 0) out = rc;
  else {
    const t = norm(add(mul(d, eta), mul(n, eta * cosi - Math.sqrt(k2))));
    const tc = shade(add(hit.p, mul(n, -1e-3)), t, depth + 1);
    out = [F * rc[0] + (1 - F) * tc[0] * 0.97, F * rc[1] + (1 - F) * tc[1], F * rc[2] + (1 - F) * tc[2]];
  }
  const spec = Math.pow(Math.max(0, dot(reflect(mul(norm(sub(LIGHT, hit.p)), -1), n), mul(d, -1))), 120) * shadowFactor(hit.p, n).f;
  return [out[0] + 0.6 * spec, out[1] + 0.6 * spec, out[2] + 0.6 * spec];
}

// ---- cameras: { o, f, r, u, tan }
function camera(azDeg, elDeg, { target = TARGET, dist = CAM_R, tan = FOV_TAN } = {}) {
  const az = azDeg * Math.PI / 180, el = elDeg * Math.PI / 180;
  const o = add(target, [dist * Math.cos(el) * Math.sin(az), dist * Math.sin(el), dist * Math.cos(el) * Math.cos(az)]);
  const f = norm(sub(target, o));
  const r = norm(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  return { o, f, r, u, tan, az: azDeg, el: elDeg };
}
function rayDir(cam, W, H, i, j) {
  const x = (2 * (i + 0.5) / W - 1) * cam.tan, y = (1 - 2 * (j + 0.5) / H) * cam.tan;
  return norm([cam.f[0] + x * cam.r[0] + y * cam.u[0], cam.f[1] + x * cam.r[1] + y * cam.u[1], cam.f[2] + x * cam.r[2] + y * cam.u[2]]);
}
function traceImage(cam, W, H) {
  const img = new Float32Array(W * H * 3);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = shade(cam.o, rayDir(cam, W, H, i, j), 0);
    const k = 3 * (j * W + i);
    img[k] = Math.min(1, c[0]); img[k + 1] = Math.min(1, c[1]); img[k + 2] = Math.min(1, c[2]);
  }
  return img;
}
/** 1 where the ray's first hit is the mirror sphere */
function mirrorMask(cam, W, H) {
  const m = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const h = nearest(cam.o, rayDir(cam, W, H, i, j), 1e-4); m[j * W + i] = h && h.obj === MIRROR ? 1 : 0; }
  return m;
}

// view sets: the R2 low-discrepancy sequence gives even coverage of (azimuth, elevation)
const frac = (x) => x - Math.floor(x);
function trainCams(n, oneSided) {
  const cams = [];
  for (let i = 0; i < n; i++) {
    const u = frac(0.5 + i * 0.7548776662), v = frac(0.5 + i * 0.569840291);
    cams.push(camera(oneSided ? -60 + 120 * u : -180 + 360 * u, 15 + 50 * v));
  }
  return cams;
}
const ringEvalCams = () => Array.from({ length: 8 }, (_, k) => camera(-180 + 22.5 + 45 * k, k % 2 ? 45 : 28));
const sweepEvalCams = () => Array.from({ length: 7 }, (_, k) => camera(30 * k, 35));
const mirrorZoomCams = () => [-35, 5, 45].map((a) => camera(a, 26, { target: MIRROR.c, dist: 4.0, tan: Math.tan(8 * Math.PI / 180) }));
const SNAP_CAM = () => camera(50, 32);


/** 1 where the ray's first hit is `obj` (one of spheres / boxes), 0 elsewhere (sky and other objects) */
function objectMask(cam, W, H, obj) {
  const m = new Uint8Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const h = nearest(cam.o, rayDir(cam, W, H, i, j), 1e-4); m[j * W + i] = h && h.obj === obj ? 1 : 0; }
  return m;
}
/** the three regions the lecture compares: the glass ball, the mirror ball, everything else (masks of 0/1 per pixel, first hit) */
const GLASS = spheres[3];
function regionMasks(cam, W, H) {
  const glass = objectMask(cam, W, H, GLASS), mirror = objectMask(cam, W, H, MIRROR);
  const other = glass.map((g, i) => (g || mirror[i] ? 0 : 1));
  return { glass, mirror, other };
}
/** PSNR over the masked pixels of several image pairs at once: one mean squared error pooled over all of them */
function maskedPsnr(pairs) {
  let se = 0, n = 0;
  for (const [a, b, mask] of pairs) for (let i = 0; i < mask.length; i++) { if (!mask[i]) continue; for (let c = 0; c < 3; c++) { const e = a[3 * i + c] - b[3 * i + c]; se += e * e; n++; } }
  return -10 * Math.log10(Math.max(se / n, 1e-12));
}

export { objectMask, regionMasks, maskedPsnr, GLASS, SKY, LIGHT, TARGET, CAM_R, FOV_TAN, spheres, boxes, MIRROR, camera, rayDir, traceImage, mirrorMask, trainCams, ringEvalCams, sweepEvalCams, mirrorZoomCams, norm, sub, add, mul, dot, cross };

// ================================================================ the fitted grid
export const BMIN = [-1.5, -1.2, -1.5], BMAX = [1.5, 0.6, 1.5];
export const NX = 80, NY = 48, NZ = 80, NV = NX * NY * NZ;
export const STEP = (BMAX[0] - BMIN[0]) / (NX - 1) * 0.9;
export const SIG_SCALE = 50;
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const softplus = (x) => (x > 20 ? x : Math.log1p(Math.exp(x)));

/** bytes (NV x 4, x fastest, then y, then z) + one fit's meta -> { dens: raw density, feat: pre-sigmoid rgb } as Float32Arrays */
export function decodeGrid(bytes, m) {
  const dens = new Float32Array(NV), feat = new Float32Array(NV * 3);
  for (let v = 0; v < NV; v++) {
    feat[3 * v] = m.featLo + (bytes[4 * v] / 255) * (m.featHi - m.featLo);
    feat[3 * v + 1] = m.featLo + (bytes[4 * v + 1] / 255) * (m.featHi - m.featLo);
    feat[3 * v + 2] = m.featLo + (bytes[4 * v + 2] / 255) * (m.featHi - m.featLo);
    dens[v] = m.rawLo + (bytes[4 * v + 3] / 255) * (m.rawHi - m.rawLo);
  }
  return { dens, feat };
}

function boxRange(o, d) {
  let t0 = 0, t1 = Infinity;
  for (let i = 0; i < 3; i++) {
    const inv = 1 / (d[i] === 0 ? 1e-12 : d[i]);
    let a = (BMIN[i] - o[i]) * inv, b = (BMAX[i] - o[i]) * inv;
    if (a > b) { const t = a; a = b; b = t; }
    if (a > t0) t0 = a;
    if (b < t1) t1 = b;
  }
  return t0 < t1 ? [t0, t1] : null;
}

/** volume-render one ray through the grid (trilinear raw density and feature, softplus, sigmoid, front to back); rgb into out[0..2] */
export function renderRayGrid(g, o, d, jitter, out) {
  const rg = boxRange(o, d);
  let T = 1, r = 0, gg = 0, b = 0;
  if (rg) {
    const sx = (NX - 1) / (BMAX[0] - BMIN[0]), sy = (NY - 1) / (BMAX[1] - BMIN[1]), sz = (NZ - 1) / (BMAX[2] - BMIN[2]);
    for (let t = rg[0] + jitter * STEP; t < rg[1]; t += STEP) {
      let gx = (o[0] + d[0] * t - BMIN[0]) * sx, gy = (o[1] + d[1] * t - BMIN[1]) * sy, gz = (o[2] + d[2] * t - BMIN[2]) * sz;
      if (gx < 0) gx = 0; else if (gx > NX - 1.0001) gx = NX - 1.0001;
      if (gy < 0) gy = 0; else if (gy > NY - 1.0001) gy = NY - 1.0001;
      if (gz < 0) gz = 0; else if (gz > NZ - 1.0001) gz = NZ - 1.0001;
      const ix = gx | 0, iy = gy | 0, iz = gz | 0, fx = gx - ix, fy = gy - iy, fz = gz - iz;
      const base = ix + NX * (iy + NY * iz);
      const w = [(1 - fx) * (1 - fy) * (1 - fz), fx * (1 - fy) * (1 - fz), (1 - fx) * fy * (1 - fz), fx * fy * (1 - fz),
        (1 - fx) * (1 - fy) * fz, fx * (1 - fy) * fz, (1 - fx) * fy * fz, fx * fy * fz];
      const off = [0, 1, NX, NX + 1, NX * NY, NX * NY + 1, NX * NY + NX, NX * NY + NX + 1];
      let raw = 0;
      for (let c = 0; c < 8; c++) raw += w[c] * g.dens[base + off[c]];
      const alpha = 1 - Math.exp(-SIG_SCALE * softplus(raw) * STEP);
      if (alpha < 1e-4) continue;
      let cr = 0, cg = 0, cb = 0;
      for (let c = 0; c < 8; c++) { const f = 3 * (base + off[c]); cr += w[c] * g.feat[f]; cg += w[c] * g.feat[f + 1]; cb += w[c] * g.feat[f + 2]; }
      const wt = T * alpha;
      r += wt * sigmoid(cr); gg += wt * sigmoid(cg); b += wt * sigmoid(cb);
      T *= 1 - alpha;
      if (T < 1e-3) break;
    }
  }
  out[0] = r + T * SKY[0]; out[1] = gg + T * SKY[1]; out[2] = b + T * SKY[2];
}
export function renderGrid(g, cam, W, H = W) {
  const img = new Float32Array(W * H * 3), out = new Float32Array(3);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    renderRayGrid(g, cam.o, rayDir(cam, W, H, i, j), 0.5, out);
    const k = 3 * (j * W + i);
    img[k] = Math.min(1, out[0]); img[k + 1] = Math.min(1, out[1]); img[k + 2] = Math.min(1, out[2]);
  }
  return img;
}
/** peak signal-to-noise ratio in dB between two rgb float images in [0, 1] */
export function psnr(a, b) {
  let se = 0;
  for (let i = 0; i < a.length; i++) { const e = a[i] - b[i]; se += e * e; }
  return -10 * Math.log10(Math.max(se / a.length, 1e-12));
}

// ================================================================ the same march as a WebGL2 fragment shader
// uVol: RGBA8 3D texture (rgb = feature, a = raw density; ranges in uFeat, uRaw); the camera is o + f, r, u and tan as in camera().
export const GRID_VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;
export const GRID_FRAG = `#version 300 es
precision highp float; precision highp sampler3D;
uniform sampler3D uVol; uniform vec3 uO, uF, uR, uU; uniform float uTan, uRes; uniform vec2 uFeat, uRaw;
uniform vec3 uBmin, uBmax, uSky; uniform vec3 uDim; uniform float uStep, uSig;
out vec4 outColor;
float softplus(float x) { return x > 20.0 ? x : log(1.0 + exp(x)); }
void main() {
  float x = (2.0 * gl_FragCoord.x / uRes - 1.0) * uTan, y = (2.0 * gl_FragCoord.y / uRes - 1.0) * uTan;
  vec3 d = normalize(uF + x * uR + y * uU);
  vec3 inv = 1.0 / mix(d, vec3(1e-12), lessThan(abs(d), vec3(1e-12)));
  vec3 a = (uBmin - uO) * inv, b = (uBmax - uO) * inv;
  vec3 lo = min(a, b), hi = max(a, b);
  float t0 = max(0.0, max(lo.x, max(lo.y, lo.z))), t1 = min(hi.x, min(hi.y, hi.z));
  vec3 col = vec3(0.0); float T = 1.0;
  if (t0 < t1) {
    vec3 sc = (uDim - 1.0) / (uBmax - uBmin);
    for (int i = 0; i < 400; i++) {
      float t = t0 + (0.5 + float(i)) * uStep;
      if (t >= t1) break;
      vec3 g = clamp((uO + d * t - uBmin) * sc, vec3(0.0), uDim - 1.0001);
      vec4 s = texture(uVol, (g + 0.5) / uDim);
      float raw = uRaw.x + s.a * (uRaw.y - uRaw.x);
      float alpha = 1.0 - exp(-uSig * softplus(raw) * uStep);
      if (alpha < 1e-4) continue;
      vec3 f = uFeat.x + s.rgb * (uFeat.y - uFeat.x);
      col += T * alpha * (1.0 / (1.0 + exp(-f)));
      T *= 1.0 - alpha;
      if (T < 1e-3) break;
    }
  }
  outColor = vec4(col + T * uSky, 1.0);
}`;
