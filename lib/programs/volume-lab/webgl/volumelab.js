// volumelab.js: volume rendering along one ray, the way a neural radiance field makes a pixel (Mildenhall and others, 2020): a
// density and a color along the ray, the samples and their spacing, the opacity, transmittance and weight of each sample, the pixel
// as the sum of weight times color, the error against a finely sampled reference, a thin surface between samples, hierarchical
// sampling by inverting the weights' cumulative sum, a density that sharpens into a surface (a bump, or a signed distance as in
// NeuS), positional encoding with a closed-form fit, a small 3D volume of Gaussian blobs rendered one ray at a time, and a flatland scene
// fit from photos (a ray-traced scene in the plane, its one-dimensional photos, a grid of density and color trained against them by
// differentiable volume rendering with Adam, and the nodes no photo reaches).
// No three.js here: vectors and colors are arrays [x, y, z]. scene.js draws an image of the blobs, and the course demo
// (lib/demos/volume-lab.js) runs these same functions, so a value the demo prints beside a line of code is the value that line
// computed. No function changes its arguments, except that a random number generator advances when it is asked for a number, and the
// training ones: rayGradient adds to grad, adamStep changes grid, m and v, and trainSteps changes the training it is given.
// The same functions, line for line where the languages allow, are VolumeLab.cs in ../unity/
// (lib/tests/programs/volume-lab.test.mjs runs both on the same inputs and compares the numbers).

// #region Settings
// A density along a ray is a list of bumps, STRIDE numbers each: shape, center, width, height, red, green, blue.
// GAUSSIAN: height * exp(-(s - center)^2 / (2 width^2)).  BOX: height on [center - width, center + width), else 0.
// STEP: height / (1 + exp(-(s - center) / width)), a smooth wall that rises from 0 to height around center.
// A sample exactly on a box's edge counts in the box to its left, EDGE allowing for rounding in the depth.
export const STRIDE = 7;
export const GAUSSIAN = 0;
export const BOX = 1;
export const STEP = 2;
export const EDGE = 1e-5;
export const EPS = 1e-6;
export const REFERENCE_N = 4096;     // the finely sampled reference uses this many samples
export const BLOB_STRIDE = 8;        // a blob in 3D: center x, y, z, radius, height, red, green, blue
// #endregion

// #region Random numbers
// A seeded generator (Park and Miller, 1988): the same seed gives the same numbers in both tracks, so a run can be repeated.
// Each call returns a number strictly between 0 and 1 and advances the generator's state.
export function makeRng(seed) {
  return { state: (Math.floor(Math.abs(seed)) % 2147483646) + 1 };
}

export function nextRandom(rng) {
  rng.state = (rng.state * 16807) % 2147483647;
  return rng.state / 2147483647;
}
// #endregion

// #region Density and color along a ray
// Every bump adds its density at depth s. The color there is the bumps' colors weighted by their densities, so a spot where two
// bumps overlap is a blend, and a spot with no density has no color.
export function bumpDensity(shape, center, width, height, s) {
  const w = Math.max(width, EPS);
  if (shape === GAUSSIAN) return height * Math.exp(-((s - center) * (s - center)) / (2 * w * w));
  if (shape === BOX) return s > center - w + EDGE && s <= center + w + EDGE ? height : 0;
  return height / (1 + Math.exp(-(s - center) / w));
}

export function evaluateField(field, depths) {
  const sigmas = [];
  const colors = [];
  const count = Math.floor(field.length / STRIDE);
  for (let i = 0; i < depths.length; i++) {
    let sigma = 0;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let k = 0; k < count; k++) {
      const o = k * STRIDE;
      const d = bumpDensity(Math.round(field[o]), field[o + 1], field[o + 2], field[o + 3], depths[i]);
      sigma += d;
      r += d * field[o + 4];
      g += d * field[o + 5];
      b += d * field[o + 6];
    }
    sigmas.push(sigma);
    colors.push(sigma > EPS ? [r / sigma, g / sigma, b / sigma] : [0, 0, 0]);
  }
  return { sigmas, colors };
}
// #endregion

// #region Samples along the ray
// The ray from near to far is cut into n equal bins of width delta, and each bin gets one sample. A regular sampler puts it the same
// fraction offset into every bin (0.5 is the middle); a stratified sampler draws that fraction at random for each bin.
export function rayDepths(near, far, n, mode, offset, rng) {
  const binWidth = (far - near) / n;
  const edges = [];
  const depths = [];
  const deltas = [];
  for (let i = 0; i < n; i++) {
    const u = mode === 'stratified' ? nextRandom(rng) : offset;
    edges.push(near + i * binWidth);
    depths.push(near + (i + u) * binWidth);
    deltas.push(binWidth);
  }
  edges.push(far);
  return { binWidth, edges, depths, deltas };
}
// #endregion

// #region Opacity and step
// A slab of density sigma and thickness delta blocks 1 - exp(-sigma delta) of the light. Two half slabs block the same, so the
// opacity depends on the step, which is why a network stores the density and not the opacity.
export function splitSlab(sigma, delta, pieces) {
  const alpha = 1 - Math.exp(-sigma * delta);
  const pieceAlpha = 1 - Math.exp(-sigma * (delta / pieces));
  const combined = 1 - Math.pow(1 - pieceAlpha, pieces);
  const transmittance = Math.exp(-sigma * delta);
  return { alpha, pieceAlpha, combined, transmittance };
}
// #endregion

// #region Compositing one ray
// Front to back. Sample i is a slab with opacity alpha_i; transmittance T_i is the fraction of the ray still unblocked when it
// reaches the slab; its weight is w_i = T_i alpha_i, and the pixel is the sum of w_i c_i. What is left, T_end, shows the background.
export function compositeRay(sigmas, colors, deltas, background) {
  const alphas = [];
  const transmittances = [];
  const weights = [];
  let T = 1;
  let weightSum = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < sigmas.length; i++) {
    const alpha = 1 - Math.exp(-sigmas[i] * deltas[i]);
    const w = T * alpha;
    alphas.push(alpha);
    transmittances.push(T);
    weights.push(w);
    weightSum += w;
    r += w * colors[i][0];
    g += w * colors[i][1];
    b += w * colors[i][2];
    T *= 1 - alpha;
  }
  const tEnd = T;
  const color = [r, g, b];
  const pixel = [r + tEnd * background[0], g + tEnd * background[1], b + tEnd * background[2]];
  return { alphas, transmittances, weights, color, weightSum, tEnd, pixel };
}
// #endregion

// #region Expected depth
// The weights are a distribution along the ray once divided by their sum, so they have a mean, the depth a NeRF renders for free,
// and a spread. A density that has collapsed into a surface has a spread of nearly zero.
export function expectedDepth(weights, depths) {
  let weightSum = 0;
  let moment = 0;
  for (let i = 0; i < weights.length; i++) {
    weightSum += weights[i];
    moment += weights[i] * depths[i];
  }
  const depth = weightSum > EPS ? moment / weightSum : 0;
  let spread2 = 0;
  for (let i = 0; i < weights.length; i++) spread2 += weights[i] * (depths[i] - depth) * (depths[i] - depth);
  const variance = weightSum > EPS ? spread2 / weightSum : 0;
  const spread = Math.sqrt(variance);
  return { weightSum, depth, variance, spread };
}
// #endregion

// #region The gradient through the march
// Training moves the density and color of each sample to make the pixel match a photograph, so it needs how the pixel changes with them.
// The color of sample i enters with its weight: dC/dc_i = w_i. Its density enters in two places: more of the sample's own slab (its
// weight grows) and less of the ray left for everything behind it, so dC/dsigma_i = delta_i (T_i (1 - alpha_i) c_i - sum of w_j c_j for j > i).
export function colorGradient(sigmas, colors, deltas, channel) {
  const n = sigmas.length;
  const march = compositeRay(sigmas, colors, deltas, [0, 0, 0]);
  const dColor = [];
  const dSigma = [];
  let behind = 0;
  for (let i = n - 1; i >= 0; i--) {
    const own = march.transmittances[i] * (1 - march.alphas[i]) * colors[i][channel];
    dSigma.push(deltas[i] * (own - behind));
    dColor.push(march.weights[i]);
    behind += march.weights[i] * colors[i][channel];
  }
  dSigma.reverse();
  dColor.reverse();
  return { dSigma, dColor, pixel: march.color[channel] };
}
// #endregion

// #region Rendering one ray
// A ray is rendered by choosing its samples, asking the field for a density and a color at each, compositing them, and reading
// the expected depth off the weights.
export function marchRay(field, edges, depths, deltas, background) {
  const values = evaluateField(field, depths);
  const march = compositeRay(values.sigmas, values.colors, deltas, background);
  const seen = expectedDepth(march.weights, depths);
  return {
    edges, depths, deltas, sigmas: values.sigmas, colors: values.colors, alphas: march.alphas,
    transmittances: march.transmittances, weights: march.weights, color: march.color, weightSum: march.weightSum,
    tEnd: march.tEnd, pixel: march.pixel, depth: seen.depth, spread: seen.spread,
  };
}

export function renderRay(field, near, far, n, mode, offset, rng, background) {
  const samples = rayDepths(near, far, n, mode, offset, rng);
  return marchRay(field, samples.edges, samples.depths, samples.deltas, background);
}
// #endregion

// #region The estimate against the reference
// The reference is the same ray with REFERENCE_N regular samples. The error of an estimate is the distance between its color and the
// reference color; a random sampler is run several times and the error is the root mean square over the runs.
export function rayError(field, near, far, n, mode, offset, trials, seed) {
  const black = [0, 0, 0];
  const reference = renderRay(field, near, far, REFERENCE_N, 'regular', 0.5, makeRng(1), black);
  const rng = makeRng(seed);
  let sum = 0;
  let tSum = 0;
  for (let t = 0; t < trials; t++) {
    const run = renderRay(field, near, far, n, mode, offset, rng, black);
    const dr = run.color[0] - reference.color[0];
    const dg = run.color[1] - reference.color[1];
    const db = run.color[2] - reference.color[2];
    sum += dr * dr + dg * dg + db * db;
    tSum += (run.tEnd - reference.tEnd) * (run.tEnd - reference.tEnd);
  }
  const error = Math.sqrt(sum / trials);
  const tEndError = Math.sqrt(tSum / trials);
  return { reference: reference.color, referenceTEnd: reference.tEnd, error, tEndError };
}

// The slope of ln(error) against ln(N): -1 means the error halves when N doubles, -2 that it quarters.
export function logSlope(counts, errors) {
  const m = counts.length;
  let mx = 0;
  let my = 0;
  for (let i = 0; i < m; i++) {
    mx += Math.log(counts[i]) / m;
    my += Math.log(errors[i]) / m;
  }
  let sxy = 0;
  let sxx = 0;
  for (let i = 0; i < m; i++) {
    sxy += (Math.log(counts[i]) - mx) * (Math.log(errors[i]) - my);
    sxx += (Math.log(counts[i]) - mx) * (Math.log(counts[i]) - mx);
  }
  return sxy / sxx;
}

export function convergence(field, near, far, counts, mode, offset, trials, seed) {
  const errors = [];
  const tEndErrors = [];
  for (let i = 0; i < counts.length; i++) {
    const e = rayError(field, near, far, counts[i], mode, offset, trials, seed + i);
    errors.push(e.error);
    tEndErrors.push(e.tEndError);
  }
  const slope = logSlope(counts, errors);
  return { counts, errors, tEndErrors, slope };
}
// #endregion

// #region Coarse to fine: the inverse transform
// The weights of a coarse pass, divided by their sum, are a probability for each bin. Their running sum, the cumulative curve, is
// steep where the weights are large. A uniform number u is mapped to the depth where the curve reaches u, interpolating inside the
// bin, so a uniform spread of u becomes a spread of depths that is dense where the weights are large.
export function fineUniforms(n, mode, rng) {
  const us = [];
  for (let i = 0; i < n; i++) {
    if (mode === 'regular') us.push((i + 0.5) / n);
    else if (mode === 'stratified') us.push((i + nextRandom(rng)) / n);
    else us.push(nextRandom(rng));
  }
  return us;
}

export function inverseTransform(edges, weights, us) {
  const n = weights.length;
  let total = 0;
  for (let i = 0; i < n; i++) total += weights[i];
  const pdf = [];
  const cdf = [];
  let running = 0;
  for (let i = 0; i < n; i++) {
    pdf.push(total > EPS ? weights[i] / total : 1 / n);
    running += pdf[i];
    cdf.push(running);
  }
  const bins = [];
  const depths = [];
  for (let j = 0; j < us.length; j++) {
    let bin = 0;
    while (bin < n - 1 && cdf[bin] < us[j]) bin++;
    const before = bin > 0 ? cdf[bin - 1] : 0;
    const inside = pdf[bin] > EPS ? (us[j] - before) / pdf[bin] : 0.5;
    bins.push(bin);
    depths.push(edges[bin] + inside * (edges[bin + 1] - edges[bin]));
  }
  return { pdf, cdf, bins, depths };
}
// #endregion

// #region Coarse and fine samples together
// The coarse and fine depths are merged and sorted. Each sample then stands for the stretch of ray around it, from halfway to its
// neighbor in front to halfway to its neighbor behind (the ends reach near and far), and the merged samples are composited.
export function sampleSpans(depths, near, far) {
  const deltas = [];
  const m = depths.length;
  for (let i = 0; i < m; i++) {
    const start = i > 0 ? (depths[i - 1] + depths[i]) / 2 : near;
    const stop = i < m - 1 ? (depths[i] + depths[i + 1]) / 2 : far;
    deltas.push(stop - start);
  }
  return deltas;
}

function byDepth(a, b) { return a - b; }

export function hierarchicalRay(field, near, far, nCoarse, us, offset, background) {
  const coarse = renderRay(field, near, far, nCoarse, 'regular', offset, makeRng(1), background);
  const fine = inverseTransform(coarse.edges, coarse.weights, us);
  const mergedDepths = coarse.depths.concat(fine.depths).sort(byDepth);
  const mergedDeltas = sampleSpans(mergedDepths, near, far);
  const merged = marchRay(field, [], mergedDepths, mergedDeltas, background);
  return { coarse, us, pdf: fine.pdf, cdf: fine.cdf, bins: fine.bins, fineDepths: fine.depths, merged };
}
// #endregion

// #region Sharpening a bump
// A Gaussian bump of fixed optical depth tau (the integral of the density) and width w has height tau / (w sqrt(2 pi)). As w
// falls the same amount of stuff is packed into less length: the weights collapse toward the bump's center.
export function sharpBump(center, width, tau, r, g, b) {
  const w = Math.max(width, EPS);
  const height = tau / (w * Math.sqrt(2 * Math.PI));
  return [GAUSSIAN, center, w, height, r, g, b];
}
// #endregion

// #region Distance to opacity
// NeuS (Wang and others, 2021) stores a signed distance f, positive in front of the surface and negative behind it, and passes it
// through a logistic curve of sharpness kappa: opacity switches on over a band of width about 1 / kappa. Along a ray that moves
// toward the surface at unit speed, the density that makes the transmittance equal this curve is kappa * (1 - phi).
export function opacityFromDistance(f, kappa) {
  const phi = 1 / (1 + Math.exp(-kappa * f));
  const density = kappa * (1 - phi);
  return { phi, density };
}

export function surfaceFromDistance(surface, kappa, depths) {
  const distances = [];
  const phis = [];
  const densities = [];
  for (let i = 0; i < depths.length; i++) {
    const f = surface - depths[i];
    const o = opacityFromDistance(f, kappa);
    distances.push(f);
    phis.push(o.phi);
    densities.push(o.density);
  }
  const bump = [STEP, surface, 1 / kappa, kappa, 0.9, 0.35, 0.3];
  return { distances, phis, densities, bump };
}
// #endregion

// #region Positional encoding
// gamma(p) maps one number to sines and cosines of doubling frequency, 2^k pi for k = 0 to L - 1, so a network that combines them
// can place an edge. The entries come in (sin, cos) pairs, lowest frequency first.
export function positionalEncoding(p, L) {
  const frequencies = [];
  const features = [];
  for (let k = 0; k < L; k++) {
    const omega = Math.pow(2, k) * Math.PI;
    frequencies.push(omega);
    features.push(Math.sin(omega * p));
    features.push(Math.cos(omega * p));
  }
  const smallestPeriod = L > 0 ? 2 / Math.pow(2, L - 1) : 0;     // the highest sine's period, 2 pi / omega
  return { frequencies, features, smallestPeriod };
}

// Mip-NeRF (Barron and others, 2021) averages each sine over a Gaussian footprint of standard deviation sigma, which multiplies
// the frequency omega by exp(-omega^2 sigma^2 / 2): frequencies finer than the footprint switch themselves off.
export function frequencyDamping(L, sigma) {
  const omegas = [];
  const factors = [];
  for (let k = 0; k < L; k++) {
    const omega = Math.pow(2, k) * Math.PI;
    omegas.push(omega);
    factors.push(Math.exp(-0.5 * omega * omega * sigma * sigma));
  }
  return { omegas, factors };
}
// #endregion

// #region Least squares
// Solves the normal equations (A^T A + ridge I) x = A^T y by Gaussian elimination with partial pivoting. The rows of A are the
// training points' features. Double precision, in both tracks, because the normal equations square the condition number.
export function solveLeastSquares(rows, ys, ridge) {
  const m = rows.length;
  const f = rows[0].length;
  const a = [];
  const b = [];
  for (let i = 0; i < f; i++) {
    for (let j = 0; j < f; j++) {
      let sum = i === j ? ridge : 0;
      for (let t = 0; t < m; t++) sum += rows[t][i] * rows[t][j];
      a.push(sum);
    }
    let rhs = 0;
    for (let t = 0; t < m; t++) rhs += rows[t][i] * ys[t];
    b.push(rhs);
  }
  for (let col = 0; col < f; col++) {
    let pivot = col;
    for (let i = col + 1; i < f; i++) if (Math.abs(a[i * f + col]) > Math.abs(a[pivot * f + col])) pivot = i;
    if (pivot !== col) {
      for (let j = 0; j < f; j++) {
        const t = a[col * f + j];
        a[col * f + j] = a[pivot * f + j];
        a[pivot * f + j] = t;
      }
      const tb = b[col];
      b[col] = b[pivot];
      b[pivot] = tb;
    }
    for (let i = col + 1; i < f; i++) {
      const factor = a[i * f + col] / a[col * f + col];
      for (let j = col; j < f; j++) a[i * f + j] -= factor * a[col * f + j];
      b[i] -= factor * b[col];
    }
  }
  const coefficients = [];
  for (let i = 0; i < f; i++) coefficients.push(0);
  for (let i = f - 1; i >= 0; i--) {
    let sum = b[i];
    for (let j = i + 1; j < f; j++) sum -= a[i * f + j] * coefficients[j];
    coefficients[i] = sum / a[i * f + i];
  }
  return { coefficients };
}
// #endregion

// #region A random network
// A network with one hidden layer of tanh units. Its hidden weights are drawn once from a seeded generator and then fixed (a random-feature
// network, Rahimi and Recht, 2007); only the output weights are fitted, and they are fitted in closed form. The weights are drawn input by
// input, so a network given more inputs keeps the weights it had on the old ones.
export function normalSample(rng) {
  const u1 = nextRandom(rng);
  const u2 = nextRandom(rng);
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

export function makeNetwork(inputs, hidden, scale, seed) {
  const rng = makeRng(seed);
  const biases = [];
  const weights = [];
  for (let h = 0; h < hidden; h++) biases.push(2 * nextRandom(rng) - 1);
  for (let h = 0; h < hidden * inputs; h++) weights.push(0);
  for (let i = 0; i < inputs; i++) {
    for (let h = 0; h < hidden; h++) weights[h * inputs + i] = scale * normalSample(rng);
  }
  return { inputs, hidden, weights, biases };
}
// #endregion

// #region Fitting a signal
// The signal is a density along a line: a slab with two edges and a narrow bump. The network's inputs are the coordinate x and, when L > 0,
// gamma(x); its features are a 1 and the hidden units' outputs, and the best output weights for the training points are closed-form least
// squares. Training points sit at (j + 0.5) / count with uniform noise of amplitude noise added; the held-out error is measured on
// gridCount points against the noise-free signal.
export const HIDDEN = 64;
export const WEIGHT_SCALE = 3;
export const NETWORK_SEED = 777;
export const RIDGE = 1e-3;

export function targetSignal(x) {
  const slab = x >= 0.35 && x < 0.6 ? 1 : 0;
  const bump = 0.6 * Math.exp(-((x - 0.8) * (x - 0.8)) / (2 * 0.02 * 0.02));
  return slab + bump;
}

export function networkRow(x, L, net) {
  const code = positionalEncoding(x, L);
  const inputs = [x];
  for (let i = 0; i < code.features.length; i++) inputs.push(code.features[i]);
  const row = [1];
  for (let h = 0; h < net.hidden; h++) {
    let sum = net.biases[h];
    for (let i = 0; i < net.inputs; i++) sum += net.weights[h * net.inputs + i] * inputs[i];
    row.push(Math.tanh(sum));
  }
  return row;
}

export function fitSignal(L, count, noise, seed, gridCount) {
  const rng = makeRng(seed);
  const net = makeNetwork(1 + 2 * L, HIDDEN, WEIGHT_SCALE, NETWORK_SEED);
  const xs = [];
  const ys = [];
  const rows = [];
  for (let j = 0; j < count; j++) {
    const x = (j + 0.5) / count;
    xs.push(x);
    ys.push(targetSignal(x) + noise * (2 * nextRandom(rng) - 1));
    rows.push(networkRow(x, L, net));
  }
  const solved = solveLeastSquares(rows, ys, RIDGE);
  const grid = [];
  const truth = [];
  const fitted = [];
  let testSum = 0;
  for (let g = 0; g < gridCount; g++) {
    const x = (g + 0.5) / gridCount;
    const row = networkRow(x, L, net);
    let value = 0;
    for (let i = 0; i < row.length; i++) value += solved.coefficients[i] * row[i];
    grid.push(x);
    truth.push(targetSignal(x));
    fitted.push(value);
    testSum += (value - truth[g]) * (value - truth[g]);
  }
  let trainSum = 0;
  for (let j = 0; j < count; j++) {
    let value = 0;
    for (let i = 0; i < rows[j].length; i++) value += solved.coefficients[i] * rows[j][i];
    trainSum += (value - ys[j]) * (value - ys[j]);
  }
  const columns = rows[0].length;
  const trainError = Math.sqrt(trainSum / count);
  const testError = Math.sqrt(testSum / gridCount);
  return { columns, xs, ys, grid, truth, fitted, coefficients: solved.coefficients, trainError, testError };
}
// #endregion

// #region The camera ray for a pixel
// An image of size x size pixels with horizontal field of view fov has focal length f = (size / 2) / tan(fov / 2) in pixels. Pixel
// (i, j) looks along ((i - size/2) / f, -(j - size/2) / f, -1) in camera space: image rows count down and the camera's y counts up.
// The camera sits on a sphere of the given distance around the origin, at azimuth and elevation (radians), and looks at the origin.
export function cameraRay(i, j, size, fov, azimuth, elevation, distance) {
  const focal = (size / 2) / Math.tan(fov / 2);
  const cameraDir = [(i - size / 2) / focal, -(j - size / 2) / focal, -1];
  const origin = [
    distance * Math.cos(elevation) * Math.sin(azimuth),
    distance * Math.sin(elevation),
    distance * Math.cos(elevation) * Math.cos(azimuth),
  ];
  const forward = [-origin[0] / distance, -origin[1] / distance, -origin[2] / distance];
  const rl = Math.max(Math.sqrt(forward[0] * forward[0] + forward[2] * forward[2]), EPS);
  const right = [-forward[2] / rl, 0, forward[0] / rl];     // forward x (0, 1, 0), unit length
  const up = [
    right[1] * forward[2] - right[2] * forward[1],
    right[2] * forward[0] - right[0] * forward[2],
    right[0] * forward[1] - right[1] * forward[0],
  ];
  const dx = right[0] * cameraDir[0] + up[0] * cameraDir[1] - forward[0] * cameraDir[2];
  const dy = right[1] * cameraDir[0] + up[1] * cameraDir[1] - forward[1] * cameraDir[2];
  const dz = right[2] * cameraDir[0] + up[2] * cameraDir[1] - forward[2] * cameraDir[2];
  const dl = Math.sqrt(dx * dx + dy * dy + dz * dz);
  const direction = [dx / dl, dy / dl, dz / dl];
  return { focal, cameraDir, origin, direction };
}
// #endregion

// #region A volume of blobs
// The scene is a few Gaussian blobs: density height * exp(-|p - center|^2 / (2 radius^2)) with a color each. A ray through the
// volume is sampled, the blobs are asked for a density and a color at every sample point, and the samples are composited with the
// same function as before.
export function evaluateBlobs(blobs, origin, direction, depths) {
  const sigmas = [];
  const colors = [];
  const count = Math.floor(blobs.length / BLOB_STRIDE);
  for (let i = 0; i < depths.length; i++) {
    const px = origin[0] + depths[i] * direction[0];
    const py = origin[1] + depths[i] * direction[1];
    const pz = origin[2] + depths[i] * direction[2];
    let sigma = 0;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let k = 0; k < count; k++) {
      const o = k * BLOB_STRIDE;
      const dx = px - blobs[o];
      const dy = py - blobs[o + 1];
      const dz = pz - blobs[o + 2];
      const radius = Math.max(blobs[o + 3], EPS);
      const d = blobs[o + 4] * Math.exp(-(dx * dx + dy * dy + dz * dz) / (2 * radius * radius));
      sigma += d;
      r += d * blobs[o + 5];
      g += d * blobs[o + 6];
      b += d * blobs[o + 7];
    }
    sigmas.push(sigma);
    colors.push(sigma > EPS ? [r / sigma, g / sigma, b / sigma] : [0, 0, 0]);
  }
  return { sigmas, colors };
}

export function renderVolumeRay(blobs, origin, direction, near, far, n, mode, offset, rng, background) {
  const samples = rayDepths(near, far, n, mode, offset, rng);
  const values = evaluateBlobs(blobs, origin, direction, samples.depths);
  const march = compositeRay(values.sigmas, values.colors, samples.deltas, background);
  const seen = expectedDepth(march.weights, samples.depths);
  return {
    edges: samples.edges, depths: samples.depths, deltas: samples.deltas, sigmas: values.sigmas, colors: values.colors,
    alphas: march.alphas, transmittances: march.transmittances, weights: march.weights, color: march.color,
    weightSum: march.weightSum, tEnd: march.tEnd, pixel: march.pixel, depth: seen.depth, spread: seen.spread,
  };
}
// #endregion

// #region A flatland scene
// Flatland is the plane: a camera there takes a one-dimensional photo, a row of pixels. A scene is a list of shapes, SHAPE_STRIDE numbers
// each: type, material, x0, y0, x1, y1, red, green, blue. A CIRCLE has its center (x0, y0) and radius x1; a SEGMENT runs from (x0, y0) to
// (x1, y1), and a box is four of them. DIFFUSE shapes are lit by the one point light, with a hard shadow; a MIRROR reflects the ray; GLASS
// reflects and refracts it (Whitted, 1980): a ray that hits a surface asks for the color along each secondary ray, to MAX_DEPTH bounces.
export const SHAPE_STRIDE = 9;
export const CIRCLE = 0;
export const SEGMENT = 1;
export const DIFFUSE = 0;
export const MIRROR = 1;
export const GLASS = 2;
export const MAX_DEPTH = 4;
export const AMBIENT = 0.14;
export const LIGHT_POWER = 1.5;
export const GLASS_INDEX = 1.5;
export const SKIN = 1e-4;            // a secondary ray starts this far from its surface
export const LIGHT = [-0.1, 0.8];
export const BACKGROUND = [0.04, 0.05, 0.08];

export function flatlandShapes() {
  const shapes = [
    CIRCLE, DIFFUSE, -0.45, 0.30, 0.22, 0, 0.90, 0.20, 0.20,
    CIRCLE, DIFFUSE, -0.05, -0.50, 0.20, 0, 0.25, 0.75, 0.30,
    CIRCLE, DIFFUSE, -0.10, 0.02, 0.10, 0, 0.95, 0.80, 0.20,
    CIRCLE, GLASS, 0.50, -0.30, 0.17, 0, 0.85, 0.95, 1.00,
    SEGMENT, MIRROR, -0.80, -0.10, -0.58, -0.68, 0.95, 0.95, 0.95,
  ];
  // a blue box turned by 20 degrees: four segments around (0.45, 0.35)
  const turn = 20 * Math.PI / 180;
  const c = Math.cos(turn) * 0.17;
  const s = Math.sin(turn) * 0.17;
  const cx = [0.45 - c + s, 0.45 + c + s, 0.45 + c - s, 0.45 - c - s];
  const cy = [0.35 - s - c, 0.35 + s - c, 0.35 + s + c, 0.35 - s + c];
  for (let k = 0; k < 4; k++) {
    const next = (k + 1) % 4;
    shapes.push(SEGMENT, DIFFUSE, cx[k], cy[k], cx[next], cy[next], 0.20, 0.30, 0.90);
  }
  return shapes;
}

// The nearest hit of a ray (origin ox, oy, unit direction dx, dy) beyond tMin: its distance t, the shape's index and the surface normal
// (outward for a circle). index is -1 for no hit.
export function intersectShapes(shapes, ox, oy, dx, dy, tMin) {
  let bestT = 1e30;
  let bestIndex = -1;
  let nx = 0;
  let ny = 0;
  const count = Math.floor(shapes.length / SHAPE_STRIDE);
  for (let k = 0; k < count; k++) {
    const o = k * SHAPE_STRIDE;
    let t = -1;
    let hx = 0;
    let hy = 0;
    if (shapes[o] === CIRCLE) {
      const px = ox - shapes[o + 2];
      const py = oy - shapes[o + 3];
      const b = px * dx + py * dy;
      const disc = b * b - (px * px + py * py - shapes[o + 4] * shapes[o + 4]);
      if (disc >= 0) {
        const root = Math.sqrt(disc);
        t = -b - root > tMin ? -b - root : (-b + root > tMin ? -b + root : -1);
        hx = (px + t * dx) / shapes[o + 4];
        hy = (py + t * dy) / shapes[o + 4];
      }
    } else {
      const ex = shapes[o + 4] - shapes[o + 2];
      const ey = shapes[o + 5] - shapes[o + 3];
      const denom = dx * ey - dy * ex;
      if (Math.abs(denom) > 1e-12) {
        const qx = shapes[o + 2] - ox;
        const qy = shapes[o + 3] - oy;
        const along = (qx * ey - qy * ex) / denom;
        const across = (qx * dy - qy * dx) / denom;
        if (along > tMin && across >= 0 && across <= 1) {
          t = along;
          const len = Math.sqrt(ex * ex + ey * ey);
          hx = -ey / len;
          hy = ex / len;
        }
      }
    }
    if (t > tMin && t < bestT) {
      bestT = t;
      bestIndex = k;
      nx = hx;
      ny = hy;
    }
  }
  return { t: bestT, index: bestIndex, nx, ny };
}

// How far a point is from the nearest surface, in the plane: from a circle's rim, from a segment.
export function surfaceDistance(shapes, x, y) {
  let best = 1e30;
  const count = Math.floor(shapes.length / SHAPE_STRIDE);
  for (let k = 0; k < count; k++) {
    const o = k * SHAPE_STRIDE;
    let d = 0;
    if (shapes[o] === CIRCLE) {
      d = Math.abs(Math.sqrt((x - shapes[o + 2]) * (x - shapes[o + 2]) + (y - shapes[o + 3]) * (y - shapes[o + 3])) - shapes[o + 4]);
    } else {
      const ex = shapes[o + 4] - shapes[o + 2];
      const ey = shapes[o + 5] - shapes[o + 3];
      const along = Math.min(1, Math.max(0, ((x - shapes[o + 2]) * ex + (y - shapes[o + 3]) * ey) / (ex * ex + ey * ey)));
      const qx = shapes[o + 2] + along * ex - x;
      const qy = shapes[o + 3] + along * ey - y;
      d = Math.sqrt(qx * qx + qy * qy);
    }
    best = Math.min(best, d);
  }
  return best;
}

// Whether a point is inside a solid: inside a circle, or inside the outline the segments make (a ray to the right crosses an odd number
// of them). A mirror is a single wall, not an outline, so it is left out of the count.
export function insideSolid(shapes, x, y) {
  let crossings = 0;
  const count = Math.floor(shapes.length / SHAPE_STRIDE);
  for (let k = 0; k < count; k++) {
    const o = k * SHAPE_STRIDE;
    if (shapes[o] === CIRCLE) {
      if ((x - shapes[o + 2]) * (x - shapes[o + 2]) + (y - shapes[o + 3]) * (y - shapes[o + 3]) < shapes[o + 4] * shapes[o + 4]) return true;
    } else if (shapes[o + 1] !== MIRROR) {
      const y0 = shapes[o + 3];
      const y1 = shapes[o + 5];
      if ((y0 <= y) !== (y1 <= y)) {
        const atX = shapes[o + 2] + (y - y0) / (y1 - y0) * (shapes[o + 4] - shapes[o + 2]);
        if (atX > x) crossings += 1;
      }
    }
  }
  return crossings % 2 === 1;
}

// The color a ray brings: the background if it hits nothing; else by the material. Diffuse: the shape's color times the ambient light plus
// the light's cosine term over (1 + d^2), if nothing stands between the point and the light. Mirror and glass: the secondary rays' colors.
export function traceRay(shapes, light, ox, oy, dx, dy, depth, background) {
  const hit = intersectShapes(shapes, ox, oy, dx, dy, SKIN);
  if (hit.index < 0 || depth > MAX_DEPTH) return [background[0], background[1], background[2]];
  const o = hit.index * SHAPE_STRIDE;
  const px = ox + hit.t * dx;
  const py = oy + hit.t * dy;
  let nx = hit.nx;
  let ny = hit.ny;
  const inside = dx * nx + dy * ny > 0;      // the ray travels inside a circle: the normal faces away from it
  if (inside) {
    nx = -nx;
    ny = -ny;
  }
  const tint = [shapes[o + 6], shapes[o + 7], shapes[o + 8]];
  const material = shapes[o + 1];
  if (material === DIFFUSE) {
    let lx = light[0] - px;
    let ly = light[1] - py;
    const dist = Math.sqrt(lx * lx + ly * ly);
    lx /= dist;
    ly /= dist;
    let lit = 0;
    const cosine = nx * lx + ny * ly;
    if (cosine > 0) {
      const block = intersectShapes(shapes, px, py, lx, ly, SKIN);
      if (block.index < 0 || block.t > dist) lit = LIGHT_POWER * cosine / (1 + dist * dist);
    }
    const shade = AMBIENT + lit;
    return [tint[0] * shade, tint[1] * shade, tint[2] * shade];
  }
  const dot = dx * nx + dy * ny;
  const rx = dx - 2 * dot * nx;
  const ry = dy - 2 * dot * ny;
  const mirrored = traceRay(shapes, light, px, py, rx, ry, depth + 1, background);
  if (material === MIRROR) return [tint[0] * mirrored[0], tint[1] * mirrored[1], tint[2] * mirrored[2]];
  // glass: Snell's law, and Schlick's estimate of how much is reflected; total internal reflection leaves only the reflection
  const eta = inside ? GLASS_INDEX : 1 / GLASS_INDEX;
  const cosI = -dot;
  const k = 1 - eta * eta * (1 - cosI * cosI);
  if (k < 0) return [tint[0] * mirrored[0], tint[1] * mirrored[1], tint[2] * mirrored[2]];
  const scale = eta * cosI - Math.sqrt(k);
  const bent = traceRay(shapes, light, px, py, eta * dx + scale * nx, eta * dy + scale * ny, depth + 1, background);
  const r0 = ((1 - GLASS_INDEX) / (1 + GLASS_INDEX)) * ((1 - GLASS_INDEX) / (1 + GLASS_INDEX));
  const fresnel = r0 + (1 - r0) * Math.pow(1 - cosI, 5);
  return [
    tint[0] * (fresnel * mirrored[0] + (1 - fresnel) * bent[0]),
    tint[1] * (fresnel * mirrored[1] + (1 - fresnel) * bent[1]),
    tint[2] * (fresnel * mirrored[2] + (1 - fresnel) * bent[2]),
  ];
}
// #endregion

// #region Photos from a camera
// A camera is three numbers: its position x, y and the heading (the direction it looks, in radians). A photo is PIXELS pixels in a row;
// pixel i looks along the heading turned by atan(u), where u = (i + 0.5 - PIXELS / 2) / f and f = (PIXELS / 2) / tan(fov / 2), the
// same pinhole as the camera ray of the volume above, with one image axis instead of two. Cameras sit on a circle of radius RING and
// look at its center. A layout names where: a full ring, a half ring (one side only) or three tight clusters.
export const PIXELS = 48;
export const FOV = 1.22;
export const RING = 1.7;

export function cameraLayout(kind, count, radius) {
  const cams = [];
  for (let k = 0; k < count; k++) {
    let angle = 2 * Math.PI * k / count;
    if (kind === 'half') angle = Math.PI + Math.PI * (k + 0.5) / count;
    if (kind === 'clusters') {
      const group = k % 3;
      const slot = Math.floor(k / 3);
      const inGroup = Math.max(1, Math.floor((count - group + 2) / 3));
      angle = (90 + 120 * group) * Math.PI / 180 + (inGroup > 1 ? (slot / (inGroup - 1) - 0.5) * 0.35 : 0);
    }
    cams.push(radius * Math.cos(angle), radius * Math.sin(angle), angle + Math.PI);
  }
  return cams;
}

// The ray of pixel i of camera c in a list of cameras: origin and unit direction.
export function pixelRay(cams, c, i, pixels, fov) {
  const focal = (pixels / 2) / Math.tan(fov / 2);
  const u = (i + 0.5 - pixels / 2) / focal;
  const heading = cams[3 * c + 2];
  const fx = Math.cos(heading);
  const fy = Math.sin(heading);
  const dx = fx + u * fy;
  const dy = fy - u * fx;
  const len = Math.sqrt(dx * dx + dy * dy);
  return [cams[3 * c], cams[3 * c + 1], dx / len, dy / len];
}

// The photo of camera c: 3 numbers per pixel, each limited to 0..1 as a camera's sensor would.
export function renderPhoto(shapes, light, background, cams, c, pixels, fov) {
  const photo = [];
  for (let i = 0; i < pixels; i++) {
    const ray = pixelRay(cams, c, i, pixels, fov);
    const color = traceRay(shapes, light, ray[0], ray[1], ray[2], ray[3], 0, background);
    for (let k = 0; k < 3; k++) photo.push(Math.min(1, Math.max(0, color[k])));
  }
  return photo;
}

// Every ray of every camera (4 numbers each) and every pixel (3 numbers each), in the order camera by camera: the training set.
export function photoSet(shapes, light, background, cams, pixels, fov) {
  const cameraCount = Math.floor(cams.length / 3);
  const rays = [];
  const targets = [];
  for (let c = 0; c < cameraCount; c++) {
    const photo = renderPhoto(shapes, light, background, cams, c, pixels, fov);
    for (let i = 0; i < pixels; i++) {
      const ray = pixelRay(cams, c, i, pixels, fov);
      rays.push(ray[0], ray[1], ray[2], ray[3]);
      targets.push(photo[3 * i], photo[3 * i + 1], photo[3 * i + 2]);
    }
  }
  return { rays, targets };
}
// #endregion

// #region A grid of density and color
// The field is a grid of GRID x GRID nodes over the square [-HALF, HALF]^2 (a point between nodes takes the bilinear blend of the four
// around it, as in Plenoxels and DVGO). A node holds 4 raw numbers: one for density and one each for red, green and blue. The density
// is SIGMA_SCALE * softplus(raw), which cannot be negative; a color is sigmoid(raw), which stays in 0..1. The blend is of the raw numbers,
// and the activations come after it.
export const GRID = 64;
export const HALF = 1;
export const NODE = 4;
export const SIGMA_SCALE = 30;
export const SAMPLES = 72;
export const DENSITY_START = -4;

export function softplus(x) {
  return x > 20 ? x : Math.log(1 + Math.exp(x));
}

export function sigmoid(x) {
  return 1 / (1 + Math.exp(-x));
}

export function newGrid() {
  const grid = [];
  for (let k = 0; k < GRID * GRID; k++) grid.push(DENSITY_START, 0, 0, 0);
  return grid;
}

// The four nodes around a point and their blend weights: [node0, node1, node2, node3, w0, w1, w2, w3]; a point outside the square
// takes the nearest edge.
export function gridCell(x, y) {
  const gx = Math.min(GRID - 1 - 1e-9, Math.max(0, (x + HALF) / (2 * HALF) * (GRID - 1)));
  const gy = Math.min(GRID - 1 - 1e-9, Math.max(0, (y + HALF) / (2 * HALF) * (GRID - 1)));
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const first = iy * GRID + ix;
  return [first, first + 1, first + GRID, first + GRID + 1, (1 - fx) * (1 - fy), fx * (1 - fy), (1 - fx) * fy, fx * fy];
}

// The density and color of the field at a point: [sigma, red, green, blue].
export function sampleGrid(grid, x, y) {
  const cell = gridCell(x, y);
  const raw = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) for (let c = 0; c < NODE; c++) raw[c] += cell[4 + k] * grid[cell[k] * NODE + c];
  return [SIGMA_SCALE * softplus(raw[0]), sigmoid(raw[1]), sigmoid(raw[2]), sigmoid(raw[3])];
}
// #endregion

// #region Rendering the grid
// A camera ray through the grid: where it enters and leaves the square, then the same sum as one ray above with the grid as the field,
// and the photo a camera would take of the grid compared with the real one by peak signal-to-noise ratio.

// Where a ray enters and leaves the square: [t0, t1], with t1 <= t0 when it misses.
export function squareSpan(ox, oy, dx, dy) {
  let t0 = 0;
  let t1 = 1e9;
  const o = [ox, oy];
  const d = [dx, dy];
  for (let a = 0; a < 2; a++) {
    if (Math.abs(d[a]) < 1e-12) {
      if (o[a] < -HALF || o[a] > HALF) t1 = -1;
    } else {
      const ta = (-HALF - o[a]) / d[a];
      const tb = (HALF - o[a]) / d[a];
      t0 = Math.max(t0, Math.min(ta, tb));
      t1 = Math.min(t1, Math.max(ta, tb));
    }
  }
  return [t0, t1];
}

// The photo a camera of the list would take of the grid: 3 numbers per pixel, limited to 0..1 like renderPhoto.
export function renderGridPhoto(grid, background, cams, c, pixels, fov, samples) {
  const photo = [];
  for (let i = 0; i < pixels; i++) {
    const ray = pixelRay(cams, c, i, pixels, fov);
    const result = renderGridRay(grid, ray[0], ray[1], ray[2], ray[3], samples, background);
    for (let k = 0; k < 3; k++) photo.push(Math.min(1, Math.max(0, result.pixel[k])));
  }
  return photo;
}

// Peak signal-to-noise ratio of two photos with values in 0..1: 10 log10(1 / mean squared error), in decibels.
export function psnr(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) * (a[i] - b[i]);
  const mse = Math.max(sum / Math.max(a.length, 1), 1e-10);
  return 10 * Math.log10(1 / mse);
}

// The same sum as one ray above, with the grid as the field: SAMPLES samples between where the ray enters and leaves the square,
// alpha = 1 - exp(-sigma * delta), T, w = T alpha, and the pixel C = sum of w c plus T_end times the background.
export function renderGridRay(grid, ox, oy, dx, dy, samples, background) {
  const span = squareSpan(ox, oy, dx, dy);
  const delta = span[1] > span[0] ? (span[1] - span[0]) / samples : 0;
  let T = 1;
  let r = 0;
  let g = 0;
  let b = 0;
  for (let i = 0; i < samples && delta > 0; i++) {
    const t = span[0] + (i + 0.5) * delta;
    const v = sampleGrid(grid, ox + t * dx, oy + t * dy);
    const alpha = 1 - Math.exp(-v[0] * delta);
    const w = T * alpha;
    r += w * v[1];
    g += w * v[2];
    b += w * v[3];
    T *= 1 - alpha;
  }
  return { pixel: [r + T * background[0], g + T * background[1], b + T * background[2]], tEnd: T };
}
// #endregion

// #region The gradient of the loss
// One ray's squared error against its photo pixel, and its share of the gradient. With g = scale (C - target) the derivative of the loss
// with respect to the pixel, going back through the sum gives, for sample i, dL/dc_i = g w_i and
// dL/dsigma_i = delta g . (T_(i+1) c_i - what lies behind sample i), where "behind" is the sum of w_j c_j for j > i plus T_end times the
// background. Those go back through the sigmoid and softplus to the raw numbers and through the blend to the four nodes. grad gains
// the ray's share; the return value is the ray's squared error summed over the three colors.
export function rayGradient(grid, grad, ox, oy, dx, dy, samples, background, target, scale) {
  const span = squareSpan(ox, oy, dx, dy);
  const delta = span[1] > span[0] ? (span[1] - span[0]) / samples : 0;
  const cells = [];
  const raws = [];
  const sigmas = [];
  const colors = [];
  const weights = [];
  const keeps = [];
  let T = 1;
  const pixel = [0, 0, 0];
  for (let i = 0; i < samples && delta > 0; i++) {
    const t = span[0] + (i + 0.5) * delta;
    const cell = gridCell(ox + t * dx, oy + t * dy);
    const raw = [0, 0, 0, 0];
    for (let k = 0; k < 4; k++) for (let c = 0; c < NODE; c++) raw[c] += cell[4 + k] * grid[cell[k] * NODE + c];
    const sigma = SIGMA_SCALE * softplus(raw[0]);
    const color = [sigmoid(raw[1]), sigmoid(raw[2]), sigmoid(raw[3])];
    const alpha = 1 - Math.exp(-sigma * delta);
    const w = T * alpha;
    for (let c = 0; c < 3; c++) pixel[c] += w * color[c];
    T *= 1 - alpha;
    cells.push(cell);
    raws.push(raw);
    sigmas.push(sigma);
    colors.push(color);
    weights.push(w);
    keeps.push(T);
  }
  for (let c = 0; c < 3; c++) pixel[c] += T * background[c];
  const g = [scale * (pixel[0] - target[0]), scale * (pixel[1] - target[1]), scale * (pixel[2] - target[2])];
  const behind = [T * background[0], T * background[1], T * background[2]];
  for (let i = cells.length - 1; i >= 0; i--) {
    let dSigma = 0;
    const dRaw = [0, 0, 0, 0];
    for (let c = 0; c < 3; c++) {
      dSigma += g[c] * (keeps[i] * colors[i][c] - behind[c]);
      dRaw[1 + c] = g[c] * weights[i] * colors[i][c] * (1 - colors[i][c]);
      behind[c] += weights[i] * colors[i][c];
    }
    dRaw[0] = dSigma * delta * SIGMA_SCALE * sigmoid(raws[i][0]);
    for (let k = 0; k < 4; k++) for (let c = 0; c < NODE; c++) grad[cells[i][k] * NODE + c] += cells[i][4 + k] * dRaw[c];
  }
  return (pixel[0] - target[0]) * (pixel[0] - target[0]) + (pixel[1] - target[1]) * (pixel[1] - target[1]) + (pixel[2] - target[2]) * (pixel[2] - target[2]);
}

// The mean squared error over all rays (per color), and its gradient with respect to every raw number of the grid.
export function gridLoss(grid, rays, targets, samples, background) {
  const rayCount = Math.floor(rays.length / 4);
  const grad = [];
  for (let i = 0; i < grid.length; i++) grad.push(0);
  const scale = 2 / (3 * Math.max(rayCount, 1));
  let sum = 0;
  for (let r = 0; r < rayCount; r++) {
    sum += rayGradient(grid, grad, rays[4 * r], rays[4 * r + 1], rays[4 * r + 2], rays[4 * r + 3], samples, background, [targets[3 * r], targets[3 * r + 1], targets[3 * r + 2]], scale);
  }
  return { loss: sum / (3 * Math.max(rayCount, 1)), grad };
}
// #endregion

// #region Adam
// Training is repeated steps of one rule: measure the loss and its gradient on the whole training set, then let Adam move every raw
// number a little against its gradient.
// A training run: the grid, Adam's two running means, the number of steps so far and the loss after each (the loss each step measured,
// before that step's update).
export function newTraining() {
  const grid = newGrid();
  const m = [];
  const v = [];
  for (let i = 0; i < grid.length; i++) {
    m.push(0);
    v.push(0);
  }
  return { grid, m, v, step: 0, losses: [] };
}

// Runs steps more steps on the whole training set at once.
export function trainSteps(state, rays, targets, samples, background, steps, lr) {
  for (let s = 0; s < steps; s++) {
    const result = gridLoss(state.grid, rays, targets, samples, background);
    state.step += 1;
    adamStep(state.grid, result.grad, state.m, state.v, state.step, lr);
    state.losses.push(result.loss);
  }
  return state;
}

// The whole run from the starting grid: steps steps on the training set, newTraining and trainSteps one after the other.
export function trainFromStart(rays, targets, samples, background, steps, lr) {
  return trainSteps(newTraining(), rays, targets, samples, background, steps, lr);
}

// Adam (Kingma and Ba, 2015): a running mean m of the gradient and v of its square, each corrected for starting at zero; every number
// moves by lr * mhat / (sqrt(vhat) + 1e-8), about lr per step whatever the gradient's size. grid, m and v change; step counts from 1.
export function adamStep(grid, grad, m, v, step, lr) {
  const beta1 = 0.9;
  const beta2 = 0.999;
  for (let i = 0; i < grid.length; i++) {
    m[i] = beta1 * m[i] + (1 - beta1) * grad[i];
    v[i] = beta2 * v[i] + (1 - beta2) * grad[i] * grad[i];
    const mhat = m[i] / (1 - Math.pow(beta1, step));
    const vhat = v[i] / (1 - Math.pow(beta2, step));
    grid[i] -= lr * mhat / (Math.sqrt(vhat) + 1e-8);
  }
}
// #endregion

// #region Where the photos reach
// For each node, how many training rays can see it: the node is one of the four around a sample that lies in front of, or at, the first
// surface the ray meets (a ray sees nothing behind the surface that stops it; a mirror or a glass disc counts as a stop). A node no ray
// reaches is behind a surface for every ray that crosses it, so it gets almost no gradient: nothing checks what the field holds there.
export function coverageMap(shapes, rays, samples) {
  const rayCount = Math.floor(rays.length / 4);
  const reach = [];
  const last = [];
  for (let k = 0; k < GRID * GRID; k++) {
    reach.push(0);
    last.push(-1);
  }
  for (let r = 0; r < rayCount; r++) {
    const span = squareSpan(rays[4 * r], rays[4 * r + 1], rays[4 * r + 2], rays[4 * r + 3]);
    const delta = span[1] > span[0] ? (span[1] - span[0]) / samples : 0;
    const stop = intersectShapes(shapes, rays[4 * r], rays[4 * r + 1], rays[4 * r + 2], rays[4 * r + 3], SKIN);
    for (let i = 0; i < samples && delta > 0; i++) {
      const t = span[0] + (i + 0.5) * delta;
      if (stop.index >= 0 && t > stop.t + delta) break;
      const cell = gridCell(rays[4 * r] + t * rays[4 * r + 2], rays[4 * r + 1] + t * rays[4 * r + 3]);
      for (let k = 0; k < 4; k++) {
        if (cell[4 + k] > 1e-9 && last[cell[k]] !== r) {
          last[cell[k]] = r;
          reach[cell[k]] += 1;
        }
      }
    }
  }
  return reach;
}
// #endregion
