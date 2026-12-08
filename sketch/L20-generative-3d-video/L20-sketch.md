<!--
  CSS 551 · L20 SKETCH v4 (review 2026-12-07, see REVIEW.md): Generative 3D, Video, Neural Rendering, and VR.
  Lens: cover less, explain clearly; concepts as pictures, not calculations. Six computed figures from
  tools/gen-lecture-figures-l20-sketch.mjs (textbook/figures/g20-*.svg), two live labs (attention-lab cost view,
  inverse-render), the GameNGen-Pong iframe.
    1. Goals, properties, and real examples (gallery, three Gemini wind clips)
    2. Generative 3D: engine needs, three routes, Janus, multi-view agreement (g20-multiview), one-pass reconstruction
    3. Video and world models: attention growth (g20-attention-growth + attention-lab), taming it, render then restyle,
       the frame loop and drift, GameNGen and noise augmentation (g20-drift-rollout), Pong
    4. Networks inside the renderer: upscaling and denoising, frame generation (g20-framegen-timeline),
       temporal accumulation (g20-taa-accum), relighting + inverse-render lab, VR lag (g20-vr-lag), VR fixes
    5. The merged field, quick checks, wrap
    Supplement: attention formula, epipolar line, Genie, Halton pattern and the accumulation rule,
    neural radiance caching, data and compute, provenance.

  reveal.js: FLAT deck ("---" only); Note: speaker notes; plain unicode math;
  zero em-dashes or en-dashes; never two "_" on one line outside code/backticks.
-->

<span class="sketch-pill">Draft Sketch v4 · Visual-First</span>

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 20: Generative 3D, Video, Neural Rendering, and VR**

> Every generative problem tonight is a consistency problem: a pipeline gives 3D geometry, cameras, and physics for free; a generative model has to learn them from data.

<small>Autumn 2026 · Thu 5:45 to 7:45 PM (in person) · Dr. Marcel Gavriliu · <a href="../index.html">Sketch Studio</a> · <a href="../textbook/generative-3d-video.html">Chapter Sketch</a></small>

Note: Final lecture. Same lens as L17 through L19: goals and desirable properties first, then real generated images and video, so students see consistency break before we look at how generative 3D, video, world models, and networks inside the renderer handle it.

---

## Tonight's arc: merging graphics and generative AI

1. **Goals, properties, and real examples**: generated images and video read with a renderer's eye
2. **Generative 3D**: what an engine needs, and three routes from a prompt or photo to a 3D asset
3. **Generative video and world models**: the cost of attention over time, render then restyle, drift, **GameNGen** (a playable neural DOOM), live **GameNGen-Pong**
4. **Networks inside the renderer**: upscaling, frame generation, temporal accumulation, relighting (live **inverse rendering lab**), and virtual reality (VR)
5. **The merged field**, mapped back to CSS 551

<small>Reading: <a href="../textbook/generative-3d-video.html">Generative 3D, Video, and Neural Rendering (Sketch)</a> · Live comparison: <a href="../../lectures/L20-generative-3d-video/index.html">current L20</a></small>

Note: The first half pushes 3D and time into generative models; the second half puts small, fast networks inside the real-time rendering pipeline.

---

### 1. Goals, desirable properties, and real examples

<small>(~12 min)</small>

Note: Four properties separate a generated picture from interactive graphics. Then inspect real generated images and clips for what breaks when there is no 3D scene.

---

## The goal and four desirable properties

Two halves so far: **diffusion** (invents anything; no 3D camera or physics) and **learned scenes** (a consistent 3D camera; cannot invent a new world). The frontier needs four properties:

| property | what interactive 3D and video need | what breaks without a scene |
| --- | --- | --- |
| **3D and temporal consistency** | the same object across camera angles and frames | extra faces, melting facets, flickering textures |
| **control and relighting** | move cameras, change lights, run physics | baked lighting, drift, forgotten objects |
| **frame budgets** | `16.7 ms` (60 fps), `11.1 ms` (90 Hz VR), under `20 ms` lag | seconds per frame, attention cost growing with n² |
| **engine usability** | triangle meshes, UVs, PBR maps, known origin | raw point clouds or splats, unknown origin |

Note: VR is virtual reality; PBR is physically based rendering (L12); UVs are texture coordinates (L11). Every method tonight trades off these four rows.

---

## Example 1: read a generated gallery like a renderer

<div style="display:flex; gap:10px; justify-content:center; align-items:flex-start;">
<div style="flex:1 1 0; min-width:0;"><img src="../../media/generative/gallery-1.jpg" class="media-shot" style="max-height:175px;" alt="generated solarpunk city street"><small class="credit">solarpunk city (CC0)</small></div>
<div style="flex:1 1 0; min-width:0;"><img src="../../media/generative/gallery-2.jpg" class="media-shot" style="max-height:175px;" alt="generated cyberpunk tower in rain"><small class="credit">cyberpunk tower (CC0)</small></div>
<div style="flex:1 1 0; min-width:0;"><img src="../../media/generative/gallery-3.jpg" class="media-shot" style="max-height:175px;" alt="generated mountain shrine painting"><small class="credit">shrine landscape (PD)</small></div>
</div>

| renderer check | what a pipeline guarantees | what a generator approximates |
| --- | --- | --- |
| **shadows and reflections** | all follow one light and one reflection law | shadows can point different ways |
| **perspective and instancing** | exact vanishing points; identical windows | drifts at edges; similar, not identical |
| **counts and text** | exact geometry and glyph curves | approximate fingers and signs |

Note: An inspection exercise. The model learned lighting and atmosphere from photos, but no scene enforces geometric consistency.

---

## Example 2: ten seconds of generated video (no scene, no physics)

<video src="../../media/ai/gemini-wind.mp4" poster="../../media/ai/gemini-wind-poster.jpg" controls muted loop playsinline data-autoplay style="max-height: 290px; border-radius: 8px;"></video>
<small class="credit">AI-generated by Marcel Gavriliu with Google Gemini, 2026 · prompt: "a woman with long hair blowing in the wind"</small>

- `240 frames` at 24 fps, `1280 × 720`, several cuts: hair and cloth motion learned from footage, not simulated strand by strand
- **across the cuts**: is it the same coat, scarf, and face? Could you orbit the camera 30° left?

Note: Play twice: once for visual quality, once asking what persists across cuts and what cannot be controlled.

---

## Example 3: restyling the clip exposes the missing mesh

<div style="display:flex; flex-wrap:wrap; gap:4px 12px; justify-content:center;">
<video src="../../media/ai/gemini-wind-cgi.mp4" poster="../../media/ai/gemini-wind-cgi-poster.jpg" controls muted loop playsinline style="width: 45%; border-radius: 8px;"></video>
<video src="../../media/ai/gemini-wind-blonde.mp4" poster="../../media/ai/gemini-wind-blonde-poster.jpg" controls muted loop playsinline style="width: 45%; border-radius: 8px;"></video>
<small class="credit" style="flex-basis:100%; text-align:center; margin-top:0;">left: "as a CGI sketch... not fully polished" · right: "make her blonde with bright purple lips and steely eyes" (Google Gemini, 2026)</small>
</div>

- **left (CGI, computer-generated imagery, sketch)**: looks like a flat-shaded mesh from L11, but **no mesh exists**: cheek facets change shape and topology from frame to frame
- **right (prompt edit)**: same shots and timing, but the purple lips are **re-invented** in every cut (an engine edits one material parameter)

Note: Photorealism hides small inconsistencies behind texture and motion blur; a faceted CGI look shows at once that there is no persistent 3D mesh.

---

### 2. Generative 3D: prompt or photo to 3D asset

<small>(~18 min)</small>

Note: First problem: what pipeline maps a prompt or a single photograph to a usable 3D asset?

---

## What a game engine needs from an asset

A generated NeRF (neural radiance field) or 3D Gaussian splat cloud (3DGS, L19) is **not** yet an engine asset. An engine expects:

- a **triangle mesh** with **UV texture coordinates** (the rasterizer's primitive, L11)
- **PBR material maps**: separate **albedo, normal, roughness, metallic**, so the asset can be relit (L12)
- **levels of detail (LODs)**: simplified meshes for distant copies (L11 edge collapse)
- **division of labor**: the generative model supplies **shape and look**; classical tools (marching cubes, UV unwrapping, simplification, baking) make it **engine-ready**

Note: Every production generative-3D pipeline ends in the mesh and material stages of this course. A pivot, real-world scale, and a collision hull are also needed; mention them aloud.

---

## Prompt or photo to 3D: three routes

<img src="../../lectures/L20-generative-3d-video/figures/gen3d-three-routes.svg" class="media-shot" style="max-height: 270px;" alt="three generative 3D pipelines: Route 1 iterative 2D critic loop taking 1.5 hours, Route 2 joint multi-view diffusion plus 3DGS fit taking minutes, Route 3 single forward pass LRM/LGM taking 5 seconds">

- all three use L19's **differentiable 3D renderer**; they differ in **where the 3D knowledge lives** and **when the compute is paid**

Note: Top to bottom: Route 1 pays 1.5 hours per asset with no 3D training data; Route 2 generates 4 to 12 camera-conditioned views together; Route 3 pays once, training on about a million 3D objects, then answers in seconds.

---

## Route 1: a 2D critic alone (DreamFusion and the Janus failure)

**DreamFusion** (Poole et al. 2022) optimizes a NeRF from text with **no 3D training data** (~15,000 steps, **1.5 h** on 4 TPUs, Google's tensor processing units), using L18's score distillation sampling (SDS):

<img src="../../lectures/L20-generative-3d-video/figures/janus-problem.svg" class="media-shot" style="max-height: 165px;" alt="three cameras around a 3D NeRF bust each asking a 2D critic for a front view, causing faces to grow on every side alongside mode averaging and oversaturation">

<img src="../../media/papers/paper-dreamfusion-teaser.jpg" class="media-shot" style="max-height: 95px; border-radius: 6px;" alt="Six DreamFusion text-to-3D NeRF assets generated purely from a 2D diffusion critic">
<small class="credit">DreamFusion (Poole et al., ICLR 2023) · text-to-3D outputs from a 2D critic alone · fair use for teaching</small>

- the critic scores each view **alone**, so every view is pushed toward "a face": the **Janus** bust grows a face on every side

Note: In L18 SDS averaged modes on the 2D spiral; in 3D a view-blind critic gives the multi-faced Janus bust. Successors: Magic3D refines an extracted mesh; ProlificDreamer fixes mode averaging and oversaturation; Zero-1-to-3 conditions on camera pose, which leads to Route 2.

---

## Route 2: generate the views together, so they agree

Condition diffusion on **camera poses** (for example 4 `lookAt` cameras on a ring) and let every view's tokens attend **across views**:

<img src="../../textbook/figures/g20-multiview.svg" class="media-shot" style="max-height: 255px;" alt="top-down diagram: four cameras around an object; views generated one at a time place the surface point at four different depths along their rays, up to 30 pixels apart; views generated jointly have all four rays meet at one point">

- **consistent** means: one 3D point lands on the **same surface** in every view, so the four rays meet
- **limit**: 4 to 12 generated views are far fewer than L19's ~200 photos; leftover disagreement becomes blur and floaters

Note: Generating views one by one lets each view invent its own depth. Joint attention costs 4 times the scores of 4 separate views (4 views of n tokens: (4n)² against 4n²). The epipolar-line version of the same idea is in the supplement.

---

## Route 3: one-pass reconstruction (LRM and LGM)

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 53%; text-align:center;"><img src="../../lectures/L20-generative-3d-video/figures/pixel-splats.svg" class="media-shot" style="max-width:100%; width:auto; max-height:215px;" alt="four posed views pass through a feed-forward network predicting one 3D Gaussian along each pixel's exact camera ray to produce 262,144 rasterizable splats"></div>
<div style="flex:1 1 47%; text-align:center;"><img src="../../media/papers/paper-lgm-teaser.jpg" class="media-shot" style="max-width:100%; width:auto; max-height:225px; border-radius:6px;" alt="LGM paper results: single image or text prompt on left, multiview generated 3D Gaussians in middle, Gaussian centers on right"><small class="credit">LGM (Tang et al., ECCV 2024) · input -> 3D Gaussians · fair use</small></div>
</div>

- **LRM** (Large Reconstruction Model, Hong et al. 2023): a 500M-parameter transformer trained on ~1M 3D objects; 1 image to NeRF in **5 seconds** (~1,000× faster than DreamFusion)
- **LGM** (Large Multi-view Gaussian Model, Tang et al. 2024): Route 2's 4 generated views go straight into a network that predicts one Gaussian per pixel
- pay compute **once** in pretraining; answer in seconds

Note: The camera geometry stays exact (each Gaussian sits on its pixel's ray); the network predicts only depth and the Gaussian's other attributes from its learned prior. Right: the LGM teaser, one image or prompt to 360-degree 3D Gaussians.

---

### 3. Generative video and world models: adding time without a scene

<small>(~24 min)</small>

Note: Second problem: extend image diffusion along a time axis, first for clips, then for interactive frame-by-frame world models (GameNGen and our GameNGen-Pong).

---

## Video diffusion: attention cost grows with the square of the clip

A video is a **block of latents** (`frames × H × W × C`), denoised with the L17/L18 recipe plus **attention across frames** (Ho et al. 2022). Every token attends to every other token, so cost grows as **n²**:

<img src="../../textbook/figures/g20-attention-growth.svg" class="media-shot" style="max-height: 300px;" alt="attention scores per layer against frames in the clip: full space-time attention is a parabola reaching 15.1 billion at 120 frames, 56 times the 0.27 billion of a 16-frame clip; full attention after 4x time compression reaches 0.94 billion; factorized attention stays near 0.14 billion">

- **7.5×** the frames costs **56×** the scores: clip length is the expensive axis

Note: n is the total number of tokens across all frames. 16 frames of 1,024 tokens is 256 times one image. The worked formula is in the supplement. Next: the live attention lab shows the same n against n² for one image's patches.

---

<!-- .slide: class="demo-full" -->

## Live: how many scores one attention layer computes

<div class="cockpit" data-demo="attention-lab" data-controls="view:cost.size"><pre class="viz-fallback">  Attention lab, the cost view: an image cut into patches gives n tokens;
  one attention layer scores every pair, n² scores. Halve the patch size and
  n grows 4 times while the scores grow 16 times.</pre></div>

Note: Use the presets: n = 256, 1,024, 4,096. Each 4× in tokens is 16× in scores. A video multiplies n by the number of frames, which is why the curve on the previous slide bends so fast.

---

## Taming the cost: factorize, and compress time

<img src="../../lectures/L20-generative-3d-video/figures/video-attention-cube.svg" class="media-shot" style="max-height: 230px;" alt="three-panel comparison: dense full 3D attention cube, factorized 2D space plus 1D time pillar, and 3D causal VAE shrinking 160 frames by 4x in time and 8x8 in space">

- **factorized attention**: attend within each frame, then along each pixel's time column (~**100×** fewer scores at 120 frames; one layer can no longer follow fast motion across distant pixels)
- **3D causal VAE** (variational autoencoder; **CogVideoX**, Yang et al. 2024): compress **4× in time** and `8×8` in space; 4× fewer frames is **16×** fewer scores

Note: Same move as L18's 8x8 latent for images, now along time. Causal: each latent chunk depends only on earlier frames, so a clip can be extended.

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

- **flicker**: each frame's noise is independent, so hair and text shimmer (**warp error** measures it along motion vectors)
- **render, then restyle**: export the engine's G-buffers (depth, normals, motion) and let diffusion paint only appearance; **geometry, camera, and timing stay locked**

Note: The practical production hybrid for VFX (visual effects) and animation. The right pair: a proxy head with simulated hair fixes pose, silhouette, wind direction, and color; the image model supplies skin, eyes, cloth, and photoreal hair. Image-to-video is the light version: lock a hero render as frame 1.

---

## World models: a frame loop with no scene state

A **world model** replaces the whole game engine: it predicts the next frame from recent frames and the controller input.

```js
let frames = [first];                                  // the only state: no 3D scene
while (true) {
  const action = readController();                     // player input (L03)
  const ctx    = frames.slice(-64);                    // recent frames: the entire memory
  const next   = sample(model, ctx, action, steps);    // conditional diffusion
  frames.push(next); display(next);
}
```

<img src="../../lectures/L20-generative-3d-video/figures/drift.svg" class="media-shot" style="max-height: 125px;" alt="thrown ball height over 60 frames: exact renderer arc vs predictor with 1 percent velocity bias ending 0.7 m too high">

- **compounding drift**: a **1 %** velocity error per frame leaves the ball **0.7 m** too high after one second; objects that leave the 64-frame window are **forgotten**

Note: Compare with this course's engine loop: read input, update explicit physics state, render. With no explicit state, nothing pulls errors back, and object permanence breaks.

---

## Case study: GameNGen, DOOM run by a diffusion model

<a href="https://www.youtube.com/watch?v=O3616ZFGpqw" target="_blank" title="Watch GameNGen DOOM demo on YouTube"><img src="../../media/papers/paper-gamengen-teaser.jpg" class="media-shot" style="max-height: 275px; width: auto; border-radius: 6px;" alt="Eight neural-generated DOOM frames from GameNGen responding to move forward, open door, attack, turn right, and run back"></a>
<small class="credit">GameNGen (Valevski et al., Google Research and Google DeepMind, ICLR 2025) · fair use for teaching (click to watch the demo)</small>

- plays **DOOM** at **20 fps** on 1 TPU with **no game code running**: a modified **Stable Diffusion v1.4**, **4 DDIM steps per frame** (L17), `50 ms` per frame
- next-frame PSNR (peak signal-to-noise ratio) **29.4 dB**; raters told short clips from real DOOM only slightly better than chance · <a href="https://www.youtube.com/watch?v=O3616ZFGpqw">YouTube demo</a> · <a href="https://gamengen.github.io" target="_blank">gamengen.github.io</a>

Note: Every frame here is generated by a diffusion U-Net (corridors, doors, enemies, recoil, health and ammo digits) at 20 fps from keyboard actions, with no level geometry, no raycaster, and no game code. 29.4 dB is about lossy JPEG quality.

---

## Inside GameNGen: why it does not drift away

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 48%; text-align:center;"><img src="../../lectures/L20-generative-3d-video/figures/gamengen-loop.svg" class="media-shot" style="max-width:100%; width:auto; max-height:225px;" alt="Phase 1 RL agent records 900M frame-action pairs; Phase 2 feeds 64 noise-augmented context latents and action embeddings into SD v1.4 U-Net for 4 DDIM steps plus fine-tuned VAE decoder for sharp HUD"></div>
<div style="flex:1 1 52%; text-align:center;"><img src="../../textbook/figures/g20-drift-rollout.svg" class="media-shot" style="max-width:100%; width:auto; max-height:260px;" alt="error against frames generated: a model trained on clean context compounds a 1 percent error past 1.0 within 45 frames; a model trained on noisy context settles near 0.067; a renderer stays at 0"></div>
</div>

- **noise augmentation**: training corrupts the context frames, so the U-Net learns to **repair** imperfect history instead of extending it (green, not red)
- **4 steps suffice**: 64 context frames and the action already pin down most of the next frame
- **limit**: memory ends at the window, ~3.2 s; a room can change once you turn away

Note: Phase 1: a reinforcement-learning (RL) agent plays DOOM and records frames and key presses. The VAE decoder was also fine-tuned so the 8x8 latent stops garbling the HUD (heads-up display) digits, L18's artifact. The right plot is an illustrative error model, not GameNGen data.

---

## Try it live: GameNGen-Pong (WebGL2 shaders)

<iframe src="../pong/index.html?embed=1" style="width: 100%; height: 485px; border: 1px solid #283449; border-radius: 10px; background: #0d121a;" title="GameNGen-Pong WebGL2 Diffusion World Model"></iframe>

<small>No game variables: a 159.6K-weight CoordConv U-Net (312 KB fp16) running 4 DDIM steps in WebGL2 shaders · <a href="../pong/index.html" target="_blank">open standalone</a></small>

Note: A world model built with the GameNGen recipe. Click in and use W/S or Up/Down for the right paddle, or leave Auto-Play on. Let it rally with Noise-Aug ON, switch to OFF mid-rally and watch the ball and court melt (the red curve), then back ON. Drag DDIM steps from 4 down to 1 to show the step budget.

---

### 4. Networks inside the renderer: real time, relighting, and VR

<small>(~22 min)</small>

Note: The other direction: instead of replacing the engine, put small fast networks inside the authored frame loop, where exact depth, normals, and motion vectors already exist.

---

## Neural accelerators inside the frame loop

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 56%; font-size:0.78em;">

Small networks read the engine's exact G-buffers (**depth, normals, motion vectors**):

- **temporal upscaling** (NVIDIA DLSS, Deep Learning Super Sampling; AMD FSR; Intel XeSS): shade **1/4** of the pixels (`960×540` for `1080p`); a network rebuilds full resolution from history
- **path-tracing denoising**: Monte Carlo noise falls as `1/√N` (half the noise costs **4×** the samples); a learned denoiser cleans **1 to 4** samples per pixel in real time
- scene, camera, and lights stay **authored and exact**

</div><div style="flex:1 1 44%; text-align:center;">
<img src="../../media/history/game-cyberpunk-rt.jpg" class="media-shot" style="width:100%; max-height:230px;" alt="Cyberpunk 2077 real-time path tracing rendered with neural denoising and upscaling">
<small class="credit">Cyberpunk 2077 RT Overdrive · CD Projekt / NVIDIA · fair use for teaching</small>
</div></div>

Note: Shipping real-time path-traced games use this trio: low sample count path tracing, a neural denoiser, a temporal upscaler, all reading exact engine buffers. A second network inside the loop, neural radiance caching, is in the supplement.

---

## Frame generation: more frames, not less lag

Between real frames A and B, **frame generation** moves each pixel halfway along its **motion vector**; engine depth marks the strip **uncovered** only in B, and a small network fills it:

<div style="display:flex; gap:12px; align-items:center;">
<div style="flex:0 0 44%;"><img src="../../lectures/L20-generative-3d-video/figures/disocclusion.svg" class="media-shot" style="width:100%; max-height:240px;" alt="moving foreground object creating a 4-pixel uncovered strip visible only in frame B and covered strip only in A"></div>
<div style="flex:1 1 56%;"><img src="../../textbook/figures/g20-framegen-timeline.svg" class="media-shot" style="width:100%; max-height:240px;" alt="timeline: GPU renders A, B, C at 33 ms each; without generation B is shown at 67 ms; with generation A, the in-between frame, then B are shown, and B reaches the screen about half a frame later"></div>
</div>

- the in-between frame needs **B**, so B is shown later: motion looks smoother, **input lag goes up**

Note: With upscaling plus frame generation only about 1 displayed pixel in 8 is shaded. The timeline is a simplified schedule; real pacing shifts each real frame by about half a frame.

---

## Temporal accumulation: jitter, then average

<img src="../../textbook/figures/g20-taa-accum.svg" class="media-shot" style="max-height: 230px;" alt="a thin slanted wire: one sample at pixel centers gives broken dots, one jittered frame gives different broken dots, 32 jittered frames blended with alpha 0.1 match the 256-sample reference">

- each frame shifts the projection `P` by a **sub-pixel offset** (a Halton sequence, L10 stratified sampling), so successive frames sample different spots in each pixel
- motion vectors line the history up; blend a little of each new frame (α (alpha) = 0.1): **supersampling spread over time**
- **trade-off**: stale history on uncovered or fast pixels leaves **ghosts**; discarding it brings back the noise

Note: This is TAA (temporal antialiasing) and the core of every temporal upscaler. At α = 0.1 the noise matches roughly a 19-frame average. The jitter pattern and the update rule are in the supplement.

---

## Relighting: the open inverse problem

<img src="../../lectures/L20-generative-3d-video/figures/relighting-ambiguity.svg" class="media-shot" style="max-height: 220px;" alt="Scene A bright floor 0.80 under 45 degree lamp and Scene B dark floor 0.566 under overhead lamp both yield identical 0.566 gray pixel">

- Lambert shading (`brightness = albedo · cos θ`, θ (theta) the angle to the light): one photograph has infinitely many `(albedo, light)` explanations
- **ways out**: photograph under **known lights** (**photometric stereo**, film **light stages**), or a **learned prior** that splits radiance into PBR maps per splat

Note: Ties L12 shading to L19 learned scenes: a NeRF or splat stores baked radiance, not albedo. Next: inverse rendering solves for albedo, light, and shape live.

---

<!-- .slide: class="demo-full" -->

## Interactive lab: differentiable inverse rendering, live

<div class="cockpit" data-demo="inverse-render" data-controls="steps,w,lr"><pre class="viz-fallback">  Differentiable inverse rendering: Adam optimizes albedo, light direction, radius,
  and center from a wrong guess until the render matches a target "photograph".
  Toggle hard vs. soft silhouette edges to see why hard rasterization yields zero
  radius gradient under flat shading while soft edges restore dL/dr along the rim.</pre></div>

Note: Press Play: gradient descent recovers albedo, light direction, radius, and position from one target image in about 300 steps. Then flat shading, hard edge, optimize radius: dL/dr stays 0, because a small change of radius moves no pixel center. Switch to soft edge: the rim carries gradient and the radius converges.

---

## VR: two eyes, 90 Hz, and motion-to-photon lag

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 46%; font-size:0.78em;">

A Meta Quest 3 drives `2064 × 2208` **per eye** at **90 Hz** (**6.6×** the pixels per second of 1080p at 60 fps) in **`11.1 ms`** per frame, at ~**25 px/deg** (human acuity is ~60).

- **lag**: while the head turns, the image is drawn where the head *was*; drag = head speed × latency
- keep latency under **~20 ms**: a fast `200°/s` turn at `20 ms` already drags **100 px**

</div><div style="flex:1 1 54%;">
<img src="../../textbook/figures/g20-vr-lag.svg" class="media-shot" style="width:100%; max-height:330px;" alt="image drag in pixels against latency in ms for head speeds 50, 100, and 200 degrees per second at 25 pixels per degree; the 200 degrees per second line reaches 100 px at 20 ms; the region above 20 ms is shaded as discomfort">
</div></div>

Note: Dropping a frame on a monitor is a hitch; dropping one in a headset causes discomfort. At 120 Hz the budget is 8.3 ms.

---

## VR fixes: reprojection and foveated rendering

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 54%; font-size:0.78em;">

- **reprojection**: just before scan-out, read the head pose again and **warp** the finished frame to it
  - a pure rotation needs **no depth**: the warp is one 3×3 homography for the whole image (`<1 ms`)
  - when a frame is late, a warped copy of the last one fills in (moving objects can wobble)
- **foveated rendering**: shade the `20°` gaze center at full rate (4 % of the area) and the periphery at quarter rate: **`28 %`** of the full cost

</div><div style="flex:1 1 46%;">
<img src="../../lectures/L20-generative-3d-video/figures/foveation.svg" class="media-shot" style="width:100%; max-height:225px;" alt="100 degree field of view with 20 degree full-rate center and quarter-rate periphery totaling 28 percent shading">
</div></div>

Note: Reprojection removes most of the lag in the previous plot for head rotation. Foveation is mipmapping applied to the retina: do not shade detail the periphery cannot resolve. 4 % + 96 % × 0.25 = 28 %.

---

### 5. The merged field

<small>(~10 min)</small>

Note: How each frontier area maps back to the pipeline built this quarter, then two quick checks and the wrap.

---

## The merged field, mapped back to CSS 551

| frontier area | what it does | CSS 551 pipeline it stands on |
| --- | --- | --- |
| **generated 3D assets** | prompt or photo -> shape and look, then finished in an engine | meshes, UVs, PBR materials, LODs (L11, L12) |
| **learned rendering** | upscaling, frame generation, denoising | jitter, motion vectors, accumulation, path tracing (L10, L13) |
| **captured scenes** | NeRF and 3DGS from photos | poses, rays, compositing, splat projection (L09, L19) |
| **world models** | next frame from history and controller (GameNGen) | the frame loop, input, latency (L03, L17, L18) |
| **VR headsets** | 2 eyes at 90 Hz under 20 ms lag | two view matrices `V`, reprojection, foveation (L09, L10) |

- every row stands on the pipeline built this quarter; what changes is **who authors the representation** and **what it is made of**

Note: Doubles as a review map for the final exam and the Part 2 essay.

---

## Quick check 1: the attention bill of longer video

A video model's clip grows from 16 frames to 120 frames at the same resolution (`7.5×` more frames). What happens to the cost of **full space-time attention**?

<div class="pi-options">
<div><b>A.</b> It grows with the square of the token count: about 56 times as many scores.</div>
<div><b>B.</b> It grows 7.5 times, in direct proportion to the number of frames.</div>
<div><b>C.</b> It stays the same, because attention only runs within each frame separately.</div>
<div><b>D.</b> It grows 7.5 times, while factorized attention grows 56 times.</div>
</div>

Note: Answer: A. Full attention scales as n²: 7.5² = 56.25 times the scores (the red curve). C describes the spatial half of factorized attention, not full attention.

---

## Quick check 2: why GameNGen noises its context frames

During training, GameNGen adds Gaussian noise to the past 64 context frames it feeds the U-Net. Why?

<div class="pi-options">
<div><b>A.</b> To compress the context frames so more of them fit in TPU memory.</div>
<div><b>B.</b> To keep the model from memorizing DOOM's graphics instead of its rules.</div>
<div><b>C.</b> So the model learns to repair imperfect past frames instead of compounding its own drift.</div>
<div><b>D.</b> To generate brand-new levels that were not in the original DOOM game.</div>
</div>

Note: Answer: C. At play time GameNGen feeds its own imperfect outputs back in; training on noisy context teaches it to clean them up (the green curve) rather than extend them (red).

---

## Course wrap

- **generative 3D and video are consistency problems**: across views of one object and frames of one clip; a pipeline supplies consistency, a generative model must learn or borrow it
- **world models** (GameNGen) and **networks inside the renderer** (upscaling, frame generation, accumulation, VR reprojection) are the two directions of the merge
- **every frontier row stands on the pipeline**: cameras, projections, depth buffers, materials, frame loops

- **Read**: <a href="../textbook/generative-3d-video.html">Generative 3D, Video, and Neural Rendering (Sketch)</a>
- **Due**: HW8, Fri Dec 11, 11:59 PM · **Quiz 8**: Thu Dec 10 to Sun Dec 13
- **Final exam**: Thu Dec 17, 5:45 PM (Part 1: 25 MC questions on paper; Part 2: 50-min essay on Canvas; bring a charged laptop and a handwritten cheat sheet)

Note: Close of CSS 551, Autumn 2026.

---

### Supplement

<small>Material moved out of the core on 2026-12-07: formulas behind the pictures, and topics touched only briefly.</small>

Note: Use for questions or for students reading ahead; not presented in the 2-hour core.

---

## Supplement: the attention cost, worked

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 46%; font-size:0.78em;">

<div class="thm"><span class="tag">Cost (full space-time attention)</span>

```text
   scores per layer  =  n²
```

- `n`: total tokens attended across all frames

</div>

- 16 frames of 1,024 tokens: `16² =` **256×** one image
- 120 frames against 16 (`7.5×` longer): **`56×`** the scores
- factorized: `F·T² + T·F²` for F frames of T tokens

</div><div style="flex:1 1 54%;">
<img src="../../lectures/L20-generative-3d-video/figures/attention-cost.svg" class="media-shot" style="width:100%; max-height:200px;" alt="log bar chart: 1 frame 1M scores, factorized 17M, full space-time 268M">
<img src="../../media/generative/video-strip.jpg" class="media-shot" style="max-height: 80px;" alt="six frames of a generated white dragon in snow"><small class="credit">Lumi's AI Dreams · Public domain · via Wikimedia Commons</small>
</div></div>

Note: At 16 frames, factorized is 16 × 1,024² + 1,024 × 16² ≈ 17M against 268M full: about 16 times fewer.

---

## Supplement: consistency as an epipolar line

<img src="../../lectures/L20-generative-3d-video/figures/epipolar-views.svg" class="media-shot" style="max-height: 220px;" alt="ray from camera 0 projects onto an epipolar line in camera 90">

- every candidate depth along Camera 0's ray projects (through `V` and `P`) onto one line in Camera 90: the **epipolar line**
- a consistent second view must put the surface somewhere on that line

Note: The same idea as the multi-view figure, seen in image space instead of from above.

---

## Supplement: Genie (actions learned from unlabeled video)

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 60%; text-align:center;"><img src="../../lectures/L20-generative-3d-video/figures/genie-latent-actions.svg" class="media-shot" style="max-width:100%; width:auto; max-height:215px;" alt="unlabeled frame pairs enter a Latent Action Model that discovers discrete actions which steer a Dynamics Model to make any prompt or sketch playable"></div>
<div style="flex:1 1 40%; text-align:center;"><img src="../../media/papers/paper-genie-trajectories.png" class="media-shot" style="max-width:100%; width:auto; max-height:220px; border-radius:6px;" alt="Genie paper trajectories: same starting prompt image steered into two different playable rollouts by Player 1 and Player 2"><small class="credit">Genie (Bruce et al., DeepMind, ICML 2024) · fair use</small></div>
</div>

- **Genie** (`arXiv:2402.15391`): an **11B-parameter** model trained on unlabeled platformer videos, so no recorded controller logs are needed
- it learns **8 discrete latent actions** from frame pairs; people find they behave like left, right, jump, so a prompt image becomes playable

Note: GameNGen memorizes one game from logged actions; Genie learns actions from video alone. Genie 2 and 3 extend this to 3D scenes.

---

## Supplement: the Halton pattern and the accumulation rule

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 54%; font-size:0.78em;">

<div class="def"><span class="tag">Temporal accumulation</span>

```text
   history  ←  (1 − α) · history  +  α · current
```

- `history`: motion-warped running average; `current`: new frame; `α`: new-frame weight

</div>

- at `α = 0.1` the variance is `α / (2 − α) = 1/19` of one frame: a **19-frame** average

</div><div style="flex:1 1 46%;">
<img src="../../lectures/L20-generative-3d-video/figures/halton-jitter.svg" class="media-shot" style="width:100%; max-height:230px;" alt="magnified pixel showing Halton base 2 and 3 sub-pixel positions evenly filling the pixel across frames 1 to 8">
<small>Halton sub-pixel jitter across 8 frames</small>
</div></div>

Note: Halton bases 2 and 3 fill the pixel evenly without a fixed grid, L10's stratified sampling spread over frames.

---

## Supplement: neural radiance caching

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 47%; text-align:center;"><img src="../../lectures/L20-generative-3d-video/figures/radiance-cache.svg" class="media-shot" style="max-width:100%; width:auto; max-height:210px;" alt="camera ray takes 1 to 2 exact path-traced bounces then queries an online MLP radiance cache while 3 percent training-tail rays update the cache live"></div>
<div style="flex:1 1 53%; text-align:center;"><img src="../../media/papers/paper-nrc-teaser.jpg" class="media-shot" style="max-width:100%; width:auto; max-height:215px; border-radius:6px;" alt="Neural Radiance Caching teaser comparing raw path tracing, ReSTIR, +NRC at 88 to 111 fps, and offline reference"><small class="credit">NRC (Müller et al., NVIDIA, SIGGRAPH 2021) · fair use</small></div>
</div>

- a small MLP (multilayer perceptron) **trained while the game runs** predicts indirect light after 1 or 2 path-traced bounces (~2.6 ms of a 16.7 ms frame)
- no pretraining: it adapts as doors open and lamps move

Note: arXiv:2106.12372. About 3 % of paths are traced further to supply training targets. Ties L13 path tracing to L19 neural fields.

---

## Supplement: data, compute, and provenance

<img src="../../lectures/L20-generative-3d-video/figures/scale-compute-log.svg" class="media-shot" style="max-height: 185px;" alt="log-scale bar chart comparing course digit demo 60K digits on 1 CPU, GameNGen 900M frames on 128 TPUs, and Stable Diffusion v1 5.85B web pairs on 150K GPU-hours">

- **LAION-5B** (Schuhmann et al. 2022): `5.85 billion` web image-text pairs; Stable Diffusion v1 trained on subsets of it for ~**150,000 A100 GPU-hours**; licensing, consent, memorization, and energy remain open questions
- **C2PA** (Coalition for Content Provenance and Authenticity) attaches tamper-evident origin metadata (lost if stripped); **SynthID** (Google DeepMind, 2023) hides a statistical watermark in the pixels (survives resizing, detection is probabilistic); neither proves an unmarked image is real

Note: C2PA founders: Adobe, Arm, BBC, Intel, Microsoft, Truepic. Metadata is cryptographic but fragile; pixel watermarks are robust but probabilistic.
