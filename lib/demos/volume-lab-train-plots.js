// volume-lab-train-plots: the pictures of the Train topic, each a function that paints into a canvas box: the flatland scene with its
// cameras and rays, the photos as rows of colored cells, the grid as images, the loss curve, and the error against the novel camera's
// angle. Nothing here computes a volume-rendering result; the data come from the program through the views (volume-lab-views-train.js).
import * as VL from '../programs/volume-lab/webgl/volumelab.js';
import { C, Plot, text, rgbCss, fitRect, legendRow, f } from './volume-lab-draw.js';

const NOVEL = '#56d4dd';
const CAMERA = '#ffa657';

/** a canvas of w x h pixels, or null where there is no document (the node tests) */
function makeCanvas(w, h) {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return cv;
}

/** a GRID x GRID image from a color for each node (rows from the bottom, so the picture has y up) */
export function gridImage(colorOf) {
  const cv = makeCanvas(VL.GRID, VL.GRID);
  if (!cv) return null;
  const g = cv.getContext('2d');
  const img = g.createImageData(VL.GRID, VL.GRID);
  for (let k = 0; k < VL.GRID * VL.GRID; k++) {
    const ix = k % VL.GRID, iy = Math.floor(k / VL.GRID);
    const at = 4 * ((VL.GRID - 1 - iy) * VL.GRID + ix);
    const c = colorOf(k);
    img.data[at] = Math.round(255 * Math.min(1, Math.max(0, c[0])));
    img.data[at + 1] = Math.round(255 * Math.min(1, Math.max(0, c[1])));
    img.data[at + 2] = Math.round(255 * Math.min(1, Math.max(0, c[2])));
    img.data[at + 3] = Math.round(255 * Math.min(1, Math.max(0, c[3] ?? 1)));
  }
  g.putImageData(img, 0, 0);
  return cv;
}

/** the learned color as an image: each node's color, as opaque as its density makes a step of OPACITY_STEP of it */
const OPACITY_STEP = 0.2;
export function colorImage(nodes) {
  return gridImage((k) => {
    const v = nodes[k], a = 1 - Math.exp(-v[0] * OPACITY_STEP);
    return [v[1] * a, v[2] * a, v[3] * a, 1];
  });
}

/** the learned density as an image, brighter where it is higher (square-root scale, full at 30) */
export function densityImage(nodes) {
  return gridImage((k) => {
    const t = Math.min(1, Math.sqrt(nodes[k][0] / 30));
    return [0.1 + 0.9 * t, 0.1 + 0.75 * t * t, 0.15 * (1 - t) + 0.1, 1];
  });
}

/** the map from the plane to a square of the canvas: half is the extent shown on each side of the center */
export function planeMap(rect, half) {
  const s = Math.max(8, Math.min(rect.w, rect.h));     // a box that has not been laid out yet is still a positive size
  const k = s / (2 * half), cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
  return { k, cx, cy, half, rect: { x: cx - s / 2, y: cy - s / 2, w: s, h: s }, sx: (x) => cx + x * k, sy: (y) => cy - y * k, wx: (px) => (px - cx) / k, wy: (py) => (cy - py) / k };
}

function drawShapes(g, map, shapes) {
  const count = shapes.length / VL.SHAPE_STRIDE;
  for (let n = 0; n < count; n++) {
    const o = n * VL.SHAPE_STRIDE, col = [shapes[o + 6], shapes[o + 7], shapes[o + 8]], material = shapes[o + 1];
    g.beginPath();
    if (shapes[o] === VL.CIRCLE) {
      g.arc(map.sx(shapes[o + 2]), map.sy(shapes[o + 3]), shapes[o + 4] * map.k, 0, Math.PI * 2);
      g.fillStyle = rgbCss(col, material === VL.GLASS ? 0.18 : 0.55);
      g.fill();
      g.strokeStyle = rgbCss(col, 0.95);
      g.lineWidth = material === VL.GLASS ? 1.6 : 1;
    } else {
      g.moveTo(map.sx(shapes[o + 2]), map.sy(shapes[o + 3]));
      g.lineTo(map.sx(shapes[o + 4]), map.sy(shapes[o + 5]));
      g.strokeStyle = rgbCss(col, 1);
      g.lineWidth = material === VL.MIRROR ? 3 : 2;
    }
    g.stroke();
  }
}

function drawCamera(g, map, cam, color, size, fan, fov, length) {
  const x = map.sx(cam[0]), y = map.sy(cam[1]), h = cam[2];
  const dx = Math.cos(h), dy = -Math.sin(h);                  // the heading on the screen, y down
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(x + dx * size, y + dy * size);
  g.lineTo(x - dx * size * 0.6 - dy * size * 0.7, y - dy * size * 0.6 + dx * size * 0.7);
  g.lineTo(x - dx * size * 0.6 + dy * size * 0.7, y - dy * size * 0.6 - dx * size * 0.7);
  g.closePath();
  g.fill();
  if (fan === 'edges') {
    g.strokeStyle = color;
    g.globalAlpha = 0.28;
    g.lineWidth = 1;
    for (const side of [-1, 1]) {
      const a = h + side * fov / 2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * length * map.k, y - Math.sin(a) * length * map.k);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
}

/**
 * The plane with the scene, the light and the cameras. d: { half, shapes, light, cams, selected, novel, fan, coverage, unseen, fov }.
 * coverage (a count for each node) paints the grid's square by how many rays reach each node, and with unseen marks the nodes none
 * reaches. fan: 'edges' draws each camera's field of view; selected's pixels are drawn one ray each. Returns the map.
 */
export function sceneMap(g, rect, d) {
  const map = planeMap(rect, d.half);
  const r = map.rect;
  g.fillStyle = '#0e1016';
  g.fillRect(r.x, r.y, r.w, r.h);
  g.save();
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
  const cov = d.coverage;
  if (cov) {
    const top = Math.max(1, ...cov);
    const img = gridImage((k) => {
      if (cov[k] === 0) return d.unseen ? [0.75, 0.2, 0.55, 0.55] : [0, 0, 0, 0];
      const t = Math.sqrt(cov[k] / top);
      return [0.12 + 0.88 * t, 0.2 + 0.7 * t * t, 0.45 - 0.3 * t, 0.15 + 0.6 * t];
    });
    if (img) {
      g.imageSmoothingEnabled = true;
      const x0 = map.sx(-VL.HALF), y0 = map.sy(VL.HALF), w = 2 * VL.HALF * map.k;
      g.drawImage(img, x0, y0, w, w);
    }
  }
  g.strokeStyle = C.axis;
  g.lineWidth = 1;
  g.setLineDash([4, 4]);
  g.strokeRect(map.sx(-VL.HALF), map.sy(VL.HALF), 2 * VL.HALF * map.k, 2 * VL.HALF * map.k);
  g.setLineDash([]);
  drawShapes(g, map, d.shapes);
  g.fillStyle = C.sigma;
  g.beginPath();
  g.arc(map.sx(d.light[0]), map.sy(d.light[1]), 3.5, 0, Math.PI * 2);
  g.fill();
  const count = d.cams.length / 3;
  if (d.selected !== undefined && d.selected >= 0 && d.selected < count) {
    g.strokeStyle = CAMERA;
    g.globalAlpha = 0.35;
    g.lineWidth = 1;
    const cams = d.cams.slice(3 * d.selected, 3 * d.selected + 3);
    for (let i = 0; i < VL.PIXELS; i++) {
      const ray = VL.pixelRay(cams, 0, i, VL.PIXELS, d.fov);
      const span = VL.squareSpan(ray[0], ray[1], ray[2], ray[3]);
      const far = span[1] > span[0] ? span[1] : 2.6;
      g.beginPath();
      g.moveTo(map.sx(ray[0]), map.sy(ray[1]));
      g.lineTo(map.sx(ray[0] + far * ray[2]), map.sy(ray[1] + far * ray[3]));
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  for (let c = 0; c < count; c++) drawCamera(g, map, d.cams.slice(3 * c, 3 * c + 3), c === d.selected ? C.exact : CAMERA, c === d.selected ? 7 : 5, d.fan === 'edges' && count <= 24 ? 'edges' : '', d.fov, 2.6);
  if (d.novel) drawCamera(g, map, d.novel, NOVEL, 8, 'edges', d.fov, 2.6);
  g.restore();
  g.strokeStyle = C.axis;
  g.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  if (d.title) text(g, d.title, r.x + 6, r.y + 15, { size: 11.5, color: C.ink, weight: 600 });
  return map;
}

/** a row of photo pixels as colored cells, in the box x, y, w, h */
export function photoRow(g, x, y, w, h, photo, { outline = false } = {}) {
  const n = photo.length / 3, cell = w / n;
  for (let i = 0; i < n; i++) {
    g.fillStyle = rgbCss([photo[3 * i], photo[3 * i + 1], photo[3 * i + 2]]);
    g.fillRect(x + i * cell, y, Math.ceil(cell), h);
  }
  if (outline) {
    g.strokeStyle = C.exact;
    g.lineWidth = 1.5;
    g.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
  }
}

/** the training photos, one row per camera */
export function photoStack(g, rect, photos, selected) {
  const n = photos.length, h = Math.max(3, Math.min(26, (rect.h - 4) / n - 1.5));
  text(g, `the ${n} photos, one row each, ${VL.PIXELS} pixels wide`, rect.x, rect.y - 6, { size: 11.5, color: C.ink, weight: 600, halo: false });
  const rows = [];
  photos.forEach((p, c) => {
    const y = rect.y + c * (h + 1.5);
    photoRow(g, rect.x, y, rect.w, h, p, { outline: c === selected });
    rows.push({ y, h });
  });
  return rows;
}

/** the learned grid as an image in a square of the box; mask paints the nodes it marks over it */
export function gridPanel(g, rect, canvas, { title, border = C.axis, hatch = null } = {}) {
  const r = fitRect(rect.x, rect.y, rect.w, rect.h, 1);
  g.fillStyle = '#0e1016';
  g.fillRect(r.x, r.y, r.w, r.h);
  if (canvas) {
    g.imageSmoothingEnabled = true;
    g.drawImage(canvas, r.x, r.y, r.w, r.h);
  }
  if (hatch) {
    const img = gridImage((k) => (hatch[k] ? [0.75, 0.2, 0.55, 0.5] : [0, 0, 0, 0]));
    if (img) g.drawImage(img, r.x, r.y, r.w, r.h);
  }
  g.strokeStyle = border;
  g.lineWidth = 1;
  g.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  if (title) text(g, title, r.x + 6, r.y + r.h - 7, { size: 11.5, color: C.ink, weight: 600 });
  return r;
}

/** the shapes alone, in the square of the grid, to stand beside the learned images */
export function truthPanel(g, rect, shapes, light, title) {
  const r = fitRect(rect.x, rect.y, rect.w, rect.h, 1);
  const map = planeMap(r, VL.HALF);
  g.fillStyle = '#0e1016';
  g.fillRect(r.x, r.y, r.w, r.h);
  g.save();
  g.beginPath();
  g.rect(r.x, r.y, r.w, r.h);
  g.clip();
  drawShapes(g, map, shapes);
  g.fillStyle = C.sigma;
  g.beginPath();
  g.arc(map.sx(light[0]), map.sy(light[1]), 3, 0, Math.PI * 2);
  g.fill();
  g.restore();
  g.strokeStyle = C.axis;
  g.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  if (title) text(g, title, r.x + 6, r.y + r.h - 7, { size: 11.5, color: C.ink, weight: 600 });
  return r;
}

/** the loss against the step, as the log of the mean squared error; steps beyond the current one are dimmed */
export function lossPlot(g, box, d) {
  const logs = d.history.map((v) => Math.log10(Math.max(v, 1e-8)));
  const lo = Math.floor(Math.min(...logs, -3) - 0.2), hi = Math.ceil(Math.max(...logs, -2) + 0.2);
  const ticks = [];
  for (let v = lo; v <= hi; v += 1) ticks.push(v);
  const p = new Plot(g, box, { xr: [0, d.max], yr: [lo, hi], title: 'loss: log10 of the mean squared error, against the step', xlabel: 'step', xticks: [0, 25, 50, 75, 100, 125, 150].filter((v) => v <= d.max), yticks: ticks, left: 40, bottom: 4 });
  p.frame();
  p.line(logs.map((v, i) => [i + 1, v]), C.faint, { width: 1.6 });
  p.line(logs.slice(0, d.step).map((v, i) => [i + 1, v]), C.alpha, { width: 2.4 });
  p.vline(d.step, C.exact, { dash: [3, 3], label: `step ${d.step}`, labelColor: C.exact });
  return p;
}

/** the PSNR of novel cameras all round the ring; the arc far from every training camera is shaded */
export function sweepPlot(g, box, d) {
  const p = new Plot(g, box, { xr: [0, 360], yr: [5, 45], title: 'PSNR of a novel camera (dB), against its angle on the ring', xlabel: 'angle of the novel camera (degrees)', xticks: [0, 45, 90, 135, 180, 225, 270, 315, 360], yticks: [10, 20, 30, 40], left: 40, bottom: 4 });
  p.frame();
  if (d.sweep) {
    const step = 360 / d.sweep.angles.length;
    p.clip();
    d.sweep.angles.forEach((a, i) => {
      if (d.sweep.away[i] > d.unseenDegrees) {
        g.fillStyle = 'rgba(191,51,140,0.16)';
        g.fillRect(p.sx(a - step / 2), p.y0, p.sx(a + step / 2) - p.sx(a - step / 2) + 1, p.y1 - p.y0);
      }
    });
    p.unclip();
    p.line(d.sweep.angles.map((a, i) => [a, Math.min(45, d.sweep.values[i])]), C.coarse, { width: 2.2 });
    d.sweep.angles.forEach((a, i) => p.dot(a, Math.min(45, d.sweep.values[i]), 2.2, C.coarse));
  } else {
    text(g, 'training...', (p.x0 + p.x1) / 2, (p.y0 + p.y1) / 2, { size: 13, color: C.dim, align: 'center', halo: false });
  }
  if (Number.isFinite(d.trainPsnr)) p.hline(d.trainPsnr, C.alpha, { label: `training photos ${f(d.trainPsnr, 1)}`, labelAt: 'left', labelColor: C.alpha });
  for (const a of d.cameraAngles) {
    g.strokeStyle = CAMERA;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(p.sx(a), p.y1);
    g.lineTo(p.sx(a), p.y1 - 9);
    g.stroke();
  }
  p.vline(d.angle, NOVEL, { dash: [3, 3], label: `${f(d.angle, 0)}°`, labelColor: NOVEL });
  legendRow(g, p.x1 - 4, p.y0 + 14, [['novel cameras', C.coarse], ['training cameras', C.alpha]], { size: 11 });
  return p;
}

export { NOVEL, CAMERA };
