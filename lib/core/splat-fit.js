// splat-fit: a small differentiable 3D Gaussian splatting renderer and fitter, for the L19 scene (tools/fit-learned-splats.mjs and
// lib/tests/learned-scene.test.mjs). No DOM, no dependencies. The splats are isotropic Gaussians (a center, one scale, an opacity, a
// color); the renderer projects each to a screen ellipse (the Jacobian of the perspective map, as in the lecture), adds the same
// 0.3 pixel^2 low-pass the course viewer adds, sorts by depth and composites front to back; accumulateGradient runs the same render
// backwards (analytic gradients of the squared error with respect to color, opacity, scale and center) and adamStep takes the step.
// The center's gradient is partial: the splat's screen position is differentiated, the dependence of its shape on position is not.
//   splats = { n, pos: Float32Array(3n), ls: log sigma (n), lo: opacity logit (n), col: Float32Array(3n) in [0, 1] }
import { SKY } from './learned-scene.js';

const DILATE = 0.3, MAXK = 64, NEAR = 0.2, EMAX = 4.5;
const sigmoid = (x) => 1 / (1 + Math.exp(-x));

/** a fresh renderer for images of W x H pixels with room for n splats */
export function makeRenderer(W, H, n) {
  const P = W * H;
  const r = {
    W, H, P, n,
    cx: new Float32Array(n), cy: new Float32Array(n), z: new Float32Array(n), ia: new Float32Array(n), ib: new Float32Array(n), ic: new Float32Array(n),
    mxx: new Float32Array(n), mxy: new Float32Array(n), myy: new Float32Array(n), qx: new Float32Array(n), qy: new Float32Array(n), rad: new Float32Array(n), ok: new Uint8Array(n),
    order: new Int32Array(n), key: new Float32Array(n),
    T: new Float32Array(P), acc: new Float32Array(3 * P), cnt: new Int32Array(P),
    lk: new Int32Array(P * MAXK), lg: new Float32Array(P * MAXK), la: new Float32Array(P * MAXK), lT: new Float32Array(P * MAXK),
    contrib: new Float32Array(n),
  };
  return r;
}

/** project every splat for a camera (camera() of learned-scene.js); fills r.cx, r.cy, r.z, the conic and the splat's M = J J^T */
function project(r, sp, cam) {
  const { W, H } = r, F = W / (2 * cam.tan);
  let m = 0;
  for (let k = 0; k < sp.n; k++) {
    const dx = sp.pos[3 * k] - cam.o[0], dy = sp.pos[3 * k + 1] - cam.o[1], dz = sp.pos[3 * k + 2] - cam.o[2];
    const px = dx * cam.r[0] + dy * cam.r[1] + dz * cam.r[2], py = dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2], pz = dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2];
    r.ok[k] = 0;
    if (pz < NEAR) continue;
    const iz = 1 / pz, jx = F * px * iz * iz, jy = F * py * iz * iz, f = F * iz;
    const mxx = f * f + jx * jx, myy = f * f + jy * jy, mxy = -jx * jy;
    const s2 = Math.exp(2 * sp.ls[k]);
    const sxx = s2 * mxx + DILATE, syy = s2 * myy + DILATE, sxy = s2 * mxy;
    const det = sxx * syy - sxy * sxy;
    if (!(det > 1e-9)) continue;
    r.cx[k] = (px * iz / cam.tan + 1) / 2 * W - 0.5; r.cy[k] = (1 - py * iz / cam.tan) / 2 * H - 0.5;
    if (r.cx[k] < -20 || r.cx[k] > W + 20 || r.cy[k] < -20 || r.cy[k] > H + 20) continue;
    r.qx[k] = px; r.qy[k] = py;
    r.z[k] = pz; r.ia[k] = syy / det; r.ib[k] = -sxy / det; r.ic[k] = sxx / det;
    r.mxx[k] = mxx; r.mxy[k] = mxy; r.myy[k] = myy;
    r.rad[k] = Math.ceil(3 * Math.sqrt(Math.max(sxx, syy)));
    r.ok[k] = 1;
    r.order[m] = k; r.key[k] = pz; m++;
  }
  r.nv = m;
}

/** composite the projected splats front to back; with `record` keeps each pixel's list for the backward pass */
function composite(r, sp, record) {
  const { W, H, P } = r;
  const idx = r.order.subarray(0, r.nv);
  idx.sort((a, b) => r.key[a] - r.key[b]);
  r.T.fill(1); r.acc.fill(0); r.cnt.fill(0);
  for (let q = 0; q < idx.length; q++) {
    const k = idx[q], o = sigmoid(sp.lo[k]), R = r.rad[k];
    const x0 = Math.max(0, Math.floor(r.cx[k] - R)), x1 = Math.min(W - 1, Math.ceil(r.cx[k] + R));
    const y0 = Math.max(0, Math.floor(r.cy[k] - R)), y1 = Math.min(H - 1, Math.ceil(r.cy[k] + R));
    const ia = r.ia[k], ib = r.ib[k], ic = r.ic[k];
    const cr = sp.col[3 * k], cg = sp.col[3 * k + 1], cb = sp.col[3 * k + 2];
    for (let j = y0; j <= y1; j++) {
      const dy = j - r.cy[k];
      for (let i = x0; i <= x1; i++) {
        const dx = i - r.cx[k], e = 0.5 * (ia * dx * dx + 2 * ib * dx * dy + ic * dy * dy);
        if (e > EMAX) continue;
        const p = j * W + i, T = r.T[p];
        if (T < 1e-3) continue;
        const g = Math.exp(-e), a = Math.min(0.99, o * g);
        if (a < 1 / 255) continue;
        const w = T * a;
        r.acc[3 * p] += w * cr; r.acc[3 * p + 1] += w * cg; r.acc[3 * p + 2] += w * cb;
        r.contrib[k] += w;
        if (record && r.cnt[p] < MAXK) { const s = p * MAXK + r.cnt[p]++; r.lk[s] = k; r.lg[s] = g; r.la[s] = a; r.lT[s] = T; }
        r.T[p] = T * (1 - a);
      }
    }
  }
  void P;
}

/** the image (rgb floats in [0, 1], top row first) the splats make from a camera, at the renderer's size */
export function renderSplats(r, sp, cam) {
  project(r, sp, cam);
  composite(r, sp, false);
  const img = new Float32Array(3 * r.P);
  for (let p = 0; p < r.P; p++) for (let c = 0; c < 3; c++) img[3 * p + c] = Math.min(1, r.acc[3 * p + c] + r.T[p] * SKY[c]);
  return img;
}

/** a gradient-descent state: Adam moments for color, opacity logit and log scale */
export function makeAdam(n) {
  const z = () => new Float32Array(n);
  return { t: 0, mc: new Float32Array(3 * n), vc: new Float32Array(3 * n), mo: z(), vo: z(), ms: z(), vs: z(), gc: new Float32Array(3 * n), go: z(), gs: z(), mp: new Float32Array(3 * n), vp: new Float32Array(3 * n), gp: new Float32Array(3 * n) };
}

/**
 * One view's forward and backward pass: adds the gradient of mean squared error (over pixels and channels, scaled by `weight`) to
 * adam.gc / go / gs. Returns the view's mean squared error.
 */
export function accumulateGradient(r, sp, adam, cam, gt, weight = 1) {
  project(r, sp, cam);
  composite(r, sp, true);
  const { P } = r;
  let se = 0;
  const grad = [0, 0, 0], S = [0, 0, 0];
  for (let p = 0; p < P; p++) {
    const Tend = r.T[p];
    for (let c = 0; c < 3; c++) {
      const e = Math.min(1, r.acc[3 * p + c] + Tend * SKY[c]) - gt[3 * p + c];
      se += e * e; grad[c] = (2 * e * weight) / (3 * P);
      S[c] = Tend * SKY[c];
    }
    for (let s = r.cnt[p] - 1; s >= 0; s--) {
      const slot = p * MAXK + s, k = r.lk[slot], g = r.lg[slot], a = r.la[slot], T = r.lT[slot];
      const o = sigmoid(sp.lo[k]), w = T * a;
      const cr = sp.col[3 * k], cg = sp.col[3 * k + 1], cb = sp.col[3 * k + 2];
      adam.gc[3 * k] += grad[0] * w; adam.gc[3 * k + 1] += grad[1] * w; adam.gc[3 * k + 2] += grad[2] * w;
      const dA = grad[0] * (T * cr - S[0] / (1 - a)) + grad[1] * (T * cg - S[1] / (1 - a)) + grad[2] * (T * cb - S[2] / (1 - a));
      if (a < 0.99) {
        adam.go[k] += dA * g * o * (1 - o);
        // d alpha / d log sigma = o g sigma^2 u^T M u, with u = conic * d (the pixel's offset from the splat's center)
        const dx = (p % r.W) - r.cx[k], dy = ((p / r.W) | 0) - r.cy[k];
        const ux = r.ia[k] * dx + r.ib[k] * dy, uy = r.ib[k] * dx + r.ic[k] * dy;
        const s2 = Math.exp(2 * sp.ls[k]);
        // d alpha / d (screen x, y) = o g u, carried to the world position through the perspective map
        const dcx = dA * o * g * ux, dcy = dA * o * g * uy, F = r.W / (2 * cam.tan), iz = 1 / r.z[k];
        const ax = dcx * F * iz, az = -dcx * F * r.qx[k] * iz * iz + dcy * F * r.qy[k] * iz * iz, ay = -dcy * F * iz;
        for (let c = 0; c < 3; c++) adam.gp[3 * k + c] += ax * cam.r[c] + ay * cam.u[c] + az * cam.f[c];
        adam.gs[k] += dA * o * g * s2 * (r.mxx[k] * ux * ux + 2 * r.mxy[k] * ux * uy + r.myy[k] * uy * uy);
      }
      S[0] += w * cr; S[1] += w * cg; S[2] += w * cb;
    }
  }
  return se / (3 * P);
}

/** apply the accumulated gradients with Adam, then clear them */
export function adamStep(sp, adam, lr) {
  const B1 = 0.9, B2 = 0.99, EPS = 1e-8;
  adam.t++;
  const c1 = 1 - Math.pow(B1, adam.t), c2 = 1 - Math.pow(B2, adam.t);
  const upd = (x, g, m, v, i, rate) => { m[i] = B1 * m[i] + (1 - B1) * g[i]; v[i] = B2 * v[i] + (1 - B2) * g[i] * g[i]; x[i] -= rate * (m[i] / c1) / (Math.sqrt(v[i] / c2) + EPS); g[i] = 0; };
  for (let k = 0; k < sp.n; k++) {
    for (let c = 0; c < 3; c++) { upd(sp.col, adam.gc, adam.mc, adam.vc, 3 * k + c, lr.col); sp.col[3 * k + c] = Math.max(0, Math.min(1, sp.col[3 * k + c])); }
    upd(sp.lo, adam.go, adam.mo, adam.vo, k, lr.opacity);
    upd(sp.ls, adam.gs, adam.ms, adam.vs, k, lr.scale);
    for (let c = 0; c < 3; c++) upd(sp.pos, adam.gp, adam.mp, adam.vp, 3 * k + c, lr.pos ?? 0);
    sp.ls[k] = Math.max(Math.log(0.004), Math.min(Math.log(0.25), sp.ls[k]));
  }
}

/** keep only the splats with keep[k] = 1 (a new object; the optimizer state is rebuilt by the caller) */
export function compact(sp, keep) {
  let n = 0;
  for (let k = 0; k < sp.n; k++) if (keep[k]) n++;
  const out = { n, pos: new Float32Array(3 * n), ls: new Float32Array(n), lo: new Float32Array(n), col: new Float32Array(3 * n) };
  let m = 0;
  for (let k = 0; k < sp.n; k++) {
    if (!keep[k]) continue;
    out.pos.set(sp.pos.subarray(3 * k, 3 * k + 3), 3 * m); out.col.set(sp.col.subarray(3 * k, 3 * k + 3), 3 * m);
    out.ls[m] = sp.ls[k]; out.lo[m] = sp.lo[k]; m++;
  }
  return out;
}

/**
 * Write splats as a .splat file in the course viewer's coordinates: 32-byte records (position 3 x float32, scale 3 x float32, rgba 4 x
 * uint8, rotation 4 x uint8). The viewer draws this format Y-down (gsplat.js rotates it 180 degrees about x), so positions are
 * stored as (x, -y, -z) after subtracting `shift`. Isotropic splats need no rotation: the identity is written.
 */
export function toSplatFile(sp, shift = [0, 0, 0]) {
  const buf = new ArrayBuffer(32 * sp.n), dv = new DataView(buf), u8 = new Uint8Array(buf);
  const byte = (x) => Math.max(0, Math.min(255, Math.round(255 * x)));
  for (let k = 0; k < sp.n; k++) {
    const at = 32 * k, s = Math.exp(sp.ls[k]);
    dv.setFloat32(at, sp.pos[3 * k] - shift[0], true);
    dv.setFloat32(at + 4, -(sp.pos[3 * k + 1] - shift[1]), true);
    dv.setFloat32(at + 8, -(sp.pos[3 * k + 2] - shift[2]), true);
    dv.setFloat32(at + 12, s, true); dv.setFloat32(at + 16, s, true); dv.setFloat32(at + 20, s, true);
    u8[at + 24] = byte(sp.col[3 * k]); u8[at + 25] = byte(sp.col[3 * k + 1]); u8[at + 26] = byte(sp.col[3 * k + 2]);
    u8[at + 27] = byte(sigmoid(sp.lo[k]));
    u8[at + 28] = 255; u8[at + 29] = 128; u8[at + 30] = 128; u8[at + 31] = 128;
  }
  return new Uint8Array(buf);
}
/** the inverse of toSplatFile: the splats a file holds (rotations and anisotropy dropped: the mean of the three scales) */
export function fromSplatFile(bytes, shift = [0, 0, 0]) {
  const n = Math.floor(bytes.byteLength / 32), dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const sp = { n, pos: new Float32Array(3 * n), ls: new Float32Array(n), lo: new Float32Array(n), col: new Float32Array(3 * n) };
  for (let k = 0; k < n; k++) {
    const at = 32 * k;
    sp.pos[3 * k] = dv.getFloat32(at, true) + shift[0]; sp.pos[3 * k + 1] = -dv.getFloat32(at + 4, true) + shift[1]; sp.pos[3 * k + 2] = -dv.getFloat32(at + 8, true) + shift[2];
    sp.ls[k] = Math.log((dv.getFloat32(at + 12, true) + dv.getFloat32(at + 16, true) + dv.getFloat32(at + 20, true)) / 3);
    for (let c = 0; c < 3; c++) sp.col[3 * k + c] = dv.getUint8(at + 24 + c) / 255;
    const o = Math.min(0.999, Math.max(0.001, dv.getUint8(at + 27) / 255));
    sp.lo[k] = Math.log(o / (1 - o));
  }
  return sp;
}
