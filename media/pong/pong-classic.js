// pong-classic.js: exact JS port of tools/train-pong.py's 32x24 Pong simulator.
// Used ONLY for (1) seeding the initial 3 frames on Reset/Serve, and
// (2) optional side-by-side comparison against the zero-state neural WebGL2 engine.

export const W = 32;
export const H = 24;
export const PAD_H = 5;
export const LEFT_X = 2;
export const RIGHT_X = 28;
export const PLAY_TOP = 4;
export const PLAY_BOT = 22;
export const MAX_SCORE = 4;

export function createClassicState(seed = 1) {
  return {
    lp: 10, rp: 10,
    bx: 15, by: 12,
    vx: 1, vy: seed % 2 === 0 ? 1 : -1,
    ls: 0, rs: 0,
    serveCd: 0,
    rng: (seed * 1664525 + 1013904223) >>> 0,
  };
}

function nextRand(st) {
  st.rng = (Math.imul(st.rng, 1664525) + 1013904223) >>> 0;
  return st.rng / 4294967296;
}

export function renderClassicFrame(st, out = new Float32Array(W * H)) {
  out.fill(-1.0);
  // Top and bottom walls
  for (let x = 0; x < W; x++) {
    out[3 * W + x] = -0.25;
    out[23 * W + x] = -0.25;
  }
  // Dashed center net
  for (let y = 4; y < 23; y += 2) {
    out[y * W + 15] = -0.55;
    out[y * W + 16] = -0.55;
  }
  // Left score pips (0..4)
  for (let i = 0; i < st.ls; i++) {
    const x0 = 2 + i * 3;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) out[dy * W + (x0 + dx)] = 0.95;
    }
  }
  // Right score pips (0..4)
  for (let i = 0; i < st.rs; i++) {
    const x0 = 28 - i * 3;
    for (let dy = 0; dy < 2; dy++) {
      for (let dx = 0; dx < 2; dx++) out[dy * W + (x0 + dx)] = 0.95;
    }
  }
  // Left paddle (2x5)
  for (let dy = 0; dy < PAD_H; dy++) {
    out[(st.lp + dy) * W + LEFT_X] = 1.0;
    out[(st.lp + dy) * W + LEFT_X + 1] = 1.0;
  }
  // Right paddle (2x5)
  for (let dy = 0; dy < PAD_H; dy++) {
    out[(st.rp + dy) * W + RIGHT_X] = 1.0;
    out[(st.rp + dy) * W + RIGHT_X + 1] = 1.0;
  }
  // Ball (2x2)
  const bx = Math.max(0, Math.min(W - 2, Math.round(st.bx)));
  const by = Math.max(PLAY_TOP, Math.min(PLAY_BOT - 1, Math.round(st.by)));
  for (let dy = 0; dy < 2; dy++) {
    for (let dx = 0; dx < 2; dx++) out[(by + dy) * W + (bx + dx)] = 1.0;
  }
  return out;
}

export function stepClassicState(st, action) {
  // Right paddle = human action: 0=up, 1=stay, 2=down
  if (action === 0) st.rp = Math.max(PLAY_TOP, st.rp - 1);
  else if (action === 2) st.rp = Math.min(PLAY_BOT - PAD_H + 1, st.rp + 1);

  // Left paddle = simple AI matching train-pong.py
  const targetY = st.vx < 0 ? st.by - 1 : 11;
  if (st.lp + 2 < targetY && st.bx < 22) st.lp = Math.min(PLAY_BOT - PAD_H + 1, st.lp + 1);
  else if (st.lp + 2 > targetY && st.bx < 22) st.lp = Math.max(PLAY_TOP, st.lp - 1);

  if (st.serveCd > 0) {
    st.serveCd -= 1;
    return st;
  }

  st.bx += st.vx;
  st.by += st.vy;

  if (st.by <= PLAY_TOP) {
    st.by = PLAY_TOP;
    st.vy = Math.abs(st.vy);
  } else if (st.by >= PLAY_BOT - 1) {
    st.by = PLAY_BOT - 1;
    st.vy = -Math.abs(st.vy);
  }

  // Left paddle collision
  if (st.vx < 0 && st.bx <= LEFT_X + 2 && st.bx >= LEFT_X) {
    if (st.by + 1 >= st.lp && st.by <= st.lp + PAD_H - 1) {
      st.bx = LEFT_X + 2;
      st.vx = 1;
      const rel = (st.by + 0.5) - (st.lp + 2.0);
      st.vy = rel < -0.8 ? -1 : (rel > 0.8 ? 1 : 0);
    }
  }

  // Right paddle collision
  if (st.vx > 0 && st.bx + 1 >= RIGHT_X && st.bx <= RIGHT_X + 1) {
    if (st.by + 1 >= st.rp && st.by <= st.rp + PAD_H - 1) {
      st.bx = RIGHT_X - 2;
      st.vx = -1;
      const rel = (st.by + 0.5) - (st.rp + 2.0);
      st.vy = rel < -0.8 ? -1 : (rel > 0.8 ? 1 : 0);
    }
  }

  // Scoring
  if (st.bx <= 0) {
    st.rs += 1;
    if (st.rs > MAX_SCORE) { st.ls = 0; st.rs = 0; }
    st.bx = 15; st.by = 12; st.vx = 1;
    const r = nextRand(st);
    st.vy = r < 0.333 ? -1 : (r < 0.666 ? 0 : 1);
    st.serveCd = 2;
  } else if (st.bx >= W - 2) {
    st.ls += 1;
    if (st.ls > MAX_SCORE) { st.ls = 0; st.rs = 0; }
    st.bx = 15; st.by = 12; st.vx = -1;
    const r = nextRand(st);
    st.vy = r < 0.333 ? -1 : (r < 0.666 ? 0 : 1);
    st.serveCd = 2;
  }
  return st;
}

// Smart autopilot helper (reads ONLY pixels from the latest frame so it works on neural frames too!)
export function autoPlayFromPixels(frame) {
  // Find ball centroid inside playfield x in [5, 26], y in [4, 22]
  let bSumY = 0, bCnt = 0;
  for (let y = 4; y <= 22; y++) {
    for (let x = 5; x <= 26; x++) {
      if (x === 15 || x === 16) continue;
      if (frame[y * W + x] > 0.35) { bSumY += y; bCnt++; }
    }
  }
  // Find right paddle centroid at x in [28, 29]
  let pSumY = 0, pCnt = 0;
  for (let y = 4; y <= 22; y++) {
    if (frame[y * W + 28] > 0.35 || frame[y * W + 29] > 0.35) { pSumY += y; pCnt++; }
  }
  if (bCnt === 0 || pCnt === 0) return 1;
  const by = bSumY / bCnt;
  const py = pSumY / pCnt;
  if (py < by - 0.8) return 2;
  if (py > by + 0.8) return 0;
  return 1;
}
