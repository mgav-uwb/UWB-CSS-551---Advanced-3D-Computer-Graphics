<!--
  CSS 551 · L19 SKETCH v4 (cover less, explain clearly; 2026-12-07):
  Learned Scenes (NeRF and 3D Gaussian Splatting).
  Spine: one compositing law, C = Σ Tᵢ αᵢ cᵢ, shared by NeRF and 3DGS, both trained by matching photos.
    1. Goal, properties, live bonsai (gsplat), camera poses
    2. What function is a scene: F(p, d) = (c, σ); density ignores direction (figure); positional encoding (figure)
    3. Rendering a field: the ray and the composite (HW8); occlusion; Volume Lab view:ray.march
    4. Training: run the march backwards; Volume Lab Train (photos, fit, unseen); what training cannot see; 3D learned scene (novel views, one side, reflections)
    5. 3DGS: primitives; projection as a picture; sort and blend (HW8); popping (figure); adaptive density control
    6. Close: evaluation; three representations (figure + table); scene vs. image; two quick checks; wrap
    Supplement after the wrap: thin surfaces and coarse-to-fine, background and depth, the NeRF fixes, the
    projection formulas, tiles, Mip-Splatting, spherical harmonics, marching cubes and 2DGS.
  New computed figures: node tools/gen-lecture-figures-l19-visual.mjs -> textbook/figures/l19-*.svg

  reveal.js: FLAT deck ("---" only); Note: speaker notes; plain unicode math;
  zero em-dashes or en-dashes; never two "_" on one line outside code/backticks.
-->

<span class="sketch-pill">Draft Sketch v4 · Cover less, explain clearly</span>

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 19: Learned Scenes (NeRF and 3D Gaussian Splatting)**

> Flip the rendering arrow: ordinary photographs of a real place go in, and a re-renderable 3D scene comes out, with no artist modeling a single triangle.

<small>Autumn 2026 · Tue 5:45 to 7:45 PM (in person) · Dr. Marcel Gavriliu · <a href="../index.html">Sketch Studio</a> · <a href="../textbook/learned-scenes.html">Chapter Sketch</a></small>

Note: Tonight has one idea that carries both methods: a pixel's color is a running sum along its ray, C = Σ Tᵢ αᵢ cᵢ (Σ, capital sigma, is the sum). NeRF fills space with a function and samples it; 3D Gaussian splatting fills space with blobs and rasterizes them. Both are trained the same way: render, compare to a photo, adjust. The details of the follow-up papers are in the supplement after the wrap.

---

## Tonight's arc

1. **Goal**: inverse rendering and the live bonsai
2. **Building blocks**: cameras and rays, poses from SfM (structure from motion), the compositing law, fitting through a renderer
3. **NeRF**: the scene as a function `$F(\mathbf{p}, \mathbf{d}) = (\mathbf{c}, \sigma)$`, its samples along a ray (HW8), Volume Lab
4. **Training NeRF**: random rays, and what training cannot see
5. **3D Gaussian splatting**: projection, sort and blend (HW8), popping, growing and pruning splats
6. **Close**: evaluation, choosing a representation, scene vs. image

<small>Reading: <a href="../textbook/learned-scenes.html">Learned Scenes (Sketch v2)</a> · Live comparison: <a href="../../lectures/L19-learned-scenes/index.html">current L19</a></small>

Note: L18 ended on a limitation: image diffusion has no 3D scene and no movable camera. Tonight both come back: a learned scene is one real place, and the camera is the V and P matrices from L09.

---

### 1. The goal, and a learned scene live

<small>(~8 min)</small>

Note: State the inverse problem, list what a good answer must deliver, and fly around a real capture.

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

Note: Contrast with L17 and L18: diffusion learned from millions of unrelated images and has no camera; inverse rendering learns one real place from its own photos, with a camera we can move.

---

## Desirable properties of a learned scene

| property | what we want in practice | what failure looks like |
| --- | --- | --- |
| **photorealistic views** | crisp edges, thin leaves, glossy highlights that move with the eye | blurry fog, shimmer, flat matte colors |
| **3D consistency** | every viewpoint agrees on one geometry | floating wisps ("floaters"), smears |
| **real-time speed** | capture to scene in minutes; **60+ fps** (frames per second) viewing | days of training, seconds per frame |
| **engine usability** | exportable meshes, editable objects, relightable materials | lighting baked into the colors |

- NeRF delivers row 1 and struggles with rows 3 and 4; 3DGS was designed around row 3

Note: Each design choice tonight answers one row of this table. Return to it on the representation slide near the end.

---

<!-- .slide: class="demo-full" -->

## A real learned scene, live

<div class="cockpit" data-demo="gsplat" data-controls="fov,orbit,elev"><pre class="viz-fallback">  a real 3D Gaussian Splatting scene rendered live: ~240,000 translucent
  3D Gaussians projected and blended in your browser. Drag fov (field of view);
  click to orbit and fly. The leaves are soft translucent blobs: no triangle mesh, no textures.

  Scene: "bonsai" from Mip-NeRF 360 (Barron et al., CVPR 2022, Google Research);
  3D Gaussian .splat reconstruction by dylanebert (huggingface.co/datasets/dylanebert/3dgs).
  See media/gsplat/ATTRIBUTION.md.</pre></div>

Note: Fly around the bonsai. Point at the leaf edges: soft and translucent, no triangles, no hand-made textures, reconstructed from photographs. Drag fov to show 240,000 ellipses rescaling together. Then ask: how do you get from 200 phone photos to this?

---

### 2. Building blocks

<small>(~15 min)</small>

Note: Four pieces that NeRF and 3DGS share: rays from known cameras, where the cameras come from, how samples along a ray become one pixel, and how a renderer becomes something gradient descent can fit. After this section the two methods differ only in what the samples are and what the parameters are.

---

## Cameras and rays

- a camera **pose** is a rotation and a position `$(R, t)$`; with the projection it gives L09's `$V$` and `$P$`
- run `$V$` and `$P$` backwards: every pixel becomes **one 3D ray**, an origin (the camera center) and a direction `$\mathbf{d}$`
- a pixel's color is whatever light arrives along its ray; a learned scene must explain **every ray of every photo**
- the same point seen by several cameras lies on several rays: where they **cross**, the photos pin it down

Note: Everything tonight is about rays: NeRF samples along them, 3DGS projects splats onto the pixels they come from. The rays only exist once the poses are known, which is the next slide.

---

## Poses from photos: structure from motion (SfM)

Rays need **where every camera stood**; SfM recovers it from the photos alone:

1. **detect and match features**: distinctive keypoints in each photo, found again in overlapping photos
2. **estimate camera poses**: solve for each photo's rotation and position `$(R, t)$`
3. **triangulate and bundle-adjust**: intersect matched rays into a **sparse 3D point cloud**, then jointly nudge all poses and points until every point reprojects onto its keypoints
4. **hand off**: the poses define every training ray; 3DGS (section 5) also starts its blobs at the sparse points

- the standard tool is **COLMAP** (Schönberger and Frahm 2016); on large or unordered photo sets it can take longer than training itself

Note: Bundle adjustment is itself function fitting: the unknowns are poses and 3D points, the loss is reprojection error in pixels. The same pattern returns for training the scene. NeRF uses the poses only; 3DGS also uses the points.

---

## Where SfM fails, and how to capture for it

<img src="../../lectures/L19-learned-scenes/figures/sfm-triangulation.svg" class="media-shot" style="max-height: 170px;" alt="wide-baseline rays intersect sharply with tiny uncertainty; narrow-baseline rays smear depth">

- **triangulation**: rays from far-apart cameras cross sharply; nearly parallel rays smear depth
- **feature-poor scenes**: blank walls, repeated patterns, mirrors and motion blur give no reliable matches, so poses go wrong
- **capture**: 100 to 300 photos of a static scene from 2 to 3 heights, with overlap and exposure locked
- **wrong poses blur the result, and no amount of training repairs them**

Note: Every learned-scene paper assumes the poses are given. They come from this step, and their accuracy limits everything after it.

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

Note: This is the over operator from L10's blending, applied front to back. Every later slide that composites (HW8 renderRay and compositeSplats) is this law with a different source of samples.

---

## Occlusion without a depth buffer

<img src="../../textbook/figures/ls-volume-render.svg" class="media-shot" style="max-height: 260px;" alt="transmittance stepping down from 1 to 0.07 across five samples with weights peaking on the dense red samples">

- a dense sample drives `$T$` toward **zero**, so everything behind it is multiplied by almost zero
- **no z-buffer**: occlusion comes out of the running product, **provided the samples are in ray order**; a march along the ray produces them in order for free, while splats must be **sorted** (section 5)
- HW8's five-sample check: `$C = (0.791, 0.217, 0.226)$`, `$T_{\text{end}} = 0.0672$`

Note: Walk the five samples: empty air, faint gray haze, two dense red samples that drop T to 0.0672, and a blue sample behind them that barely shows.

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

Note: Bundle adjustment in SfM is this same pattern with poses and points as theta and reprojection error as the error. Training NeRF or 3DGS is this loop with a different renderer.

---

### 3. NeRF: the scene as a function

<small>(~18 min)</small>

Note: Samples along a ray need an opacity and a color. NeRF answers: ask a function. L17 lens: a neural network is a smooth function approximator y = f(x) with weights θ. If the scene has no triangles, what function is the scene?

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

Note: Walk the diagram left to right: (a) sample points along camera rays, (b) ask the network for color and density at each, (c) composite into a pixel, (d) compare to the photo and backpropagate.

---

## Constraint 1: density must not depend on the view direction

<img src="../../textbook/figures/l19-density-direction.svg" class="media-shot" style="max-height: 250px;" alt="left: one orange blob seen by cameras A, B and C; right: two crossed cards, each solid only to camera A or camera B, and a third camera C looking through both">

- **left**: density `$\sigma(\mathbf{p})$` depends on **position only**, so every camera sees the same solid
- **right**: if density could depend on `$\mathbf{d}$`, each photo could get its own card; A and B match their photos, and a new camera C sees nonsense
- color `$\mathbf{c}(\mathbf{p}, \mathbf{d})$` may still depend on `$\mathbf{d}$` (a highlight moves with the eye), so `$\mathbf{d}$` enters only in a small branch at the end of the network

Note: Ask the room first: "what goes wrong if density depends on direction?" The right panel is the answer: the training loss is perfect and the scene is useless from any new view. One wiring decision forces a shared geometry.

---

## How the network enforces it: two branches

<img src="../../textbook/figures/l19-nerf-branches.svg" class="media-shot" style="max-height: 190px;" alt="position p enters an 8-layer density branch that outputs density sigma and a feature vector h; h and the view direction d enter a small color branch that outputs the RGB color c">

<div class="tex" role="img" aria-label="(σ, h) = F_σ(p),   c = F_c(h, d)">
\[ (\sigma, \mathbf{h}) = F_{\sigma}(\mathbf{p}), \qquad \mathbf{c} = F_{\mathbf{c}}(\mathbf{h}, \mathbf{d}) \]
</div>

- **density branch** `$F_{\sigma}$`: sees only the position `$\mathbf{p}$`; outputs `$\sigma$` and a feature vector `$\mathbf{h}$` describing the point. With no `$\mathbf{d}$` input, density **cannot** change when the camera moves
- **color branch** `$F_{\mathbf{c}}$`: combines `$\mathbf{h}$` with the direction `$\mathbf{d}$`, so a highlight or reflection can shift with the camera angle
- the color branch outputs only color: it can **tint** what the trunk decided, never move geometry

Note: In the original NeRF the trunk is 8 layers of 256 units, and the direction joins in one 128-unit layer. Both inputs pass through positional encoding first (next slide). The figure's F_theta is this whole network; F_sigma and F_c are its two parts sharing the trunk.

---

## Constraint 2: positional encoding sharpens edges

A small MLP fed raw `$x$` fits only slow, smooth curves. NeRF first lifts each coordinate into sines and cosines of doubling frequency, `$\gamma(x)$` (gamma):

<img src="../../textbook/figures/l19-posenc-fit.svg" class="media-shot" style="max-height: 240px;" alt="three fits of a 1D density with a slab and a narrow bump: raw x gives a smooth blur, an encoding with L = 4 fits both edges and the bump, and L = 6 on 48 noisy points passes through every point and wiggles between them">

- **raw `$x$`**: edges blur; **`$L = 4$` frequencies**: edges and the bump fit; **too many frequencies for the data**: every training point fits and the curve is wrong between them
- NeRF uses **10** frequencies for position and **4** for direction (highlights change slowly with angle)

Note: Computed with the Volume Lab program's own fitter (Encoding topic, "Fit a signal"). The third panel is the same failure students will see as speckle in novel views: perfect on the training photos, wrong in between. Same cosine-basis idea as L16.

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

Note: The only NeRF-specific line is alpha from density. Everything else is the compositing slide.

---

<!-- .slide: class="demo-full" -->

## Volume Lab: one ray

<div class="cockpit" data-demo="volume-lab" data-controls="view:ray.march"><pre class="viz-fallback">  Volume Lab, "The march": density bumps along one ray, the samples, and for each
  sample its opacity α, the transmittance T still left, its weight T·α, and the
  composited pixel. Drag a bump's height and watch everything behind it fade.</pre></div>

Note: Live: raise the red bump's height and watch the blue bump behind it lose its weight as T drops toward 0. Then change the sample count: the pixel converges as samples are added. The other topics (Samples, Surface, Encoding, Volume) back the supplement slides.

---

### 4. Training NeRF

<small>(~12 min)</small>

Note: Put the differentiable ray march inside gradient descent, then ask what the photos cannot pin down.

---

## Training NeRF: random rays

- the fitting objective of the building blocks with `$\theta$` = the network's weights and `$\operatorname{error}$` = **plain RGB MSE** (mean squared error, `$(C - \text{photo})^2$`)
- each step: pick random pixels from all photos, march their rays, and push the error back through every `$\sigma_i$` and `$\mathbf{c}_i$` into the weights
- a point is pinned down only where rays from **several cameras** cross it and must agree
- sampling detail (coarse samples first, then more where the weights are large) is in the supplement

Note: The gradient intuition: if a pixel is too red, the samples that contributed most red (largest Tᵢ αᵢ) get pushed hardest. Nothing else in the loop knows about 3D.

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

Note: The grid replacing the network is the same move Plenoxels and DVGO made, so it is not a toy trick. Things the simplification hides: the cost of a network query, view-dependent highlights (the mirror and glass come out as averages here, as in the 3D figure later), and pose errors. Things it keeps: what training can and cannot see, which is the point of the next three slides.

---

<!-- .slide: class="demo-full" -->

## Training photos: one scene, sixteen cameras

<div class="cockpit" data-demo="volume-lab" data-controls="view:train.photos"><pre class="viz-fallback">  Volume Lab, Photos: a flat ray-traced scene (circles, a box, a mirror, a glass disc,
  one light) seen by 16 cameras on a ring; each photo is 48 pixels, each pixel one ray.
  The coverage map counts the training rays that see each node of the grid.</pre></div>

Note: The scene is flat so training runs live: circles, a rotated box, a mirror, a glass disc and one point light, ray traced Whitted-style into 16 photos of 48 pixels. Each pixel is one ray with a known origin and direction; training gets the photos and the rays and nothing else, no shapes and no depths. Click a camera to see its rays and its row of pixels. Choose "one side only" and watch the shaded region behind the objects grow: those are nodes no training ray can see. Coverage is 94 percent of the nodes with the full ring and 91 percent with one side.

---

<!-- .slide: class="demo-full" -->

## Fit the field: run the march backwards, live

<div class="cockpit" data-demo="volume-lab" data-controls="view:train.fit"><pre class="viz-fallback">  Volume Lab, Fit the field: a 64 x 64 grid of density and color, rendered by the same
  sum as the one-ray slides and fit to the photos by Adam; the loss falls from 0.070
  to 0.00053 in 90 steps (11.5 dB to 33.3 dB on the training photos).</pre></div>

Note: A 64 by 64 grid holds a density sigma and a color at each node; a pixel is the same sum as on the one-ray slides, the sum of T alpha c plus what is left times the background. The loss is the squared error against the photos, and its gradient runs back through the sum to the grid. Press play and watch the density gather on the circles and the box out of a uniform haze; restart and plus 10 step by hand. Every step uses all the photos, so the run is the same every time: the loss falls from 0.070 to 0.00053 in 90 steps, 11.5 to 33.3 dB on the training photos. The color cannot depend on direction here, so the mirror and the glass are only approximated.

---

<!-- .slide: class="demo-full" -->

## A camera the training never used, live

<div class="cockpit" data-demo="volume-lab" data-controls="view:train.unseen"><pre class="viz-fallback">  Volume Lab, No photo reaches: drag a new camera around the ring. Full ring of 16:
  33.3 dB on the photos, 21.7 dB from new cameras. One side only: 20.7 dB near the
  photos, 10.8 dB from the far side; unseen nodes hold density where there is none.</pre></div>

Note: Drag the new camera around the ring and watch the error curve: it peaks at each training camera and falls between them; even with the full ring, a camera 10 degrees from the nearest photo gets only about 16 dB, against 33.3 on the photos themselves. Switch to "one side only" and drag the camera to the far side: the learned strip is nearly black, 10.8 dB, because no photo saw the far side of anything. With three clusters of cameras, nodes that no ray sees hold a density of about 9.0 where the true density is zero: floaters. More photos from more directions close the gap: 32 photos give 24.8 dB on average. The view train.novel shows the true and learned strips side by side.

---

## What training cannot see

<img src="../../lectures/L19-learned-scenes/figures/nerf-floaters.svg" class="media-shot" style="max-height: 220px;" alt="left: three cameras intersect on sofa front locking solid surface; right: unseen space behind sofa fills with floaters">

- **unseen space**: no ray checks it, so any density is allowed there, and **floaters** appear in new views
- **moving objects** become smears; **lighting is baked into the colors**, so the scene cannot be relit
- **the speed wall**: about 192 network queries per pixel: **1 to 2 days** to train, **about 30 seconds** per `800 × 800` frame
- follow-up papers cut training to minutes and sharpened surfaces (supplement); 3DGS removes the network instead

Note: The speed wall is the reason for section 5.

---

## The same idea in 3D: a ray-traced scene, learned

<img src="../../textbook/figures/ls-novel-views.png" class="media-shot" style="max-height: 360px;" alt="held-out views of a ray-traced scene with a mirror and a glass sphere: truth, the learned voxel grid, and the error, 22 to 24 dB">

- 48 ray-traced photos (96×96) of spheres, a box, a mirror and a glass ball; a voxel grid of density and color fit to them, as in the lab
- new views it never saw: 23.1 dB on average; errors sit on edges, the glass and the mirror

Note: Computed for this lecture: a Whitted ray tracer renders 48 photos from a hemisphere of cameras, and an 80 by 48 by 80 voxel grid of density and color is fit to them by the same volume rendering and Adam as the lab, in about two and a half minutes. The held-out views are between the photos, not copies of them. The diffuse spheres and the checker floor are close; the edges, the glass and the mirror carry the error. The supplement shows the photos, the fit at iterations 0, 100 and 1600, and the coverage slices. Figures: tools/gen-lecture-figures-learned-scene.mjs.

---

## Where no photo reaches, in 3D

<img src="../../textbook/figures/ls-one-sided.png" class="media-shot" style="max-height: 430px;" alt="photos from a 120 degree arc only: views swinging to the unseen side fall from 24.9 to 15.9 dB with fog and floaters, while a full ring stays near 23 dB">

Note: Same scene, but every photo comes from a 120 degree arc. On the seen side the fit is as good as the full ring, slightly better, 24.9 dB. Swing the camera round and it falls to 15.9 dB: fog, floaters and smeared backs of the objects, because nothing asked the grid to explain those views. The full-ring model, dashed, stays near 23 dB all the way round. Rays from the arc still pass through every voxel; what is missing is views from other angles, so the backs of objects are unconstrained.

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

Note: Same two fits as the figure, now with a camera you control. Start on the one-sided arc at the seen side: 24.9 decibels, close to the truth. Press Unseen side: the number falls to 15.9, and the picture shows fog in the air, floaters and smeared backs of the red sphere and the box. The dial in the rail shows where the photos were taken in green and where the camera is; the dot turns red when the camera leaves the arc. Switch to Full ring: the same unseen camera stays near 23. Use True render and Error to separate what is wrong from what is merely soft. Press Mirror: both fits show a pale cloudy ball, because one color per voxel can only store the average of what the mirror showed from the photographed directions. The peak signal-to-noise ratio (PSNR) is computed live from the grid's image and the ray tracer's image for the current camera.

---

## Reflections depend on where you look

<img src="../../textbook/figures/ls-view-dependent.png" class="media-shot" style="max-height: 400px;" alt="the mirror sphere from three directions: ray traced truth, the learned grid with one color per voxel, and with spherical harmonics color; both learned versions are blurred">

- a mirror shows a different picture from each direction; one color per voxel can only store an **average**: a cloudy ball
- color that varies with direction (spherical harmonics, as in 3DGS) helps about 1 dB; NeRF feeds the direction `$\mathbf{d}$` to the network for this reason

Note: The limitation in one picture. The ray-traced mirror reflects the red and yellow spheres and the sky, differently from each direction. A grid that stores one color per voxel bakes an average of all the reflections it saw, so the learned mirror looks like a translucent glass ball. Adding degree-2 spherical harmonics per voxel gives about one decibel on the mirror pixels, 17 to 18 dB rising to 18 to 19, but still no sharp reflection: the basis is too smooth for a mirror. This is why NeRF's color takes the viewing direction as an input, and why 3DGS stores spherical harmonics per splat.

---

## Glass and mirror: no single color per point

<img src="../../textbook/figures/ls-glass-views.png" class="media-shot" style="max-height: 290px;" alt="close-ups of the glass ball and the mirror ball from four cameras round the ring: the true render changes with the camera, the learned grid and the fitted splats stay one blurry ball; peak signal-to-noise ratio under each column">

- photo fitting, like triangulation, assumes a point has **one color from every camera**; glass and mirrors break that
- grid and splats both fall back to an **average**: about 12 dB on the glass ball, 18 dB on the mirror, 24 to 25 dB elsewhere
- larger NeRF and 3DGS fits may instead build a false **virtual scene** behind the surface

Note: Same eight held-out ring views as the 23 dB average, split by what the ray hit first. Glass pixels: full-ring grid 12.3 dB, fitted splats 12.2 dB (peak signal-to-noise ratio, PSNR). Mirror pixels: 18.1 and 18.0 dB. Everything else: 25.3 and 23.6 dB. The one-sided grid is worse everywhere, 11.6, 14.4 and 20.2 dB. In the pictures, the true glass ball shows the checker floor upside down and shifted, differently from each side; the learned ball is a pale lump. Triangulation (the camera-poses section) works because the same scene point looks the same from two cameras; refraction and reflection break that, so the fit has nothing consistent to find and averages. A fit with enough freedom, a network that sees the viewing direction or splats with spherical harmonics, can instead put a copy of the reflected scene behind the mirror, which looks right from the photographed cameras and wrong from others.

---

### 5. Back to primitives: 3D Gaussian splatting

<small>(~20 min)</small>

Note: Keep the photo-matching loss and the compositing law; drop the network and the ray march; rasterize explicit primitives instead.

---

## 3D Gaussian splatting (3DGS): back to explicit primitives

**3DGS** (Kerbl et al. 2023) keeps "optimize from photos" and drops the network. The scene is **millions of translucent 3D ellipsoids**:

<img src="../../media/history/paper-3dgs.png" class="media-shot" style="max-height: 185px;" alt="3D Gaussian splatting pipeline: SfM points initialized as 3D Gaussians, projected and rasterized by a tile renderer with adaptive density control">
<small class="credit">Kerbl et al., 3D Gaussian Splatting (2023) · CC BY 4.0</small>

- each Gaussian stores a center `$\mu$` (mu), a scale and a rotation (its ellipsoid), an opacity, and a view-dependent color: **59 numbers**, of which **48 are color**
- **rendered by rasterization**: project each ellipsoid to a screen ellipse, sort by depth, blend front to back: **100+ fps**, no network at render time

Note: This is the course's project-and-rasterize pipeline with soft ellipsoids in place of triangles.

---

<!-- .slide: class="demo-full" -->

## 3DGS live: the bonsai, rasterized

<div class="cockpit" data-demo="gsplat" data-controls="fov,orbit,elev"><pre class="viz-fallback">  the bonsai again, now read as 3DGS: about 240,000 Gaussians, each projected to a
  screen ellipse, sorted by depth and blended front to back, every frame, in your browser.
  Drag fov: every ellipse rescales together. Fly close to a leaf: single splats show.

  Scene: "bonsai" from Mip-NeRF 360 (Barron et al., CVPR 2022, Google Research);
  3D Gaussian .splat reconstruction by dylanebert (huggingface.co/datasets/dylanebert/3dgs).
  See media/gsplat/ATTRIBUTION.md.</pre></div>

Note: Same scene as the opening, now with the vocabulary. Fly into a leaf until individual ellipses separate; point out that nothing here is a network query. Then go to the next three slides: project, sort and blend, popping (look for shimmer while orbiting).

---

<!-- .slide: class="demo-full" -->

## 3DGS live: our scene as splats

<div class="cockpit" data-demo="gsplat-learned" data-controls="fov,orbit,elev"><pre class="viz-fallback">  the ray traced scene of the last two slides, as 19,791 fitted 3D Gaussians (a 0.6 MB .splat file)
  in the same viewer as the bonsai: each splat is projected to a screen ellipse, sorted by depth
  and blended front to back, every frame, in your browser.

  Fit to the same 48 photos as the grid: initialized at the grid's dense voxels (16.5 dB), then
  color, opacity, size and position refined by gradient descent (22.0 dB on the 8 held-out views;
  the grid scores 23.1 dB). Fly into the floor until single splats show; go round to the mirror ball.</pre></div>

Note: Same scene, same photos, third representation. The Gaussians start at the dense voxels of the grid, so they begin as a rough copy of it, then gradient descent on the photo error moves their colors, opacities, sizes and positions: held-out views go from 16.5 to 22.0 decibels, a little below the grid's 23.1, with about 20,000 splats and 0.6 megabytes. These splats are round and have one color each, so the mirror ball is again a cloudy average; the full method adds per-splat shape, rotation and view-dependent color, and grows and prunes splats during training. Fly close to the floor and the checker pattern dissolves into single translucent blobs; compare with the grid from the same side.

---

## Projecting a splat: an ellipsoid becomes an ellipse (HW8 `projectSplat`)

<img src="../../textbook/figures/l19-splat-projection.svg" class="media-shot" style="max-height: 280px;" alt="left: side view of a camera, an image plane, and the same Gaussian at depth 2 and depth 4, whose shadows on the image plane differ by a factor of two; right: the two screen ellipses on the same pixel, the far one half the size">

- the center projects like any vertex (L09); the ellipsoid's outline projects to an **ellipse**
- **size ∝ 1/z**: the same splat twice as far away covers half the width on screen
- the exact formula is in the supplement and the HW8 spec

Note: Keep it a picture. The ellipse is computed with the same local approximation HW8 uses; the far one is exactly half the near one.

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

Note: Put the two definitions side by side if the board allows. Tile binning details are in the supplement.

---

## Pitfall: popping when two centers swap depth order

<img src="../../textbook/figures/l19-popping.svg" class="media-shot" style="max-height: 255px;" alt="red share of one pixel as the camera turns from minus 12 to 12 degrees: sorted by center depth it jumps from about 0.3 to 0.7 at 0 degrees; ray marching the same two Gaussians changes smoothly around 0.5">

- the fast sort orders splats by **center depth**, one depth per splat, not per pixel
- when two overlapping centers swap order, the pixel **jumps** in one frame (red line); a ray march through the same two Gaussians changes smoothly (green line)
- seen as shimmer on overlapping thin leaves as the camera moves

Note: Computed: two splats 0.3 apart, each with peak opacity 0.7, one pixel ray through both. The jump is about 0.4 of the pixel's color at the instant the centers swap. Trading per-pixel depth for one global sort buys speed and costs this.

---

## Training 3DGS: the parameters are the scene

The same fitting objective, with no network: `$\theta$` is **every number of every splat** (center, scale, rotation, opacity, color).

- `$\operatorname{render}$` is project, sort, blend; each step renders a training view, compares, and Adam nudges every splat: too red gets less red, misplaced slides over
- `$\operatorname{error}$`: pixel difference plus **SSIM** (structural similarity): compares small windows of the two images for matching mean brightness, contrast and pattern (1 = identical), so it catches blur and lost texture that a per-pixel average forgives
- unlike a network's weights, every parameter **means something**: you can read the scene straight off `$\theta$`
- and the number of parameters can change during training (next slide)

Note: Contrast with NeRF: there theta is the MLP's weights, and the scene is only available by querying the network. Here theta is the scene. The loss is 0.8 times the mean absolute pixel difference plus 0.2 times (1 − SSIM); SSIM uses 11 by 11 pixel windows and multiplies three comparisons: means (brightness), standard deviations (contrast) and correlation (structure). The course's own fit of the ray-traced scene (19,791 splats, about 70 s, pure JavaScript) is exactly this loop without growing or pruning.

---

## Training a splat scene: adaptive density control

3DGS **grows and prunes** splats during optimization (about 30,000 steps, under an hour):

- **start**: one splat per SfM point; same loss, pixel error plus SSIM
- **prune**: delete nearly transparent splats; periodically reset all opacities near zero so floaters must earn their place again

<img src="../../lectures/L19-learned-scenes/figures/clone-split.svg" class="media-shot" style="max-height: 170px;" alt="small Gaussian under high pull is cloned along gradient; large Gaussian is split into two smaller Gaussians">

- **a splat pulled hard by the loss**: if **small**, **clone** it (more coverage); if **large**, **split** it into two smaller ones (more detail); the bonsai ends at about 240,000 splats

Note: A large positional gradient means one blob is being pulled two ways because it cannot cover its region alone.

---

### 6. Evaluation and choosing a representation

<small>(~12 min)</small>

Note: Score the methods, compare all three representations against the opening table, and contrast learned scenes with learned images.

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

Note: LPIPS (Zhang et al. 2018) uses features from a classification network such as AlexNet or VGG; the per-channel weights were fit to about 150,000 human two-alternative judgments. 0 means the features match. It scores blur as bad even when PSNR is fine. Diffusion had no reference photo, hence FID in L18. Learned scenes keep some photos out of training and compare against them directly.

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

Note: Score each column against the opening four-row table. Getting a mesh back out of a field or of splats is in the supplement (marching cubes, 2DGS).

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

Note: This contrast organizes the last two weeks of CSS 551 and sets up L20 (generative 3D, video, neural rendering, and VR).

---

## Quick check 1: what training never saw

A room is reconstructed as a NeRF from photos that never looked behind the sofa. What appears behind the sofa in a novel view?

<div class="pi-options">
<div><b>A.</b> A smooth continuation of the sofa, since neural networks are smooth.</div>
<div><b>B.</b> Empty space, since density defaults to zero wherever no ray hit.</div>
<div><b>C.</b> A training error, since every 3D point must be seen by at least one camera.</div>
<div><b>D.</b> Whatever density is convenient, such as floaters, since no photo constrains it.</div>
</div>

Note: Answer: D. The loss only checks rays through the captured photos; unconstrained regions keep whatever density the optimization left there. A is tempting: smoothness is a bias, not a guarantee, and nothing rewards it behind the sofa.

---

## Quick check 2: a highlight that moves

A 3DGS capture of a glossy teapot: as you orbit, the **highlight slides** across the lid, but the **teapot's outline stays put**. Which stored numbers produce each?

<div class="pi-options">
<div><b>A.</b> Highlight: the splats' centers shift with the camera. Outline: the opacities.</div>
<div><b>B.</b> Highlight: the view-dependent color (48 of the 59 numbers). Outline: center, scale, rotation, and opacity, which ignore direction.</div>
<div><b>C.</b> Highlight: the depth sort reorders splats as the camera moves. Outline: the SfM points.</div>
<div><b>D.</b> Both come from the opacity, which 3DGS stores per viewing direction.</div>
</div>

Note: Answer: B. The same rule as NeRF's split: geometry (where light stops) ignores direction, color may depend on it. C describes popping, a defect, not a highlight. D is the "card per camera" cheat from the density-direction slide.

---

## Wrap & reading

- **NeRF** represents a scene as a function `$F(\mathbf{p}, \mathbf{d}) = (\mathbf{c}, \sigma)$` and renders it with the compositing law `$C = \sum T_i\, \alpha_i\, \mathbf{c}_i$`
- **3D Gaussian splatting** keeps the photo-matching loss and returns to rasterized primitives (project, sort, blend), reaching **134 fps**
- both use the same compositing math (`renderRay`, `projectSplat`, `compositeSplats` in **HW8**) and leave **relighting** and **inventing new 3D assets** to **Lecture 20**

- **Read**: <a href="../textbook/learned-scenes.html">Learned Scenes (Sketch v2)</a> · **Due**: HW8, Fri Dec 11, 11:59 PM · **Quiz 8**: Thu Dec 10 to Sun Dec 13

Note: Close on the two takeaways and the logistics.

---

### Supplement

<small>Time permitting, or reading</small>

Note: Details cut from the core: sampling, background and depth, the NeRF follow-ups, the projection formula, tiles, anti-aliasing, spherical harmonics, and getting meshes back.

---

## Thin surfaces and coarse-to-fine sampling

<div style="display:flex; gap:12px; align-items:center;">
<div style="flex:1 1 50%; text-align:center;"><img src="../../textbook/figures/ls-thin-surface.svg" class="media-shot" style="width:100%; max-height:195px;" alt="thin leaf between coarse ray samples either missed completely or overshot to full opacity"></div>
<div style="flex:1 1 50%; text-align:center;"><img src="../../textbook/figures/ls-hierarchical.svg" class="media-shot" style="width:100%; max-height:195px;" alt="coarse weights converted to a distribution placing dense fine samples right on the surface"></div>
</div>

- coarse uniform samples can **miss** a thin leaf completely, or land inside it and treat it as filling the whole step: **flicker** as the camera moves
- **jitter** (L10 stratified sampling): one random depth per bin, a new one each step
- **coarse to fine** (L13 importance sampling): **64** coarse samples find where the weights `$T_i\, \alpha_i$` are large, then **128** fine samples go there

Note: Volume Lab views "A thin surface" and "Coarse to fine" (Samples topic) show both live.

---

<!-- .slide: class="demo-full" -->

## Volume Lab: coarse to fine

<div class="cockpit" data-demo="volume-lab" data-controls="view:samples.hier"><pre class="viz-fallback">  Volume Lab, "Coarse to fine": coarse samples along the ray, their weights,
  and fine samples drawn where the weights are large.</pre></div>

Note: Drag the coarse count down until the fine samples lose the surface.

---

## Background and expected depth

- whatever light is left, `$T_{\text{end}}$`, shows the background color; train with a white background and render with black, and silhouettes get a gray **halo**
- **expected depth** falls out of the same weights: `$\bar z = \sum T_i\, \alpha_i\, z_i$` (the weighted average of sample depths)
- to steer L18's **ControlNet** with it, convert first: ControlNet's depth models expect **inverse depth** (disparity, near is bright), normalized to the image range, not a linear z-buffer

Note: Correction from v3: the expected depth is not ready for ControlNet as is; it is linear depth, and the depth ControlNets were trained on inverse depth (see L18's pitfall slide).

---

## NeRF fixes: hash grids (Instant-NGP) and surfaces (NeuS)

<img src="../../lectures/L19-learned-scenes/figures/hash-grid-neus.svg" class="media-shot" style="max-height: 215px;" alt="left: Instant-NGP coarse and fine grids hashed into a table feeding a tiny MLP; right: fuzzy NeRF density vs crisp NeuS SDF zero crossing">

- **Instant-NGP** (Müller et al. 2022): most capacity moves into a multiresolution **hash table** of learned features with a **tiny MLP** after it; training drops from days to minutes
- **NeuS** (Wang et al. 2021): replace density with a **signed distance function** (SDF), so opacity concentrates at `$\text{SDF} = 0$` and a clean surface can be extracted

Note: Instant-NGP solves speed with a data structure; NeuS solves geometry by replacing fog with a zero crossing. Volume Lab "Signed distance" (Surface topic) shows the opacity spike.

---

## Original results: Instant-NGP and NeuS

<img src="../../media/papers/paper-instant-ngp-teaser.jpg" class="media-shot" style="max-height: 215px; width: auto; border-radius: 6px;" alt="Instant-NGP four-panel teaser: gigapixel painting, SDF statue, NeRF fox, and neural cloud trained in seconds">
<small class="credit">Instant-NGP (Müller et al., SIGGRAPH 2022) · gigapixel image, SDF, NeRF, and neural volume trained in seconds · fair use for teaching</small>

<img src="../../media/papers/paper-neus-teaser.jpg" class="media-shot" style="max-height: 185px; width: auto; border-radius: 6px;" alt="NeuS comparison on bamboo planter: reference photo, over-smoothed IDR, noisy NeRF density, and crisp NeuS surface">
<small class="credit">NeuS (Wang et al., NeurIPS 2021) · SDF-guided volume rendering extracts clean occluded geometry · fair use for teaching</small>

Note: Instant-NGP: one hash-grid architecture across images, SDFs, NeRFs, and volumes. NeuS: the SDF removes the crusty inner walls of the bamboo planter that NeRF density leaves.

---

## NeRF fix for aliasing: Mip-NeRF and Mip-NeRF 360

A pixel sees a widening **cone**, not a thin ray; a scene trained up close **shimmers** from far away:

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 56%; text-align:center;"><img src="../../lectures/L19-learned-scenes/figures/mip-cone.svg" class="media-shot" style="max-width:100%; width:auto; max-height:200px;" alt="thin NeRF ray aliases on stripes while widening Mip-NeRF cone averages across them"></div>
<div style="flex:1 1 44%; text-align:center;"><img src="../../media/papers/paper-mipnerf360-teaser.jpg" class="media-shot" style="max-width:100%; width:auto; max-height:210px; border-radius:6px;" alt="Mip-NeRF 360 unbounded outdoor garden table and vase rendering"><small class="credit">Mip-NeRF 360 (Barron et al., CVPR 2022) · garden scene · fair use</small></div>
</div>

- **Mip-NeRF** (Barron et al. 2021): encodes a Gaussian **region** of the cone; frequencies finer than the pixel footprint fade out (L12 prefiltering)
- **Mip-NeRF 360** (Barron et al. 2022): contracts unbounded outdoor space so detail falls off like `$1/z$` (57 % lower MSE than Mip-NeRF)

Note: Connects to mipmapping (L12) and to 1/z depth precision (L09). Volume Lab "Footprint" (Encoding topic) shows frequencies switching off.

---

## Projection formulas (HW8 `projectSplat`)

- center: `$\mu$` into camera space with `$V$`, then `$(f x / z,\ f y / z)$` as in L09
- covariance: the 3D ellipsoid `$\Sigma$` (here a covariance matrix, not a sum) maps to a 2D screen ellipse by the local linear approximation `$\Sigma' = J\, \Sigma\, J^{\mathsf T}$`, with `$J$` the Jacobian of the projection at the center
- screen radius: from the larger eigenvalue of the 2×2 `$\Sigma'$` (3 standard deviations covers the splat)
- why store **scale and rotation** instead of a raw 3×3 `$\Sigma$`: any gradient step keeps a valid ellipsoid; a raw step can break symmetry or go negative

<img src="../../textbook/figures/ls-splat-projection.svg" class="media-shot" style="max-height: 170px;" alt="splat 1, 2, and 3 sigma ellipses at depth 2 solid and depth 4 dashed at half size">

Note: Students implement the 2×2 eigenvalue radius in HW8 projectSplat.

---

## Tiles and the sort

- the screen is cut into **16×16-pixel tiles**; each splat's 3-standard-deviation ellipse is listed in every tile it touches
- one GPU (graphics processing unit) sort per frame on the key (tile ID, center depth) gives each tile its splats front to back
- each tile blends its list and stops once `$T \approx 0$`

Note: This is why the sort is per splat and not per pixel, and why popping happens.

---

## Zooming out: Mip-Splatting

- 3DGS adds a fixed **0.3 pixel²** blur to every projected ellipse so tiny splats still cover a pixel
- zoom out and distant twigs get that same blur in screen space: they **thicken and brighten**
- **Mip-Splatting** (Yu et al. 2024) bounds each splat's size in 3D by the training cameras' sampling rate and replaces the fixed blur with a pixel-sized filter

Note: The same prefiltering idea as Mip-NeRF, applied to splats.

---

## Where the memory goes: spherical harmonics (SH)

<img src="../../lectures/L19-learned-scenes/figures/splat-memory-sh.svg" class="media-shot" style="max-height: 205px;" alt="59 floats bar showing 48 floats (81 percent) are spherical harmonics color, plus matte, directional, and glossy spheres for SH degrees 0, 1, and 3">

- each splat stores smooth color patterns over directions on the sphere (the cosine-basis idea from L16, on view directions)
- **48 of 59 numbers (81 %)** are view-dependent color, not geometry
- training raises the degree `0 → 1 → 2 → 3` gradually so wrong early geometry cannot hide behind color tricks

Note: Compression work on 3DGS attacks the SH bands first.

---

## From fields and splats back to meshes: marching cubes and 2DGS

<div style="display:flex; gap:12px; align-items:center;">
<div style="flex:1 1 48%; text-align:center;"><img src="../../textbook/figures/ls-marching-squares.svg" class="media-shot" style="width:100%; max-height:175px;" alt="marching squares extracting segments across 22 crossed cells of a two-blob density field"><small>Marching cubes (1987): threshold grid cells into triangles</small></div>
<div style="flex:1 1 52%; text-align:center;"><img src="../../lectures/L19-learned-scenes/figures/3dgs-vs-2dgs.svg" class="media-shot" style="width:100%; max-height:175px;" alt="puffy 3DGS ellipsoids bulging off a curved surface vs flat 2DGS surfels with explicit normals hugging it"><small>2DGS (Huang et al. 2024): flat disks with normals hug surfaces</small></div>
</div>

- **marching cubes** turns a field (best a NeuS SDF, not NeRF density) into triangles, then L11 edge collapse simplifies them
- **2D Gaussian splatting** (2DGS) flattens ellipsoids into disks with normals: slightly lower PSNR, much cleaner depth and meshes

Note: NeuS and 2DGS make the same move: push volumetric primitives onto thin surfaces so a mesh can be extracted.

---

## Original results: 2DGS turns splats into clean meshes

<img src="../../media/papers/paper-2dgs-teaser.jpg" class="media-shot" style="max-height: 295px; border-radius: 6px;" alt="2DGS paper teaser on the garden table scene: 2D disks with color and normals, rendered radiance field and surface normals, and clean extracted triangle mesh">
<small class="credit">2D Gaussian Splatting (Huang et al., SIGGRAPH 2024) · garden scene · fair use for teaching</small>

- the garden table from Mip-NeRF 360: flat 2D disks give sharp normals and a clean triangle mesh

Note: Left: the disks; middle: rendered color and normals; right: the extracted mesh.

---

## Supplement: the 3D scene's photos, fit and coverage

<img src="../../textbook/figures/ls-contact-sheet.png" class="media-shot" style="max-height: 200px;" alt="contact sheet of ray traced training views and the camera positions on a hemisphere">

<img src="../../textbook/figures/ls-progress.png" class="media-shot" style="max-height: 170px;" alt="one held-out view at iterations 0, 100, 1000 and 1600: 10.3, 19.5, 22.1, 22.1 dB">

Note: The 48 training photos and their cameras, and one held-out view during the fit: flat fog at iteration 0 (10.3 dB), shapes by iteration 100 (19.5 dB), 22.1 dB by 1,000.

---

## Supplement: coverage versus belief

<img src="../../textbook/figures/ls-coverage.png" class="media-shot" style="max-height: 420px;" alt="top-down slices: training rays per voxel, and learned density for the full ring and the one-sided arc, with true object outlines dashed">

Note: Left, how many training rays reach each voxel; then the learned density for the full ring and for the one-sided arc, with the true objects dashed. Rays from the arc still cross every voxel, so coverage alone looks fine; the learned density shows the problem: fog and specks outside the objects on the unseen side.

