<!--
  CSS 551 · L20 SKETCH v2 (Function-First Restructuring, Full 43-slide pacing):
  Generative 3D, Video, Neural Rendering & VR: featuring DeepMind / Google Research's GameNGen (playable Gen-AI DOOM).
  Same conceptual lens as L17-L19 Sketch v2:
    1. End goals, desirable properties, and vivid real examples (gallery + generated wind video & edits)
    2. Problem 1 (Generative 3D): engine reality check + 3 routes & tradeoffs (DreamFusion/successors, Multi-view/epipolar, 1-pass LRM/LGM)
    3. Problem 2 (Video & World Models): n² attention bill, factorizing & 3D VAE, flicker & render-then-restyle,
       world model loop & drift, Google/DeepMind's GameNGen (Gen-AI DOOM deep dive), Genie, live 4-step demo
    4. Problem 3 (Networks INSIDE the renderer): upscaling/denoising, frame gen/disocclusion, Halton jitter & accumulation,
       Neural Radiance Caching, Lambert relighting ambiguity, VR budgets / motion-to-photon / reprojection / foveation
    5. Stepping back: scale & compute, provenance (C2PA, SynthID), the merged field mapped to CSS 551, Quick Checks, Quarter Wrap

  reveal.js: FLAT deck ("---" only); Note: speaker notes; plain unicode math;
  zero em-dashes or en-dashes; never two "_" on one line outside code/backticks.
-->

<span class="sketch-pill">Draft Sketch v2 · Function-First Flow</span>

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 20: Generative 3D, Video, Neural Rendering, and VR**

> Every frontier problem tonight is a consistency problem: a pipeline gives 3D geometry, cameras, and physics for free; a generative model has to learn them from scratch.

<small>Autumn 2026 · Thu 5:45 to 7:45 PM (in person) · Dr. Marcel Gavriliu · <a href="../index.html">Sketch Studio</a> · <a href="../textbook/generative-3d-video.html">Chapter Sketch</a></small>

Note: Final lecture of the quarter, framed with the exact same lens as L17 through L19: start from the goals, desirable properties, and real examples (gallery and generated videos) so students see consistency break before we diagnose how Generative 3D, Video/World Models (including DeepMind/Google Research's playable Gen-AI DOOM engine GameNGen), Neural Rendering, Relighting, and VR solve or avoid it.

---

## Tonight's arc: merging graphics and generative AI

1. **Goals, properties & real examples**: gallery & generated video read with a renderer's eye
2. **Generative 3D**: engine needs + 3 routes from a prompt or photo to a 3D asset
3. **Generative video & world models**: the `n²` attention bill, flicker, drift, **DeepMind/Google's Gen-AI DOOM (GameNGen)**, Genie, and live 4-step demo
4. **Networks *inside* the renderer**: upscaling, frame generation, Halton jitter, radiance caching, relighting, and VR budgets
5. **Stepping back**: data & compute, provenance (C2PA, SynthID), and the merged field mapped to CSS 551

<small>Reading: <a href="../textbook/generative-3d-video.html">Generative 3D, Video &amp; Neural Rendering (Sketch v2)</a> · Live comparison: <a href="../../lectures/L20-generative-3d-video/index.html">current L20</a></small>

Note: Emphasize the unifying frame: the first half pushes 3D and time into generative models; the second half embeds fast neural networks inside our real-time rendering pipeline.

---

### 1. Goals, desirable properties, and real examples

<small>(~12 min)</small>

Note: Open with the four properties that separate pretty AI pictures from real interactive graphics, then inspect real generated images and video clips to see what breaks when there is no 3D scene.

---

## The goal & four desirable properties at the frontier

We now own two powerful halves: **diffusion** (invents anything, no 3D camera or physics) and **graphics / learned scenes** (consistent 3D camera, cannot invent new worlds). Pushing forward requires four properties:

| property | what interactive 3D / video needs | what breaks without a scene |
| --- | --- | --- |
| **3D & temporal consistency** | same object across camera angles and frames | extra faces, melting facets, flickering textures |
| **physical control & relighting** | move cameras, change lights, trigger physics | baked lighting, compounding drift, forgotten objects |
| **interactive frame budgets** | `16.7 ms` (60 fps), `11.1 ms` (90 Hz VR), `<20 ms` lag | seconds per frame, quadratic attention blowup |
| **engine usability** | clean triangle meshes, UVs, PBR maps, provenance | raw point clouds/splats, unknown origin |

Note: Keep this four-row table in view all evening: every method we examine trades off these exact four axes.

---

## Example 1: read a generated gallery like a renderer

<div style="display:flex; gap:10px; justify-content:center; align-items:flex-start;">
<div style="flex:1 1 0; min-width:0;"><img src="../../media/generative/gallery-1.jpg" class="media-shot" style="max-height:175px;" alt="generated solarpunk city street"><small class="credit">solarpunk city (CC0)</small></div>
<div style="flex:1 1 0; min-width:0;"><img src="../../media/generative/gallery-2.jpg" class="media-shot" style="max-height:175px;" alt="generated cyberpunk tower in rain"><small class="credit">cyberpunk tower (CC0)</small></div>
<div style="flex:1 1 0; min-width:0;"><img src="../../media/generative/gallery-3.jpg" class="media-shot" style="max-height:175px;" alt="generated mountain shrine painting"><small class="credit">shrine landscape (PD)</small></div>
</div>

| renderer check | what a pipeline guarantees | what a generator approximates |
| --- | --- | --- |
| **shadows & reflections** | all follow one light & reflection law | shadows can point different ways |
| **perspective & instancing** | exact vanishing points; identical windows | drifts at edges; similar, not identical |
| **counts & text** | exact geometry and glyph curves | approximate fingers and signs |

Note: Turn the gallery into an active inspection exercise: the model learned lighting and atmosphere remarkably well from photos, yet has zero scene enforcing geometric consistency.

---

## Example 2: ten seconds of generated video (no scene, no physics)

<video src="../../media/ai/gemini-wind.mp4" poster="../../media/ai/gemini-wind-poster.jpg" controls muted loop playsinline data-autoplay style="max-height: 290px; border-radius: 8px;"></video>
<small class="credit">AI-generated by Marcel Gavriliu with Google Gemini, 2026 · prompt: "a woman with long hair blowing in the wind"</small>

- `240 frames` at 24 fps, `1280 × 720`, multiple cuts: hair and cloth motion learned from footage instead of simulated strand by strand
- **watch across the cuts**: does the coat, scarf, and face stay the exact same person? Can you orbit the camera 30° left?

Note: Play twice: once for the impressive visual quality, once with a graphics engineer's eye asking what persists across cuts and what cannot be controlled.

---

## Example 3: restyling and editing that clip exposes the missing mesh

<div style="display:flex; flex-wrap:wrap; gap:4px 12px; justify-content:center;">
<video src="../../media/ai/gemini-wind-cgi.mp4" poster="../../media/ai/gemini-wind-cgi-poster.jpg" controls muted loop playsinline style="width: 45%; border-radius: 8px;"></video>
<video src="../../media/ai/gemini-wind-blonde.mp4" poster="../../media/ai/gemini-wind-blonde-poster.jpg" controls muted loop playsinline style="width: 45%; border-radius: 8px;"></video>
<small class="credit" style="flex-basis:100%; text-align:center; margin-top:0;">left: "as a CGI sketch... not fully polished" · right: "make her blonde with bright purple lips and steely eyes" (Google Gemini, 2026)</small>
</div>

- **left (CGI sketch)**: looks like a flat-shaded mesh from L11, yet **no mesh exists**: pause two frames and watch cheek facets morph and change topology across cuts!
- **right (prompt edit)**: keeps shots and timing, changes hair/lips/eyes, yet must **re-invent** purple lips consistently in every cut (an engine edits one material parameter!)

Note: Photorealism hides small inconsistencies behind texture and motion blur; asking for a faceted CGI look exposes immediately that there is no persistent 3D mesh underneath.

---

### 2. Generative 3D: prompt or photo to 3D asset

<small>(~20 min)</small>

Note: First frontier problem: what function or pipeline maps a prompt or single photograph to a usable 3D asset?

---

## Reality check: what a game engine needs from an asset

A generated NeRF or splat cloud is **not** yet a usable engine asset. A real engine expects:

- a **triangle mesh** with clean **UV texture coordinates** (the rasterizer's native primitive, L11)
- **PBR material maps**: separate **albedo, normal, roughness, metallic** so the asset can be lit and relit (L12)
- **levels of detail (LODs)**: simplified meshes for distant copies (L11 edge collapse)
- a pivot, real-world scale, and a collision hull
- **division of labor**: the generative model supplies **shape & look**; classical pipeline tools (marching cubes, UV unwrapping, simplification, baking) make it **engine-ready**!

Note: Every production generative-3D pipeline ends in classical CSS 551 mesh and material stages.

---

## Prompt or photo to 3D: three routes

| route | what runs | time per asset | the weak point |
| --- | --- | --- | --- |
| **1. Optimize per asset** | frozen 2D diffusion critic judges renders of a NeRF/3DGS (SDS) | minutes to hours | mode averaging, saturation, extra faces |
| **2. Multi-view -> reconstruct** | generate several camera-conditioned views jointly; fit NeRF or 3DGS | seconds + fit | views that disagree -> blur & floaters |
| **3. One-pass reconstructor** | network trained on ~1M 3D objects maps images straight to splats | **~5 seconds** | needs massive 3D training datasets |

- all three share L19's **differentiable 3D renderer**; they differ in **where 3D knowledge lives** and **when you pay the compute**

Note: Walk the three routes in order next, noting how each directly resolves the previous route's bottleneck.

---

## Route 1: a 2D image model as critic (DreamFusion)

**DreamFusion** (Poole et al. 2022) builds a 3D NeRF from text with **zero 3D training data**: render from a random camera, noise the render, ask a frozen 2D diffusion model to denoise it, and nudge the NeRF toward that guess (~15,000 steps, **1.5 h** on 4 TPUs).

<img src="../../lectures/L18-diffusion-2/figures/sds-toy.svg" class="media-shot" style="max-height: 130px;" alt="score distillation pulling 12 spiral starts to one clump off the data vs DDIM landing them on the spiral">

- **failure 1 (averaging)**: pulls all 12 spiral starts to one clump off the data -> smooth, plasticky 3D shapes
- **failure 2 (saturation)**: forces extreme guidance (`w = 100`) to stay recognizable -> oversaturated colors
- **failure 3 (Janus extra faces)**: each view is judged alone, so every side of a head grows a front face!

Note: Directly recalls L18's score-distillation toy and explains why early text-to-3D assets looked smooth, neon, and multi-faced.

---

## Route 1 successors: attacking each failure mode

| paper | what it changed | failure attacked |
| --- | --- | --- |
| **DreamFusion** (Poole et al. 2022) | frozen 64×64 Imagen, `w = 100`, view-dependent prompts ("front / side / back") | first text-to-3D via SDS |
| **Magic3D** (Lin et al. 2022) | coarse NeRF first, then extract **mesh** and refine at high resolution with latent diffusion | 64×64 blurriness |
| **ProlificDreamer** (Wang et al. 2023) | **variational** score distillation: optimizes a distribution of scenes at normal guidance | averaging & saturation |
| **Zero-1-to-3** (Liu et al. 2023) | conditions a 2D image model on a **relative camera change** | view-blindness -> **bridge to Route 2!** |

- all four keep the differentiable-renderer loop, trading minutes-to-hours per asset for zero 3D-generation bias

Note: Each successor cleanly targets one of the three failure modes from the previous slide.

---

## Route 2: generate consistent views jointly (epipolar geometry)

Condition diffusion on **camera poses** (e.g. 4 `lookAt` cameras on a ring) and let all views' tokens attend **across views**:

<img src="../../lectures/L20-generative-3d-video/figures/epipolar-views.svg" class="media-shot" style="max-height: 175px;" alt="ray from camera 0 projects onto an epipolar line in camera 90">

- **consistency defined**: wherever one 3D point projects (`V, P`) in each view, those pixels must show the **same surface** (candidates along Camera 0's ray fall on Camera 90's **epipolar line**)
- **joint cross-view attention** costs **4×** the scores of 4 separate views; every extra score enforces agreement across cameras

Note: The model is never handed explicit 3D ray intersections; cross-view attention has to learn what V and P compute directly from data.

---

## Route 2 tradeoffs: single-view drift and sparse-view floaters

- **Zero-1-to-3** (Liu et al. 2023) takes **one photo + relative camera rotation** to draw a novel view (trained on synthetic 3D renders), but generating views **one by one** lets neighboring views drift apart -> why Route 2 moved to **joint** multi-view generation
- **few views ≠ 200 photographs**:
  - a real L19 capture has **100 to 300** photos; a multi-view generator outputs **4 to 12** views
  - regions seen in only one view stay unconstrained (**floaters**); tiny disagreements between generated views become **blur or ghosting** in NeRF/3DGS reconstruction!
- that gap motivates **Route 3**: train a reconstructor on a million 3D objects so it knows 3D priors up front

Note: The reconstruction averages any cross-view disagreement it cannot reconcile, motivating feed-forward 3D priors.

---

## Route 3: one-pass reconstruction (one Gaussian per pixel)

A network trained on ~1 million 3D objects maps input images straight to **one 3D Gaussian per input pixel** in a single forward pass:

- each pixel `(u, v)` fixes a **3D camera ray** (L09 unprojection); the network predicts **depth** along that ray plus scale, rotation, opacity, and color
- `4 views × 256 × 256` -> **`262,144` splats** (same size as L19's bonsai capture!), immediately rasterizable in real time!
- **learned 3D prior**: every pixel supplies **`3`** input numbers (RGB) and asks for **`14`** splat parameters; the network fills the missing 11 numbers from what it learned across a million objects
- trained **end-to-end through the differentiable splat renderer** against held-out camera views

Note: Notice how camera geometry stays exact (pixel ray) while the neural net predicts only depth and local Gaussian attributes.

---

## Route 3 in practice: LRM and LGM

| model | input -> output | headline specs (from abstracts) |
| --- | --- | --- |
| **LRM** (Large Reconstruction Model; Hong et al. 2023) | 1 image -> NeRF | 500M-parameter transformer, ~1M 3D objects, 3D model in **5 seconds** |
| **LGM** (Large Multi-View Gaussian Model; Tang et al. 2024) | 4 generated views -> 3D Gaussians | chains Route 2's multi-view diffusion directly into Route 3's fast splat predictor |

- **1,000× faster inference**: DreamFusion takes ~1.5 hours per asset; LRM takes **5 seconds**!
- **classic ML tradeoff**: pay compute **once** during massive 3D pretraining, answer instantly at test time, at the cost of needing a million-object 3D dataset

Note: Comparing Route 1 (1.5 hours, 0 3D data) vs Route 3 (5 seconds, 1M 3D objects) is one of the clearest compute-vs-data tradeoffs in modern graphics.

---

### 3. Generative video & world models: adding time without a scene

<small>(~24 min)</small>

Note: Second frontier problem: extend 2D image diffusion along a time axis for video clips and interactive frame-by-frame world models, culminating in Google Research / DeepMind's playable Gen-AI DOOM engine (GameNGen)!

---

## Video diffusion and the quadratic attention bill

A video is a **3D block of latents** (`frames × H × W × C`), denoised with the L17/L18 recipe plus **temporal attention** across frames (Ho et al. 2022).

<img src="../../media/generative/video-strip.jpg" class="media-shot" style="max-height: 95px;" alt="six frames of a generated white dragon in snow"><small class="credit">Lumi's AI Dreams · Public domain · via Wikimedia Commons</small>

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 48%; font-size:0.78em;">

<div class="thm"><span class="tag">Cost (full space-time attention)</span>

```text
   scores per layer  =  n²
```

- n: total tokens attended together across all frames

</div>

- 16 frames of 1,024 tokens -> `16² =` **256×** one image!
- 120 frames vs. 16 (`7.5×` longer) -> **`56×`** more scores!

</div><div style="flex:1 1 52%;">
<img src="../../lectures/L20-generative-3d-video/figures/attention-cost.svg" class="media-shot" style="width:100%; max-height:175px;" alt="log bar chart: 1 frame 1M scores, factorized 17M, full space-time 268M">
</div></div>

Note: Length is the expensive axis because full space-time attention grows quadratically in frames times spatial tokens!

---

## Taming the attention bill: factorizing & 3D VAEs

Two architectural tricks make multi-second video diffusion affordable:

- **factorized attention**: run spatial attention within each frame, then temporal attention at each `(x, y)` -> **16× fewer** scores (price: one layer cannot compare distant locations across frames under fast motion)
- **3D causal VAE** (**CogVideoX**, Yang et al. 2024): compress **4× in time** AND `8×8` in space
  - `160 frames` (10 s at 16 fps) become `40 latent frames` -> **`16×` fewer** attention scores!
  - **causal**: each latent depends only on current and earlier frames, so clips can be extended chunk by chunk

Note: Compressing time by 4 cuts quadratic attention scores by 16 immediately, just like 8x8 spatial compression unlocked image latent diffusion in L18.

---

## Image-to-video, flicker, and render-then-restyle

- **image-to-video**: encode a hero render and lock it as frame 1 (or concatenate onto every frame) to animate a fixed layout
- **flicker (measured by warp error)**: independent per-frame noises shimmer on hair, foliage, and fine text; follow pixels along motion vectors and measure frame-to-frame difference
- **consistency by construction (render, then restyle)**:
  - export exact **depth, normals, edges, and motion vectors** from your engine (`240 frames` in seconds!)
  - let diffusion paint appearance conditioned on those buffers -> **geometry, camera, and timing stay 100 % consistent**!

Note: Render-then-restyle is the most practical production hybrid for VFX and animation studios today.

---

## World models: a frame loop with NO scene state

What if a diffusion model replaces the **entire game engine**? A **world model** predicts the next frame directly from the last few frames and controller input:

```js
let frames = [first];                                  // the only "state" (no 3D scene!)
while (true) {
  const action = readController();                     // player input (L03)
  const ctx    = frames.slice(-64);                    // rolling frame history = entire "memory"
  const next   = sample(model, ctx, action, steps);    // conditional diffusion step
  frames.push(next); display(next);
}
```

<img src="../../lectures/L20-generative-3d-video/figures/drift.svg" class="media-shot" style="max-height: 125px;" alt="thrown ball height over 60 frames: exact renderer arc vs predictor with 1 percent velocity bias drifting 7x too high">

- **compounding drift**: a **1 %** velocity bias grows to **7×** height error by frame 60, and objects leaving the history window are **forgotten**!

Note: Contrast directly with CSS 551's classical engine loop (read input -> update explicit physics state -> render). Without explicit state, errors compound and object permanence breaks.

---

## Case study: DeepMind / Google's Gen-AI DOOM (GameNGen)

<div style="display:flex; gap:18px; align-items:center;"><div style="flex:0 0 56%; font-size:0.78em;">

**GameNGen** (Valevski, Leviathan, Arar & Fruchter; Google Research & Google DeepMind, 2024, `arXiv:2408.14837`): the first real-time neural game engine simulating **DOOM** interactively with **zero game code running at play time**!

- runs at **20 fps** on a single TPU using modified **Stable Diffusion v1.4** in just **4 DDIM steps** per frame (`50 ms` budget)
- next-frame **PSNR = 29.4 dB** (lossy JPEG quality); human raters barely beat chance telling short clips from real DOOM
- **watch live gameplay**: <a href="https://www.youtube.com/watch?v=O3616ZFGpqw" target="_blank">GameNGen DOOM demo (YouTube)</a> · <a href="https://gamengen.github.io" target="_blank">gamengen.github.io</a>

</div><div style="flex:1 1 44%; text-align:center;">
<a href="https://www.youtube.com/watch?v=O3616ZFGpqw" target="_blank" title="Watch GameNGen DOOM demo on YouTube"><img src="../../media/history/game-doom.png" class="media-shot" style="width:100%; max-height:245px;" alt="Screenshot of classic 1993 DOOM corridor and bottom HUD status bar"></a>
<small class="credit">Doom (1993), id Software · fair use for teaching (click image to watch GameNGen demo)</small>
</div></div>

Note: Highlight how stunning this milestone is: a diffusion U-Net is literally hallucinating corridors, enemies, weapon recoil, health, and ammo numbers at 20 frames per second in direct response to keyboard input, with no BSP tree, no raycaster, and no C code running!

---

## Inside GameNGen: two-phase training (900M frames)

1. **Phase 1 (RL agent data)**: a PPO reinforcement-learning agent plays real DOOM, recording **~900 million** `(frame, key-press)` pairs (no manual gameplay capture needed)
2. **Phase 2 (action-conditioned Stable Diffusion v1.4)**:
   - drop the text encoder completely
   - feed the **last 64 frames (~3.2 s)** + **64 learned action embeddings** into the U-Net (trained on 128 TPU v5e chips)
   - sample the next frame's latent in **4 DDIM steps** (`50 ms` per frame -> **20 fps**!)
- **honest limit**: memory fades past ~3.2 s (rooms can change if you turn away), and all rules, maps, and art came from the real DOOM engine

Note: Notice how clean the two-phase pipeline is: an RL agent solves data collection at scale, and an ordinary Stable Diffusion v1.4 backbone becomes an interactive game renderer once conditioned on past frames and actions.

---

## GameNGen's two CSS 551 fixes: drift and the HUD

- **Fix 1 (fighting drift via noise augmentation)**:
  - trained on clean histories, rollout errors collapse gameplay within seconds
  - corrupting context latents with random Gaussian noise (and passing the noise level) teaches the U-Net to **repair its own errors** -> **multi-minute** play!
- **Fix 2 (fixing DOOM's HUD via VAE decoder fine-tuning)**:
  - L18's **8×8 latent block** artifact garbled DOOM's crisp ammo and health digits
  - fine-tuning **only the VAE decoder** with MSE restored sharp UI text without retraining the U-Net!
- **watch, then play**: <a href="https://www.youtube.com/watch?v=O3616ZFGpqw" target="_blank">GameNGen DOOM on YouTube</a> -> next slide: our own WebGL2 **GameNGen-Pong**!

Note: Look how cleanly GameNGen connects L17 (DDIM), L18 (SD v1.4 + 8x8 VAE HUD artifact), and L20 (drift + noise augmentation)!

---

## Try it live: GameNGen-Pong (WebGL2 GLSL shaders)

<iframe src="../pong/index.html?embed=1" style="width: 100%; height: 485px; border: 1px solid #283449; border-radius: 10px; background: #0d121a;" title="GameNGen-Pong WebGL2 Diffusion World Model"></iframe>

<small>Zero game variables: a 159.6K-weight CoordConv U-Net (312 KB fp16) running 4 DDIM steps in WebGL2 shaders · <a href="../pong/index.html" target="_blank">open standalone</a></small>

Note: Live interactive world-model prototype built with the exact GameNGen recipe! Click into the panel or use W/S / Up/Down to play the right paddle (or leave Auto-Play ON). First let it rally cleanly with Noise-Aug ON, then flip to Noise-Aug OFF mid-rally so students watch autoregressive drift melt the ball and court in real time, then flip back to Noise-Aug ON! Also try the DDIM steps slider (1 vs 4) and Inject Context Noise slider to test self-healing.

---

## Beyond recorded games: DeepMind's Genie (unlabeled actions)

GameNGen needed recorded controller logs from real DOOM. **Genie** (Bruce et al., Google DeepMind 2024, `arXiv:2402.15391`) removes even the action labels:

- an **11-billion-parameter** foundation world model trained purely on **unlabeled** internet platformer videos
- a **latent action model** looks at consecutive frame pairs `(frame_t, frame_t+1)` and discovers a small discrete vocabulary of invisible "actions" (left, right, jump) explaining the motion
- at play time, prompt it with a **text, sketch, or photograph**, and steer frame by frame using those learned latent actions!

Note: Genie and its successors (Genie 2 / 3) generalize world models from memorizing one specific game (GameNGen) to synthesizing interactive playable environments from any starting image.

---

<!-- .slide: class="demo-full" -->

## Four steps, live (why GameNGen's 4-step budget works)

<div class="cockpit" data-demo="diffusion-2d" data-controls="steps,stochastic"><pre class="viz-fallback">  exact denoiser on the 2D spiral sampled from pure noise with DDIM
  set steps = 4 (GameNGen's budget): particles stop between arms (mean dist 0.098 vs 0.009 at 50 steps)
  from pure noise 4 steps fail; GameNGen works because 64 context frames + action pin down almost the entire next frame</pre></div>

Note: Drag steps down to 4: from pure static, 4 DDIM steps stop far off the spiral (0.098 vs 0.009). GameNGen hits 20 fps with 4 steps because its 64 previous frames and controller action already constrain almost every pixel of the next frame!

---

### 4. Networks *inside* the renderer: real-time, relighting, and VR

<small>(~22 min)</small>

Note: Now flip the direction completely: instead of replacing the engine with a generative network, put small fast networks INSIDE our authored frame loop where exact depth, normals, and motion vectors already exist.

---

## Neural accelerators inside the frame loop

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 56%; font-size:0.78em;">

Modern GPUs wire small networks directly into the engine's exact G-buffers (**depth, normals, motion vectors**):

- **temporal upscaling (DLSS / FSR / XeSS)**: shade only **1/4** of pixels (`960×540` for `1080p`); a network reconstructs full resolution from history
- **path-tracing denoising**: Monte Carlo noise falls only as `1/√N` (4× less noise costs **16×** samples); a learned denoiser cleans **1 to 4 spp** in real time
- scene, camera, and lights remain **authored and exact**!

</div><div style="flex:1 1 44%; text-align:center;">
<img src="../../media/history/game-cyberpunk-rt.jpg" class="media-shot" style="width:100%; max-height:230px;" alt="Cyberpunk 2077 real-time path tracing rendered with neural denoising and upscaling">
<small class="credit">Cyberpunk 2077 RT Overdrive · CD Projekt / NVIDIA · fair use for teaching</small>
</div></div>

Note: Every shipping real-time path-traced game relies on this exact trio: low-spp path tracing + neural denoiser + temporal upscaler reading exact engine buffers.

---

## Frame generation and disocclusion

Between real rendered frames A and B, **frame generation** places each pixel halfway along its **motion vector** (with upscaling, only **1 in 8** displayed pixels is shaded):

<img src="../../lectures/L20-generative-3d-video/figures/disocclusion.svg" class="media-shot" style="max-height: 205px;" alt="moving foreground object creating a 4-pixel uncovered strip visible only in frame B and covered strip only in A">

- engine **depth** identifies which strip was uncovered (only in B) vs. covered (only in A); a small network fills what neither frame saw
- **latency caveat**: frame generation makes motion look smoother, but does **not** reduce input latency (still waits for frame B!)

Note: Without exact depth and motion vectors from the engine, edges around moving foreground objects shimmer badly.

---

## Jitter and temporal accumulation (how history stays sharp)

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 54%; font-size:0.78em;">

Shift projection `P` by a sub-pixel **Halton sequence** offset each frame (**supersampling spread over time**), undo the shift with motion vectors, and blend:

<div class="def"><span class="tag">Update rule (temporal accumulation)</span>

```text
   history  ←  (1 − α) · history  +  α · current
```

- history: motion-warped running average; current: new frame; α (alpha): new-frame weight

</div>

- at `α = 0.1`, noise matches a **19-frame** average at 1 sample/frame!
- **tradeoff**: wrong history on uncovered/fast pixels leaves **ghosts**; rejecting history resets noise

</div><div style="flex:1 1 46%;">
<img src="../../lectures/L20-generative-3d-video/figures/halton-jitter.svg" class="media-shot" style="width:100%; max-height:230px;" alt="magnified pixel showing Halton base 2 and 3 sub-pixel positions evenly filling the pixel across frames 1 to 8">
<small>Halton sub-pixel jitter across 8 frames</small>
</div></div>

Note: Connects L10 stratified sampling directly to temporal antialiasing (TAA), DLSS, and real-time path-tracing denoisers.

---

## Neural radiance caching: a network as a data structure

**Neural radiance caching** (Müller et al. 2021, `arXiv:2106.12372`): a tiny MLP **trained online while the game is running** predicts indirect light arriving at any 3D point, so path tracing stops after 1 to 2 bounces and queries the cache for the rest!

```text
   cache overhead (1920 × 1080):     ~2.6 ms per frame
   60 fps frame budget:              16.7 ms          (cache costs ~16 % of the frame!)
```

- **zero pretraining**: adapts live as doors open, characters move, and lamps switch on by self-training on the renderer's own short paths
- the clearest example of a neural network acting as a **learned acceleration structure** inside a physically based renderer, never replacing it!

Note: Connects L13 path tracing and L19 neural fields into a real-time lighting cache.

---

## Relighting: the open inverse problem

<div class="def"><span class="tag">Definition (Lambert shading)</span>

```text
   brightness  =  albedo · cos θ
```

- albedo: surface reflectance fraction; θ (theta): angle between light and surface normal

</div>

A floor (`albedo = 0.8`) under a 45° light photographs as **`0.566`**. Move the light overhead: a mesh recomputes **`0.800`**; a splat stays stuck at **`0.566`**! Worse, one pixel has many factorizations:

```text
   albedo 0.800 × shading 0.707  =  0.566     (true light at 45°)
   albedo 0.566 × shading 1.000  =  0.566     (darker floor, overhead light)
   albedo 0.707 × shading 0.800  =  0.566
```

- **fixes**: capture under **known lights** (**photometric stereo** / film **light stages**), or use a **learned prior** to split radiance into PBR `(albedo, normal, roughness, metallic)` per splat!

Note: Cleanly ties L12 PBR illumination back to L19 learned scenes and explains why relightable capture is an active research frontier.

---

## VR: two eyes, 90 Hz, and motion-to-photon lag

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 60%; font-size:0.78em;">

Where every reuse trick becomes **mandatory**: a Meta Quest 3 drives `2064 × 2208` **per eye** at **90 Hz** (**6.6×** the pixels/sec of 1080p60) inside an **`11.1 ms`** budget (`8.3 ms` at 120 Hz), yet only ~**20 px/deg** (vs. 60 px/deg human acuity -> shimmer hurts!).

<div class="def"><span class="tag">Definition (motion-to-photon lag)</span>

```text
   lag  =  head speed  ×  latency
```

- latency must stay **< 20 ms**: at `200°/s` turn, `20 ms` = **`4°` = 80 px** of drag (nausea!)

</div>

</div><div style="flex:1 1 40%; text-align:center;">
<img src="../../media/overview/vr-headset.jpg" class="media-shot" style="width:100%; max-height:220px;" alt="Person wearing a VR headset">
<small class="credit">MIKI Yoshihito · CC BY 2.0 · via Wikimedia Commons</small>
</div></div>

Note: Dropping a frame on a monitor is a hitch; dropping a frame in a headset causes physical discomfort.

---

## VR solutions: reprojection and foveated rendering

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 54%; font-size:0.78em;">

- **reprojection**: right before scan-out, re-read the head pose and **warp** the finished frame by the latest **rotation**
  - pure camera rotation needs **no depth** (every pixel shifts identically; `<1 ms`!)
  - also covers missed frames by synthesizing every other frame via motion vectors (moving objects can wobble slightly)
- **foveated rendering**: render the `20°` gaze center at full rate (4 % area) and `96 %` periphery at quarter rate -> **`28 %`** of full shading cost!

</div><div style="flex:1 1 46%;">
<img src="../../lectures/L20-generative-3d-video/figures/foveation.svg" class="media-shot" style="width:100%; max-height:225px;" alt="100 degree field of view with 20 degree full-rate center and quarter-rate periphery totaling 28 percent shading">
</div></div>

Note: Foveated rendering is mipmapping applied to the human retina: never shade detail the peripheral eye cannot resolve.

---

### 5. Stepping back: scale, provenance, and the merged field

<small>(~12 min)</small>

Note: Zoom out to the ecosystem: how big are the datasets and compute, how do we verify media origin, and how does every frontier area map straight back to CSS 551?

---

## The data and the compute

The exact same diffusion recipe scales across **seven orders of magnitude**:

- **course digit network**: `60,000` digits · **15 minutes** on 1 CPU
- **Stable Diffusion v1**: **LAION-5B** (`5.85 billion` web image-text pairs; `2.32 billion` in English; Schuhmann et al. 2022) · `32 × 8` A100 GPUs · **150,000 GPU-hours**
- **GameNGen (DOOM)**: **~900 million** RL-generated frames · `128` TPU v5e chips

- what separates our laptop demo from a frontier product is **data and compute**, not a secret mathematical trick
- web-scraped training sets leave **licensing, consent, and memorization** actively litigated, open questions

Note: Ground the scale in verified published figures and state the unresolved legal and ethical questions plainly.

---

## Provenance: marking what was made

Two complementary mechanisms try to track whether an image or video was generated:

- **C2PA Content Credentials** (Coalition for Content Provenance and Authenticity; Adobe, Arm, BBC, Intel, Microsoft, Truepic): attaches **tamper-evident metadata** recording origin and edit history (breaks if platforms strip metadata)
- **invisible watermarks (SynthID, Google DeepMind 2023)**: embeds a statistical pattern directly inside the pixels so a detector survives resizing, cropping, or compression (probabilistic confidence, can be attacked)
- **honest limit**: neither proves an unmarked image is real!

Note: Metadata is cryptographic but fragile; pixel watermarks are resilient but probabilistic.

---

## The merged field, mapped back to CSS 551

| frontier area | what it does | CSS 551 pipeline it stands on |
| --- | --- | --- |
| **generated 3D assets** | prompt/photo -> shape & look, then authored on | meshes, UVs, PBR materials, LODs (L11, L12) |
| **learned rendering** | upscaling, frame gen, denoising, radiance cache | jitter, motion vectors, accumulation, path tracing (L10, L13) |
| **captured scenes** | NeRF & 3DGS from photos -> editable/relightable | poses, rays, compositing, splat projection (L09, L19) |
| **world models** | next frame from history + controller (GameNGen, Genie) | the frame loop, input, latency (L03, L17, L18) |
| **VR headsets** | 2 eyes at 90 Hz under 20 ms lag | stereo `V` matrices, reprojection, foveation (L09, L10) |

- **every row stands on the pipeline you built this quarter**: what changes is *who authors the representation* and *what it is made of*!

Note: Doubles as a high-level review map for the cumulative final exam.

---

## Quick check 1: the attention bill of longer video

A video model's clip grows from 16 frames to 120 frames at the same resolution (`7.5×` more frames). What happens to the cost of **full space-time attention**?

<div class="pi-options">
<div><b>A.</b> It grows with the square of the token count: about 56 times as many scores.</div>
<div><b>B.</b> It grows 7.5 times, in direct proportion to the number of frames.</div>
<div><b>C.</b> It stays the same, because attention only runs within each frame separately.</div>
<div><b>D.</b> It grows 7.5 times, while factorized attention grows 56 times.</div>
</div>

Note: Answer: A. Full attention scales as n²: 7.5² = 56.25× more scores, which is why video models use factorized attention and 3D causal VAEs.

---

## Quick check 2: why GameNGen noises its context frames

During training, GameNGen adds Gaussian noise to the past 64 context frames it feeds the U-Net. Why?

<div class="pi-options">
<div><b>A.</b> To compress the context frames so more of them fit in TPU memory.</div>
<div><b>B.</b> To keep the model from memorizing DOOM's graphics instead of its rules.</div>
<div><b>C.</b> So the model learns to repair imperfect past frames instead of compounding its own drift.</div>
<div><b>D.</b> To generate brand-new levels that were not in the original DOOM game.</div>
</div>

Note: Answer: C. At play time GameNGen feeds its own slightly imperfect outputs back in; training on noisy context teaches it to denoise its own drift instead of amplifying it.

---

## Course wrap

- **Generative 3D and video** are **consistency problems**: across views of one object and frames of one clip; our classical pipeline supplies consistency for free while generative models must learn or borrow it
- **World models (GameNGen, Genie)** and **networks inside the renderer** (upscaling, denoising, frame gen, radiance caching, VR reprojection/foveation) show both sides of the merge
- **Every frontier row stands on the pipeline**: cameras, projections, depth buffers, materials, and frame loops

- **Read**: <a href="../textbook/generative-3d-video.html">Generative 3D, Video &amp; Neural Rendering (Sketch v2)</a>
- **Due**: HW8, tomorrow Fri Dec 11, 11:59 PM · **Quiz 8**: tonight to Sun Dec 13 · **Final exam**: Thu Dec 17, 5:45 PM, UW2-305 (cumulative)

Note: Warm, clear close to CSS 551 Autumn 2026!
