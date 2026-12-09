<!--
  CSS 551 · L20 supplement, promoted from sketch/L20-generative-3d-video/L20-sketch.md on 2026-12-08.
  reveal.js: FLAT deck ("---" only); "Note:" speaker notes; MathJax via lib/deck-math.js.
-->

### Supplement

<small>Material moved out of the core on 2026-12-07: formulas behind the pictures, and topics touched only briefly.</small>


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
- factorized: `F·T² + T·F²` for F frames of T tokens

</div><div style="flex:1 1 54%;">
<img src="../../lectures/L20-generative-3d-video/figures/attention-cost.svg" class="media-shot" style="width:100%; max-height:200px;" alt="log bar chart: 1 frame 1M scores, factorized 17M, full space-time 268M">
<img src="../../media/generative/video-strip.jpg" class="media-shot" style="max-height: 80px;" alt="six frames of a generated white dragon in snow"><small class="credit">Lumi's AI Dreams · Public domain · via Wikimedia Commons</small>
</div></div>


---

## Supplement: consistency as an epipolar line

<img src="../../lectures/L20-generative-3d-video/figures/epipolar-views.svg" class="media-shot" style="max-height: 220px;" alt="ray from camera 0 projects onto an epipolar line in camera 90">

- every candidate depth along Camera 0's ray projects (through `V` and `P`) onto one line in Camera 90: the **epipolar line**
- a consistent second view must put the surface somewhere on that line


---

## Supplement: Genie (actions learned from unlabeled video)

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 60%; text-align:center;"><img src="../../lectures/L20-generative-3d-video/figures/genie-latent-actions.svg" class="media-shot" style="max-width:100%; width:auto; max-height:215px;" alt="unlabeled frame pairs enter a Latent Action Model that discovers discrete actions which steer a Dynamics Model to make any prompt or sketch playable"></div>
<div style="flex:1 1 40%; text-align:center;"><img src="../../media/papers/paper-genie-trajectories.png" class="media-shot" style="max-width:100%; width:auto; max-height:220px; border-radius:6px;" alt="Genie paper trajectories: same starting prompt image steered into two different playable rollouts by Player 1 and Player 2"><small class="credit">Genie (Bruce et al., DeepMind, ICML 2024) · fair use</small></div>
</div>

- **Genie** (`arXiv:2402.15391`): an **11B-parameter** model trained on unlabeled platformer videos, so no recorded controller logs are needed
- it learns **8 discrete latent actions** from frame pairs; people find they behave like left, right, jump, so a prompt image becomes playable


---

## Supplement: the Halton pattern and the accumulation rule

<div style="display:flex; gap:16px; align-items:center;"><div style="flex:0 0 54%; font-size:0.78em;">

<div class="def"><span class="tag">Temporal accumulation</span>

```text
   history  ←  (1 − α) · history  +  α · current
```

- `history`: motion-warped running average; `current`: new frame; `α`: new-frame weight

</div>

- at `α = 0.1` the variance is `α / (2 − α) = 1/19` of one frame: a **19-frame** average

</div><div style="flex:1 1 46%;">
<img src="../../lectures/L20-generative-3d-video/figures/halton-jitter.svg" class="media-shot" style="width:100%; max-height:230px;" alt="magnified pixel showing Halton base 2 and 3 sub-pixel positions evenly filling the pixel across frames 1 to 8">
<small>Halton sub-pixel jitter across 8 frames</small>
</div></div>


---

## Supplement: neural radiance caching

<div style="display:flex; gap:14px; align-items:center;">
<div style="flex:0 0 47%; text-align:center;"><img src="../../lectures/L20-generative-3d-video/figures/radiance-cache.svg" class="media-shot" style="max-width:100%; width:auto; max-height:210px;" alt="camera ray takes 1 to 2 exact path-traced bounces then queries an online MLP radiance cache while 3 percent training-tail rays update the cache live"></div>
<div style="flex:1 1 53%; text-align:center;"><img src="../../media/papers/paper-nrc-teaser.jpg" class="media-shot" style="max-width:100%; width:auto; max-height:215px; border-radius:6px;" alt="Neural Radiance Caching teaser comparing raw path tracing, ReSTIR, +NRC at 88 to 111 fps, and offline reference"><small class="credit">NRC (Müller et al., NVIDIA, SIGGRAPH 2021) · fair use</small></div>
</div>

- a small MLP (multilayer perceptron) **trained while the game runs** predicts indirect light after 1 or 2 path-traced bounces (~2.6 ms of a 16.7 ms frame)
- no pretraining: it adapts as doors open and lamps move


---

## Supplement: data, compute, and provenance

<img src="../../lectures/L20-generative-3d-video/figures/scale-compute-log.svg" class="media-shot" style="max-height: 185px;" alt="log-scale bar chart comparing course digit demo 60K digits on 1 CPU, GameNGen 900M frames on 128 TPUs, and Stable Diffusion v1 5.85B web pairs on 150K GPU-hours">

- **LAION-5B** (Schuhmann et al. 2022): `5.85 billion` web image-text pairs; Stable Diffusion v1 trained on subsets of it for ~**150,000 A100 GPU-hours**; licensing, consent, memorization, and energy remain open questions
- **C2PA** (Coalition for Content Provenance and Authenticity) attaches tamper-evident origin metadata (lost if stripped); **SynthID** (Google DeepMind, 2023) hides a statistical watermark in the pixels (survives resizing, detection is probabilistic); neither proves an unmarked image is real

