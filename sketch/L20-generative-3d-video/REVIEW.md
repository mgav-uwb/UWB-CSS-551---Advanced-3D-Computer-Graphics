---
title: "L20 sketch review: cover less, explain with pictures"
version: "1.0"
status: draft
created_by: "Claude"
created_at: "2026-12-07T12:00"
last_modified_by: "Claude"
last_modified_at: "2026-12-07T12:00"
contributors:
  - "Claude"
tags:
  - "css551"
  - "review"
  - "L20"
related:
  - path: "./L20-sketch.md"
    desc: "the deck reviewed (now v4)"
  - path: "../textbook/generative-3d-video.html"
    desc: "the sketch chapter, mirrored"
  - path: "../L19-learned-scenes/REVIEW.md"
    desc: "the same review for L19"
---

# L20 sketch review (2026-12-07)

Lens (Marcel): cover less, explain clearly; concepts, not calculations; a concept only touched on is either developed with a picture or moved out. All items below were applied in deck v4 unless marked open.

## Factual errors

1. **Frame generation and latency.** "Does not reduce input latency (still waits for frame B)" understates it: the in-between frame needs B, so B is shown later and lag goes **up**. Fixed, with a timeline figure.
2. **Quest 3 pixel density.** ~20 px/deg is low; Meta quotes about 25 px/deg. The drag example becomes 200°/s × 20 ms × 25 px/deg = **100 px** (was 80).
3. **Reprojection.** "Every pixel shifts identically" under pure rotation is wrong: a rotation warp is a homography (one 3×3 matrix for the whole image), depth-free but not a uniform shift. Fixed.
4. **Drift "7× height error".** The 7 is the error divided by the true height at frame 60, when the ball is 0.10 m from the ground, so the ratio exaggerates. Restated as "0.7 m too high after one second".
5. **Monte Carlo.** "4× less noise costs 16× samples" is right but awkward; now "half the noise costs 4× the samples".
6. **LAION-5B bullet** attributed Stable Diffusion's 150,000 GPU-hours to the dataset. Now: Stable Diffusion v1 trained on subsets of LAION-5B.
7. **Genie's actions** were listed as `left, right, jump`. Genie learns 8 unlabeled latent codes that people interpret that way. Reworded.

## Undefined acronyms (now defined at first use)

8. VR, PBR, UV, NeRF, 3DGS, TPU, SDS, LRM, LGM, VAE, PSNR, RL, HUD, CGI, VFX, DLSS (FSR and XeSS named as AMD and Intel products), TAA, MLP, C2PA. DDIM and G-buffer are referred back to L17 and L13 usage.

## Tone

9. Notes had "Highlight how remarkable this milestone is", "Notice how", "Look how cleanly", "Warm, clear close", and four exclamation marks (deck notes and chapter: "live!", "to the target!", "28%!"). Removed. Chapter: "extraordinary", "relentlessly", "the exact same" removed.
10. Greek letters named at first use: α (alpha) in accumulation, θ (theta) in Lambert. No em-dashes, no double underscores, no time steps (Δt not needed).

## Bullets that became pictures (new computed figures)

Generator: `tools/gen-lecture-figures-l20-sketch.mjs` (checks its own numbers), output `textbook/figures/g20-*.svg`.

11. **`g20-attention-growth.svg`**: scores per layer against frames (1 to 120, 1,024 tokens per frame) for full, 4× time-compressed, and factorized attention. Replaces the `n²` formula box; the 56× claim is now the red parabola.
12. **`g20-multiview.svg`**: top-down ring of 4 cameras; views made one at a time put the surface at 4 depths (up to 30 px apart), joint views meet at one point. Replaces the text definition of consistency; the epipolar figure moves to the supplement.
13. **`g20-drift-rollout.svg`**: an illustrative error model, `e(k+1) = a·e(k) + 0.01`, with a = 1.04 (clean context) and 0.85 (noisy context). Explains noise augmentation as "errors pulled back" instead of a bullet. Labeled as illustrative, not GameNGen data.
14. **`g20-taa-accum.svg`**: a 0.35 px wire rasterized with 1 center sample, 1 jittered frame, 32 Halton-jittered frames blended at α = 0.1, and a 256-sample reference (RMS error 0.124, 0.156, 0.015). Replaces the accumulation formula box.
15. **`g20-framegen-timeline.svg`**: render and display rows at 30 fps; with generation, B reaches the screen later. Carries item 1.
16. **`g20-vr-lag.svg`**: drag in pixels against latency for 50, 100, 200 °/s at 25 px/deg, 20 ms limit shaded. Replaces the lag formula box.

## Live demo added

17. `attention-lab` with `view:cost.size` (demo-full slide after the attention curve): n against n² on one image's patches, presets 256 / 1,024 / 4,096 tokens.

## Moved to the supplement (not deleted)

18. The worked attention formula, old log bar chart, and video strip.
19. Epipolar-line figure.
20. Genie (touched only; one GameNGen example of world models suffices).
21. Halton pattern figure and the accumulation update rule (with the 19-frame variance derivation).
22. Neural radiance caching (touched only).
23. Data and compute chart, LAION, provenance (C2PA, SynthID): no picture developed the provenance concept, and section 5 is now only the merged field.

## Other trims

24. Engine-needs slide: pivot, scale, collision hull moved to the note. Route 1 successors moved to the note; the slide's one bullet now says *why* Janus happens (each view scored alone).
25. Factorized attention saving at 120 frames is ~100× (15.1 B against 0.14 B), not the 16× that holds at 16 frames; the slide now says ~100× and the supplement keeps the 16-frame number.

## Open

26. The chapter banner and title still say "Sketch v2"; the deck is v4. Left for Marcel to rename with the next chapter pass.
27. GameNGen "900M frames" (in `gamengen-loop.svg`, not regenerated here) should be re-checked against the paper before the deck goes live.

---

## Change Log

| Version | Date             | Author | Summary                                         |
| ------- | ---------------- | ------ | ----------------------------------------------- |
| 1.0     | 2026-12-07T12:00 | Claude | Review written and applied (deck v4, 6 figures) |
