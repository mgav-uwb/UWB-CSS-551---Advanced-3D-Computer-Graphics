<!--
  CSS 551 · L19 SKETCH v2 (Function-First Restructuring, Full 43-slide pacing):
  Learned Scenes (NeRF & 3D Gaussian Splatting).
  Same conceptual lens as L17/L18 Sketch v2:
    1. End goals, desirable properties, live destination example (gsplat bonsai), and capture prerequisite
    2. Neural nets as function approximators -> what function IS a 3D scene? (NeRF, pipeline, direction late, positional encoding)
    3. Differentiable rendering foundations interleaved with math (rays, volume compositing, density, background/depth, coarse-to-fine)
    4. Training, blind spots, and NeRF's targeted fixes (Instant-NGP, Mip-NeRF 360, NeuS)
    5. Flipping the representation: 3D Gaussian splatting (primitives, projection, tiles/sort/blend, popping, Mip-Splatting, SH color, training)
    6. Meshes back out (marching cubes, 2DGS), evaluation (PSNR/SSIM/LPIPS), Mesh vs NeRF vs 3DGS, Scene vs Image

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

<small>(~12 min)</small>

Note: Flip the forward graphics arrow, define what a good learned scene must deliver, fly around a real 3DGS capture before writing a single equation, and establish the camera-pose prerequisite.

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

## Prerequisite: camera poses first (structure from motion)

Before any learning begins, **structure from motion** (COLMAP, Schönberger & Frahm 2016) matches visual features across photos to solve for **every camera's pose** `(R, t)` and a sparse 3D point cloud:

<img src="../../lectures/L19-learned-scenes/figures/sfm-triangulation.svg" class="media-shot" style="max-height: 190px;" alt="wide-baseline rays intersect sharply with tiny uncertainty; narrow-baseline rays smear depth">

- **triangulation**: two cameras see the same corner; its 3D location sits where their rays meet (wide baseline = sharp; nearly parallel = smeared depth)
- every NeRF and splat scene starts from these poses; **bad poses create blur that no training fixes**

Note: Every learned-scene paper takes camera poses for granted, yet COLMAP pose accuracy sets a hard ceiling on reconstruction quality.

---

## Capturing a scene well (a practical checklist)

- **walk around** the subject: orbit at 2 to 3 heights (~100 to 300 photos) so neighboring photos overlap heavily and provide wide triangulation angles
- **lock exposure & white balance**: the scene learns one radiance per point and direction, so auto-exposure shifts read as contradictory colors
- **keep everything static**: a person walking through or leaves blowing in wind become **smears** or **floaters**
- **textured, matte surfaces match best**: mirrors, clear glass, and blank white walls defeat feature matching

Note: Each bullet on this checklist maps directly to one of the reconstruction failure modes we will diagnose later tonight.

---

### 2. What function represents a 3D scene? (NeRF)

<small>(~14 min)</small>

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

## NeRF's full pipeline at a glance

<img src="../../media/history/paper-nerf-commons.jpg" class="media-shot" style="max-height: 280px;" alt="NeRF pipeline diagram: 5D input (x, y, z, theta, phi) into MLP producing color and density, volume rendered along camera rays, compared against ground-truth photo via rendering loss">
<small class="credit">Mildenhall et al., NeRF (2020) · MIT license · via Wikimedia Commons</small>

- **one network per scene** (~600,000 weights), queried at **every sample along every ray**
- density is **zero in empty air** and large inside a solid surface: training carves 3D structure purely from multi-view photo agreement!

Note: Walk left to right across the pipeline diagram: (a) march rays through 3D space, (b) query the MLP for (RGB, density), (c) composite into a pixel color, (d) compare to the real photo and backpropagate.

---

## Constraint 1: view direction `d` enters late

<img src="../../textbook/figures/ls-nerf-ray.svg" class="media-shot" style="max-height: 155px;" alt="camera ray marching through a translucent blob with seven sample points and network F(p, d)">

- **crucial architectural split**: density `σ(p)` depends on **position `p` ONLY**; color `c(p, d)` adds viewing direction `d` only in a tiny branch at the end
- **why?** if density could depend on `d`, a surface could be solid from Camera A and invisible from Camera B, letting the network cheat with a separate billboard per photo!
- restricting `σ` to `p` forces **one shared 3D geometry** while still allowing glossy highlights that move with the eye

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

## The camera ray for a pixel

Every pixel `(u, v)` of every posed photo defines a **3D camera ray** starting at the camera center and passing through that pixel:

- it is CSS 551's viewing projection (`V` and `P`) **run backwards**: pixel offset from image center divided by focal length `f` gives a camera-space direction; camera pose turns it into world space
- image rows count **down** while camera `+y` counts **up**: one sign flip, matching our viewport transform
- during training, each batch draws random pixels across all photos; each pixel brings one ray and one target RGB color

Note: Direct bridge to L09 (Viewing): projection maps a 3D point to a pixel; ray generation maps a pixel back to the line of 3D points that could have lit it.

---

## Rendering a field: march and composite (HW8 `renderRay`)

March along the ray in steps `δ`, query `F(p_i, d) = (c_i, σ_i)` at each sample, and composite front to back:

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
- alpha compositing from the texturing lecture, run front to back!

Note: This is HW8's renderRay function. Every later method tonight (and 3DGS!) reuses this exact compositing law.

---

## Occlusion without a depth buffer

<div class="problem-card"><b>Volume compositing</b><p>αᵢ = 1 − exp(−σᵢ δ),  Tᵢ = Π(1 − αⱼ),  C = Σ Tᵢ αᵢ cᵢ</p><p>HW8 5-sample check: C = (0.791, 0.217, 0.226),  T(end) = 0.0672</p></div>

<img src="../../textbook/figures/ls-volume-render.svg" class="media-shot" style="max-height: 245px;" alt="transmittance stepping down from 1 to 0.07 across five samples with weights peaking on the dense red samples">

- a dense sample drives transmittance `T` toward **zero**: everything behind it gets multiplied by almost zero
- **no z-buffer, no surface sorting**: occlusion emerges automatically from the running product!
- sample weights sum to `1 − T(end)`; the leftover `T(end)` sees the background

Note: Walk the five samples: empty air, faint gray haze, two dense red samples that drop T to 0.0672, and a blue sample behind that barely shows.

---

## Interleaved math 1: why store density `σ`, not opacity `α`?

Sampling the same physical cloud more finely must **not** make it more opaque:

```text
   σ = 4:   one step of δ = 0.2   →  α = 1 − exp(−0.8) = 0.551
            two steps of δ = 0.1  →  α = 1 − exp(−0.4) = 0.330 each
            combined opacity      →  1 − (1 − 0.330)²  = 0.551     (exact match!)
```

<div class="problem-card"><b>The exponential opacity rule</b><p>α = 1 − exp(−σ δ)</p><p>σ: material density; δ: step length</p></div>

- **density `σ`** is a property of the **material**; **opacity `α`** depends on both material **and** step length `δ`
- storing `σ` lets a fine sampling pass add extra samples without darkening the scene!

Note: The exponential formula is literally the exact solution of constant absorption along a segment of length delta.

---

## Background behind the ray, and a depth map for free

Whatever transmittance `T(end)` survives past the last sample reveals the background behind the scene:

<div class="def"><span class="tag">Definition (background share & expected depth)</span>

```text
   pixel  =  C  +  T(end) · background
   depth  =  Σ (Tᵢ αᵢ) · zᵢ
```

- C: composited sample color; T(end): transmittance left at ray end; zᵢ: distance of sample i from camera

</div>

- **background pitfall**: NeRF's synthetic scenes train over white (`white_bkgd = True`); mismatching white vs. black paints a permanent gray **halo** onto object silhouettes!
- **depth for free**: the weights `Tᵢ αᵢ` peak right at the surface, so their weighted average `depth` is already **linear in distance**: ready for L18's ControlNet with no z-buffer conversion!

Note: Two practical takeaways from the exact same compositing weights.

---

## Interleaved math 2: thin surfaces and coarse-to-fine sampling

<img src="../../textbook/figures/ls-thin-surface.svg" class="media-shot" style="max-height: 205px;" alt="thin leaf between coarse ray samples either missed completely or overshot to full opacity">

- **pitfall**: coarse samples straddling a thin leaf **miss** it completely; a sample landing inside treats it as filling the whole step -> **flicker** as the camera moves!
- **fix 1 (jitter)**: divide the ray into bins and pick one random depth per bin each step (L10 jittered sampling)
- **fix 2 (coarse-to-fine)**: run a cheap **64-sample** coarse pass to locate where weights `Tᵢ αᵢ` spike, then place **128 fine samples** there (L13 **importance sampling**!)

Note: Connects directly to antialiasing jitter and path-tracing importance sampling from earlier in the quarter.

---

### 4. Training, blind spots, and NeRF's targeted fixes

<small>(~16 min)</small>

Note: Put the differentiable ray march inside gradient descent, inspect what fails, and walk through the three landmark papers that each repaired one weakness.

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

Note: Plain supervised RGB squared error on training pixels, with gradients flowing backward through the volume compositing rule.

---

## What training cannot see (NeRF's blind spots)

- **unseen regions -> floaters**: any space no training ray crossed is unconstrained by the loss and fills with wisps of floating density
- **moving objects / shifting light -> smears**: photos contradict each other on one static scene
- **lighting is baked in**: move a lamp and nothing changes (relighting is an open inverse problem in Lecture 20)
- **the speed wall**: evaluating a 600,000-weight MLP 192 times per pixel costs **1 to 2 days** of training and **~30 seconds** per `800 × 800` frame!

Note: That speed wall directly motivates both NeRF's follow-ups and 3D Gaussian splatting.

---

## NeRF fix 1: hash grids for speed (Instant-NGP)

**Instant-NGP** (instant neural graphics primitives, Müller et al. 2022) moves scene capacity **out of the big MLP into a lookup table**:

- multiresolution 3D grids store learned feature vectors; a point interpolates its 8 surrounding corners and feeds a **tiny MLP**
- fine grids have more corners than table entries, so corners **share** entries via a **hash**: why doesn't that break? Because almost all space is empty, so surface corners win every shared slot!
- a sample reads a few dozen numbers instead of 600,000 multiply-adds: training drops from **days to minutes**!

Note: One of the cleanest data-structure ideas in neural graphics: pair a sparse spatial hash table with a tiny neural decoder.

---

## NeRF fix 2: cones and contraction (Mip-NeRF & 360)

A pixel sees a widening **cone**, not an infinitely thin ray, so scenes trained close up **shimmer** when viewed from far away:

<img src="../../lectures/L19-learned-scenes/figures/mip-cone.svg" class="media-shot" style="max-height: 200px;" alt="thin NeRF ray aliases on stripes while widening Mip-NeRF cone averages across them">

- **Mip-NeRF** (Barron et al. 2021): encodes a Gaussian **region** inside the cone; frequencies finer than the pixel footprint **fade out** automatically (L10 prefiltering!)
- **Mip-NeRF 360** (Barron et al. 2022): contracts unbounded outdoor space (everything beyond distance `10` lands in the outer `5 %` shell, allocating detail as `1/d` like a depth buffer -> **57 % lower MSE**!)

Note: Connects directly to mipmapping (L11) and perspective 1/z depth resolution (L09).

---

## NeRF fix 3: surfaces instead of fog (NeuS)

A raw density field is **fog**: it has no crisp, unique surface boundary to turn into a mesh.

- **NeuS** (neural implicit surfaces, Wang et al. 2021) stores a **signed distance function (SDF)** instead of density: negative inside an object, **zero** on the surface, positive outside
- opacity is derived from the SDF so it concentrates in a **thin band** around zero; training gradually sharpens the band from fog into a crisp surface
- **result**: the surface sits cleanly at `SDF = 0`, ready for marching cubes mesh extraction!

Note: Remember NeuS as the neural-field twin of 2D Gaussian Splatting (coming up near the end).

---

### 5. Flipping the representation: 3D Gaussian splatting

<small>(~28 min)</small>

Note: Even with Instant-NGP, ray marching still evaluates hundreds of samples per pixel. What if we keep differentiable photo optimization, drop the neural network completely, and go BACK to explicit primitives and a rasterizer?

---

## 3D Gaussian splatting (3DGS): back to explicit primitives!

**3DGS** (Kerbl et al. 2023) keeps *"optimize from photos"* and drops the slow ray-marched MLP. The scene is **millions of translucent 3D ellipsoids**:

<img src="../../media/history/paper-3dgs.png" class="media-shot" style="max-height: 175px;" alt="3D Gaussian splatting pipeline: SfM points initialized as 3D Gaussians, projected and rasterized by a tile renderer with adaptive density control">
<small class="credit">Kerbl et al., 3D Gaussian Splatting (2023) · CC BY 4.0</small>

- each Gaussian stores: center `μ` (3), scale `s` (3), rotation quaternion `q` (4), opacity (1), and view-dependent color (48) = **59 numbers**
- **render by rasterization, not ray marching**: project each 3D blob to a 2D screen ellipse, sort by depth, blend front to back -> **real-time 100+ fps**, zero neural network at render time!

Note: Literally our course's project-and-rasterize pipeline with fuzzy translucent ellipsoids in place of triangles.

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

- twice as far away (`z`: 2 -> 4) halves every screen radius; storing `(s, q)` guarantees a valid ellipsoid for any optimizer step!

Note: Walk through why we store scale s and rotation q instead of raw Σ: unconstrained gradient steps on a raw 3x3 matrix could break symmetry or positive-definiteness.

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

## Pitfall 1: popping when the depth order flips

Two overlapping translucent splats (red and green, each `α = 0.7`) at nearly the same depth:

```text
                     red's weight            green's weight            pixel color
   red in front:     0.70                    (1 − 0.7) × 0.7 = 0.21    mostly RED
   green in front:   (1 − 0.7) × 0.7 = 0.21  0.70                      mostly GREEN
```

- the fast GPU sort orders splats by **center depth**, not per-pixel depth
- rotate the camera slightly and two centers swap order -> the pixel **jumps** abruptly from red to green in one frame!
- visible as shimmering flicker on overlapping thin surfaces; newer methods sort per pixel or per ray segment

Note: Direct consequence of trading per-pixel depth tests for one global per-frame center sort.

---

## Pitfall 2: zooming out, and Mip-Splatting

- every splat's screen footprint adds a fixed **0.3 px²** floor so tiny splats don't drop between pixel centers at training distance
- **zoom far out**: a splat's true projected area shrinks far below `0.3 px²`, so the floor dominates -> thin twigs and wires look **fat and overly bright**!
- **Mip-Splatting** (Yu et al. 2023) replaces the fixed screen floor with 3D smoothing tied to how finely the training photos sampled each region (the splat twin of Mip-NeRF's cones!)

Note: In the live bonsai demo, dragging fov very wide makes distant twigs noticeably brighter/thicker for this exact reason.

---

## View-dependent color: spherical harmonics

A glossy leaf looks different from different angles. Each splat stores smooth directional patterns (**spherical harmonics**: the cosine-basis idea on the sphere of directions):

| SH degree | numbers per splat (R, G, B) | what it can represent |
| --- | --- | --- |
| 0 | 3 | one flat matte color from every direction |
| 1 | 12 | broad directional shading |
| **3** | **48** | **glossy highlights** (3DGS default) |

- out of **59** floats per splat, **48 (81 % of memory!)** are view-dependent color, not geometry!
- training ramps degree `0 -> 1 -> 2 -> 3` gradually so wrong early geometry cannot hide behind wild view-dependent color shifts

Note: This is why 3DGS compression research attacks spherical harmonics first: quantizing or pruning SH bands slashes file sizes dramatically.

---

## Training a splat scene: adaptive density control

3DGS **grows and shrinks** primitives during optimization (~30,000 steps, **under 1 hour**):

- **init & loss**: one splat per COLMAP point; L1 pixel error + **SSIM** (structural similarity)
- **prune + opacity reset**: delete transparent splats; reset opacities near zero periodically so floaters must re-earn their place

<img src="../../lectures/L19-learned-scenes/figures/clone-split.svg" class="media-shot" style="max-height: 155px;" alt="small Gaussian under high pull is cloned along gradient; large Gaussian is split into two smaller Gaussians">

- **high screen gradient**: **small** (`≤ 1 %` scene) -> **clone**; **large** -> **split** into two smaller splats (bonsai ends at **~240,000 splats**)

Note: A large screen-space position gradient signals that one blob is being pulled in two directions because it cannot fit its region alone.

---

### 6. Meshes back out, evaluation, and stepping back

<small>(~16 min)</small>

Note: Close the loop against our opening rubric: how do we get a mesh back for a game engine, how do we score learned scenes quantitatively, and how do Mesh, NeRF, 3DGS, and Diffusion all fit together?

---

## From a field back to a mesh: marching cubes

A density or NeuS signed-distance field defines a surface **implicitly** (where the field crosses a threshold). **Marching cubes** (Lorensen & Cline 1987; marching squares in 2D) turns it into triangles:

<img src="../../textbook/figures/ls-marching-squares.svg" class="media-shot" style="max-height: 175px;" alt="marching squares extracting segments across 22 crossed cells of a two-blob density field">

- compare each grid cell's 8 corners to the threshold -> a 256-case table emits triangles along crossed edges
- **limits**: raw NeRF fog has no crisp threshold (floaters become stray shells); ambiguous cube faces can leave **cracks** unless resolved consistently

Note: Once extracted, classical mesh simplification (edge collapses from L11) reduces millions of marching-cubes triangles to engine-ready counts.

---

## Flat splats for surfaces: 2DGS

Standard 3D ellipsoids overlap as puffy volumes, producing lumpy extracted meshes. **2D Gaussian splatting** (2DGS, Huang et al. 2024) flattens every primitive into a **2D disk** (two scales + rotation, zero thickness):

- every disk carries an explicit **surface normal** (its rotation's third axis), so geometry hugs real surfaces instead of floating fog
- rendered by exact **ray-disk intersection** rather than the projected-ellipse approximation (which distorts big splats far off-axis)
- **tradeoff**: slightly lower raw RGB score than 3DGS, **dramatically cleaner depth maps and extracted meshes**!

Note: 2DGS is the exact splatting counterpart of NeuS: both constrain volume primitives onto thin surfaces so geometry extraction succeeds.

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
