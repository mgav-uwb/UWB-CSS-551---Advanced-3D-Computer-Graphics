<!--
  CSS 551 · L20 supplement, updated 2026-12-10 (Data, compute, and provenance promoted to core Section 5).
  reveal.js: FLAT deck ("---" only); "Note:" speaker notes; MathJax via lib/deck-math.js.
-->

### Supplement

<small>Formulas behind the pictures and extra frontier topics, for reference and questions, not required for the 2-hour core.</small>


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
- factorized: `F·T² + T·F²` for `F` frames of `T` tokens each

</div><div style="flex:1 1 54%;">
<img src="../../lectures/L20-generative-3d-video/figures/attention-cost.svg" class="media-shot" style="width:100%; max-height:200px;" alt="log bar chart: 1 frame 1M scores, factorized 17M, full space-time 268M">
<img src="../../media/generative/video-strip.jpg" class="media-shot" style="max-height: 80px;" alt="six frames of a generated white dragon in snow"><small class="credit">Lumi's AI Dreams · Public domain · via Wikimedia Commons</small>
</div></div>


---

## Supplement: multi-view consistency as an epipolar line

<img src="../../lectures/L20-generative-3d-video/figures/epipolar-views.svg" class="media-shot" style="max-height: 220px;" alt="ray from camera 0 projects onto an epipolar line in camera 90">

- every candidate depth along Camera 0's ray projects (through `V` and `P`) onto one straight line in Camera 90: the **epipolar line**
- a geometrically consistent second view must place the matching surface point somewhere on that line


---

## Supplement: Genie (actions learned from unlabeled video)

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 60%; text-align:center;"><img src="../../lectures/L20-generative-3d-video/figures/genie-latent-actions.svg" class="media-shot" style="max-width:100%; width:auto; max-height:215px;" alt="unlabeled frame pairs enter a Latent Action Model that discovers discrete actions which steer a Dynamics Model to make any prompt or sketch playable"></div>
<div style="flex:1 1 40%; text-align:center;"><img src="../../media/papers/paper-genie-trajectories.png" class="media-shot" style="max-width:100%; width:auto; max-height:220px; border-radius:6px;" alt="Genie paper trajectories: same starting prompt image steered into two different playable rollouts by Player 1 and Player 2"><small class="credit">Genie (Bruce et al., DeepMind, ICML 2024) · fair use</small></div>
</div>

- **Genie** (`arXiv:2402.15391`): an **11B-parameter** world model trained on unlabeled 2D platformer videos, with no recorded controller logs
- a **latent action model** discovers **8 discrete actions** from frame pairs alone; humans find they behave like left, right, and jump, turning any prompt or sketch into a playable level


---

## Supplement: the Halton pattern and the TAA rule

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 54%; font-size:0.78em;">

<div class="def"><span class="tag">Temporal accumulation (TAA)</span>

```text
   history  ←  (1 − α) · history  +  α · current
```

- `history`: motion-warped running average; `current`: new frame; `α` (alpha): new-frame weight

</div>

- at `α = 0.1`, the steady-state noise variance is `α / (2 − α) = 1/19` of one frame: equivalent to a **19-frame** average

</div><div style="flex:1 1 46%;">
<img src="../../lectures/L20-generative-3d-video/figures/halton-jitter.svg" class="media-shot" style="width:100%; max-height:230px;" alt="magnified pixel showing Halton base 2 and 3 sub-pixel positions evenly filling the pixel across frames 1 to 8">
<small>Halton base-2 / base-3 sub-pixel jitter across 8 frames</small>
</div></div>


---

## Supplement: neural radiance caching (NRC)

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 47%; text-align:center;"><img src="../../lectures/L20-generative-3d-video/figures/radiance-cache.svg" class="media-shot" style="max-width:100%; width:auto; max-height:210px;" alt="camera ray takes 1 to 2 exact path-traced bounces then queries an online MLP radiance cache while 3 percent training-tail rays update the cache live"></div>
<div style="flex:1 1 53%; text-align:center;"><img src="../../media/papers/paper-nrc-teaser.jpg" class="media-shot" style="max-width:100%; width:auto; max-height:215px; border-radius:6px;" alt="Neural Radiance Caching teaser comparing raw path tracing, ReSTIR, +NRC at 88 to 111 fps, and offline reference"><small class="credit">NRC (Müller et al., NVIDIA, SIGGRAPH 2021) · fair use</small></div>
</div>

- a tiny **MLP** (multilayer perceptron) **trained online while the game runs** predicts distant indirect light after 1–2 exact path-traced bounces (~`2.6 ms` of a `16.7 ms` frame)
- **no pretraining**: about 3% of rays trace deeper to supply live training targets, so the cache adapts immediately as doors open and lights move

