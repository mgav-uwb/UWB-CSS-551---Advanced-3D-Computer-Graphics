---
title: "L19 sketch review: cover less, explain clearly"
version: "1.1"
status: draft
created_by: "Claude"
created_at: "2026-12-03T18:00"
last_modified_by: "Claude"
last_modified_at: "2026-12-07T12:00"
contributors:
  - "Claude"
tags:
  - "css551"
  - "review"
  - "L19"
related:
  - path: "./L19-sketch.md"
    desc: "the deck reviewed"
  - path: "../textbook/learned-scenes.html"
    desc: "chapter sketch; key fixes and the new figures mirrored there"
  - path: "../../tools/gen-lecture-figures-l19-visual.mjs"
    desc: "generator for the five new computed L19 figures"
---

# L19 sketch review (2026-12-03)

Lens (Marcel): cover less stuff, for a clear explanation. The spine is one compositing law, `C = Σ Tᵢ αᵢ cᵢ`, shared by NeRF and 3DGS, both trained by matching photos. Applied on 2026-12-07; see the section below.

## Keep in the core (about 27 slides)

1. **Goal**: flip the rendering arrow, the properties table, the live bonsai, camera poses (fold the capture checklist into the poses slide as one bullet).
2. **What function is a scene**: `F(p, d) = (c, σ)` with the pipeline image on the same slide; direction enters late; positional encoding.
3. **Rendering a field**: the ray for a pixel; march and composite (HW8); occlusion without a depth buffer; density vs. opacity.
4. **Training**: run the march backwards; what training cannot see, ending on the speed wall.
5. **3DGS**: back to primitives; projection as a picture only (ellipsoid to ellipse, size ∝ 1/z; formulas to the supplement); sort and blend (HW8); popping; adaptive density control.
6. **Close**: evaluation; choosing a representation; scene vs. image; two quick checks; wrap.

## Move to the supplement

- Background and depth map; thin surfaces and coarse-to-fine (one bullet stays on the training slide).
- The three NeRF fixes (Instant-NGP, Mip-NeRF/360, NeuS), replaced by one sentence on the speed-wall slide.
- Mip-Splatting and the 0.3 px² floor; tile details (16×16 tiles, sort keys).
- Spherical harmonics (keep "48 of 59 numbers are view-dependent color" as a bullet).
- Marching cubes and 2DGS (one bullet in the representation table).

## Clarity and correctness

- **Wrong claim**: the depth slide says expected depth is "ready for L18's ControlNet with no z-buffer conversion". ControlNet expects inverse depth (disparity), as L18's pitfall slide says. Fix or drop.
- **Quick check 2 gives itself away**: it repeats the popping slide's exact red/green α = 0.7 example. Use a new scenario.
- **Projection slide**: the Jacobian and eigen-radius formulas break the concepts-not-calculations rule.
- **Tone**: exclamation marks throughout; "crucial", "Notice how", "literally", "live!" (no-cheerleading rule).
- **Sketch scaffolding** to remove at swap time: the pill, "Sketch v2" labels, `../textbook` links.
- **Timing**: section times sum to about 108 min; the trimmed core of about 27 slides runs about 65 to 75 min at the measured pace, leaving room for the demo and questions.

## Numbers spot-checked (consistent)

3DGS vs. Mip-NeRF 360 (27.21 vs. 27.69 dB, 134 vs. 0.06 fps, 41 min vs. 48 h, 734 MB); 48/59 = 81 %; about 600,000 NeRF weights; 64 + 128 samples; clone threshold 1 % of the scene.

## Applied 2026-12-07 (deck v4)

**Structure.** Core is 33 slides including 6 section headers, 2 quick checks and 2 placeholders (about 27 content slides); 13 supplement slides follow the wrap under `### Supplement`: thin surfaces and coarse-to-fine (+ Volume Lab `view:samples.hier`), background and expected depth, Instant-NGP/NeuS (+ results), Mip-NeRF/360, projection formulas, tiles and the sort, Mip-Splatting, spherical harmonics, marching cubes/2DGS (+ results). The capture checklist is one bullet on the poses slide; "48 of 59 numbers are color" is a bullet on the 3DGS slide and in quick check 2.

**Placeholders** (for the other two agents): `<!-- PLACEHOLDER: volume-lab train -->` directly after "Training: run the march backwards"; `<!-- PLACEHOLDER: 3D learned-scene figures -->` directly after "What training cannot see". Each is a stub slide with a title and a note.

**New computed figures** (`node tools/gen-lecture-figures-l19-visual.mjs`, assertions on the claims):

| figure | slide | what it shows |
| --- | --- | --- |
| `l19-density-direction.svg` | Constraint 1 (now a picture) | σ(p): one solid for cameras A, B, C; σ(p, d): one card per camera, C sees nonsense |
| `l19-posenc-fit.svg` | Constraint 2 | Volume Lab's own `fitSignal`: L = 0 blurs (held-out 0.23), L = 4 fits (0.08), L = 6 on 48 noisy points overfits (0.23) |
| `l19-splat-projection.svg` | projection (picture only) | side view plus screen: same Gaussian at z = 2 and z = 4 via J Σ Jᵀ; radii exactly halve, same pixel |
| `l19-popping.svg` | popping | red share of one pixel vs. camera angle: center-depth sort jumps 0.41 at the swap; ray march through the same Gaussians changes smoothly |
| `l19-three-representations.svg` | choosing a representation | one cross-section as mesh vertices, density field with ray samples, soft ellipses |

**Demos.** The generic volume-lab embed now starts on `view:ray.march` ("The march"); the supplement embeds `view:samples.hier`. Notes point to `encode.fit`, `encode.footprint`, `samples.thin`, `surface.sdf` (embed token syntax: `data-controls="view:<id>"`, as in dct-lab and diffusion-path).

**Correctness and clarity.**
- ControlNet: the supplement depth slide and the chapter now say expected depth is linear and must be converted to inverse depth (disparity) for a depth ControlNet.
- Quick check 2 is a new scenario (a teapot highlight slides while the outline stays put: SH color vs. direction-free geometry), replacing the re-sort question.
- Projection slide: a picture plus three bullets; the Jacobian, eigenvalue radius and (s, q) parametrization moved to the supplement.
- Tone: no exclamation marks, "crucial", "literally", "Notice how" or "live!"; "a tiny 0.48 dB gap" became "a 0.48 dB gap" in the chapter.
- Greek letters named at first use (Σ, θ, σ, γ, δ, α, Π, μ); acronyms spelled out at first use (SfM, RGB, MLP, MSE, fps, SSIM, PSNR, LPIPS, SH, SDF, GPU).
- Mip-Splatting year corrected to 2024 (CVPR) in the chapter; its fix described accurately (3D size bound from training sampling rate, pixel-sized 2D filter instead of the fixed 0.3 px² blur).
- Sketch scaffolding (pill, Sketch labels, `../textbook` links) kept; pill now reads "Draft Sketch v4".

**Not done.** No new clone-vs-split figure (the existing `clone-split.svg` is clear). The chapter keeps its v2 structure; only the fixes and figures were mirrored.

---

## Change Log

| Version | Date             | Author | Summary       |
| ------- | ---------------- | ------ | ------------- |
| 1.1     | 2026-12-07T12:00 | Claude | Applied the review to deck v4: core trimmed with supplement after the wrap, two placeholders, five computed figures, specific Volume Lab views, ControlNet fix, new quick check 2, tone pass; chapter mirrored |
| 1.0     | 2026-12-03T18:00 | Claude | Initial review |
