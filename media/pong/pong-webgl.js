// pong-webgl.js: Real-time WebGL2 fragment-shader inference for the 32x24 GameNGen-style
// CoordConv U-Net diffusion world model (tools/train-pong.py).
//
// Zero game state runs at play time: every feature map of shape (C, H, W) with C = 4*K
// is packed horizontally into a single RGBA32F texture of size (K*W, H). One draw call
// computes an entire 3x3 convolution (stride 1 or 2, optional residual add, optional SiLU).

const S_COS = 0.008;
const F0_COS = Math.cos((S_COS / (1.0 + S_COS)) * Math.PI / 2.0) ** 2;

export function alphaBar(t) {
  const f = Math.cos(((t + S_COS) / (1.0 + S_COS)) * Math.PI / 2.0) ** 2;
  return Math.max(1e-5, Math.min(1.0, f / F0_COS));
}

// IEEE-754 float16 (uint16) -> float32 decoder
function fp16ToFp32(u16) {
  const out = new Float32Array(u16.length);
  for (let i = 0; i < u16.length; i++) {
    const h = u16[i];
    const s = (h & 0x8000) ? -1 : 1;
    const e = (h >> 10) & 0x1f;
    const f = h & 0x03ff;
    if (e === 0) out[i] = s * Math.pow(2, -14) * (f / 1024);
    else if (e === 31) out[i] = f ? NaN : s * Infinity;
    else out[i] = s * Math.pow(2, e - 15) * (1 + f / 1024);
  }
  return out;
}

const silu = (v) => v / (1 + Math.exp(-v));

// ── GLSL Shaders (WebGL2 / GLSL ES 3.00) ────────────────────────────────────

const FULLSCREEN_VS = `#version 300 es
precision highp float;
void main() {
  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

// Packed RGBA 3x3 convolution (supports stride 1 or 2, residual add, SiLU, per-channel bias)
const CONV3X3_FS = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_in;       // (inSlices * inW, inH)
uniform sampler2D u_weights;  // (9 * inSlices, outSlices * 4)
uniform sampler2D u_res;      // optional residual (outSlices * outW, outH)
uniform vec4 u_bias[16];      // up to 64 output channels (16 RGBA slices)
uniform int u_inW, u_inH, u_inSlices;
uniform int u_outW, u_outH, u_stride;
uniform int u_hasRes, u_useSilu;

out vec4 o_val;

void main() {
  int gx = int(gl_FragCoord.x);
  int py = int(gl_FragCoord.y);
  int outSlice = gx / u_outW;
  int px = gx - outSlice * u_outW;

  vec4 acc = u_bias[outSlice];
  int baseX = px * u_stride;
  int baseY = py * u_stride;
  int row0 = outSlice * 4;

  for (int dy = -1; dy <= 1; dy++) {
    int iy = baseY + dy;
    if (iy < 0 || iy >= u_inH) continue;
    for (int dx = -1; dx <= 1; dx++) {
      int ix = baseX + dx;
      if (ix < 0 || ix >= u_inW) continue;
      int tapOff = ((dy + 1) * 3 + (dx + 1)) * u_inSlices;
      for (int s = 0; s < u_inSlices; s++) {
        vec4 v = texelFetch(u_in, ivec2(s * u_inW + ix, iy), 0);
        int wx = tapOff + s;
        vec4 w0 = texelFetch(u_weights, ivec2(wx, row0 + 0), 0);
        vec4 w1 = texelFetch(u_weights, ivec2(wx, row0 + 1), 0);
        vec4 w2 = texelFetch(u_weights, ivec2(wx, row0 + 2), 0);
        vec4 w3 = texelFetch(u_weights, ivec2(wx, row0 + 3), 0);
        acc += vec4(dot(v, w0), dot(v, w1), dot(v, w2), dot(v, w3));
      }
    }
  }

  if (u_hasRes == 1) {
    acc += texelFetch(u_res, ivec2(gx, py), 0);
  }
  if (u_useSilu == 1) {
    acc = acc / (1.0 + exp(-acc));
  }
  o_val = acc;
}`;

// 2x nearest upsample of low-res tensor concatenated with skip tensor
const CONCAT_UP_FS = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_low;
uniform sampler2D u_skip;
uniform int u_outW, u_lowW, u_lowSlices;

out vec4 o_val;

void main() {
  int gx = int(gl_FragCoord.x);
  int py = int(gl_FragCoord.y);
  int slice = gx / u_outW;
  int px = gx - slice * u_outW;
  if (slice < u_lowSlices) {
    o_val = texelFetch(u_low, ivec2(slice * u_lowW + (px >> 1), py >> 1), 0);
  } else {
    int ss = slice - u_lowSlices;
    o_val = texelFetch(u_skip, ivec2(ss * u_outW + px, py), 0);
  }
}`;

// Build 8-channel (2 RGBA slices) U-Net input texture directly on GPU
const PACK_INPUT_FS = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_xt;    // (W, H) red channel = noisy frame
uniform sampler2D u_ctx0;  // (W, H) red channel = oldest context
uniform sampler2D u_ctx1;  // (W, H) red channel = middle context
uniform sampler2D u_ctx2;  // (W, H) red channel = newest context
uniform int u_W, u_H;
uniform float u_ctxNoise;
uniform float u_seed;

out vec4 o_val;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float gauss(vec2 p, float salt) {
  float u1 = max(1e-5, hash12(p + vec2(salt * 17.3, u_seed * 13.7)));
  float u2 = hash12(p + vec2(salt * 31.1, u_seed * 29.3));
  return sqrt(-2.0 * log(u1)) * cos(6.2831853 * u2);
}

void main() {
  int gx = int(gl_FragCoord.x);
  int py = int(gl_FragCoord.y);
  int slice = gx / u_W;
  int px = gx - slice * u_W;
  if (slice == 0) {
    float xt = texelFetch(u_xt, ivec2(px, py), 0).r;
    float c0 = texelFetch(u_ctx0, ivec2(px, py), 0).r;
    float c1 = texelFetch(u_ctx1, ivec2(px, py), 0).r;
    float c2 = texelFetch(u_ctx2, ivec2(px, py), 0).r;
    if (u_ctxNoise > 0.0) {
      vec2 fp = vec2(float(px), float(py));
      c0 = clamp(c0 + u_ctxNoise * gauss(fp, 1.0), -1.5, 1.5);
      c1 = clamp(c1 + u_ctxNoise * gauss(fp, 2.0), -1.5, 1.5);
      c2 = clamp(c2 + u_ctxNoise * gauss(fp, 3.0), -1.5, 1.5);
    }
    o_val = vec4(xt, c0, c1, c2);
  } else {
    float cx = -1.0 + 2.0 * float(px) / float(u_W - 1);
    float cy = -1.0 + 2.0 * float(py) / float(u_H - 1);
    o_val = vec4(cx, cy, 0.0, 0.0);
  }
}`;

// DDIM reverse update on GPU: (xt, x0hat) -> x_next
const DDIM_STEP_FS = `#version 300 es
precision highp float;
precision highp int;

uniform sampler2D u_xt;
uniform sampler2D u_x0hat;
uniform float u_sqrtA1, u_sqrtOneMinusA1;
uniform float u_sqrtA2, u_sqrtOneMinusA2;
uniform int u_isLast;

out vec4 o_val;

void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float xt = texelFetch(u_xt, p, 0).r;
  float x0 = clamp(texelFetch(u_x0hat, p, 0).r, -1.0, 1.0);
  float nextVal = x0;
  if (u_isLast == 0) {
    float eps = (xt - u_sqrtA1 * x0) / max(1e-5, u_sqrtOneMinusA1);
    nextVal = u_sqrtA2 * x0 + u_sqrtOneMinusA2 * eps;
  }
  o_val = vec4(nextVal, 0.0, 0.0, 1.0);
}`;

// Crisp arcade display shader (flips Y so row 0 is at the top of the canvas!)
const DISPLAY_FS = `#version 300 es
precision highp float;

uniform sampler2D u_frame;
uniform vec2 u_canvasSize;
uniform vec2 u_gridSize;

out vec4 o_color;

void main() {
  vec2 uv = gl_FragCoord.xy / u_canvasSize;
  // Flip Y because row 0 is top HUD in PyTorch/Pong
  uv.y = 1.0 - uv.y;
  ivec2 cell = clamp(ivec2(floor(uv * u_gridSize)), ivec2(0), ivec2(u_gridSize) - 1);
  float v = clamp((texelFetch(u_frame, cell, 0).r + 1.0) * 0.5, 0.0, 1.0);

  // Crisp subtle retro phosphor palette: deep slate-black background, bright mint-white foreground,
  // warm amber tint on top HUD score pips (rows 0..1)
  vec3 bg = vec3(0.055, 0.075, 0.105);
  vec3 fg = (cell.y <= 1) ? vec3(0.98, 0.80, 0.28) : vec3(0.92, 0.99, 0.96);
  vec3 col = mix(bg, fg, smoothstep(0.02, 0.98, v));

  // Subtle pixel gridlines for sharp retro-arcade feel
  vec2 f = fract(uv * u_gridSize);
  float grid = smoothstep(0.0, 0.07, f.x) * smoothstep(0.0, 0.07, f.y)
             * smoothstep(0.0, 0.07, 1.0 - f.x) * smoothstep(0.0, 0.07, 1.0 - f.y);
  col *= mix(0.86, 1.0, grid);
  o_color = vec4(col, 1.0);
}`;

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error('GLSL compile error: ' + gl.getShaderInfoLog(sh));
  }
  return sh;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(prog, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error('GLSL link error: ' + gl.getProgramInfoLog(prog));
  }
  return prog;
}

function makeTex2D(gl, w, h, data = null) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data);
  return tex;
}

function makeFBO(gl, tex) {
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    throw new Error('WebGL2 FBO incomplete: 0x' + status.toString(16));
  }
  return fbo;
}

// Pack PyTorch Conv2d weight [Cout, Cin, 3, 3] into RGBA32F texture of size (9*inSlices, Cout)
function packConvWeights(gl, wArr, cOut, cIn) {
  const inSlices = cIn / 4;
  const texW = 9 * inSlices;
  const texH = cOut;
  const buf = new Float32Array(texW * texH * 4);
  for (let oc = 0; oc < cOut; oc++) {
    for (let dy = 0; dy < 3; dy++) {
      for (let dx = 0; dx < 3; dx++) {
        const tap = dy * 3 + dx;
        for (let s = 0; s < inSlices; s++) {
          const dst = (oc * texW + (tap * inSlices + s)) * 4;
          for (let k = 0; k < 4; k++) {
            const ic = s * 4 + k;
            const src = ((oc * cIn + ic) * 3 + dy) * 3 + dx;
            buf[dst + k] = wArr[src];
          }
        }
      }
    }
  }
  return makeTex2D(gl, texW, texH, buf);
}

// Deterministic fast Box-Muller RNG for reproducible DDIM starting noise
function makeRng(seed = 1337) {
  let s = seed >>> 0;
  const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s + 0.5) / 4294967296; };
  return () => Math.sqrt(-2 * Math.log(rand())) * Math.cos(2 * Math.PI * rand());
}

export class WebGLPongEngine {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 is required for Neural Pong.');
    const ext = gl.getExtension('EXT_color_buffer_float');
    if (!ext) throw new Error('WebGL2 EXT_color_buffer_float is required.');
    this.gl = gl;
    this.canvas = canvas;
    this.W = 32;
    this.H = 24;
    this.models = new Map();
    this.activeModel = null;
    this.randn = makeRng(42);
    this.frameCount = 0;

    // Compile all 5 tiny shaders once
    this.pConv = linkProgram(gl, FULLSCREEN_VS, CONV3X3_FS);
    this.pUp = linkProgram(gl, FULLSCREEN_VS, CONCAT_UP_FS);
    this.pPack = linkProgram(gl, FULLSCREEN_VS, PACK_INPUT_FS);
    this.pDdim = linkProgram(gl, FULLSCREEN_VS, DDIM_STEP_FS);
    this.pDisp = linkProgram(gl, FULLSCREEN_VS, DISPLAY_FS);
    this.vao = gl.createVertexArray();

    // Allocate reusable GPU feature-map ping-pong buffers (zero allocations per frame!)
    const mk = (slices, w, h) => {
      const tex = makeTex2D(gl, slices * w, h, null);
      return { tex, fbo: makeFBO(gl, tex), slices, w, h };
    };
    this.buf = {
      xIn:  mk(2, 32, 24),
      e1a:  mk(6, 32, 24),  e1b: mk(6, 32, 24),
      e2a:  mk(8, 16, 12),  e2b: mk(8, 16, 12),
      b1:   mk(12, 8, 6),   b2:  mk(12, 8, 6),  b3: mk(12, 8, 6),
      u2c:  mk(20, 16, 12), d2a: mk(8, 16, 12), d2b: mk(8, 16, 12),
      u1c:  mk(14, 32, 24), d1a: mk(6, 32, 24), d1b: mk(6, 32, 24),
      out:  mk(1, 32, 24),
      xtA:  mk(1, 32, 24),  xtB: mk(1, 32, 24),
      ctx:  [mk(1, 32, 24), mk(1, 32, 24), mk(1, 32, 24)],
      tmp:  mk(1, 32, 24),
    };
    this.uploadBuf = new Float32Array(this.W * this.H * 4);
    this.readBuf = new Float32Array(this.W * this.H * 4);
    this.lastFrameCPU = new Float32Array(this.W * this.H);

    // Precompute sinusoidal time frequencies
    this.freqs = new Float32Array(16);
    for (let i = 0; i < 16; i++) this.freqs[i] = Math.exp((-Math.log(10000.0) * i) / 16);
  }

  async loadModel(key, baseUrl) {
    const [manifest, binResp] = await Promise.all([
      fetch(`${baseUrl}.json`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status} ${baseUrl}.json`); return r.json(); }),
      fetch(`${baseUrl}.bin`).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status} ${baseUrl}.bin`); return r.arrayBuffer(); }),
    ]);
    const weights = fp16ToFp32(new Uint16Array(binResp));
    const map = {};
    for (const item of manifest.layout) {
      map[item.name] = {
        shape: item.shape,
        data: weights.subarray(item.offset, item.offset + item.length),
      };
    }

    const gl = this.gl;
    const convNames = ['e1a', 'e1b', 'e2a', 'e2b', 'b1', 'b2', 'b3', 'd2a', 'd2b', 'd1a', 'd1b', 'out'];
    const convs = {};
    for (const name of convNames) {
      const w = map[`${name}.weight`];
      const b = map[`${name}.bias`];
      convs[name] = {
        cOut: w.shape[0], cIn: w.shape[1],
        wTex: packConvWeights(gl, w.data, w.shape[0], w.shape[1]),
        bias: new Float32Array(b.data),
      };
    }
    const model = {
      key, manifest,
      cL1W: map['c_l1.weight'].data, cL1B: map['c_l1.bias'].data,
      cL2W: map['c_l2.weight'].data, cL2B: map['c_l2.bias'].data,
      cOutW: map['c_out.weight'].data, cOutB: map['c_out.bias'].data,
      convs,
    };
    this.models.set(key, model);
    if (!this.activeModel) this.activeModel = model;
    return model;
  }

  setModel(key) {
    const m = this.models.get(key);
    if (!m) throw new Error(`Unknown model: ${key}`);
    this.activeModel = m;
  }

  _uploadFrame(target, frameF32) {
    const gl = this.gl;
    const u = this.uploadBuf;
    for (let i = 0; i < this.W * this.H; i++) {
      u[i * 4] = frameF32[i];
      u[i * 4 + 1] = 0; u[i * 4 + 2] = 0; u[i * 4 + 3] = 1;
    }
    gl.bindTexture(gl.TEXTURE_2D, target.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.W, this.H, gl.RGBA, gl.FLOAT, u);
  }

  seedContext(frames3) {
    for (let i = 0; i < 3; i++) this._uploadFrame(this.buf.ctx[i], frames3[i]);
    this.lastFrameCPU.set(frames3[2]);
    this.frameCount = 0;
  }

  // Conditioning MLP on CPU (36 -> 64 -> 64 -> 368 biases; ~0.01 ms)
  _condBiases(model, t, action, sigmaCtx) {
    const inp = new Float32Array(36);
    for (let i = 0; i < 16; i++) {
      const ang = t * 1000.0 * this.freqs[i];
      inp[i] = Math.sin(ang);
      inp[16 + i] = Math.cos(ang);
    }
    inp[32 + action] = 1.0;
    inp[35] = sigmaCtx;

    const h1 = new Float32Array(64);
    for (let o = 0; o < 64; o++) {
      let s = model.cL1B[o]; const row = o * 36;
      for (let i = 0; i < 36; i++) s += model.cL1W[row + i] * inp[i];
      h1[o] = silu(s);
    }
    const h2 = new Float32Array(64);
    for (let o = 0; o < 64; o++) {
      let s = model.cL2B[o]; const row = o * 64;
      for (let i = 0; i < 64; i++) s += model.cL2W[row + i] * h1[i];
      h2[o] = silu(s);
    }
    const totalB = 368;
    const out = new Float32Array(totalB);
    for (let o = 0; o < totalB; o++) {
      let s = model.cOutB[o]; const row = o * 64;
      for (let i = 0; i < 64; i++) s += model.cOutW[row + i] * h2[i];
      out[o] = s;
    }
    return out;
  }

  _runConv(name, inBuf, outBuf, stride, resBuf, useSilu, condSlice) {
    const gl = this.gl;
    const conv = this.activeModel.convs[name];
    const bias = new Float32Array(64); // 16 vec4 slots
    for (let i = 0; i < conv.cOut; i++) {
      bias[i] = conv.bias[i] + (condSlice ? condSlice[i] : 0.0);
    }
    gl.useProgram(this.pConv);
    gl.bindFramebuffer(gl.FRAMEBUFFER, outBuf.fbo);
    gl.viewport(0, 0, outBuf.slices * outBuf.w, outBuf.h);

    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, inBuf.tex);
    gl.uniform1i(gl.getUniformLocation(this.pConv, 'u_in'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, conv.wTex);
    gl.uniform1i(gl.getUniformLocation(this.pConv, 'u_weights'), 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, resBuf ? resBuf.tex : inBuf.tex);
    gl.uniform1i(gl.getUniformLocation(this.pConv, 'u_res'), 2);

    gl.uniform4fv(gl.getUniformLocation(this.pConv, 'u_bias'), bias);
    gl.uniform1i(gl.getUniformLocation(this.pConv, 'u_inW'), inBuf.w);
    gl.uniform1i(gl.getUniformLocation(this.pConv, 'u_inH'), inBuf.h);
    gl.uniform1i(gl.getUniformLocation(this.pConv, 'u_inSlices'), inBuf.slices);
    gl.uniform1i(gl.getUniformLocation(this.pConv, 'u_outW'), outBuf.w);
    gl.uniform1i(gl.getUniformLocation(this.pConv, 'u_outH'), outBuf.h);
    gl.uniform1i(gl.getUniformLocation(this.pConv, 'u_stride'), stride);
    gl.uniform1i(gl.getUniformLocation(this.pConv, 'u_hasRes'), resBuf ? 1 : 0);
    gl.uniform1i(gl.getUniformLocation(this.pConv, 'u_useSilu'), useSilu ? 1 : 0);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  _runConcatUp(lowBuf, skipBuf, outBuf) {
    const gl = this.gl;
    gl.useProgram(this.pUp);
    gl.bindFramebuffer(gl.FRAMEBUFFER, outBuf.fbo);
    gl.viewport(0, 0, outBuf.slices * outBuf.w, outBuf.h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, lowBuf.tex);
    gl.uniform1i(gl.getUniformLocation(this.pUp, 'u_low'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, skipBuf.tex);
    gl.uniform1i(gl.getUniformLocation(this.pUp, 'u_skip'), 1);
    gl.uniform1i(gl.getUniformLocation(this.pUp, 'u_outW'), outBuf.w);
    gl.uniform1i(gl.getUniformLocation(this.pUp, 'u_lowW'), lowBuf.w);
    gl.uniform1i(gl.getUniformLocation(this.pUp, 'u_lowSlices'), lowBuf.slices);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  _forwardUNet(xtBuf, t, action, sigmaCtx, ctxNoiseInject = 0.0) {
    const gl = this.gl;
    const b = this.buf;
    // 1. Pack 8-channel input [xt, ctx0, ctx1, ctx2, coordX, coordY, 0, 0]
    gl.useProgram(this.pPack);
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.xIn.fbo);
    gl.viewport(0, 0, b.xIn.slices * b.xIn.w, b.xIn.h);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, xtBuf.tex);
    gl.uniform1i(gl.getUniformLocation(this.pPack, 'u_xt'), 0);
    for (let i = 0; i < 3; i++) {
      gl.activeTexture(gl.TEXTURE1 + i); gl.bindTexture(gl.TEXTURE_2D, b.ctx[i].tex);
      gl.uniform1i(gl.getUniformLocation(this.pPack, `u_ctx${i}`), 1 + i);
    }
    gl.uniform1i(gl.getUniformLocation(this.pPack, 'u_W'), this.W);
    gl.uniform1i(gl.getUniformLocation(this.pPack, 'u_H'), this.H);
    gl.uniform1f(gl.getUniformLocation(this.pPack, 'u_ctxNoise'), ctxNoiseInject);
    gl.uniform1f(gl.getUniformLocation(this.pPack, 'u_seed'), (this.frameCount % 997) + 1.0);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. Compute conditioning biases & slice them per layer
    const cb = this._condBiases(this.activeModel, t, action, sigmaCtx);
    const dims = [24, 24, 32, 32, 48, 48, 48, 32, 32, 24, 24];
    const slices = [];
    let off = 0;
    for (const d of dims) { slices.push(cb.subarray(off, off + d)); off += d; }

    // 3. U-Net forward pass (12 convs + 2 upsample-concats = 14 tiny GPU draw calls!)
    this._runConv('e1a', b.xIn, b.e1a, 1, null, true, slices[0]);
    this._runConv('e1b', b.e1a, b.e1b, 1, b.e1a, true, slices[1]);
    this._runConv('e2a', b.e1b, b.e2a, 2, null, true, slices[2]);
    this._runConv('e2b', b.e2a, b.e2b, 1, b.e2a, true, slices[3]);
    this._runConv('b1',  b.e2b, b.b1,  2, null, true, slices[4]);
    this._runConv('b2',  b.b1,  b.b2,  1, b.b1, true, slices[5]);
    this._runConv('b3',  b.b2,  b.b3,  1, b.b2, true, slices[6]);
    this._runConcatUp(b.b3, b.e2b, b.u2c);
    this._runConv('d2a', b.u2c, b.d2a, 1, null, true, slices[7]);
    this._runConv('d2b', b.d2a, b.d2b, 1, b.d2a, true, slices[8]);
    this._runConcatUp(b.d2b, b.e1b, b.u1c);
    this._runConv('d1a', b.u1c, b.d1a, 1, null, true, slices[9]);
    this._runConv('d1b', b.d1a, b.d1b, 1, b.d1a, true, slices[10]);
    this._runConv('out', b.d1b, b.out, 1, null, false, null);
    return b.out;
  }

  // Numerical parity test helper (verifies WebGL2 against PyTorch golden.json)
  runOnceCPU(xtArr, ctx3Arr, t, action, sigmaCtx) {
    for (let i = 0; i < 3; i++) {
      this._uploadFrame(this.buf.ctx[i], ctx3Arr.subarray(i * this.W * this.H, (i + 1) * this.W * this.H));
    }
    this._uploadFrame(this.buf.xtA, xtArr);
    const outBuf = this._forwardUNet(this.buf.xtA, t, action, sigmaCtx, 0.0);
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, outBuf.fbo);
    gl.readPixels(0, 0, this.W, this.H, gl.RGBA, gl.FLOAT, this.readBuf);
    const res = new Float32Array(this.W * this.H);
    for (let i = 0; i < res.length; i++) res[i] = this.readBuf[i * 4];
    return res;
  }

  // Generate one full autoregressive Pong frame via DDIM on the GPU
  stepNeuralFrame(action, ddimSteps = 4, ctxNoiseInject = 0.0) {
    const gl = this.gl;
    const b = this.buf;
    this.frameCount++;

    // Draw initial pure Gaussian noise x_T
    const initNoise = new Float32Array(this.W * this.H);
    for (let i = 0; i < initNoise.length; i++) initNoise[i] = this.randn();
    this._uploadFrame(b.xtA, initNoise);

    let cur = b.xtA;
    let nxt = b.xtB;
    const sigmaCond = ctxNoiseInject;

    for (let s = 0; s < ddimSteps; s++) {
      const t1 = 1.0 - s / ddimSteps;
      const t2 = 1.0 - (s + 1) / ddimSteps;
      const x0Buf = this._forwardUNet(cur, t1, action, sigmaCond, ctxNoiseInject);

      const a1 = alphaBar(t1);
      const a2 = alphaBar(t2);
      gl.useProgram(this.pDdim);
      gl.bindFramebuffer(gl.FRAMEBUFFER, nxt.fbo);
      gl.viewport(0, 0, this.W, this.H);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cur.tex);
      gl.uniform1i(gl.getUniformLocation(this.pDdim, 'u_xt'), 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, x0Buf.tex);
      gl.uniform1i(gl.getUniformLocation(this.pDdim, 'u_x0hat'), 1);
      gl.uniform1f(gl.getUniformLocation(this.pDdim, 'u_sqrtA1'), Math.sqrt(a1));
      gl.uniform1f(gl.getUniformLocation(this.pDdim, 'u_sqrtOneMinusA1'), Math.sqrt(1.0 - a1));
      gl.uniform1f(gl.getUniformLocation(this.pDdim, 'u_sqrtA2'), Math.sqrt(a2));
      gl.uniform1f(gl.getUniformLocation(this.pDdim, 'u_sqrtOneMinusA2'), Math.sqrt(1.0 - a2));
      gl.uniform1i(gl.getUniformLocation(this.pDdim, 'u_isLast'), s === ddimSteps - 1 ? 1 : 0);
      gl.bindVertexArray(this.vao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      const swap = cur; cur = nxt; nxt = swap;
    }

    // Rotate context ring buffer with ZERO GPU copies: [ctx0, ctx1, ctx2] -> [ctx1, ctx2, cur]
    const recycled = b.ctx[0];
    b.ctx[0] = b.ctx[1];
    b.ctx[1] = b.ctx[2];
    b.ctx[2] = cur;
    if (cur === b.xtA) b.xtA = recycled;
    else b.xtB = recycled;

    // Render newest frame straight to display canvas
    this.displayTex(b.ctx[2]);

    // Read tiny 32x24 frame back to CPU only for optional pixel-only autopilot
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.ctx[2].fbo);
    gl.readPixels(0, 0, this.W, this.H, gl.RGBA, gl.FLOAT, this.readBuf);
    for (let i = 0; i < this.W * this.H; i++) this.lastFrameCPU[i] = this.readBuf[i * 4];
    return this.lastFrameCPU;
  }

  displayFrameCPU(frameF32) {
    this._uploadFrame(this.buf.tmp, frameF32);
    this.displayTex(this.buf.tmp);
  }

  displayTex(bufObj) {
    const gl = this.gl;
    gl.useProgram(this.pDisp);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, bufObj.tex);
    gl.uniform1i(gl.getUniformLocation(this.pDisp, 'u_frame'), 0);
    gl.uniform2f(gl.getUniformLocation(this.pDisp, 'u_canvasSize'), this.canvas.width, this.canvas.height);
    gl.uniform2f(gl.getUniformLocation(this.pDisp, 'u_gridSize'), this.W, this.H);
    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
