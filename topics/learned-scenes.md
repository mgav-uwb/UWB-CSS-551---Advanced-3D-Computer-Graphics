<!--
  CSS 551 · L19 topic deck (topics/learned-scenes.md), promoted from sketch/L19-learned-scenes/L19-sketch.md on 2026-12-08.
  reveal.js: FLAT deck ("---" only); "Note:" speaker notes; MathJax via lib/deck-math.js.
-->

### 1. The goal, and a learned scene live

<small>(~8 min)</small>


---

## The goal: flip the rendering arrow (inverse rendering)

Traditional 3D graphics runs **forward**, from geometry to images: an artist authors geometry and lights, and the pipeline projects them into pixels. Tonight runs the arrow the other way:

```text
   forward rendering:   3D scene (meshes, materials, lights)  ──render──▶  image
   inverse rendering:   many ordinary photographs             ──optimize──▶  re-renderable 3D scene
```

- **novel-view synthesis**: recover a 3D representation from photos of a real place, then render it from camera positions nobody photographed
- instead of an artist placing vertices, **gradient descent** adjusts the scene until its renders match the photos
- two methods: **NeRF** (neural radiance fields, 2020) and **3D Gaussian splatting** (3DGS, 2023)


---

## Desirable properties of a learned scene

| property | what we want in practice | what failure looks like |
| --- | --- | --- |
| **photorealistic views** | crisp edges, thin leaves, glossy highlights that move with the eye | blurry fog, shimmer, flat matte colors |
| **3D consistency** | every viewpoint agrees on one geometry | floating wisps ("floaters"), smears |
| **real-time speed** | capture to scene in minutes; **60+ fps** (frames per second) viewing | days of training, seconds per frame |
| **engine usability** | exportable meshes, editable objects, relightable materials | lighting baked into the colors |

- NeRF delivers row 1 and struggles with rows 3 and 4; 3DGS was designed around row 3


---

<!-- .slide: class="demo-full" -->

## A real learned scene, live

<div class="cockpit" data-demo="gsplat" data-controls="fov,orbit,elev"><pre class="viz-fallback">  a real 3D Gaussian Splatting scene rendered live: ~240,000 translucent
  3D Gaussians projected and blended in your browser. Drag fov (field of view);
  click to orbit and fly. The leaves are soft translucent blobs: no triangle mesh, no textures.

  Scene: "bonsai" from Mip-NeRF 360 (Barron et al., CVPR 2022, Google Research);
  3D Gaussian .splat reconstruction by dylanebert (huggingface.co/datasets/dylanebert/3dgs).
  See media/gsplat/ATTRIBUTION.md.</pre></div>


---

### 2. Building blocks

<small>(~15 min)</small>


---

## Cameras and rays

- a camera **pose** is a rotation and a position `$(R, t)$`; with the projection it gives L09's `$V$` and `$P$`
- run `$V$` and `$P$` backwards: every pixel becomes **one 3D ray**, an origin (the camera center) and a direction `$\mathbf{d}$`
- a pixel's color is whatever light arrives along its ray; a learned scene must explain **every ray of every photo**
- the same point seen by several cameras lies on several rays: where they **cross**, the photos pin it down


---

## Poses from photos: structure from motion (SfM)

Rays need **where every camera stood**; SfM recovers it from the photos alone:

1. **detect and match features**: distinctive keypoints in each photo, found again in overlapping photos
2. **estimate camera poses**: solve for each photo's rotation and position `$(R, t)$`
3. **triangulate and bundle-adjust**: intersect matched rays into a **sparse 3D point cloud**, then jointly nudge all poses and points until every point reprojects onto its keypoints
4. **hand off**: the poses define every training ray; 3DGS (section 5) also starts its blobs at the sparse points

- the standard tool is **COLMAP** (Schönberger and Frahm 2016); on large or unordered photo sets it can take longer than training itself


---

## Where SfM fails, and how to capture for it

<img src="../../lectures/L19-learned-scenes/figures/sfm-triangulation.svg" class="media-shot" style="max-height: 170px;" alt="wide-baseline rays intersect sharply with tiny uncertainty; narrow-baseline rays smear depth">

- **triangulation**: rays from far-apart cameras cross sharply; nearly parallel rays smear depth
- **feature-poor scenes**: blank walls, repeated patterns, mirrors and motion blur give no reliable matches, so poses go wrong
- **capture**: 100 to 300 photos of a static scene from 2 to 3 heights, with overlap and exposure locked
- **wrong poses blur the result, and no amount of training repairs them**


---

## Front-to-back compositing: one law for both methods

Along a ray, samples `$i = 1, 2, \dots$` come nearest first. Each has an opacity `$\alpha_i$` (alpha, 0 to 1: how much light it stops) and a color `$\mathbf{c}_i$`:

<div class="def"><span class="tag">Compositing law</span>

<div class="tex" role="img" aria-label="Tᵢ = Π over j less than i of (1 − αⱼ),  C = Σ Tᵢ αᵢ cᵢ + T_end · background">
\[ T_i = \prod_{j \lt i} (1 - \alpha_j), \qquad C = \sum_i T_i\, \alpha_i\, \mathbf{c}_i \; + \; T_{\text{end}} \cdot \text{background} \]
</div>

- `$T_i$`: transmittance, the light still left when the ray reaches sample `$i$` (Π, capital pi, is a product; Σ, capital sigma, a sum)

</div>

- read `$C$` aloud: **what is left (`$T_i$`) × what this sample stops (`$\alpha_i$`) × its color (`$\mathbf{c}_i$`)**
- **NeRF** gets its samples by marching through a field; **3DGS** gets them from sorted splats; the sum is the same


---

## Occlusion without a depth buffer

<img src="../../textbook/figures/ls-volume-render.svg" class="media-shot" style="max-height: 260px;" alt="transmittance stepping down from 1 to 0.07 across five samples with weights peaking on the dense red samples">

- a dense sample drives `$T$` toward **zero**, so everything behind it is multiplied by almost zero
- **no z-buffer**: occlusion comes out of the running product, **provided the samples are in ray order**; a march along the ray produces them in order for free, while splats must be **sorted** (section 5)
- HW8's five-sample check: `$C = (0.791, 0.217, 0.226)$`, `$T_{\text{end}} = 0.0672$`


---

## Fitting through a differentiable renderer

Both methods store the scene in parameters `$\theta$` (theta) and choose them so that rendering reproduces the photos:

<div class="tex" role="img" aria-label="theta star = argmin over theta of the sum over photos k of the error between render(theta, camera k) and photo k">
\[ \theta^{*} = \arg\min_{\theta} \sum_{k} \operatorname{error}\big(\operatorname{render}(\theta, \text{camera}_k),\ \text{photo}_k\big) \]
</div>

- `$\text{camera}_k$`, `$\text{photo}_k$`: the SfM pose and its photo; `$\operatorname{error}$`: how far the rendered pixels are from the photo's
- `$\operatorname{render}$` is **differentiable**: each pixel's error has a derivative with respect to every parameter that touched it, so gradient descent (Adam, L15) can move them
- **no 3D labels**: only photos that must agree where their rays cross
- **NeRF**: `$\theta$` = a network's weights; **3DGS**: `$\theta$` = the splats themselves


---

### 3. NeRF: the scene as a function

<small>(~18 min)</small>


---

## What function is a 3D scene? (NeRF)

**NeRF** (neural radiance field, Mildenhall et al. 2020) stores a scene as a function `$F$`, learned from photos alone:

<div style="display:flex; gap:14px; align-items:center;"><div style="flex:0 0 46%; font-size:0.8em;">

<div class="def"><span class="tag">Neural radiance field</span>

<div class="tex" role="img" aria-label="F(p, d) = (c, σ)">
\[ F(\mathbf{p}, \mathbf{d}) = (\mathbf{c}, \sigma) \]
</div>

- `$F$`: an MLP (multilayer perceptron), about 600,000 weights (the figure's `$F_\theta$`, θ (theta) for the weights)
- `$\mathbf{p} = (x, y, z)$`: a point in the scene (world coordinates)
- `$\mathbf{d}$`: the ray's direction at `$\mathbf{p}$`, a unit vector (in the figure, two angles)
- `$\mathbf{c}$`: RGB (red, green, blue) color leaving `$\mathbf{p}$` along the ray
- `$\sigma$` (sigma): density, light stopped per unit length: 0 in air

</div>

</div><div style="flex:1 1 54%; text-align:center;">
<img src="../../media/history/paper-nerf-commons.jpg" class="media-shot" style="width:100%; max-height:255px;" alt="NeRF pipeline diagram: 5D input (x, y, z, theta, phi) into MLP producing color and density, volume rendered along camera rays, compared against ground-truth photo via rendering loss">
<small class="credit">Mildenhall et al., NeRF (2020) · MIT license · via Wikimedia Commons</small>
</div></div>


---

## Constraint 1: density must not depend on the view direction

<img src="../../textbook/figures/l19-density-direction.svg" class="media-shot" style="max-height: 250px;" alt="left: one orange blob seen by cameras A, B and C; right: two crossed cards, each solid only to camera A or camera B, and a third camera C looking through both">

- **left**: density `$\sigma(\mathbf{p})$` depends on **position only**, so every camera sees the same solid
- **right**: if density could depend on `$\mathbf{d}$`, each photo could get its own card; A and B match their photos, and a new camera C sees nonsense
- color `$\mathbf{c}(\mathbf{p}, \mathbf{d})$` may still depend on `$\mathbf{d}$` (a highlight moves with the eye), so `$\mathbf{d}$` enters only in a small branch at the end of the network


---

## How the network enforces it: two branches

<img src="../../textbook/figures/l19-nerf-branches.svg" class="media-shot" style="max-height: 190px;" alt="position p enters an 8-layer density branch that outputs density sigma and a feature vector h; h and the view direction d enter a small color branch that outputs the RGB color c">

<div class="tex" role="img" aria-label="(σ, h) = F_σ(p),   c = F_c(h, d)">
\[ (\sigma, \mathbf{h}) = F_{\sigma}(\mathbf{p}), \qquad \mathbf{c} = F_{\mathbf{c}}(\mathbf{h}, \mathbf{d}) \]
</div>

- **density branch** `$F_{\sigma}$`: sees only the position `$\mathbf{p}$`; outputs `$\sigma$` and a feature vector `$\mathbf{h}$` describing the point. With no `$\mathbf{d}$` input, density **cannot** change when the camera moves
- **color branch** `$F_{\mathbf{c}}$`: combines `$\mathbf{h}$` with the direction `$\mathbf{d}$`, so a highlight or reflection can shift with the camera angle
- the color branch outputs only color: it can **tint** what the trunk decided, never move geometry


---

## Constraint 2: positional encoding sharpens edges

A small MLP fed raw `$x$` fits only slow, smooth curves. NeRF first lifts each coordinate into sines and cosines of doubling frequency, `$\gamma(x)$` (gamma):

<img src="../../textbook/figures/l19-posenc-fit.svg" class="media-shot" style="max-height: 240px;" alt="three fits of a 1D density with a slab and a narrow bump: raw x gives a smooth blur, an encoding with L = 4 fits both edges and the bump, and L = 6 on 48 noisy points passes through every point and wiggles between them">

- **raw `$x$`**: edges blur; **`$L = 4$` frequencies**: edges and the bump fit; **too many frequencies for the data**: every training point fits and the curve is wrong between them
- NeRF uses **10** frequencies for position and **4** for direction (highlights change slowly with angle)


---

## NeRF's samples: density along the ray (HW8 `renderRay`)

Step along each pixel's ray by `$\delta$` (delta); at each sample, call both branches, then turn density into opacity:

<div class="def"><span class="tag">Volume rendering (HW8 <code>renderRay</code>)</span>

<div class="tex" role="img" aria-label="pᵢ = o + i δ d; (σᵢ, hᵢ) = F_σ(pᵢ); cᵢ = F_c(hᵢ, d); αᵢ = 1 − exp(−σᵢ δ); then C = Σ Tᵢ αᵢ cᵢ">
\[ \mathbf{p}_i = \mathbf{o} + i\,\delta\,\mathbf{d}, \qquad (\sigma_i, \mathbf{h}_i) = F_{\sigma}(\mathbf{p}_i), \qquad \mathbf{c}_i = F_{\mathbf{c}}(\mathbf{h}_i, \mathbf{d}) \]
\[ \alpha_i = 1 - e^{-\sigma_i \delta}, \qquad \text{then} \qquad C = \sum_i T_i\, \alpha_i\, \mathbf{c}_i \]
</div>

- `$\mathbf{o}$`: the camera center; `$\mathbf{d}$`: the ray direction, the same for every sample on the ray; `$\sigma_i$` (sigma): density at sample `$i$`; the sum is the compositing law of the building blocks

</div>

- storing **density** rather than opacity makes the result independent of the step: two half-steps stop the same light as one full step
- about 192 samples per ray, each one call to both branches


---

<!-- .slide: class="demo-full" -->

## Volume Lab: one ray

<div class="cockpit" data-demo="volume-lab" data-controls="view:ray.march"><pre class="viz-fallback">  Volume Lab, "The march": density bumps along one ray, the samples, and for each
  sample its opacity α, the transmittance T still left, its weight T·α, and the
  composited pixel. Drag a bump's height and watch everything behind it fade.</pre></div>


---

### 4. Training NeRF

<small>(~12 min)</small>


---

## Training NeRF: random rays

- the fitting objective of the building blocks with `$\theta$` = the network's weights and `$\operatorname{error}$` = **plain RGB MSE** (mean squared error, `$(C - \text{photo})^2$`)
- each step: pick random pixels from all photos, march their rays, and push the error back through every `$\sigma_i$` and `$\mathbf{c}_i$` into the weights
- a point is pinned down only where rays from **several cameras** cross it and must agree
- sampling detail (coarse samples first, then more where the weights are large) is in the supplement


---

## Volume Lab's training: what is simplified

| real NeRF | Volume Lab |
| --- | --- |
| a 3D scene, photos with millions of pixels | a **flat 2D scene**; each "photo" is **one row of 48 pixels** |
| poses estimated by structure from motion | poses **known exactly** |
| a multilayer perceptron (MLP) with positional encoding | a **64 × 64 grid** of density and color, blended between cells |
| color depends on the view direction | **one color per cell**, the same from every direction |
| random batches of rays, hours on a GPU | **every ray every step**, seconds in the browser |
| real photos: noise, exposure, moving things | **noise-free** ray-traced photos |

- kept: the march and its sum `$C = \sum T_i\, \alpha_i\, \mathbf{c}_i$`, the loss against the photos, and Adam moving every number


---

<!-- .slide: class="demo-full" -->

## Training photos: one scene, sixteen cameras

<div class="cockpit" data-demo="volume-lab" data-controls="view:train.photos"><pre class="viz-fallback">  Volume Lab, Photos: a flat ray-traced scene (circles, a box, a mirror, a glass disc,
  one light) seen by 16 cameras on a ring; each photo is 48 pixels, each pixel one ray.
  The coverage map counts the training rays that see each node of the grid.</pre></div>


---

<!-- .slide: class="demo-full" -->

## Fit the field: run the march backwards, live

<div class="cockpit" data-demo="volume-lab" data-controls="view:train.fit"><pre class="viz-fallback">  Volume Lab, Fit the field: a 64 x 64 grid of density and color, rendered by the same
  sum as the one-ray slides and fit to the photos by Adam; the loss falls from 0.070
  to 0.00053 in 90 steps (11.5 dB to 33.3 dB on the training photos).</pre></div>


---

<!-- .slide: class="demo-full" -->

## A camera the training never used, live

<div class="cockpit" data-demo="volume-lab" data-controls="view:train.unseen"><pre class="viz-fallback">  Volume Lab, No photo reaches: drag a new camera around the ring. Full ring of 16:
  33.3 dB on the photos, 21.7 dB from new cameras. One side only: 20.7 dB near the
  photos, 10.8 dB from the far side; unseen nodes hold density where there is none.</pre></div>


---

## What training cannot see

<img src="../../lectures/L19-learned-scenes/figures/nerf-floaters.svg" class="media-shot" style="max-height: 220px;" alt="left: three cameras intersect on sofa front locking solid surface; right: unseen space behind sofa fills with floaters">

- **unseen space**: no ray checks it, so any density is allowed there, and **floaters** appear in new views
- **moving objects** become smears; **lighting is baked into the colors**, so the scene cannot be relit
- **the speed wall**: about 192 network queries per pixel: **1 to 2 days** to train, **about 30 seconds** per `800 × 800` frame
- follow-up papers cut training to minutes and sharpened surfaces (supplement); 3DGS removes the network instead


---

## The same idea in 3D: a ray-traced scene, learned

<img src="../../textbook/figures/ls-novel-views.png" class="media-shot" style="max-height: 360px;" alt="held-out views of a ray-traced scene with a mirror and a glass sphere: truth, the learned voxel grid, and the error, 22 to 24 dB">

- 48 ray-traced photos (96×96) of spheres, a box, a mirror and a glass ball; a voxel grid of density and color fit to them, as in the lab
- new views it never saw: 23.1 dB on average; errors sit on edges, the glass and the mirror


---

## Where no photo reaches, in 3D

<img src="../../textbook/figures/ls-one-sided.png" class="media-shot" style="max-height: 430px;" alt="photos from a 120 degree arc only: views swinging to the unseen side fall from 24.9 to 15.9 dB with fog and floaters, while a full ring stays near 23 dB">


---

<!-- .slide: class="demo-full" -->

## The learned grid, live: orbit to the side no photo saw

<div class="cockpit" data-demo="learned-grid" data-controls="az"><pre class="viz-fallback">  the grid of density and color fitted to the 48 ray traced photos, ray marched in your browser
  (a WebGL2 fragment shader reads an 80 x 48 x 80 volume texture; no network). Drag to orbit.

  Fit: one-sided arc (photos within 60 degrees of the front)
     azimuth   0 (seen side)    24.9 dB      full ring 23.1 dB
     azimuth 180 (unseen side)  15.9 dB      full ring 23.4 dB
  dB = peak signal-to-noise ratio (PSNR) against the ray traced truth, 128 x 128 pixels.

  Switch to Full ring, then to True render and Error, then press Mirror:
  both grids show a cloudy ball where the mirror sphere reflects a different picture from each direction.</pre></div>


---

## Reflections depend on where you look

<img src="../../textbook/figures/ls-view-dependent.png" class="media-shot" style="max-height: 400px;" alt="the mirror sphere from three directions: ray traced truth, the learned grid with one color per voxel, and with spherical harmonics color; both learned versions are blurred">

- a mirror shows a different picture from each direction; one color per voxel can only store an **average**: a cloudy ball
- color that varies with direction (spherical harmonics, as in 3DGS) helps about 1 dB; NeRF feeds the direction `$\mathbf{d}$` to the network for this reason


---

## Glass and mirror: no single color per point

<img src="../../textbook/figures/ls-glass-views.png" class="media-shot" style="max-height: 290px;" alt="close-ups of the glass ball and the mirror ball from four cameras round the ring: the true render changes with the camera, the learned grid and the fitted splats stay one blurry ball; peak signal-to-noise ratio under each column">

- photo fitting, like triangulation, assumes a point has **one color from every camera**; glass and mirrors break that
- grid and splats both fall back to an **average**: about 12 dB on the glass ball, 18 dB on the mirror, 24 to 25 dB elsewhere
- larger NeRF and 3DGS fits may instead build a false **virtual scene** behind the surface


---

### 5. Back to primitives: 3D Gaussian splatting

<small>(~20 min)</small>


---

## 3D Gaussian splatting (3DGS): back to explicit primitives

**3DGS** (Kerbl et al. 2023) keeps "optimize from photos" and drops the network. The scene is **millions of translucent 3D ellipsoids**:

<img src="../../media/history/paper-3dgs.png" class="media-shot" style="max-height: 185px;" alt="3D Gaussian splatting pipeline: SfM points initialized as 3D Gaussians, projected and rasterized by a tile renderer with adaptive density control">
<small class="credit">Kerbl et al., 3D Gaussian Splatting (2023) · CC BY 4.0</small>

- each Gaussian stores a center `$\mu$` (mu), a scale and a rotation (its ellipsoid), an opacity, and a view-dependent color: **59 numbers**, of which **48 are color**
- **rendered by rasterization**: project each ellipsoid to a screen ellipse, sort by depth, blend front to back: **100+ fps**, no network at render time


---

<!-- .slide: class="demo-full" -->

## 3DGS live: the bonsai, rasterized

<div class="cockpit" data-demo="gsplat" data-controls="fov,orbit,elev"><pre class="viz-fallback">  the bonsai again, now read as 3DGS: about 240,000 Gaussians, each projected to a
  screen ellipse, sorted by depth and blended front to back, every frame, in your browser.
  Drag fov: every ellipse rescales together. Fly close to a leaf: single splats show.

  Scene: "bonsai" from Mip-NeRF 360 (Barron et al., CVPR 2022, Google Research);
  3D Gaussian .splat reconstruction by dylanebert (huggingface.co/datasets/dylanebert/3dgs).
  See media/gsplat/ATTRIBUTION.md.</pre></div>


---

<!-- .slide: class="demo-full" -->

## 3DGS live: our scene as splats

<div class="cockpit" data-demo="gsplat-learned" data-controls="fov,orbit,elev"><pre class="viz-fallback">  the ray traced scene of the last two slides, as 19,791 fitted 3D Gaussians (a 0.6 MB .splat file)
  in the same viewer as the bonsai: each splat is projected to a screen ellipse, sorted by depth
  and blended front to back, every frame, in your browser.

  Fit to the same 48 photos as the grid: initialized at the grid's dense voxels (16.5 dB), then
  color, opacity, size and position refined by gradient descent (22.0 dB on the 8 held-out views;
  the grid scores 23.1 dB). Fly into the floor until single splats show; go round to the mirror ball.</pre></div>


---

## Projecting a splat: an ellipsoid becomes an ellipse (HW8 `projectSplat`)

<img src="../../textbook/figures/l19-splat-projection.svg" class="media-shot" style="max-height: 280px;" alt="left: side view of a camera, an image plane, and the same Gaussian at depth 2 and depth 4, whose shadows on the image plane differ by a factor of two; right: the two screen ellipses on the same pixel, the far one half the size">

- the center projects like any vertex (L09); the ellipsoid's outline projects to an **ellipse**
- **size ∝ 1/z**: the same splat twice as far away covers half the width on screen
- the exact formula is in the supplement and the HW8 spec


---

## Sort and blend: the same compositing law (HW8 `compositeSplats`)

<img src="../../lectures/L19-learned-scenes/figures/splat-row.svg" class="media-shot" style="max-height: 165px;" alt="three colored splats along one pixel row composited front to back at u = 0.45">

<div class="def"><span class="tag">Splat blending (HW8 <code>compositeSplats</code>)</span>

<div class="tex" role="img" aria-label="αₖ = opacityₖ · (Gaussian falloff at the pixel),  C = Σ Tₖ αₖ cₖ">
\[ \alpha_k = \text{opacity}_k \cdot (\text{Gaussian falloff at the pixel}), \qquad C = \sum_k T_k\, \alpha_k\, \mathbf{c}_k \]
</div>

- `$k$`: splats sorted front to back; `$T_k$`: light still left; stop early once `$T \approx 0$`

</div>

- the compositing law of the building blocks; only `$\alpha_k$` changed: a handful of sorted splats instead of about 192 network queries


---

## Pitfall: popping when two centers swap depth order

<img src="../../textbook/figures/l19-popping.svg" class="media-shot" style="max-height: 255px;" alt="red share of one pixel as the camera turns from minus 12 to 12 degrees: sorted by center depth it jumps from about 0.3 to 0.7 at 0 degrees; ray marching the same two Gaussians changes smoothly around 0.5">

- the fast sort orders splats by **center depth**, one depth per splat, not per pixel
- when two overlapping centers swap order, the pixel **jumps** in one frame (red line); a ray march through the same two Gaussians changes smoothly (green line)
- seen as shimmer on overlapping thin leaves as the camera moves


---

## Training 3DGS: the parameters are the scene

The same fitting objective, with no network: `$\theta$` is **every number of every splat** (center, scale, rotation, opacity, color).

- `$\operatorname{render}$` is project, sort, blend; each step renders a training view, compares, and Adam nudges every splat: too red gets less red, misplaced slides over
- `$\operatorname{error}$`: pixel difference plus **SSIM** (structural similarity): compares small windows of the two images for matching mean brightness, contrast and pattern (1 = identical), so it catches blur and lost texture that a per-pixel average forgives
- unlike a network's weights, every parameter **means something**: you can read the scene straight off `$\theta$`
- and the number of parameters can change during training (next slide)


---

## Training a splat scene: adaptive density control

3DGS **grows and prunes** splats during optimization (about 30,000 steps, under an hour):

- **start**: one splat per SfM point; same loss, pixel error plus SSIM
- **prune**: delete nearly transparent splats; periodically reset all opacities near zero so floaters must earn their place again

<img src="../../lectures/L19-learned-scenes/figures/clone-split.svg" class="media-shot" style="max-height: 170px;" alt="small Gaussian under high pull is cloned along gradient; large Gaussian is split into two smaller Gaussians">

- **a splat pulled hard by the loss**: if **small**, **clone** it (more coverage); if **large**, **split** it into two smaller ones (more detail); the bonsai ends at about 240,000 splats


---

### 6. Evaluation and choosing a representation

<small>(~12 min)</small>


---

## Evaluation: held-out photos, and the speed leap

| metric (on held-out test views) | what it measures | better |
| --- | --- | --- |
| **PSNR** (peak signal-to-noise ratio, dB) | per-pixel squared error, log scale | higher |
| **SSIM** (structural similarity) | local brightness, contrast, structure | higher |
| **LPIPS** (learned perceptual image patch similarity) | distance between a trained network's features, weighted to match human judgments | lower |

**Mip-NeRF 360 benchmark** (Kerbl et al. 2023):
- **Mip-NeRF 360**: `27.69 dB` · `48 hours` training · `0.06 fps`
- **3D Gaussian splatting**: `27.21 dB` · `41 minutes` training · `134 fps` · `734 MB`
- `0.48 dB` lower PSNR (about 12 % more squared error) for **over 2,000× faster rendering**


---

## Choosing a representation: mesh, NeRF, or 3DGS

<img src="../../textbook/figures/l19-three-representations.svg" class="media-shot" style="max-height: 150px;" alt="one leaf-shaped cross-section three ways: a polygon of vertices on the surface, a density field sampled along a ray, and a set of overlapping soft ellipses">

<div style="font-size:0.72em;">

| | triangle mesh | NeRF | 3DGS |
| --- | --- | --- | --- |
| **made by** | artist, or scan and cleanup | photos, hours to days | photos, under an hour |
| **rendered by** | rasterizer or ray tracer | ray march, ~192 queries/pixel | rasterizer of sorted splats |
| **lighting** | computed, **relightable** | baked into color | baked into color |
| **editing, size** | editable; a few MB | hard to edit; a few MB | coarse edits; **hundreds of MB** |

</div>

- authored, relightable asset: **mesh**; a real place in real time: **3DGS**; a surface to extract: **NeRF descendants**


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

- **where they meet**: score distillation (L18, L20: an image model trains a 3D scene) and ControlNet (L18: a scene's depth steers an image model)
- **neither replaces the pipeline**: 3DGS rasterizes with your `$V$` and a local approximation of your `$P$`

