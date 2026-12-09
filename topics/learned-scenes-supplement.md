<!--
  CSS 551 · L19 supplement, promoted from sketch/L19-learned-scenes/L19-sketch.md on 2026-12-08.
  reveal.js: FLAT deck ("---" only); "Note:" speaker notes; MathJax via lib/deck-math.js.
-->

### Supplement

<small>Time permitting, or reading</small>


---

## Thin surfaces and coarse-to-fine sampling

<div style="display:flex; gap:12px; align-items:center;">
<div style="flex:1 1 50%; text-align:center;"><img src="../../textbook/figures/ls-thin-surface.svg" class="media-shot" style="width:100%; max-height:195px;" alt="thin leaf between coarse ray samples either missed completely or overshot to full opacity"></div>
<div style="flex:1 1 50%; text-align:center;"><img src="../../textbook/figures/ls-hierarchical.svg" class="media-shot" style="width:100%; max-height:195px;" alt="coarse weights converted to a distribution placing dense fine samples right on the surface"></div>
</div>

- coarse uniform samples can **miss** a thin leaf completely, or land inside it and treat it as filling the whole step: **flicker** as the camera moves
- **jitter** (L10 stratified sampling): one random depth per bin, a new one each step
- **coarse to fine** (L13 importance sampling): **64** coarse samples find where the weights `$T_i\, \alpha_i$` are large, then **128** fine samples go there


---

<!-- .slide: class="demo-full" -->

## Volume Lab: coarse to fine

<div class="cockpit" data-demo="volume-lab" data-controls="view:samples.hier"><pre class="viz-fallback">  Volume Lab, "Coarse to fine": coarse samples along the ray, their weights,
  and fine samples drawn where the weights are large.</pre></div>


---

## Background and expected depth

- whatever light is left, `$T_{\text{end}}$`, shows the background color; train with a white background and render with black, and silhouettes get a gray **halo**
- **expected depth** falls out of the same weights: `$\bar z = \sum T_i\, \alpha_i\, z_i$` (the weighted average of sample depths)
- to steer L18's **ControlNet** with it, convert first: ControlNet's depth models expect **inverse depth** (disparity, near is bright), normalized to the image range, not a linear z-buffer


---

## NeRF fixes: hash grids (Instant-NGP) and surfaces (NeuS)

<img src="../../lectures/L19-learned-scenes/figures/hash-grid-neus.svg" class="media-shot" style="max-height: 215px;" alt="left: Instant-NGP coarse and fine grids hashed into a table feeding a tiny MLP; right: fuzzy NeRF density vs crisp NeuS SDF zero crossing">

- **Instant-NGP** (Müller et al. 2022): most capacity moves into a multiresolution **hash table** of learned features with a **tiny MLP** after it; training drops from days to minutes
- **NeuS** (Wang et al. 2021): replace density with a **signed distance function** (SDF), so opacity concentrates at `$\text{SDF} = 0$` and a clean surface can be extracted


---

## Original results: Instant-NGP and NeuS

<img src="../../media/papers/paper-instant-ngp-teaser.jpg" class="media-shot" style="max-height: 215px; width: auto; border-radius: 6px;" alt="Instant-NGP four-panel teaser: gigapixel painting, SDF statue, NeRF fox, and neural cloud trained in seconds">
<small class="credit">Instant-NGP (Müller et al., SIGGRAPH 2022) · gigapixel image, SDF, NeRF, and neural volume trained in seconds · fair use for teaching</small>

<img src="../../media/papers/paper-neus-teaser.jpg" class="media-shot" style="max-height: 185px; width: auto; border-radius: 6px;" alt="NeuS comparison on bamboo planter: reference photo, over-smoothed IDR, noisy NeRF density, and crisp NeuS surface">
<small class="credit">NeuS (Wang et al., NeurIPS 2021) · SDF-guided volume rendering extracts clean occluded geometry · fair use for teaching</small>


---

## NeRF fix for aliasing: Mip-NeRF and Mip-NeRF 360

A pixel sees a widening **cone**, not a thin ray; a scene trained up close **shimmers** from far away:

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 56%; text-align:center;"><img src="../../lectures/L19-learned-scenes/figures/mip-cone.svg" class="media-shot" style="max-width:100%; width:auto; max-height:200px;" alt="thin NeRF ray aliases on stripes while widening Mip-NeRF cone averages across them"></div>
<div style="flex:1 1 44%; text-align:center;"><img src="../../media/papers/paper-mipnerf360-teaser.jpg" class="media-shot" style="max-width:100%; width:auto; max-height:210px; border-radius:6px;" alt="Mip-NeRF 360 unbounded outdoor garden table and vase rendering"><small class="credit">Mip-NeRF 360 (Barron et al., CVPR 2022) · garden scene · fair use</small></div>
</div>

- **Mip-NeRF** (Barron et al. 2021): encodes a Gaussian **region** of the cone; frequencies finer than the pixel footprint fade out (L12 prefiltering)
- **Mip-NeRF 360** (Barron et al. 2022): contracts unbounded outdoor space so detail falls off like `$1/z$` (57 % lower MSE than Mip-NeRF)


---

## Projection formulas (HW8 `projectSplat`)

- center: `$\mu$` into camera space with `$V$`, then `$(f x / z,\ f y / z)$` as in L09
- covariance: the 3D ellipsoid `$\Sigma$` (here a covariance matrix, not a sum) maps to a 2D screen ellipse by the local linear approximation `$\Sigma' = J\, \Sigma\, J^{\mathsf T}$`, with `$J$` the Jacobian of the projection at the center
- screen radius: from the larger eigenvalue of the 2×2 `$\Sigma'$` (3 standard deviations covers the splat)
- why store **scale and rotation** instead of a raw 3×3 `$\Sigma$`: any gradient step keeps a valid ellipsoid; a raw step can break symmetry or go negative

<img src="../../textbook/figures/ls-splat-projection.svg" class="media-shot" style="max-height: 170px;" alt="splat 1, 2, and 3 sigma ellipses at depth 2 solid and depth 4 dashed at half size">


---

## Tiles and the sort

- the screen is cut into **16×16-pixel tiles**; each splat's 3-standard-deviation ellipse is listed in every tile it touches
- one GPU (graphics processing unit) sort per frame on the key (tile ID, center depth) gives each tile its splats front to back
- each tile blends its list and stops once `$T \approx 0$`


---

## Zooming out: Mip-Splatting

- 3DGS adds a fixed **0.3 pixel²** blur to every projected ellipse so tiny splats still cover a pixel
- zoom out and distant twigs get that same blur in screen space: they **thicken and brighten**
- **Mip-Splatting** (Yu et al. 2024) bounds each splat's size in 3D by the training cameras' sampling rate and replaces the fixed blur with a pixel-sized filter


---

## Where the memory goes: spherical harmonics (SH)

<img src="../../lectures/L19-learned-scenes/figures/splat-memory-sh.svg" class="media-shot" style="max-height: 205px;" alt="59 floats bar showing 48 floats (81 percent) are spherical harmonics color, plus matte, directional, and glossy spheres for SH degrees 0, 1, and 3">

- each splat stores smooth color patterns over directions on the sphere (the cosine-basis idea from L16, on view directions)
- **48 of 59 numbers (81 %)** are view-dependent color, not geometry
- training raises the degree `0 → 1 → 2 → 3` gradually so wrong early geometry cannot hide behind color tricks


---

## From fields and splats back to meshes: marching cubes and 2DGS

<div style="display:flex; gap:12px; align-items:center;">
<div style="flex:1 1 48%; text-align:center;"><img src="../../textbook/figures/ls-marching-squares.svg" class="media-shot" style="width:100%; max-height:175px;" alt="marching squares extracting segments across 22 crossed cells of a two-blob density field"><small>Marching cubes (1987): threshold grid cells into triangles</small></div>
<div style="flex:1 1 52%; text-align:center;"><img src="../../lectures/L19-learned-scenes/figures/3dgs-vs-2dgs.svg" class="media-shot" style="width:100%; max-height:175px;" alt="puffy 3DGS ellipsoids bulging off a curved surface vs flat 2DGS surfels with explicit normals hugging it"><small>2DGS (Huang et al. 2024): flat disks with normals hug surfaces</small></div>
</div>

- **marching cubes** turns a field (best a NeuS SDF, not NeRF density) into triangles, then L11 edge collapse simplifies them
- **2D Gaussian splatting** (2DGS) flattens ellipsoids into disks with normals: slightly lower PSNR, much cleaner depth and meshes


---

## Original results: 2DGS turns splats into clean meshes

<img src="../../media/papers/paper-2dgs-teaser.jpg" class="media-shot" style="max-height: 295px; border-radius: 6px;" alt="2DGS paper teaser on the garden table scene: 2D disks with color and normals, rendered radiance field and surface normals, and clean extracted triangle mesh">
<small class="credit">2D Gaussian Splatting (Huang et al., SIGGRAPH 2024) · garden scene · fair use for teaching</small>

- the garden table from Mip-NeRF 360: flat 2D disks give sharp normals and a clean triangle mesh


---

## Supplement: the 3D scene's photos, fit and coverage

<img src="../../textbook/figures/ls-contact-sheet.png" class="media-shot" style="max-height: 200px;" alt="contact sheet of ray traced training views and the camera positions on a hemisphere">

<img src="../../textbook/figures/ls-progress.png" class="media-shot" style="max-height: 170px;" alt="one held-out view at iterations 0, 100, 1000 and 1600: 10.3, 19.5, 22.1, 22.1 dB">


---

## Supplement: coverage versus belief

<img src="../../textbook/figures/ls-coverage.png" class="media-shot" style="max-height: 420px;" alt="top-down slices: training rays per voxel, and learned density for the full ring and the one-sided arc, with true object outlines dashed">

