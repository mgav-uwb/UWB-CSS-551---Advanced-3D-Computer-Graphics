<!--
  CSS 551 · L19 SKETCH v3 (Visual-First Overhaul):
  Learned Scenes (NeRF & 3D Gaussian Splatting).
  Same conceptual lens as L17/L18:
    1. End goals, desirable properties, live bonsai demo (gsplat), and camera poses
    2. What function IS a 3D scene? (NeRF F(p, d) = (c, σ), direction late, positional encoding + visual fits)
    3. Differentiable rendering: rays, volume compositing (HW8), live Volume Lab demo, thin surfaces & coarse-to-fine
    4. Training, floaters visual, and NeRF's targeted fixes (Instant-NGP + NeuS visual, Mip-NeRF cone)
    5. Flipping the representation: 3DGS (primitives, visual projection, tiles/sort/blend, popping visual, SH breakdown, clone/split)
    6. Meshes back out (marching cubes, 2DGS visual), evaluation, Mesh vs NeRF vs 3DGS, Scene vs Image, Quick Checks

  reveal.js: FLAT deck ("---" only); Note: speaker notes; plain unicode math;
  zero em-dashes or en-dashes; never two "_" on one line outside code/backticks.
-->

<span class="sketch-pill">Draft Sketch v3 · Visual-First</span>

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 19: Learned Scenes (NeRF and 3D Gaussian Splatting)**

> Flip the rendering arrow: ordinary photographs of a real place go in, and a re-renderable 3D scene comes out, with no artist modeling a single triangle.

<small>Autumn 2026 · Tue 5:45 to 7:45 PM (in person) · Dr. Marcel Gavriliu · <a href="../index.html">Sketch Studio</a> · <a href="../textbook/learned-scenes.html">Chapter Sketch</a></small>

Note: L19 uses the same conceptual flow as L17 and L18: open with the goal, properties, and live 240,000-splat bonsai demo up front; ask what function represents a 3D scene; build differentiable volume rendering interactively in Volume Lab; diagnose NeRF's blind spots and fixes; flip to explicit rasterizable 3D Gaussians; and close with mesh extraction, evaluation, and the contrast against diffusion.

---

## Tonight's arc

1. **Goals, properties & live example**: inverse rendering, the live 240,000-splat bonsai, and camera poses
2. **What function is a 3D scene?**: NeRF `F(p, d) = (c, σ)`, why direction enters late, and positional encoding
3. **Differentiable rendering**: rays, volume compositing (HW8), **live Volume Lab**, and thin surfaces
4. **Training & NeRF fixes**: ray convergence vs. floaters, the speed wall, Instant-NGP, Mip-NeRF, and NeuS
5. **Back to explicit primitives (3DGS)**: projection, tile-sort and blend (HW8), popping, spherical harmonics, clone/split
6. **Meshes, evaluation & synthesis**: marching cubes, 2DGS, PSNR/SSIM/LPIPS, Mesh vs. NeRF vs. 3DGS, Scene vs. Image

<small>Reading: <a href="../textbook/learned-scenes.html">Learned Scenes (Sketch v2)</a> · Live comparison: <a href="../../lectures/L19-learned-scenes/index.html">current L19</a></small>

Note: Highlight how this directly answers L18's closing limitation: image diffusion had no 3D scene or movable camera; learned scenes put V and P back at the center.

---

### 1. Goals, desirable properties, and live example

<small>(~10 min)</small>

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

Note: Contrast with L17 and L18: diffusion learned all images from an archive with no camera; inverse rendering learns one real place from its own photos, with an exact movable camera.

---

## Desirable properties of a learned scene

| property | what we want in practice | what failure looks like |
| --- | --- | --- |
| **photorealistic views** | crisp edges, thin leaves, view-dependent glossy highlights | blurry fog, shimmering aliases, flat matte colors |
| **3D consistency** | every viewpoint agrees on one solid geometry | floating wisps ("floaters"), ghostly smears |
| **real-time speed** | fast capture-to-scene and interactive **60+ fps** rendering | 2-day training and 30 seconds per frame |
| **engine usability** | exportable triangle meshes, editable objects, relightable materials | fog trapped in a network with baked-in lighting |

- NeRF nailed property 1, hit walls on properties 3 and 4, and motivated **Instant-NGP**, **NeuS**, and **3D Gaussian splatting**

Note: Keep this four-row rubric in mind: every architectural twist tonight attacks one row of this table.

---

<!-- .slide: class="demo-full" -->

## Destination example: a real learned scene, live

<div class="cockpit" data-demo="gsplat" data-controls="fov"><pre class="viz-fallback">  a real 3D Gaussian Splatting scene rendered live: ~240,000 translucent
  3D Gaussians projected and blended in your browser. Drag fov (field of view);
  click to orbit and fly. Notice soft translucent leaves: no triangle mesh, no textures.

  Scene: "bonsai" from Mip-NeRF 360 (Barron et al., CVPR 2022, Google Research);
  3D Gaussian .splat reconstruction by dylanebert (huggingface.co/datasets/dylanebert/3dgs).
  See media/gsplat/ATTRIBUTION.md.</pre></div>

Note: Fly around the bonsai right at minute 5. Point out the soft, translucent edges on the leaves and twigs: zero triangles, zero artist-authored textures, reconstructed purely from photographs. Drag fov to show perspective scaling across 240,000 ellipses in real time. Then ask: how do you go from 200 phone photos to this?

---

## Prerequisite: camera poses first (structure from motion)

**Structure from motion** (COLMAP, Schönberger & Frahm 2016) matches features across photos to solve for **every camera's pose** `(R, t)` and a sparse 3D point cloud:

<img src="../../lectures/L19-learned-scenes/figures/sfm-triangulation.svg" class="media-shot" style="max-height: 150px;" alt="wide-baseline rays intersect sharply with tiny uncertainty; narrow-baseline rays smear depth">

- **triangulation**: wide baselines locate corners sharply; nearly parallel rays smear depth
- **capture**: 100 to 300 static photos at 2 to 3 heights, locked exposure; mirrors and blank walls defeat matching
- **bad poses create blur that no training fixes**

Note: Every learned-scene paper takes camera poses for granted, yet COLMAP pose accuracy sets a hard ceiling on reconstruction quality.

---

### 2. What function represents a 3D scene? (NeRF)

<small>(~12 min)</small>

Note: Apply the L17 lens: a neural network is a smooth function approximator y = f_theta(x). If a scene has no triangles, what function is a 3D scene?

---

## What function is a 3D scene? (NeRF)

A neural network approximates `y = f_θ(x)`. Outputting `F(p) = color` alone fails empty space and view-dependent highlights. **NeRF** (Mildenhall et al. 2020) outputs both **color `c`** and **density `σ`**:

<div style="display:flex; gap:14px; align-items:center;"><div style="flex:0 0 46%; font-size:0.8em;">

<div class="def"><span class="tag">Neural radiance field</span>

```text
   F(p, d)  =  (c, σ)
```

- `p = (x, y, z)`: 3D position
- `d`: viewing direction
- `c`: RGB color; `σ`: density (0 in air)

</div>

- one ~600K-weight MLP per scene
- training carves 3D structure purely from multi-view photo agreement

</div><div style="flex:1 1 54%; text-align:center;">
<img src="../../media/history/paper-nerf-commons.jpg" class="media-shot" style="width:100%; max-height:255px;" alt="NeRF pipeline diagram: 5D input (x, y, z, theta, phi) into MLP producing color and density, volume rendered along camera rays, compared against ground-truth photo via rendering loss">
<small class="credit">Mildenhall et al., NeRF (2020) · MIT license · via Wikimedia Commons</small>
</div></div>

Note: Walk left to right across the pipeline diagram: (a) march rays through 3D space, (b) query the MLP for (RGB, density), (c) composite into a pixel color, (d) compare to the real photo and backpropagate.

---

## Constraint 1: view direction `d` enters late

<img src="../../textbook/figures/ls-nerf-ray.svg" class="media-shot" style="max-height: 165px;" alt="camera ray marching through a translucent blob with seven sample points and network F(p, d)">

- **architectural split**: density `σ(p)` depends on **position `p` only**; color `c(p, d)` adds viewing direction `d` only in a tiny branch at the end
- **why?** if density could depend on `d`, a surface could be solid from Camera A and invisible from Camera B, letting the network cheat with a separate billboard per photo
- restricting `σ` to `p` forces **one shared 3D geometry** while still allowing glossy highlights that move with the eye

Note: A classic example of encoding physical 3D priors directly into network wiring.

---

## Constraint 2: positional encoding cures neural blur

<div style="display:flex; gap:14px; align-items:center;"><div style="flex:0 0 50%; font-size:0.78em;">

Feed raw `(x, y, z)` into a small MLP and it learns only slow smooth curves, turning sharp edges into fog. NeRF first lifts every coordinate into **Fourier waves**:

<div class="def"><span class="tag">Positional encoding</span>

```text
   γ(p) = (sin πp, cos πp, sin 2πp, cos 2πp, …)
```

- frequencies double: **10** bands for position `p`, **4** bands for direction `d`

</div>

- **tradeoff**: too few frequencies -> blurry fog; too many -> fits noise between photos and **speckles** in novel views

</div><div style="flex:1 1 50%; text-align:center;">
<img src="../../textbook/figures/nn-coordnet-sigma.png" class="media-shot" style="width:100%; max-height:230px;" alt="Fourier-feature fits at frequency scale 1 (blurry), 6 (crisp edges), and 48 (noisy speckle)">
<small>Too low (σ = 1): blur · right scale (σ = 6): crisp · too high (σ = 48): speckle</small>
</div></div>

Note: Same cosine-basis idea as L16. Direction gets only 4 bands because specular highlights vary smoothly with viewing angle, whereas scene geometry has sharp edges.

---

### 3. Differentiable volume rendering

<small>(~18 min)</small>

Note: We now have a function F(p, d) = (c, sigma) for every 3D point. Turn that 3D field into a 2D pixel color differentiably, then explore it live in Volume Lab.

---

## Camera rays and volume compositing (HW8 `renderRay`)

Each pixel `(u, v)` defines a **3D camera ray** (L09 `V` and `P` backwards). March in steps `δ`, query `F(p_i, d) = (c_i, σ_i)`, and composite front to back:

<div class="def"><span class="tag">Volume rendering (HW8 `renderRay`)</span>

```text
   αᵢ = 1 − exp(−σᵢ δ),    Tᵢ = Π_{j<i}(1 − αⱼ),    C = Σ Tᵢ αᵢ cᵢ
```

- `i`: nearest to farthest; `σᵢ, cᵢ`: density and color; `δ`: step length; `αᵢ`: opacity; `Tᵢ`: remaining transmittance

</div>

- read `C` aloud: **what is left of the ray (`Tᵢ`) × what this sample stops (`αᵢ`) × its color (`cᵢ`)**; leftover `T(end)` sees the background
- storing **density `σ`** makes `1 − exp(−σδ)` step-size invariant: two half-steps block the same light as one full step

Note: This single compositing law C = Σ Tᵢ αᵢ cᵢ is shared by NeRF and 3DGS. Expected surface depth also falls out for free as Σ (Tᵢ αᵢ) zᵢ.

---

## Occlusion without a depth buffer

<div class="problem-card"><b>Volume compositing</b><p>αᵢ = 1 − exp(−σᵢ δ),  Tᵢ = Π(1 − αⱼ),  C = Σ Tᵢ αᵢ cᵢ</p><p>HW8 5-sample check: C = (0.791, 0.217, 0.226),  T(end) = 0.0672</p></div>

<img src="../../textbook/figures/ls-volume-render.svg" class="media-shot" style="max-height: 245px;" alt="transmittance stepping down from 1 to 0.07 across five samples with weights peaking on the dense red samples">

- a dense sample drives transmittance `T` toward **zero**: everything behind it is multiplied by almost zero
- **no z-buffer, no surface sorting**: occlusion emerges automatically from the running product
- **background pitfall**: mismatching white vs. black training background paints a permanent gray **halo** onto silhouettes

Note: Walk the five samples: empty air, faint gray haze, two dense red samples that drop T to 0.0672, and a blue sample behind that barely shows.

---

<!-- .slide: class="demo-full" -->

## Interactive lab: volume rendering along a ray

<div class="cockpit" data-demo="volume-lab"><pre class="viz-fallback">  Interactive Volume Lab: drag Gaussian density bumps along a ray and watch
  opacity α, transmittance T, weights w = Tα, and the composited pixel update live.
  Switch topics to test step-size invariance (Opacity and step), thin-leaf miss
  and coarse-to-fine sampling (Samples), NeuS SDF spikes (Surface), and a clickable 3D volume.</pre></div>

Note: Live walkthrough: (1) One ray: drag a red bump's height up to sigma = 80 and watch the blue sample behind vanish as T drops to 0. (2) Opacity and step: confirm two half-slabs block the exact same fraction as one slab. (3) Samples: shift a thin leaf by 0.02 and watch it flip from invisible to opaque, then switch to coarse-to-fine.

---

## Thin surfaces and coarse-to-fine sampling

<div style="display:flex; gap:12px; align-items:center;">
<div style="flex:1 1 50%; text-align:center;"><img src="../../textbook/figures/ls-thin-surface.svg" class="media-shot" style="width:100%; max-height:195px;" alt="thin leaf between coarse ray samples either missed completely or overshot to full opacity"></div>
<div style="flex:1 1 50%; text-align:center;"><img src="../../textbook/figures/ls-hierarchical.svg" class="media-shot" style="width:100%; max-height:195px;" alt="coarse weights converted to a distribution placing dense fine samples right on the surface"></div>
</div>

- **pitfall**: coarse uniform samples straddling a thin leaf **miss** it completely; landing inside treats it as filling the whole step -> **flicker** as the camera moves
- **jitter** (L10 stratified sampling): pick one random depth per bin each step
- **coarse-to-fine** (L13 importance sampling): run **64** cheap coarse samples to find where weights `Tᵢ αᵢ` spike, then place **128** fine samples right on the surface

Note: Connects directly to antialiasing jitter (L10) and Monte Carlo importance sampling (L13).

---

### 4. Training, blind spots, and NeRF's targeted fixes

<small>(~14 min)</small>

Note: Put the differentiable ray march inside gradient descent, inspect what fails, and see the three landmark papers that repaired NeRF's weaknesses.

---

## Training from photos, and what training cannot see

<img src="../../lectures/L19-learned-scenes/figures/nerf-floaters.svg" class="media-shot" style="max-height: 205px;" alt="left: three cameras intersect on sofa front locking solid surface; right: unseen space behind sofa fills with floaters">

- every line of `renderRay` is differentiable: pick random photo pixels, march rays, minimize **plain RGB MSE** (`(C − photo)²`) with **no 3D labels**
- **blind spots**: unseen space fills with **floaters**; moving objects become smears; **lighting is baked in**
- **the speed wall**: querying a 600K-weight MLP 192 times per pixel costs **1 to 2 days** to train and **~30 seconds** per `800 × 800` frame

Note: That speed wall directly motivates both NeRF's follow-ups and 3D Gaussian splatting.

---

## NeRF fixes: hash grids (Instant-NGP) and surfaces (NeuS)

<img src="../../lectures/L19-learned-scenes/figures/hash-grid-neus.svg" class="media-shot" style="max-height: 215px;" alt="left: Instant-NGP coarse and fine grids hashed into a table feeding a tiny MLP; right: fuzzy NeRF density vs crisp NeuS SDF zero crossing">

- **Instant-NGP** (Müller et al. 2022): move capacity into a multiresolution **hash table** + **tiny MLP**; because most 3D space is empty, surface corners win shared slots -> training drops from **days to minutes**
- **NeuS** (Wang et al. 2021): replace fuzzy density with a **signed distance function (SDF)** so opacity concentrates on `SDF = 0` -> clean surface extraction

Note: Instant-NGP solves speed via a spatial data structure; NeuS solves geometry extraction by replacing fog with a signed distance zero-crossing.

---

## Original results: Instant-NGP and NeuS

<img src="../../media/papers/paper-instant-ngp-teaser.jpg" class="media-shot" style="max-height: 215px; width: auto; border-radius: 6px;" alt="Instant-NGP four-panel teaser: gigapixel painting, SDF statue, NeRF fox, and neural cloud trained in seconds">
<small class="credit">Instant-NGP (Müller et al., SIGGRAPH 2022) · gigapixel image, SDF, NeRF, and neural volume trained in seconds · fair use for teaching</small>

<img src="../../media/papers/paper-neus-teaser.jpg" class="media-shot" style="max-height: 185px; width: auto; border-radius: 6px;" alt="NeuS comparison on bamboo planter: reference photo, over-smoothed IDR, noisy NeRF density, and crisp NeuS surface">
<small class="credit">NeuS (Wang et al., NeurIPS 2021) · SDF-guided volume rendering extracts clean occluded geometry · fair use for teaching</small>

Note: Show the real paper outputs side by side: Instant-NGP demonstrates one hash-grid architecture across 2D images, 3D SDFs, NeRFs, and volumes in seconds; NeuS shows why replacing foggy NeRF density with an SDF eliminates the crusty inner walls of the bamboo planter.

---

## NeRF fix for aliasing: cones and contraction (Mip-NeRF 360)

A pixel sees a widening **cone**, not an infinitely thin ray, so scenes trained close up **shimmer** when viewed from far away:

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 56%; text-align:center;"><img src="../../lectures/L19-learned-scenes/figures/mip-cone.svg" class="media-shot" style="max-width:100%; width:auto; max-height:200px;" alt="thin NeRF ray aliases on stripes while widening Mip-NeRF cone averages across them"></div>
<div style="flex:1 1 44%; text-align:center;"><img src="../../media/papers/paper-mipnerf360-teaser.jpg" class="media-shot" style="max-width:100%; width:auto; max-height:210px; border-radius:6px;" alt="Mip-NeRF 360 unbounded outdoor garden table and vase rendering"><small class="credit">Mip-NeRF 360 (Barron et al., CVPR 2022) · garden scene · fair use</small></div>
</div>

- **Mip-NeRF** (Barron et al. 2021): encodes a Gaussian **region** inside the cone; frequencies finer than the pixel footprint **fade out** automatically (L12 prefiltering)
- **Mip-NeRF 360** (Barron et al. 2022): contracts unbounded outdoor space so detail allocates as `1/d` like a depth buffer (**57 % lower MSE**)

Note: Connects directly to mipmapping (L12) and perspective 1/z depth resolution (L09). Point out the garden table and vase: we will see this exact benchmark scene again when we extract a mesh with 2DGS.

---

### 5. Flipping the representation: 3D Gaussian splatting

<small>(~22 min)</small>

Note: Even with Instant-NGP, ray marching still evaluates hundreds of samples per pixel. Keep differentiable photo optimization, drop the neural network completely, and return to explicit primitives and a rasterizer.

---

## 3D Gaussian splatting (3DGS): back to explicit primitives

**3DGS** (Kerbl et al. 2023) keeps *"optimize from photos"* and drops the ray-marched MLP. The scene is **millions of translucent 3D ellipsoids**:

<img src="../../media/history/paper-3dgs.png" class="media-shot" style="max-height: 185px;" alt="3D Gaussian splatting pipeline: SfM points initialized as 3D Gaussians, projected and rasterized by a tile renderer with adaptive density control">
<small class="credit">Kerbl et al., 3D Gaussian Splatting (2023) · CC BY 4.0</small>

- each Gaussian stores: center `μ` (3), scale `s` (3), rotation quaternion `q` (4), opacity (1), and view-dependent color (48) = **59 floats**
- **render by rasterization, not ray marching**: project each 3D ellipsoid to a 2D screen ellipse, sort by depth, blend front to back -> **real-time 100+ fps**, zero neural network at render time

Note: Literally our course's project-and-rasterize pipeline with fuzzy translucent ellipsoids in place of triangles.

---

## Projecting a 3D ellipsoid to a 2D screen ellipse (HW8 `projectSplat`)

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 54%; font-size:0.8em;">

- transform center `μ` into camera space with `V` and project `(f·x/z, f·y/z)` as in L09
- **local perspective approximation**: linearize projection near the splat (`Σ′ = J Σ Jᵀ`) to map the 3D ellipsoid to a 2D screen ellipse
- **scales as `1/z`**: doubling depth (`z: 2 -> 4`) halves every screen radius (solid vs. dashed ellipses)
- **why store `(s, q)` instead of a raw 3×3 matrix `Σ`?** any gradient step on `(s, q)` stays a valid ellipsoid; unconstrained steps on `Σ` break symmetry or flip negative

</div><div style="flex:1 1 46%; text-align:center;">
<img src="../../textbook/figures/ls-splat-projection.svg" class="media-shot" style="width:100%; max-height:245px;" alt="splat 1, 2, and 3 sigma ellipses at depth 2 solid and depth 4 dashed at half size">
<small>Exact Jacobian &amp; eigen-radius formulas: HW8 spec and supplement</small>
</div></div>

Note: Keep the intuition visual: 3D ellipsoid -> local pinhole Jacobian -> 2D screen ellipse shrinking as 1/z. Students implement the exact 2x2 eigen-radius formula in HW8 projectSplat.

---

## Sort and blend: the exact same compositing law (HW8 `compositeSplats`)

- bin 3-radius screen ellipses into **16×16 tiles**, sort `(tile ID, center depth)` once per frame on the GPU, walk front to back and stop early when `T ≈ 0`:

<img src="../../lectures/L19-learned-scenes/figures/splat-row.svg" class="media-shot" style="max-height: 145px;" alt="three colored splats along one pixel row composited front to back at u = 0.45">

<div class="def"><span class="tag">Splat blending (HW8 `compositeSplats`)</span>

```text
   αₖ  =  opacityₖ · exp(−(u − μₖ)² / (2 sₖ²))       C  =  Σ Tₖ αₖ cₖ
```

- `k`: splats front to back; `u`: pixel; `μₖ, sₖ`: center and spread; `αₖ`: Gaussian falloff opacity; `Tₖ`: remaining transmittance

</div>

Note: Exact same compositing law C = Σ Tₖ αₖ cₖ as NeRF. Only the samples changed: a handful of rasterized Gaussians instead of 192 MLP queries.

---

## Pitfall: popping when center-depth order flips

<img src="../../lectures/L19-learned-scenes/figures/splat-popping.svg" class="media-shot" style="max-height: 215px;" alt="frame t red center closer yields mostly red; frame t+1 after 2 degree turn green center swaps in front yielding abrupt jump to mostly green">

- the fast GPU sort orders splats by **center depth**, not per-pixel depth
- rotate the camera 2° and two centers swap order -> the pixel **jumps** in one frame (shimmer on overlapping thin leaves)
- **zooming out**: a fixed `0.3 px²` screen floor makes distant twigs fatten and brighten (**Mip-Splatting** fixes this with 3D prefiltering)

Note: Direct consequence of trading per-pixel depth tests for one global per-frame center sort.

---

## Where the memory goes: spherical harmonics (SH)

<img src="../../lectures/L19-learned-scenes/figures/splat-memory-sh.svg" class="media-shot" style="max-height: 205px;" alt="59 floats bar showing 48 floats (81 percent) are spherical harmonics color, plus matte, directional, and glossy spheres for SH degrees 0, 1, and 3">

- each splat stores smooth directional patterns on the sphere (the cosine-basis idea from L16, on view directions)
- **48 of 59 floats (81 % of file size)** are view-dependent color, not geometry
- training ramps degree `0 -> 1 -> 2 -> 3` gradually so wrong early geometry cannot hide behind wild color shifts

Note: This is why 3DGS compression research attacks spherical harmonics first: quantizing or pruning SH bands slashes file sizes dramatically.

---

## Training a splat scene: adaptive density control

3DGS **grows and shrinks** primitives during optimization (~30,000 steps, **under 1 hour**):

- **init & loss**: one splat per COLMAP point; L1 pixel error + **SSIM** (structural similarity)
- **prune + opacity reset**: delete near-transparent splats; periodically reset opacities near zero so floaters must re-earn their place

<img src="../../lectures/L19-learned-scenes/figures/clone-split.svg" class="media-shot" style="max-height: 160px;" alt="small Gaussian under high pull is cloned along gradient; large Gaussian is split into two smaller Gaussians">

- **high screen gradient**: **small** (`≤ 1 %` scene) -> **clone**; **large** -> **split** into two smaller splats (bonsai ends at **~240,000 splats**)

Note: A large screen-space position gradient signals that one blob is being pulled in two directions because it cannot fit its region alone.

---

### 6. Meshes back out, evaluation, and synthesis

<small>(~14 min)</small>

Note: Close the loop against our opening rubric: how do we get a mesh back for a game engine, how do we score learned scenes quantitatively, and how do Mesh, NeRF, 3DGS, and Diffusion all fit together?

---

## From fields and splats back to meshes: marching cubes & 2DGS

<div style="display:flex; gap:12px; align-items:center;">
<div style="flex:1 1 48%; text-align:center;"><img src="../../textbook/figures/ls-marching-squares.svg" class="media-shot" style="width:100%; max-height:175px;" alt="marching squares extracting segments across 22 crossed cells of a two-blob density field"><small>Marching cubes (1987): threshold grid cells into triangles</small></div>
<div style="flex:1 1 52%; text-align:center;"><img src="../../lectures/L19-learned-scenes/figures/3dgs-vs-2dgs.svg" class="media-shot" style="width:100%; max-height:175px;" alt="puffy 3DGS ellipsoids bulging off a curved surface vs flat 2DGS surfels with explicit normals hugging it"><small>2DGS (Huang et al. 2024): flat disks with normals hug surfaces</small></div>
</div>

- **marching cubes**: turns an implicit field (ideally a **NeuS** SDF, not foggy NeRF density) into triangles, followed by L11 edge-collapse simplification
- **2D Gaussian splatting (2DGS)**: flattens 3D ellipsoids into zero-thickness disks with explicit normals -> slightly lower RGB score, **dramatically cleaner depth maps and extracted meshes**

Note: NeuS and 2DGS are exact twins: both constrain volumetric primitives onto thin surfaces so mesh extraction succeeds cleanly.

---

## Original results: 2DGS turns splats into clean meshes

<img src="../../media/papers/paper-2dgs-teaser.jpg" class="media-shot" style="max-height: 295px; border-radius: 6px;" alt="2DGS paper teaser on the garden table scene: 2D disks with color and normals, rendered radiance field and surface normals, and clean extracted triangle mesh">
<small class="credit">2D Gaussian Splatting (Huang et al., SIGGRAPH 2024) · garden scene · fair use for teaching</small>

- notice the **exact same garden table** from Mip-NeRF 360: flattening 3D ellipsoids into 2D surfels yields sharp surface normals (bottom) and a clean engine-ready triangle mesh (right)

Note: Direct visual callback to the Mip-NeRF 360 garden figure we saw earlier. Students can see the 2D disks themselves on the left, the smooth rendered radiance and normals in the middle, and the clean gray triangle mesh on the right.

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
- a `0.48 dB` PSNR gap (~12 % MSE) traded for **>2,000× faster rendering**

Note: Unlike diffusion (no reference photo -> FID), learned scenes have ground-truth held-out photos, so paired image metrics (PSNR, SSIM, LPIPS) apply directly.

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

Note: Score every column directly against our opening four-property rubric.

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
- **neither replaces the pipeline**: 3DGS rasterizes with your `V` and the Jacobian of your `P`

Note: This contrast organizes the last two weeks of CSS 551 and sets up L20 (Generative 3D, Video, Neural Rendering, and VR).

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

## Quick check 2: why 3DGS re-sorts every frame

When the camera orbits an opaque triangle mesh, the GPU does not re-sort the triangles. Why must a 3D Gaussian splatting renderer re-sort its splats whenever the camera moves?

<div class="pi-options">
<div><b>A.</b> Splats have no 3D positions until projected, so the depth buffer cannot test them.</div>
<div><b>B.</b> Splats are semi-transparent and alpha-blended in order; the depth buffer only keeps the single nearest opaque fragment.</div>
<div><b>C.</b> Sorting lets the rasterizer cull back-facing ellipsoids before evaluating spherical harmonics.</div>
<div><b>D.</b> Splats move in world space when the camera rotates, so their bounding boxes change.</div>
</div>

Note: Answer: B. Front-to-back alpha compositing is order-dependent, whereas opaque z-buffering is order-independent.

---

## Wrap & reading

- **NeRF** represents a 3D scene as a smooth function `F(p, d) = (c, σ)` rendered by differentiable volume compositing `C = Σ Tᵢ αᵢ cᵢ`
- **3D Gaussian splatting** keeps photo optimization and returns to explicit rasterized primitives (`V`, Jacobian of `P`, sorted front-to-back blending) -> **134 fps** real-time viewing
- Both share the same compositing math (`renderRay`, `projectSplat`, `compositeSplats` in **HW8**) and leave **relighting** and **inventing new 3D assets** open for **Lecture 20**

- **Read**: <a href="../textbook/learned-scenes.html">Learned Scenes (Sketch v2)</a> · **Due**: HW8, Fri Dec 11, 11:59 PM · **Quiz 8**: Thu Dec 10 to Sun Dec 13

Note: Close cleanly with the two core takeaways and logistics.
