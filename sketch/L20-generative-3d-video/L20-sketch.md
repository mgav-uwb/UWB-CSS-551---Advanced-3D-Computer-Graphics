<!--
  CSS 551 · L20 SKETCH v3 (Visual-First Overhaul):
  Generative 3D, Video, Neural Rendering & VR: featuring DeepMind / Google Research's GameNGen (playable Gen-AI DOOM)
  and our live WebGL2 GameNGen-Pong + live Inverse Rendering lab.
  Same conceptual lens as L17-L19:
    1. End goals, desirable properties, and vivid real examples (gallery + Marcel's 3 Gemini wind videos)
    2. Problem 1 (Generative 3D): engine reality check + 3-route diagram, Janus multi-face diagram, epipolar views, pixel-splats diagram
    3. Problem 2 (Video & World Models): attention bill + 3-panel spacetime cube, render-then-restyle diagram,
       world model loop & drift, GameNGen DOOM + architecture loop, live WebGL2 GameNGen-Pong, Genie latent actions diagram
    4. Problem 3 (Networks INSIDE the renderer): upscaling/denoising, disocclusion, Halton jitter,
       Neural Radiance Caching diagram, Relighting ambiguity illusion + live Inverse Rendering lab, VR budgets & foveation
    5. Stepping back: log-scale data/compute chart, provenance (C2PA, SynthID), merged field mapped to CSS 551, Quick Checks, Wrap

  reveal.js: FLAT deck ("---" only); Note: speaker notes; plain unicode math;
  zero em-dashes or en-dashes; never two "_" on one line outside code/backticks.
-->

<span class="sketch-pill">Draft Sketch v3 · Visual-First</span>

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 20: Generative 3D, Video, Neural Rendering, and VR**

> Every frontier problem tonight is a consistency problem: a pipeline gives 3D geometry, cameras, and physics for free; a generative model has to learn them from scratch.

<small>Autumn 2026 · Thu 5:45 to 7:45 PM (in person) · Dr. Marcel Gavriliu · <a href="../index.html">Sketch Studio</a> · <a href="../textbook/generative-3d-video.html">Chapter Sketch</a></small>

Note: Final lecture of the quarter, framed with the same lens as L17 through L19: start from the goals, desirable properties, and real generated images and videos so students see consistency break before we diagnose how Generative 3D, Video and World Models (including DeepMind/Google's GameNGen DOOM and our live WebGL2 GameNGen-Pong), Neural Rendering, Relighting, and VR solve or avoid it.

---

## Tonight's arc: merging graphics and generative AI

1. **Goals, properties & real examples**: gallery and generated video read with a renderer's eye
2. **Generative 3D**: engine needs and three routes from a prompt or photo to a 3D asset
3. **Generative video & world models**: the `n²` attention bill, render-then-restyle, drift, **GameNGen DOOM**, live **GameNGen-Pong**, and **Genie**
4. **Networks *inside* the renderer**: upscaling, frame gen, Halton jitter, radiance caching, relighting + **live Inverse Rendering lab**, and VR budgets
5. **Stepping back**: data and compute scale, provenance (C2PA, SynthID), and the merged field mapped to CSS 551

<small>Reading: <a href="../textbook/generative-3d-video.html">Generative 3D, Video &amp; Neural Rendering (Sketch v2)</a> · Live comparison: <a href="../../lectures/L20-generative-3d-video/index.html">current L20</a></small>

Note: Emphasize the unifying frame: the first half pushes 3D and time into generative models; the second half embeds fast neural networks inside our real-time rendering pipeline.

---

### 1. Goals, desirable properties, and real examples

<small>(~12 min)</small>

Note: Open with the four properties that separate pretty AI pictures from real interactive graphics, then inspect real generated images and video clips to see what breaks when there is no 3D scene.

---

## The goal & four desirable properties at the frontier

We now own two halves: **diffusion** (invents anything, no 3D camera or physics) and **graphics / learned scenes** (consistent 3D camera, cannot invent new worlds). Pushing forward requires four properties:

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

Note: Play twice: once for visual quality, once with a graphics engineer's eye asking what persists across cuts and what cannot be controlled.

---

## Example 3: restyling and editing that clip exposes the missing mesh

<div style="display:flex; flex-wrap:wrap; gap:4px 12px; justify-content:center;">
<video src="../../media/ai/gemini-wind-cgi.mp4" poster="../../media/ai/gemini-wind-cgi-poster.jpg" controls muted loop playsinline style="width: 45%; border-radius: 8px;"></video>
<video src="../../media/ai/gemini-wind-blonde.mp4" poster="../../media/ai/gemini-wind-blonde-poster.jpg" controls muted loop playsinline style="width: 45%; border-radius: 8px;"></video>
<small class="credit" style="flex-basis:100%; text-align:center; margin-top:0;">left: "as a CGI sketch... not fully polished" · right: "make her blonde with bright purple lips and steely eyes" (Google Gemini, 2026)</small>
</div>

- **left (CGI sketch)**: looks like a flat-shaded mesh from L11, yet **no mesh exists**: pause two frames and watch cheek facets morph and change topology across cuts
- **right (prompt edit)**: keeps shots and timing, changes hair/lips/eyes, yet must **re-invent** purple lips consistently in every cut (an engine edits one material parameter)

Note: Photorealism hides small inconsistencies behind texture and motion blur; asking for a faceted CGI look exposes immediately that there is no persistent 3D mesh underneath.

---

### 2. Generative 3D: prompt or photo to 3D asset

<small>(~18 min)</small>

Note: First frontier problem: what pipeline maps a prompt or single photograph to a usable 3D asset?

---

## Reality check: what a game engine needs from an asset

A generated NeRF or splat cloud is **not** yet a usable engine asset. A real engine expects:

- a **triangle mesh** with clean **UV texture coordinates** (the rasterizer's native primitive, L11)
- **PBR material maps**: separate **albedo, normal, roughness, metallic** so the asset can be lit and relit (L12)
- **levels of detail (LODs)**: simplified meshes for distant copies (L11 edge collapse)
- a pivot, real-world scale, and a collision hull
- **division of labor**: the generative model supplies **shape and look**; classical pipeline tools (marching cubes, UV unwrapping, simplification, baking) make it **engine-ready**

Note: Every production generative-3D pipeline ends in classical CSS 551 mesh and material stages.

---

## Prompt or photo to 3D: three routes

<img src="../../lectures/L20-generative-3d-video/figures/gen3d-three-routes.svg" class="media-shot" style="max-height: 270px;" alt="three generative 3D pipelines: Route 1 iterative 2D critic loop taking 1.5 hours, Route 2 joint multi-view diffusion plus 3DGS fit taking minutes, Route 3 single forward pass LRM/LGM taking 5 seconds">

- all three share L19's **differentiable 3D renderer**; they differ in **where 3D knowledge lives** and **when you pay the compute**

Note: Walk top to bottom: Route 1 pays 1.5 hours per asset with zero 3D training data; Route 2 generates 4 to 12 camera-conditioned views jointly; Route 3 pays compute once on 1M 3D objects to answer in 5 seconds.

---

## Route 1: a 2D critic alone (DreamFusion & the Janus failure)

**DreamFusion** (Poole et al. 2022) optimizes a 3D NeRF from text with **zero 3D training data** (~15,000 steps, **1.5 h** on 4 TPUs) via L18's score distillation (SDS):

<img src="../../lectures/L20-generative-3d-video/figures/janus-problem.svg" class="media-shot" style="max-height: 165px;" alt="three cameras around a 3D NeRF bust each asking a 2D critic for a front view, causing faces to grow on every side alongside mode averaging and oversaturation">

<img src="../../media/papers/paper-dreamfusion-teaser.jpg" class="media-shot" style="max-height: 95px; border-radius: 6px;" alt="Six DreamFusion text-to-3D NeRF assets generated purely from a 2D diffusion critic">
<small class="credit">DreamFusion (Poole et al., ICLR 2023) · text-to-3D outputs from a 2D critic alone · fair use for teaching</small>

- **successors**: **Magic3D** refines an extracted mesh; **ProlificDreamer** (VSD) fixes mode averaging & saturation; **Zero-1-to-3** adds camera pose -> **Route 2**

Note: In L18 we saw SDS mode-averaging on the 2D spiral; in 3D the view-blindness of a 2D critic produces the famous multi-faced Janus bust. Below the diagram are actual DreamFusion text-to-3D renders.

---

## Route 2: generate consistent views jointly (epipolar geometry)

Condition diffusion on **camera poses** (e.g. 4 `lookAt` cameras on a ring) and let all views' tokens attend **across views**:

<img src="../../lectures/L20-generative-3d-video/figures/epipolar-views.svg" class="media-shot" style="max-height: 185px;" alt="ray from camera 0 projects onto an epipolar line in camera 90">

- **consistency defined**: wherever one 3D point projects (`V, P`) in each view, those pixels must show the **same surface** (candidates along Camera 0's ray fall on Camera 90's **epipolar line**)
- **limit**: 4 to 12 generated views are far sparser than L19's 200 photos; cross-view disagreements average into blur and floaters -> motivates **Route 3**

Note: Generating views one by one (Zero-1-to-3) lets neighboring views drift apart; joint cross-view attention enforces agreement across cameras, at 4x the attention cost.

---

## Route 3: one-pass reconstruction (LRM & LGM)

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 53%; text-align:center;"><img src="../../lectures/L20-generative-3d-video/figures/pixel-splats.svg" class="media-shot" style="max-width:100%; width:auto; max-height:215px;" alt="four posed views pass through a feed-forward network predicting one 3D Gaussian along each pixel's exact camera ray to produce 262,144 rasterizable splats"></div>
<div style="flex:1 1 47%; text-align:center;"><img src="../../media/papers/paper-lgm-teaser.jpg" class="media-shot" style="max-width:100%; width:auto; max-height:225px; border-radius:6px;" alt="LGM paper results: single image or text prompt on left, multiview generated 3D Gaussians in middle, Gaussian centers on right"><small class="credit">LGM (Tang et al., ECCV 2024) · input -> 3D Gaussians · fair use</small></div>
</div>

- **LRM** (Hong et al. 2023): 500M-parameter transformer trained on ~1M 3D objects -> 1 image to NeRF in **5 seconds** (**1,000×** faster than DreamFusion)
- **LGM** (Tang et al. 2024): chains Route 2's 4 generated views directly into Route 3's fast pixel-splat predictor
- **classic ML tradeoff**: pay compute **once** during massive 3D pretraining, answer in seconds at test time

Note: Notice how camera geometry stays exact (pixel ray) while the neural net predicts only depth and local Gaussian attributes from its million-object prior. Right: actual LGM paper teaser turning a single image or text prompt into 360-degree 3D Gaussians.

---

### 3. Generative video & world models: adding time without a scene

<small>(~24 min)</small>

Note: Second frontier problem: extend 2D image diffusion along a time axis for video clips and interactive frame-by-frame world models, culminating in Google Research / DeepMind's playable Gen-AI DOOM (GameNGen) and our live WebGL2 GameNGen-Pong.

---

## Video diffusion and the quadratic attention bill

A video is a **3D block of latents** (`frames × H × W × C`), denoised with the L17/L18 recipe plus **temporal attention** across frames (Ho et al. 2022).

<img src="../../media/generative/video-strip.jpg" class="media-shot" style="max-height: 95px;" alt="six frames of a generated white dragon in snow"><small class="credit">Lumi's AI Dreams · Public domain · via Wikimedia Commons</small>

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 46%; font-size:0.78em;">

<div class="thm"><span class="tag">Cost (full space-time attention)</span>

```text
   scores per layer  =  n²
```

- `n`: total tokens attended across all frames

</div>

- 16 frames of 1,024 tokens -> `16² =` **256×** one image
- 120 frames vs. 16 (`7.5×` longer) -> **`56×`** more scores

</div><div style="flex:1 1 54%;">
<img src="../../lectures/L20-generative-3d-video/figures/attention-cost.svg" class="media-shot" style="width:100%; max-height:175px;" alt="log bar chart: 1 frame 1M scores, factorized 17M, full space-time 268M">
</div></div>

Note: Length is the expensive axis because full space-time attention grows quadratically in frames times spatial tokens.

---

## Taming the attention bill: factorizing & 3D causal VAEs

<img src="../../lectures/L20-generative-3d-video/figures/video-attention-cube.svg" class="media-shot" style="max-height: 220px;" alt="three-panel comparison: dense full 3D attention cube, factorized 2D space plus 1D time pillar, and 3D causal VAE shrinking 160 frames by 4x in time and 8x8 in space">

- **factorized attention**: attend within each frame, then along each `(x, y)` column -> **16× fewer** scores (price: harder to track fast motion across distant pixels in one layer)
- **3D causal VAE** (**CogVideoX**, Yang et al. 2024): compress **4× in time** and `8×8` in space -> `160` frames become `40` causal latent chunks (**16×** fewer scores)

Note: Compressing time by 4 cuts quadratic attention scores by 16 immediately, just like 8x8 spatial compression unlocked image latent diffusion in L18.

---

## Flicker, and consistency by construction (render, then restyle)

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 54%; text-align:center;"><img src="../../lectures/L20-generative-3d-video/figures/render-then-restyle.svg" class="media-shot" style="width:100%; max-height:195px;" alt="3D engine exports exact depth, normals, edges, and motion vectors to a diffusion restyler producing stylized video with locked geometry, camera, and timing"></div>
<div style="flex:1 1 46%; text-align:center;">
<div style="display:flex; gap:6px; align-items:center; justify-content:center;">
<img src="../../media/ai/hair-render-source.jpg" class="media-shot" style="width:46%; max-height:165px; border-radius:6px; margin:0;" alt="Simple 3D rendered dummy head with simulated hair strands">
<span style="font-size:0.8em; font-weight:700; color:#7c3aed;">→</span>
<img src="../../media/ai/hair-render-realistic.jpg" class="media-shot" style="width:46%; max-height:165px; border-radius:6px; margin:0;" alt="Photorealistic portrait restyled from the 3D hair render keeping exact pose and hair flow">
</div>
<small class="credit">3D hair sim -> photoreal restyle (Marcel Gavriliu / Google Gemini, 2026)</small>
</div>
</div>

- **image-to-video**: lock a hero render as frame 1 to animate a fixed layout; independent per-frame noises shimmer on hair and text (**warp error** measures flicker along motion vectors)
- **render, then restyle**: export exact G-buffers or proxy renders from your engine and let diffusion paint photoreal appearance -> **geometry, camera, and timing stay locked**

Note: Render-then-restyle is the most practical production hybrid for VFX and animation studios today. Point to the right pair: our simple 3D proxy head + simulated hair strands locks the exact pose, silhouette, wind direction, and color gradient while the image model supplies skin, eyes, cloth, and photorealistic hair.

---

## World models: a frame loop with no scene state

What if a diffusion model replaces the **entire game engine**? A **world model** predicts the next frame directly from rolling frame history and controller input:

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

- **compounding drift**: a **1 %** velocity bias grows to **7×** height error by frame 60, and objects leaving the history window are **forgotten**

Note: Contrast directly with CSS 551's classical engine loop (read input -> update explicit physics state -> render). Without explicit state, errors compound and object permanence breaks.

---

## Case study: DeepMind / Google's Gen-AI DOOM (GameNGen)

<a href="https://www.youtube.com/watch?v=O3616ZFGpqw" target="_blank" title="Watch GameNGen DOOM demo on YouTube"><img src="../../media/papers/paper-gamengen-teaser.jpg" class="media-shot" style="max-height: 275px; width: auto; border-radius: 6px;" alt="Eight neural-generated DOOM frames from GameNGen responding to move forward, open door, attack, turn right, and run back"></a>
<small class="credit">GameNGen (Valevski et al., Google Research &amp; DeepMind, ICLR 2025) · fair use for teaching (click to watch live demo)</small>

- simulates **DOOM** interactively at **20 fps** on 1 TPU with **zero game code running** (modified **Stable Diffusion v1.4**, **4 DDIM steps/frame**, `50 ms` budget)
- next-frame **PSNR = 29.4 dB**; human raters barely beat chance telling short clips from real DOOM · <a href="https://www.youtube.com/watch?v=O3616ZFGpqw" target="_blank">YouTube demo</a> · <a href="https://gamengen.github.io" target="_blank">gamengen.github.io</a>

Note: Highlight how remarkable this milestone is: every single frame in this teaser is hallucinated by a diffusion U-Net (corridors, doors, enemies, weapon recoil, health, and ammo numbers) at 20 fps in direct response to keyboard actions, with no BSP tree, no raycaster, and no C code running.

---

## Inside GameNGen: two phases and two CSS 551 fixes

<img src="../../lectures/L20-generative-3d-video/figures/gamengen-loop.svg" class="media-shot" style="max-height: 225px;" alt="Phase 1 RL agent records 900M frame-action pairs; Phase 2 feeds 64 noise-augmented context latents and action embeddings into SD v1.4 U-Net for 4 DDIM steps plus fine-tuned VAE decoder for sharp HUD">

- **why 4 DDIM steps work**: from pure static, 4 steps fail; here 64 context frames + action pin down almost the entire next frame
- **noise augmentation** corrupts training context so the U-Net learns to **repair its own drift**; **VAE decoder MSE fine-tuning** fixes L18's `8×8` garbled HUD digits
- **honest limit**: memory fades past ~3.2 s (rooms can change if you turn away)

Note: Look how cleanly GameNGen connects L17 (DDIM), L18 (SD v1.4 + 8x8 VAE HUD artifact), and L20 (drift + noise augmentation). Next slide: play our own WebGL2 version live!

---

## Try it live: GameNGen-Pong (WebGL2 GLSL shaders)

<iframe src="../pong/index.html?embed=1" style="width: 100%; height: 485px; border: 1px solid #283449; border-radius: 10px; background: #0d121a;" title="GameNGen-Pong WebGL2 Diffusion World Model"></iframe>

<small>Zero game variables: a 159.6K-weight CoordConv U-Net (312 KB fp16) running 4 DDIM steps in WebGL2 shaders · <a href="../pong/index.html" target="_blank">open standalone</a></small>

Note: Live interactive world-model prototype built with the exact GameNGen recipe. Click into the panel or use W/S / Up/Down to play the right paddle (or leave Auto-Play ON). First let it rally cleanly with Noise-Aug ON, then flip to Noise-Aug OFF mid-rally so students watch autoregressive drift melt the ball and court in real time, then flip back to Noise-Aug ON. Also drag DDIM steps from 4 down to 1 to show the step-budget tradeoff live.

---

## Beyond recorded games: DeepMind's Genie (unlabeled actions)

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 60%; text-align:center;"><img src="../../lectures/L20-generative-3d-video/figures/genie-latent-actions.svg" class="media-shot" style="max-width:100%; width:auto; max-height:215px;" alt="unlabeled frame pairs enter a Latent Action Model that discovers discrete actions z_t which steer a Dynamics Model to make any prompt or sketch playable"></div>
<div style="flex:1 1 40%; text-align:center;"><img src="../../media/papers/paper-genie-trajectories.png" class="media-shot" style="max-width:100%; width:auto; max-height:220px; border-radius:6px;" alt="Genie paper trajectories: same starting prompt image steered into two different playable rollouts by Player 1 and Player 2"><small class="credit">Genie (Bruce et al., DeepMind, ICML 2024) · fair use</small></div>
</div>

- **Genie** (`arXiv:2402.15391`): removes GameNGen's need for recorded controller logs via an **11B-parameter** model trained on unlabeled platformer videos
- discovers a discrete vocabulary of latent actions (`left, right, jump`) so **any prompt, sketch, or photo** becomes playable frame by frame

Note: Genie and its successors (Genie 2 / 3) generalize world models from memorizing one specific game (GameNGen) to synthesizing interactive playable environments from any starting image. Right: two different players steer the exact same starting frame onto different trajectories.

---

### 4. Networks *inside* the renderer: real-time, relighting, and VR

<small>(~22 min)</small>

Note: Now flip the direction completely: instead of replacing the engine with a generative network, put small fast networks inside our authored frame loop where exact depth, normals, and motion vectors already exist.

---

## Neural accelerators inside the frame loop

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 56%; font-size:0.78em;">

Modern GPUs wire small networks directly into the engine's exact G-buffers (**depth, normals, motion vectors**):

- **temporal upscaling (DLSS / FSR / XeSS)**: shade only **1/4** of pixels (`960×540` for `1080p`); a network reconstructs full resolution from history
- **path-tracing denoising**: Monte Carlo noise falls only as `1/√N` (4× less noise costs **16×** samples); a learned denoiser cleans **1 to 4 spp** in real time
- scene, camera, and lights remain **authored and exact**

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
- **latency caveat**: frame generation makes motion look smoother, but does **not** reduce input latency (still waits for frame B)

Note: Without exact depth and motion vectors from the engine, edges around moving foreground objects shimmer badly.

---

## Jitter and temporal accumulation (how history stays sharp)

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 54%; font-size:0.78em;">

Shift projection `P` by a sub-pixel **Halton sequence** offset each frame (**supersampling spread over time**), undo the shift with motion vectors, and blend:

<div class="def"><span class="tag">Temporal accumulation</span>

```text
   history  ←  (1 − α) · history  +  α · current
```

- `history`: motion-warped running average; `current`: new frame; `α`: new-frame weight

</div>

- at `α = 0.1`, noise matches a **19-frame** average at 1 sample/frame
- **tradeoff**: stale history on uncovered/fast pixels leaves **ghosts**; rejecting history resets noise

</div><div style="flex:1 1 46%;">
<img src="../../lectures/L20-generative-3d-video/figures/halton-jitter.svg" class="media-shot" style="width:100%; max-height:230px;" alt="magnified pixel showing Halton base 2 and 3 sub-pixel positions evenly filling the pixel across frames 1 to 8">
<small>Halton sub-pixel jitter across 8 frames</small>
</div></div>

Note: Connects L10 stratified sampling directly to temporal antialiasing (TAA), DLSS, and real-time path-tracing denoisers.

---

## Neural radiance caching: a network as a data structure

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 47%; text-align:center;"><img src="../../lectures/L20-generative-3d-video/figures/radiance-cache.svg" class="media-shot" style="max-width:100%; width:auto; max-height:210px;" alt="camera ray takes 1 to 2 exact path-traced bounces then queries an online MLP radiance cache while 3 percent training-tail rays update the cache live"></div>
<div style="flex:1 1 53%; text-align:center;"><img src="../../media/papers/paper-nrc-teaser.jpg" class="media-shot" style="max-width:100%; width:auto; max-height:215px; border-radius:6px;" alt="Neural Radiance Caching teaser comparing raw path tracing, ReSTIR, +NRC at 88 to 111 fps, and offline reference"><small class="credit">NRC (Müller et al., NVIDIA, SIGGRAPH 2021) · fair use</small></div>
</div>

- **Neural radiance caching** (`arXiv:2106.12372`): a tiny MLP **trained online while the game runs** predicts indirect bounce light (~2.6 ms out of a 16.7 ms 60 fps frame)
- **zero pretraining**: adapts live as doors open and lamps move; a neural network acting as a **learned acceleration structure** inside a physically based renderer

Note: Connects L13 path tracing and L19 neural fields into a real-time lighting cache. Look at the paper comparison on the right: raw path tracing is pitch-dark noise in indirect corners, while +NRC matches the multi-bounce reference at 88 to 111 fps.

---

## Relighting: the open inverse problem

<img src="../../lectures/L20-generative-3d-video/figures/relighting-ambiguity.svg" class="media-shot" style="max-height: 220px;" alt="Scene A bright floor 0.80 under 45 degree lamp and Scene B dark floor 0.566 under overhead lamp both yield identical 0.566 gray pixel">

- under Lambert shading (`brightness = albedo · cos θ`), one photograph has infinitely many valid `(albedo, light)` factorizations
- **fixes**: capture under **known lights** (**photometric stereo** / film **light stages**), or use a **learned prior** to split radiance into PBR `(albedo, normal, roughness, metallic)` per splat

Note: Cleanly ties L12 PBR illumination back to L19 learned scenes and explains why relightable capture is an active research frontier. Next slide: watch inverse rendering solve for albedo, light, and geometry live!

---

<!-- .slide: class="demo-full" -->

## Interactive lab: differentiable inverse rendering, live

<div class="cockpit" data-demo="inverse-render" data-controls="steps,w,lr"><pre class="viz-fallback">  Differentiable inverse rendering: Adam optimizes albedo, light direction, radius,
  and center from a wrong guess until the render matches a target "photograph".
  Toggle hard vs. soft silhouette edges to see why hard rasterization yields zero
  radius gradient under flat shading while soft edges restore dL/dr along the rim.</pre></div>

Note: Press Play to watch gradient descent recover albedo, light direction, radius, and position from a single target image in ~300 steps. Then switch to flat + hard edge + optimize radius: dL/dr stays 0 because moving the radius slightly changes no pixel center. Switch to soft edge: the rim lights up and the radius walks right to the target!

---

## VR: two eyes, 90 Hz, and motion-to-photon lag

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 60%; font-size:0.78em;">

Where every reuse trick becomes **mandatory**: a Meta Quest 3 drives `2064 × 2208` **per eye** at **90 Hz** (**6.6×** the pixels/sec of 1080p60) inside an **`11.1 ms`** budget (`8.3 ms` at 120 Hz), yet only ~**20 px/deg** (vs. 60 px/deg human acuity -> shimmer hurts).

<div class="def"><span class="tag">Motion-to-photon lag</span>

```text
   lag  =  head speed  ×  latency
```

- latency must stay **< 20 ms**: at `200°/s` turn, `20 ms` = **`4°` = 80 px** of drag (nausea)

</div>

</div><div style="flex:1 1 40%; text-align:center;">
<img src="../../media/overview/vr-headset.jpg" class="media-shot" style="width:100%; max-height:220px;" alt="Person wearing a VR headset">
<small class="credit">MIKI Yoshihito · CC BY 2.0 · via Wikimedia Commons</small>
</div></div>

Note: Dropping a frame on a monitor is a hitch; dropping a frame in a headset causes physical discomfort.

---

## VR solutions: reprojection and foveated rendering

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 54%; font-size:0.78em;">

- **reprojection**: right before scan-out, re-read head pose and **warp** the finished frame by the latest **rotation**
  - pure camera rotation needs **no depth** (every pixel shifts identically; `<1 ms`)
  - also covers missed frames by synthesizing every other frame via motion vectors (moving objects can wobble slightly)
- **foveated rendering**: render the `20°` gaze center at full rate (4 % area) and `96 %` periphery at quarter rate -> **`28 %`** of full shading cost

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

<img src="../../lectures/L20-generative-3d-video/figures/scale-compute-log.svg" class="media-shot" style="max-height: 205px;" alt="log-scale bar chart comparing course digit demo 60K digits on 1 CPU, GameNGen 900M frames on 128 TPUs, and Stable Diffusion v1 5.85B web pairs on 150K GPU-hours">

- **LAION-5B** (Schuhmann et al. 2022): `5.85 billion` web image-text pairs (`2.32 billion` English) · `32 × 8` A100 GPUs · **150,000 GPU-hours**
- web-scraped training sets leave **licensing, consent, memorization, and energy cost** as active legal and ethical questions

Note: Ground the scale in verified published figures and state the unresolved legal and ethical questions plainly.

---

## Provenance: marking what was made

Two complementary mechanisms try to track whether an image or video was generated:

- **C2PA Content Credentials** (Coalition for Content Provenance and Authenticity; Adobe, Arm, BBC, Intel, Microsoft, Truepic): attaches **tamper-evident metadata** recording origin and edit history (breaks if platforms strip metadata)
- **invisible watermarks (SynthID, Google DeepMind 2023)**: embeds a statistical pattern directly inside the pixels so a detector survives resizing, cropping, or compression (probabilistic confidence, can be attacked)
- **honest limit**: neither proves an unmarked image is real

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

- **every row stands on the pipeline you built this quarter**: what changes is *who authors the representation* and *what it is made of*

Note: Doubles as a high-level review map for the cumulative final exam and Part 2 essay.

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
- **Due**: HW8, Fri Dec 11, 11:59 PM · **Quiz 8**: Thu Dec 10 to Sun Dec 13
- **Final exam**: Thu Dec 17, 5:45 PM (Part 1: 25 MC questions on paper; Part 2: 50-min essay on Canvas; bring a charged laptop and handwritten cheat sheet)

Note: Warm, clear close to CSS 551 Autumn 2026.
