<!--
  CSS 551 · L19 SKETCH v2 (Function-First Restructuring): Learned Scenes (NeRF & 3D Gaussian Splatting).
  Same conceptual lens as L17/L18 Sketch v2:
    1. End goals, desirable properties, live destination example (gsplat bonsai), and capture prerequisite
    2. Neural nets as function approximators -> what function IS a 3D scene? (NeRF, direction late, positional encoding)
    3. Differentiable rendering foundations interleaved with math (rays, volume compositing, density, depth, coarse-to-fine)
    4. Training, blind spots, and NeRF's targeted fixes (Instant-NGP, Mip-NeRF 360, NeuS)
    5. Flipping the representation: 3D Gaussian splatting (explicit primitives + rasterizer, HW8 formulas, training)
    6. Meshes back out, evaluation (PSNR/SSIM/LPIPS), Mesh vs NeRF vs 3DGS, Learned Scene vs Learned Image

  reveal.js: FLAT deck ("---" only); Note: speaker notes; plain unicode math;
  zero em-dashes or en-dashes; never two "_" on one line outside code/backticks.
-->

<span class="sketch-pill">Draft Sketch v2 · Function-First Flow</span>

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 19: Learned Scenes (NeRF and 3D Gaussian Splatting)**

> Flip the rendering arrow: ordinary photographs of a real place go in, and a re-renderable 3D scene comes out, with no artist modeling a single triangle.

<small>Autumn 2026 · Tue 5:45 to 7:45 PM (in person) · Dr. Marcel Gavriliu · <a href="../index.html">Sketch Studio</a> · <a href="../textbook/learned-scenes.html">Chapter Sketch</a></small>

Note: L19 Sketch v2 uses the exact same conceptual flow as L17/L18: open with the goal, properties, and live 3D Gaussian splat bonsai demo up front; ask what function represents a 3D scene; build differentiable volume rendering interleaved with the math; confront NeRF's tradeoffs and fixes; flip to explicit rasterizable 3D Gaussians; and close with evaluation and the big contrast against diffusion.

---

## Tonight's arc

1. **Goals, properties & live example**: inverse rendering, the live 240,000-splat bonsai, and why poses come first
2. **What function IS a 3D scene?**: NeRF `F(p, d) = (c, σ)`, why density ignores direction, and positional encoding
3. **Differentiable rendering + math**: rays, front-to-back volume compositing (HW8), density invariance, thin surfaces
4. **Training & tradeoffs**: floaters, baked lighting, the 30-second frame wall, and NeRF's fixes (NGP, Mip-NeRF, NeuS)
5. **Back to explicit primitives (3DGS)**: project, tile-sort, blend (HW8), popping, spherical harmonics, clone/split
6. **Meshes, evaluation & synthesis**: marching cubes, 2DGS, PSNR/SSIM/LPIPS, Mesh vs. NeRF vs. 3DGS, Scene vs. Image

<small>Reading: <a href="../textbook/learned-scenes.html">Learned Scenes (Sketch v2)</a> · Live comparison: <a href="../../lectures/L19-learned-scenes/index.html">current L19</a></small>

Note: Highlight how this directly answers L18's closing limitation: image diffusion had no 3D scene or movable camera; learned scenes put V and P back at the center.

---

### 1. Goals, desirable properties, and live example

<small>(~10 min)</small>

Note: Flip the forward graphics arrow, define what a good learned scene must deliver, and fly around a real 3DGS capture before writing a single equation.

---

## The goal: flip the rendering arrow (inverse rendering)

All quarter we built **forward** rendering: an artist authors geometry and lights, and the pipeline projects them into pixels. Tonight flips the arrow:

```text
   forward rendering:   3D scene (meshes, materials, lights)  ──render──▶  image
   inverse rendering:   many ordinary photographs             ──optimize──▶  re-renderable 3D scene
```

- **novel-view synthesis**: recover a 3D representation from photos of a real place, then render it from **new** camera angles nobody photographed
- instead of an artist placing vertices, **gradient descent** adjusts the 3D scene until its renders match the photos
- two landmark methods carry tonight: **NeRF** (neural radiance fields, 2020) and **3D Gaussian splatting** (3DGS, 2023)

Note: Notice the contrast with L17/L18: diffusion learned all images from an archive with no camera; inverse rendering learns ONE real place from its own photos, with an exact movable camera.

---

## Desirable properties of a learned scene

| property | what we want in practice | what failure looks like |
| --- | --- | --- |
| **photorealistic views** | crisp edges, thin leaves, view-dependent glossy highlights | blurry fog, shimmering aliases, flat matte colors |
| **3D consistency** | every viewpoint agrees on one solid geometry | floating wisps ("floaters"), ghostly smears |
| **real-time speed** | fast capture-to-scene and interactive **60+ fps** rendering | 2-day training and 30 seconds per frame |
| **engine usability** | exportable triangle meshes, editable objects, relightable materials | fog trapped in a network with baked-in lighting |

- watch how **NeRF** nailed property 1, struggled on properties 3 and 4, and sparked **Instant-NGP**, **NeuS**, and **3D Gaussian splatting**!

Note: Keep this four-row rubric in mind: every architectural twist tonight directly attacks one row of this table.

---

<!-- .slide: class="demo-full" -->

## Destination example: a real learned scene, live!

<div class="cockpit" data-demo="gsplat" data-controls="fov"><pre class="viz-fallback">  a real 3D Gaussian Splatting scene rendered live: ~240,000 translucent
  3D Gaussians projected and blended in your browser. Drag fov (field of view);
  click to orbit and fly. Notice soft translucent leaves: no triangle mesh, no textures.

  Scene: "bonsai" from Mip-NeRF 360 (Barron et al., CVPR 2022, Google Research);
  3D Gaussian .splat reconstruction by dylanebert (huggingface.co/datasets/dylanebert/3dgs).
  See media/gsplat/ATTRIBUTION.md.</pre></div>

Note: Fly around the bonsai right at minute 5! Point out the soft, translucent edges on the leaves and twigs: zero triangles, zero artist-authored textures, reconstructed purely from photographs. Drag fov to show perspective scaling across 240,000 ellipses in real time. Then ask: how do you go from 200 phone photos to THIS?

---

## Prerequisite: camera poses first (SfM)

**Structure from motion** (COLMAP, Schönberger & Frahm 2016) matches photo features to recover **camera poses** and a sparse point cloud:

<img src="../../lectures/L19-learned-scenes/figures/sfm-triangulation.svg" class="media-shot" style="max-height: 150px;" alt="wide-baseline rays intersect sharply with tiny uncertainty; narrow-baseline rays smear depth">

- **triangulation**: wide camera angles pin down 3D points sharply; nearly parallel rays smear depth
- **bad poses = permanent blur** that no NeRF or splat training can repair
- **good capture**: 100 to 300 overlapping photos at 2 to 3 heights, locked exposure/white balance, static scene, no mirrors or blank walls

Note: Every learned-scene paper takes camera poses for granted, yet capture quality and COLMAP pose accuracy set a hard ceiling on reconstruction quality.

---

### 2. What function represents a 3D scene? (NeRF)

<small>(~12 min)</small>

Note: Apply the L17 lens: a neural network is a smooth function approximator y = f_theta(x). If a scene has NO triangles, what function IS a 3D scene?

---

## What function IS a 3D scene?

A neural network approximates `y = f_θ(x)`. To store a 3D scene inside one small network with **no mesh**:

- **Attempt 1**: `F(p) = color` at 3D point `p = (x, y, z)`
  - fails **empty space** (air vs. solid leaf) and **highlights** (glossy color shifts with camera angle)
- **Attempt 2: NeRF** (Mildenhall et al. 2020): output both **color `c`** and **density `σ`**!

<div class="def"><span class="tag">Definition (neural radiance field, NeRF)</span>

```text
   F(p, d)  =  (c, σ)
```

- p: 3D position (x, y, z); d: viewing direction; c: emitted RGB color; σ (sigma): volume density (0 in air, large inside stuff)

</div>

Note: Notice how NeRF answers the exact same "what function should a neural network approximate?" question as L17, now for 3D scene representation instead of 2D denoising.

---

## Constraint 1: view direction `d` enters late

<img src="../../textbook/figures/ls-nerf-ray.svg" class="media-shot" style="max-height: 135px;" alt="camera ray marching through a translucent blob with seven sample points and network F(p, d)">

- **one network per scene** (~600,000 weights), queried at **every sample along every ray**
- **crucial architectural split**: density `σ(p)` depends on **position `p` ONLY**; color `c(p, d)` adds view direction `d` only in a tiny branch at the end
- **why?** if density could depend on `d`, a surface could be solid from Camera A and transparent from Camera B, letting the network cheat with a separate billboard per photo!
- restricting `σ` to `p` forces **one shared 3D geometry** while still allowing moving glossy highlights

Note: A classic example of encoding physical 3D priors directly into network wiring.

---

## Constraint 2: positional encoding cures neural blur

Feed raw `(x, y, z)` coordinates into a small MLP and it bends only slow, smooth curves, turning sharp leaf edges into fog! NeRF first lifts every coordinate into **Fourier waves**:

<div class="def"><span class="tag">Definition (positional encoding)</span>

```text
   γ(p)  =  ( sin πp, cos πp,  sin 2πp, cos 2πp,  … )
```

- p: one coordinate (x, y, or z); γ (gamma): encoded feature vector; π (pi): 3.14159…
- frequencies double: NeRF uses **10** bands for position `p`, **4** bands for direction `d`

</div>

- nearby points agree in slow waves and differ sharply in fast waves, letting the MLP place a crisp **edge** (same cosine-basis idea as L16!)
- **tradeoff**: too few frequencies -> blurry fog; too many -> fits noise between photos and **flickers** in novel views

Note: Direction gets only 4 bands because specular highlights vary smoothly with viewing angle, whereas scene geometry has razor-sharp edges.

---

### 3. Differentiable rendering foundations (interleaved with the math)

<small>(~22 min)</small>

Note: We now have a function F(p, d) = (c, sigma) for every 3D point. How do we turn that 3D field into a 2D pixel color, and do it differentiably so gradients can train F from photos?

---

## From pixel to camera ray, then volume compositing

Every pixel `(u, v)` of a posed photo defines a **camera ray** (our viewing lecture's projection `V, P` run backwards; image rows count down while camera `y` counts up). March along the ray in steps `δ`, query `F(p_i, d)` at each sample, and composite front to back:

<div class="def"><span class="tag">Definition (volume rendering; HW8 `renderRay`)</span>

```text
   αᵢ  =  1 − exp(−σᵢ δ)
   Tᵢ  =  (1 − α₁)(1 − α₂) ⋯ (1 − αᵢ₋₁)
   C   =  Σ Tᵢ αᵢ cᵢ
```

- i: samples nearest to farthest; σᵢ, cᵢ: sample density and color; δ (delta): step length
- αᵢ (alpha): sample opacity (fraction of arriving light stopped); exp(x) = eˣ
- Tᵢ: transmittance (share of ray still unblocked at sample i); C: pixel color; Σ (capital sigma): sum over i

</div>

- read `C` aloud: **what is left of the ray (`Tᵢ`) × how much this sample stops (`αᵢ`) × its color (`cᵢ`)**

Note: This is HW8's renderRay function! Front-to-back alpha compositing from the texturing lecture, now driven by continuous volume density.

---

## Occlusion without a depth buffer

<div class="problem-card"><b>Volume compositing</b><p>αᵢ = 1 − exp(−σᵢ δ),  Tᵢ = Π(1 − αⱼ),  C = Σ Tᵢ αᵢ cᵢ</p><p>HW8 5-sample check: C = (0.791, 0.217, 0.226),  T(end) = 0.0672</p></div>

<img src="../../textbook/figures/ls-volume-render.svg" class="media-shot" style="max-height: 245px;" alt="transmittance stepping down from 1 to 0.07 across five samples with weights peaking on the dense red samples">

- a dense sample drives transmittance `T` toward **zero**: everything behind it gets multiplied by almost zero
- **no z-buffer, no surface sorting**: occlusion emerges automatically from the running product!
- sample weights sum to `1 − T(end)`; the leftover `T(end)` sees the **background**

Note: Walk the five samples: empty air, faint gray haze, two dense red samples that drop T to 0.0672, and a blue sample behind that barely shows.

---

## Interleaved math 1: why store density `σ`, not opacity `α`?

Sampling the same physical cloud more finely must **not** make it more opaque:

```text
   σ = 4:   one step of δ = 0.2   →  α = 1 − exp(−0.8) = 0.551
            two steps of δ = 0.1  →  α = 1 − exp(−0.4) = 0.330 each
            combined opacity      →  1 − (1 − 0.330)²  = 0.551     (exact match!)
```

- **density `σ`** is a physical property of the material; **opacity `α`** depends on both material **and** step length `δ`
- storing `σ` with `1 − exp(−σ δ)` keeps fine passes consistent with coarse passes!

**Two free bonuses from the compositing weights `Tᵢ αᵢ`:**
- **background rule**: `pixel = C + T(end) · background` (mismatched white vs. black background paints a gray **halo** onto the object!)
- **depth for free**: weighted average `Σ (Tᵢ αᵢ) zᵢ` gives a **linear** depth map (exactly what L18's ControlNet wants!)

Note: Connects opacity invariance, background halos, and linear depth maps cleanly on one slide.

---

## Interleaved math 2: thin surfaces and coarse-to-fine sampling

<img src="../../textbook/figures/ls-thin-surface.svg" class="media-shot" style="max-height: 205px;" alt="thin leaf between coarse ray samples either missed completely or overshot to full opacity">

- **pitfall**: coarse samples straddling a thin leaf **miss** it completely; a sample landing inside treats it as filling the whole step -> **flicker** as the camera moves!
- **fix 1 (jitter)**: divide the ray into bins and pick one random depth per bin each step (L10 jittered sampling)
- **fix 2 (coarse-to-fine)**: run a cheap **64-sample** coarse pass to locate where weights `Tᵢ αᵢ` spike, then place **128 fine samples** there (L13 **importance sampling**!)

Note: Connects directly to antialiasing jitter and path-tracing importance sampling from earlier in the quarter.

---

### 4. Training, blind spots, and NeRF's targeted fixes

<small>(~14 min)</small>

Note: Put the differentiable ray march inside gradient descent, inspect what fails, and see the three landmark papers that each repaired one weakness.

---

## Training: run the ray march backwards

Every line of volume rendering (`F`, `exp`, products, sums) is **differentiable**:

```text
   for each training step:
     pick a random batch of pixels across all posed photos
     cast each pixel's ray, march coarse + fine samples, composite color C
     loss = mean((C − photo_pixel)²)         # plain RGB MSE; no 3D labels!
     loss.backward(); optimizer.step()        # gradients carve 3D surfaces
```

- nobody tells the network where surfaces lie: placing density where rays from many cameras intersect is the **only** way to match all photos at once
- **density is a trade**: raising `σᵢ` steals weight from every sample behind `i`

Note: Notice how simple the loss is: ordinary RGB squared error on training pixels, with gradients flowing backward through the volume compositing rule.

---

## What training cannot see (NeRF's blind spots)

- **unseen regions -> floaters**: any space no training ray crossed is unconstrained by the loss and fills with wisps of floating density
- **moving objects / shifting light -> smears**: photos contradict each other on one static scene
- **lighting is baked in**: move a lamp and nothing changes (addressed in Lecture 20)
- **the speed wall**: evaluating a 600,000-weight MLP 192 times per pixel costs **1 to 2 days** of training and **~30 seconds** per `800 × 800` frame!

Note: That speed wall (30 seconds per frame because every pixel evaluates a 600k-weight MLP 192 times!) directly motivates the next two sections.

---

## Three targeted NeRF follow-ups

<img src="../../lectures/L19-learned-scenes/figures/mip-cone.svg" class="media-shot" style="max-height: 175px;" alt="thin NeRF ray aliases on stripes while widening Mip-NeRF cone averages across them">

| paper | weakness attacked | core idea |
| --- | --- | --- |
| **Instant-NGP** (Müller et al. 2022) | 1 to 2 day training | move capacity from MLP into **multiresolution hash grids** + tiny MLP (empty corners don't fight collisions) -> **minutes**! |
| **Mip-NeRF & 360** (Barron et al. 2021, 2022) | shimmer & unbounded outdoor sky | encode a widening **cone** (prefilters high frequencies!) + squeeze far space (`>10` units in outer 5% shell; **57 %** lower MSE) |
| **NeuS** (Wang et al. 2021) | foggy density, bad meshes | store **signed distance** (SDF, 0 on surface) instead of raw density -> crisp surface for marching cubes |

Note: Each follow-up attacks one specific row of our opening rubric: speed, anti-aliasing/unboundedness, and clean surface extraction.

---

### 5. Flipping the representation: 3D Gaussian splatting

<small>(~26 min)</small>

Note: Even with Instant-NGP, ray marching still evaluates hundreds of samples per pixel. What if we keep differentiable photo optimization, drop the neural network completely, and go BACK to explicit primitives and a rasterizer?

---

## 3D Gaussian splatting (3DGS): back to explicit primitives!

**3DGS** (Kerbl et al. 2023) keeps *"optimize from photos"* and drops the slow ray-marched MLP. The scene is **millions of translucent 3D ellipsoids** (Gaussians), each storing:

```text
   center μ (mu)        3 numbers    where the blob sits in 3D
   shape Σ (cov)        3 + 4        3 scales s and a rotation quaternion q (valid ellipsoid for any weights!)
   opacity              1 number     how solid the blob is
   SH color             48 numbers   view-dependent color (spherical harmonics, degree 3)
   ───────────────────  ───────────
   total per splat:     59 numbers   (81 % of memory is view-dependent color, NOT geometry!)
```

- **render by rasterization, not ray marching**: project each 3D blob to a 2D screen ellipse, sort by depth, blend front to back -> **real-time 100+ fps**!
- **zero neural networks at render time**: literally our course's projection & rasterization pipeline with fuzzy blobs instead of triangles!

Note: Emphasize that 81% of a splat's memory is spherical-harmonic color (degree 0 = 3 matte numbers, degree 1 = 12, degree 3 = 48 highlights), which is why splat compression attacks SH coefficients first.

---

## Projecting a 3D splat to the screen (HW8 `projectSplat`)

<img src="../../textbook/figures/ls-splat-projection.svg" class="media-shot" style="max-height: 130px;" alt="splat 1, 2, and 3 sigma ellipses at depth 2 solid and depth 4 dashed at half size">

<div class="def"><span class="tag">Definition (splat projection in camera space; HW8 `projectSplat`)</span>

```text
   Σ  = M Mᵀ,   M = R · diag(s)
   J  = [ f/z   0     −f·x/z² ]       Σ′ = J Σ Jᵀ = [ a  b ]
        [ 0     f/z   −f·y/z² ]                     [ b  c ]
   center (f·x/z, f·y/z);   m = (a + c)/2;   h = √(((a − c)/2)² + b²)
   radii √(m + h), √(m − h);   angle ½ · atan2(2b, a − c)
```

- s: scales; R: camera-space rotation; t = (x, y, z): center (z > 0); f: focal length; J: pinhole Jacobian
- Σ: 3D covariance; Σ′: 2×2 screen covariance (entries a, b, c); long radius first; worked HW8 splat: **40.11, 10.00 px** at **30.0°**

</div>

- twice as far away (`z`: 2 -> 4) halves every screen radius; long thin ellipses draw sharp edges and twigs!

Note: Walk through why we store scale s and rotation R instead of raw Σ: any unconstrained optimizer values still guarantee a valid symmetric positive-definite ellipsoid Σ = M Mᵀ.

---

## Tiles, GPU sort, and blending (HW8 `compositeSplats`)

- add a **0.3 px² floor** so sub-pixel splats never vanish; bin 3-radius ellipses into **16×16 tiles**
- key every `(splat, tile)` by **(tile ID, center depth)** and run **one GPU sort per frame**; walk front to back and stop early when `T ≈ 0`:

<img src="../../lectures/L19-learned-scenes/figures/splat-row.svg" class="media-shot" style="max-height: 125px;" alt="three colored splats along one pixel row composited front to back at u = 0.45">

<div class="def"><span class="tag">Definition (splat blending; HW8 `compositeSplats`)</span>

```text
   αₖ  =  opacityₖ · exp(−(u − μₖ)² / (2 sₖ²))       C  =  Σ Tₖ αₖ cₖ
```

- k: splats front to back; u: pixel; μₖ, sₖ: center and spread; αₖ: falloff opacity; Tₖ: remaining transmittance; cₖ: color

</div>

Note: Exact same compositing law C = Σ Tₖ αₖ cₖ as NeRF! Only the sample changed: a handful of rasterized Gaussians instead of 192 MLP queries.

---

## Two splatting pitfalls: popping and zooming out

**Pitfall 1: popping when sort order flips** (two overlapping splats, red & green, each `α = 0.7`):

```text
   red in front:    red weight = 0.70,   green weight = (1 − 0.7) × 0.7 = 0.21   → mostly RED
   green in front:  green weight = 0.70, red weight   = 0.21                     → mostly GREEN
```

- sorting uses **splat centers**, not per-pixel depth: turn the camera slightly and centers swap -> pixel **jumps** red to green in one frame!

**Pitfall 2: zooming out (Mip-Splatting):**
- zoom far out and splats shrink below the fixed **0.3 px² floor** -> thin twigs turn **fat and overly bright**
- **Mip-Splatting** (Yu et al. 2023) ties smoothing to the training photos' sampling rate (the splat counterpart of Mip-NeRF's cones)

Note: Both pitfalls come straight from rasterization shortcuts: center-depth sorting causes popping on overlapping translucent blobs, and a fixed screen-space floor over-widens distant thin twigs.

---

## Training a splat scene: adaptive density control

3DGS **grows and shrinks** primitives during optimization (~30,000 steps, **under 1 hour**):

- **init & loss**: one splat per COLMAP point; L1 pixel error + **SSIM** (structural similarity)
- **prune + opacity reset**: delete transparent splats; reset opacities near zero periodically so floaters must re-earn their place

<img src="../../lectures/L19-learned-scenes/figures/clone-split.svg" class="media-shot" style="max-height: 155px;" alt="small Gaussian under high pull is cloned along gradient; large Gaussian is split into two smaller Gaussians">

- **high screen gradient**: **small** (`≤ 1 %` scene) -> **clone**; **large** -> **split** into two smaller splats (bonsai ends at **~240,000 splats**)

Note: Raising spherical harmonic degree gradually (0 -> 1 -> 2 -> 3) prevents early training from faking wrong geometry with view-dependent color shifts.

---

### 6. Meshes back out, evaluation, and stepping back

<small>(~14 min)</small>

Note: Close the loop against our opening rubric: how do we get a mesh back for a game engine, how do we score learned scenes quantitatively, and how do Mesh, NeRF, 3DGS, and Diffusion all fit together?

---

## Getting a triangle mesh back: marching cubes and 2DGS

Game engines still want triangles, UVs, and physics colliders:

<img src="../../textbook/figures/ls-marching-squares.svg" class="media-shot" style="max-height: 155px;" alt="marching squares extracting segments across 22 crossed cells of a two-blob density field">

- **marching cubes** (Lorensen & Cline 1987; marching squares in 2D): evaluate a density or NeuS signed-distance field on a grid, compare 8 corners to a threshold (256 cube cases), emit triangles (ambiguous faces can leave **cracks**; raw NeRF fog has no clean threshold)
- **2D Gaussian splatting** (2DGS, Huang et al. 2024): flatten every splat into a **2D disk** with an explicit **surface normal** and exact ray-disk intersection -> slightly lower RGB score, **dramatically cleaner meshes**!

Note: NeuS (for fields) and 2DGS (for splats) are exact twins: both constrain fuzzy volume primitives onto thin surfaces so mesh extraction succeeds.

---

## Evaluation: PSNR, SSIM, LPIPS, and the speed leap

| metric (on held-out test views) | what it measures | better |
| --- | --- | --- |
| **PSNR** (peak signal-to-noise ratio, dB) | per-pixel squared error (log scale) | higher |
| **SSIM** (structural similarity) | local luminance, contrast, correlation | higher |
| **LPIPS** (perceptual patch similarity) | deep feature distance (human eyes) | lower |

**Mip-NeRF 360 benchmark** (Kerbl et al. 2023):
- **Mip-NeRF 360**: `27.69 dB` · `48 hours` training · **`0.06 fps`**
- **3D Gaussian Splatting**: `27.21 dB` · `41 minutes` training · **`134 fps`** · `734 MB`
- a `0.48 dB` PSNR gap (~12 % MSE) traded for **>2,000× faster rendering**!

Note: Unlike diffusion (no reference photo -> FID), learned scenes HAVE ground-truth held-out photos, so direct paired image metrics (PSNR, SSIM, LPIPS) apply.

---

## Choosing a 3D representation: mesh vs. NeRF vs. 3DGS

| | triangle mesh | NeRF | 3D Gaussian splatting |
| --- | --- | --- | --- |
| **scene is** | vertices, triangles, textures, PBR | neural field `F(p, d)` | list of 3D Gaussians |
| **created by** | artist, or scan + cleanup | photos + hours/day | photos + <1 hour |
| **rendered by** | rasterizer / ray tracer | ray march (~192 MLP calls/px) | rasterizer of sorted splats |
| **lighting** | computed; **relightable** | baked into color | baked into color |
| **editing & size** | vertex/node editable; few MB | hard to edit; few MB | coarse splat edits; **hundreds of MB** |

- **rule of thumb**: authored/editable/relightable asset -> **mesh**; real-time captured place -> **3DGS**; compact neural field / inverse-rendering prior -> **NeRF / NeuS**

Note: Score every column directly against our opening four-property rubric!

---

## The big contrast: learned scene vs. learned image

```text
   LEARNED SCENE (NeRF, 3DGS)              LEARNED IMAGE (Diffusion, L17-L18)
   ──────────────────────────              ──────────────────────────────────
   one real place, from its photos         all images, from a web archive
   exact movable camera (V and P)          no 3D camera, no persistent scene
   renders NEW VIEWS of the same place     invents NEW THINGS
   function of 3D point p (a field)        function of noisy image x_t (a denoiser)
   trained via differentiable renderer     trained by denoising MSE
```

- **where they meet**: **Score Distillation** (L18/L20: image model trains a 3D scene) and **ControlNet** (L18: scene's depth buffer steers an image model)
- **neither replaces the pipeline**: 3DGS literally rasterizes with your `V` and the Jacobian of your `P`!

Note: This contrast organizes the entire last two weeks of CSS 551 and sets up L20 (Generative 3D, Video, Neural Rendering, and VR).

---

## Quick check 1: what training never saw

A room is reconstructed as a NeRF from photos that never looked behind the sofa. What appears behind the sofa in a novel view?

<div class="pi-options">
<div><b>A.</b> A smooth continuation of the sofa, since neural networks are smooth.</div>
<div><b>B.</b> Empty space, since density defaults to zero wherever no ray hit.</div>
<div><b>C.</b> A training error, since every 3D point must be seen by at least one camera.</div>
<div><b>D.</b> Whatever density is convenient, such as floaters, since no photo constrains it.</div>
</div>

Note: Answer: D. Training loss only checks rays passing through the captured photos; unconstrained regions accumulate floaters.

---

## Quick check 2: when two splats swap depth order

Two overlapping translucent splats (red and green, each `α = 0.7`) sit at nearly the same depth. As the camera turns slightly, their centers swap order. What does the viewer see?

<div class="pi-options">
<div><b>A.</b> Popping: the pixel jumps abruptly from mostly red to mostly green in one frame.</div>
<div><b>B.</b> A smooth blend between red and green, since Gaussians have soft edges.</div>
<div><b>C.</b> Nothing changes: front-to-back blending gives the same color in either order.</div>
<div><b>D.</b> A hole, because both splats are culled when their depths match.</div>
</div>

Note: Answer: A. Center-depth sorting flips weights from (0.70, 0.21) to (0.21, 0.70) in a single frame.

---

## Wrap & reading

- **NeRF** represents a 3D scene as a smooth function `F(p, d) = (c, σ)` rendered by differentiable volume compositing `C = Σ Tᵢ αᵢ cᵢ`
- **3D Gaussian splatting** keeps photo optimization and returns to explicit rasterized primitives (`V`, Jacobian of `P`, sorted front-to-back blending) -> **134 fps** real-time viewing
- Both share the same compositing math (`renderRay`, `projectSplat`, `compositeSplats` in **HW8**) and leave **relighting** and **inventing new 3D assets** open for **Lecture 20**!

- **Read**: <a href="../textbook/learned-scenes.html">Learned Scenes (Sketch v2)</a> · **Due**: HW8, Fri Dec 11, 11:59 PM · **Quiz 8**: Thu Dec 10 to Sun Dec 13

Note: Close cleanly with the two core takeaways and logistics.
