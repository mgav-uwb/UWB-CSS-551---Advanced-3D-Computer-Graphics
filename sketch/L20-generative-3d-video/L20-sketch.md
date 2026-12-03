<!--
  CSS 551 · L20 SKETCH v2 (Function-First Restructuring): Generative 3D, Video, Neural Rendering & VR.
  Same conceptual lens as L17-L19 Sketch v2:
    1. End goals, desirable properties, and vivid real examples (gallery + generated wind video & edits)
    2. Problem 1 (Generative 3D): what function maps prompt/photo -> engine-ready 3D asset? (3 routes & tradeoffs)
    3. Problem 2 (Video & World Models): adding time without a scene (n² attention bill, 3D VAE, flicker, drift, GameNGen, live demo)
    4. Problem 3 (Networks INSIDE the renderer): upscaling, frame gen, jitter, accumulation, NRC, relighting, VR budgets
    5. Stepping back: scale & compute, provenance, the merged field mapped to CSS 551, Quick Checks, Quarter Wrap

  reveal.js: FLAT deck ("---" only); Note: speaker notes; plain unicode math;
  zero em-dashes or en-dashes; never two "_" on one line outside code/backticks.
-->

<span class="sketch-pill">Draft Sketch v2 · Function-First Flow</span>

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 20: Generative 3D, Video, Neural Rendering, and VR**

> Every frontier problem tonight is a consistency problem: a pipeline gives 3D geometry, cameras, and physics for free; a generative model has to learn them from scratch.

<small>Autumn 2026 · Thu 5:45 to 7:45 PM (in person) · Dr. Marcel Gavriliu · <a href="../index.html">Sketch Studio</a> · <a href="../textbook/generative-3d-video.html">Chapter Sketch</a></small>

Note: Final lecture of the quarter, framed with the exact same lens as L17 through L19: start from the goals, desirable properties, and real examples (gallery and generated videos) so students see consistency break before we diagnose how Generative 3D, Video/World Models, Neural Rendering, Relighting, and VR solve or avoid it.

---

## Tonight's arc: merging graphics and generative AI

1. **Goals, properties & real examples**: gallery & generated video read with a renderer's eye
2. **Generative 3D**: what function maps a prompt or photo to an engine-ready 3D asset? (3 routes)
3. **Generative video & world models**: the `n²` attention bill, flicker, compounding drift, GameNGen, live demo
4. **Networks *inside* the renderer**: upscaling, frame generation, jitter, accumulation, relighting, VR budgets
5. **Stepping back**: data & compute, provenance (C2PA, SynthID), and the merged field mapped to CSS 551

<small>Reading: <a href="../textbook/generative-3d-video.html">Generative 3D, Video &amp; Neural Rendering (Sketch v2)</a> · Live comparison: <a href="../../lectures/L20-generative-3d-video/index.html">current L20</a></small>

Note: Emphasize the unifying frame: the first half puts 3D/time into generative models; the second half puts small neural networks inside our real-time rendering pipeline.

---

### 1. Goals, desirable properties, and real examples

<small>(~12 min)</small>

Note: Open with the four properties that separate pretty AI pictures from real interactive graphics, then look closely at real generated images and video clips to feel what breaks when there is no 3D scene.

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

<small>(~18 min)</small>

Note: First frontier problem: what function or pipeline maps a prompt or single photograph to a usable 3D asset?

---

## Reality check: what a game engine needs, and three generative routes

A raw NeRF or splat cloud is **not** yet an engine asset: engines want a **triangle mesh + UV coordinates**, **PBR material maps** (albedo, normal, roughness, metallic), **LODs**, and a collision shape (extracted via marching cubes, UV unwrapping, simplification, and baking).

Three routes generate the 3D shape and appearance:

| route | how it works | time / asset | weak point |
| --- | --- | --- | --- |
| **1. Optimize per asset** | frozen 2D diffusion critic judges renders of a scene (SDS) | minutes to hours | averaging, saturation, extra faces |
| **2. Multi-view -> reconstruct** | generate several consistent views jointly; fit NeRF or 3DGS | seconds + fit | views that disagree -> floaters |
| **3. One-pass reconstructor** | network trained on ~1M 3D objects outputs splats directly | **~5 seconds** | limited to 3D training distribution |

Note: All three routes share L19's differentiable 3D renderer; they differ in where the 3D knowledge lives and whether you pay the cost per asset or once during training.

---

## Route 1: frozen 2D critic (DreamFusion)

**DreamFusion** (Poole et al. 2022) needs **zero 3D data**: render a NeRF from a random camera, noise it, ask a frozen 2D diffusion model to denoise it, and nudge the NeRF (~15,000 steps, **1.5 h** on 4 TPUs).

<img src="../../lectures/L18-diffusion-2/figures/sds-toy.svg" class="media-shot" style="max-height: 135px;" alt="score distillation pulling 12 spiral starts to one clump off the data vs DDIM landing them on the spiral">

- **three failures**: (1) **averaging** off the manifold (plasticky shapes), (2) extreme guidance (`w = 100` -> **saturated** color), (3) **Janus extra faces** (each view scored alone grows a front face!)
- **fixes**: **Magic3D** (coarse NeRF -> refined mesh), **ProlificDreamer** (variational SDS at normal `w`), **Zero-1-to-3** (relative camera condition -> Route 2)

Note: Directly recalls L18's score-distillation toy and shows how each successor attacked one specific failure mode.

---

## Route 2: multi-view generation, then reconstruct

Condition diffusion on **camera poses** (e.g. 4 `lookAt` cameras on a ring) and let all views' tokens attend **across views**:

<img src="../../lectures/L20-generative-3d-video/figures/epipolar-views.svg" class="media-shot" style="max-height: 155px;" alt="ray from camera 0 projects onto an epipolar line in camera 90">

- **consistency**: one 3D point must project (`V, P`) to matching pixels along the other camera's **epipolar line**
- **joint cross-view attention** costs **4×** the scores of 4 separate views; every extra score enforces agreement
- **weakness**: 4 to 12 generated views vs. 200 real photos; slight view disagreement turns into **blur or floaters**!

Note: Zero-1-to-3 conditioned on relative camera pose one view at a time (views drifted); joint multi-view diffusion attends across all views simultaneously.

---

## Route 3: one-pass feed-forward 3D reconstruction

Train a large network **once** on ~1 million 3D objects to map input image pixels straight to **one Gaussian splat per pixel** in a single forward pass:

- pixel `(u, v)` fixes the camera ray; the network predicts **depth** along the ray plus scale, rotation, opacity, color (`3` RGB inputs -> **`14`** splat unknowns, filled in by the learned 3D prior!)
- 4 views at `256 × 256` -> `262,144` splats (bonsai size!), drawn immediately in real time; trained **through the differentiable splat renderer** against held-out views

| model | input -> output | headline specs |
| --- | --- | --- |
| **LRM** (Hong et al. 2023) | 1 image -> NeRF | 500M-param transformer, ~1M objects, 3D asset in **5 seconds** (~1,000× faster than DreamFusion!) |
| **LGM** (Tang et al. 2024) | 4 generated views -> 3D Gaussians | chains Route 2's multi-view diffusion directly into Route 3's fast splat predictor |

Note: Classic ML tradeoff: pay once during large-scale 3D training so inference takes 5 seconds instead of 1.5 hours, at the cost of needing a million 3D training objects.

---

### 3. Generative video & world models: adding time without a scene

<small>(~22 min)</small>

Note: Second frontier problem: extend 2D image diffusion along a time axis for video clips and interactive frame-by-frame world models.

---

## Video diffusion and the quadratic attention bill

A video is simply a **3D block of latents** (`frames × H × W × C`), denoised with the L17/L18 recipe plus **temporal attention** across frames (Ho et al. 2022).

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
  - **causal**: each latent depends only on current and earlier frames, so clips can be extended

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

A **world model** predicts the next frame directly from the last few frames and controller input:

```js
let frames = [first];                                  // the only "state" (no 3D scene!)
while (true) {
  const action = readController();                     // player input (L03)
  const ctx    = frames.slice(-8);                     // 8-frame memory window
  const next   = sample(model, ctx, action, steps);    // conditional diffusion step
  frames.push(next); display(next);
}
```

<img src="../../lectures/L20-generative-3d-video/figures/drift.svg" class="media-shot" style="max-height: 125px;" alt="thrown ball height over 60 frames: exact renderer arc vs predictor with 1 percent velocity bias drifting 7x too high">

- **compounding drift**: a **1 %** velocity bias grows to **7×** height error by frame 60, and objects leaving the 8-frame window are **forgotten**!

Note: Contrast this loop directly with CSS 551's classical game loop (read input -> update explicit physics state -> render). Without explicit state, errors compound and object permanence breaks.

---

## GameNGen, fighting drift, and Genie

- **GameNGen** (Valevski et al. 2024): playable **DOOM** generated purely by diffusion at **20 fps** on 1 TPU using just **4 DDIM steps** per frame (human raters barely beat chance on short clips; trained on RL play logs of real DOOM)
- **how it fights drift**: during training, **add noise to the past context frames** (and pass the noise level) so the model learns to correct imperfect histories instead of compounding them -> jumps from seconds of stability to **multi-minute** play!
- **Genie** (Bruce et al. 2024): 11B-parameter world model trained on **unlabeled** internet videos; a latent-action module infers discrete actions (left, right, jump) from consecutive frame pairs without controller logs!

Note: Notice the recurring diffusion idea inside GameNGen: corrupt your inputs during training so test-time imperfections look like ordinary noise to remove. Next, test what 4 DDIM steps can and cannot do live!

---

<!-- .slide: class="demo-full" -->

## Four steps, live (why GameNGen's 4-step budget works)

<div class="cockpit" data-demo="diffusion-2d" data-controls="steps,stochastic"><pre class="viz-fallback">  exact denoiser on the 2D spiral sampled from pure noise with DDIM
  set steps = 4 (GameNGen's budget): particles stop between arms (mean dist 0.098 vs 0.009 at 50 steps)
  from pure noise 4 steps fail; GameNGen works because 8 context frames + action pin down almost the entire next frame</pre></div>

Note: Drag steps down to 4: from pure static, 4 DDIM steps stop far off the spiral (0.098 vs 0.009). GameNGen hits 20 fps with 4 steps because its 8 previous frames and controller action already constrain almost every pixel of the next frame!

---

### 4. Networks *inside* the renderer: real-time, relighting, and VR

<small>(~22 min)</small>

Note: Now flip the direction completely: instead of replacing the engine with a generative network, put small fast networks INSIDE our authored frame loop where exact depth, normals, and motion vectors already exist.

---

## Neural accelerators inside the frame loop

Modern GPUs wire small networks directly into the engine's exact G-buffers (depth, normals, motion vectors):

- **temporal upscaling (DLSS / FSR / XeSS)**: shade only **1/4** of pixels (`960×540` for `1080p`); a network reconstructs full resolution from history
- **path-tracing denoising**: Monte Carlo noise falls only as `1/√N` (cutting noise 4× costs **16×** samples); a learned denoiser cleans **1 to 4 spp** in real time
- **neural radiance caching** (Müller et al. 2021): tiny MLP **trained online while rendering** (~`2.6 ms` at 1080p, 16 % of a 60 fps frame) predicts indirect light so paths stop after 1 to 2 bounces
- scene, camera, and lighting remain **authored and exact**!

Note: These networks act as learned data structures and reconstructors inside an authored engine, not replacements for it.

---

## Frame generation and disocclusion

Between real rendered frames A and B, **frame generation** places each pixel halfway along its **motion vector** (with upscaling, only **1 in 8** displayed pixels is shaded):

<img src="../../lectures/L20-generative-3d-video/figures/disocclusion.svg" class="media-shot" style="max-height: 205px;" alt="moving foreground object creating a 4-pixel uncovered strip visible only in frame B and covered strip only in A">

- engine **depth** identifies which strip was uncovered (only in B) vs. covered (only in A); a small network fills what neither frame saw
- **latency caveat**: frame generation makes motion look smoother, but does **not** reduce input latency (still waits for frame B!)

Note: Look at disocclusion.svg: depth + motion vectors tell the frame generator which strip was uncovered vs covered; a small network inpaints only what neither real frame saw.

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

## VR budgets: where every reuse trick becomes mandatory

A headset (Meta Quest 3: `2064 × 2208` **per eye** at **90 Hz**) pushes **6.6×** the pixels/sec of 1080p60 inside an **`11.1 ms`** budget (`8.3 ms` at 120 Hz), yet still only ~**20 px/deg** (vs. 60 px/deg human acuity -> shimmer hurts!).

<div class="def"><span class="tag">Definition (motion-to-photon lag)</span>

```text
   lag  =  head speed  ×  latency
```

- target latency **< 20 ms**: at `200°/s` head turn, `20 ms` = **`4°` = 80 pixels** of visual drag (nausea!)

</div>

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 54%; font-size:0.78em;">

- **reprojection**: right before scan-out, warp the rendered frame by the latest head **rotation** (needs **no depth**; `<1 ms`!); also synthesizes late frames
- **foveated rendering**: render the `20°` gaze center at full rate (4 % area) and `96 %` periphery at quarter rate -> **`28 %`** of full shading cost!

</div><div style="flex:1 1 46%;">
<img src="../../lectures/L20-generative-3d-video/figures/foveation.svg" class="media-shot" style="width:100%; max-height:175px;" alt="100 degree field of view with 20 degree full-rate center and quarter-rate periphery totaling 28 percent shading">
</div></div>

Note: Every single optimization from the quarter (stereo V matrices, mipmaps, motion vectors, variable-rate shading) converges inside a VR headset.

---

### 5. Stepping back: scale, provenance, and the merged field

<small>(~12 min)</small>

Note: Zoom out to the ecosystem: how big are the datasets and compute, how do we verify media origin, and how does every frontier area map straight back to CSS 551?

---

## Scale, compute, and provenance

**Same recipe across seven orders of magnitude** (only data and compute separate our laptop demo from a product):
- **course digit net**: `60,000` digits · **15 min** on 1 CPU
- **Stable Diffusion v1**: **LAION-5B** (`5.85B` web image-text pairs; 2.32B English) · `32 × 8` A100 GPUs · **150,000 GPU-hours** (open legal questions: licensing, consent, memorization)

**Provenance: marking what was made**
- **C2PA Content Credentials** (Adobe, BBC, Intel, Microsoft, Arm, Truepic): **tamper-evident metadata** logging origin/edits (lost if stripped)
- **invisible watermarks (SynthID, 2023)**: signal inside pixels surviving crops/resizes (probabilistic, attackable)
- **honest limit**: neither proves an unmarked file is real

Note: Keep both the engineering scale and the legal/provenance realities clear and factual.

---

## The merged field, mapped back to CSS 551

| frontier area | what it does | CSS 551 pipeline it stands on |
| --- | --- | --- |
| **generated 3D assets** | prompt/photo -> shape & look, then authored on | meshes, UVs, PBR materials, LODs (L11, L12) |
| **learned rendering** | upscaling, frame gen, denoising, radiance cache | jitter, motion vectors, accumulation, path tracing (L10, L13) |
| **captured scenes** | NeRF & 3DGS from photos -> editable/relightable | poses, rays, compositing, splat projection (L09, L19) |
| **world models** | next frame from history + controller | the frame loop, input, latency (L03, L17) |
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

## Quick check 2: why world models noise their context

During training, GameNGen adds noise to the past context frames it feeds the model. Why?

<div class="pi-options">
<div><b>A.</b> To compress the context frames so more of them fit in GPU memory.</div>
<div><b>B.</b> To keep the model from memorizing the game's graphics instead of its rules.</div>
<div><b>C.</b> So the model learns to correct imperfect past frames instead of compounding its own drift.</div>
<div><b>D.</b> To generate more varied levels than the original game contained.</div>
</div>

Note: Answer: C. At play time the model feeds its own slightly imperfect outputs back in; training on noisy context teaches it to denoise its own drift instead of amplifying it.

---

## Course wrap

- **Generative 3D and video** are **consistency problems**: across views of one object and frames of one clip; our classical pipeline supplies consistency for free while generative models must learn or borrow it
- **Neural networks inside the renderer** (upscaling, denoising, frame gen, radiance caching) and **VR** (reprojection, foveation) exploit exact engine buffers to meet interactive budgets
- **The field is merging from both sides**: generators that lean on cameras and renderers, and renderers with networks in the loop

- **Read**: <a href="../textbook/generative-3d-video.html">Generative 3D, Video &amp; Neural Rendering (Sketch v2)</a>
- **Due**: HW8, tomorrow Fri Dec 11, 11:59 PM · **Quiz 8**: tonight to Sun Dec 13 · **Final exam**: Thu Dec 17, 5:45 PM, UW2-305 (cumulative)

Note: Warm, clear close to CSS 551 Autumn 2026!
