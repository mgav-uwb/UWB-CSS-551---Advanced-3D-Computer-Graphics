<!--
  CSS 551 · L18 SKETCH v2 (Function-First Restructuring): Diffusion Models II.
  Follows the exact same conceptual spine as L17 Sketch v2:
    1. End goals, desirable properties, and real examples (upgrading the promptless digit denoiser)
    2. What function do we approximate for GUIDED generation? (conditioning, dropout, CFG, repairs)
    3. What SPACE should x live in? (latent diffusion, VAE, cross-attention, DiT)
    4. How do we make sampling FAST? (flow matching, reflow, distillation)
    5. Spatial & 3D control back to the graphics pipeline (ControlNet, depth pitfall, inpainting, SDEdit, SDS)
    6. Evaluating production generators + what still breaks + HW8 & wrap

  reveal.js: FLAT deck ("---" only); Note: speaker notes; plain unicode math;
  zero em-dashes or en-dashes; never two "_" on one line outside code/backticks.
-->

<span class="sketch-pill">Draft Sketch v2 · Function-First Flow</span>

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 18: Diffusion Models II**

> Turn Tuesday's promptless digit denoiser into a controllable, high-resolution, fast production generator without changing the core diffusion engine.

<small>Autumn 2026 · Thu 5:45 to 7:45 PM (in person) · Dr. Marcel Gavriliu · <a href="../index.html">Sketch Studio</a> · <a href="../textbook/diffusion-models.html#part-2">Chapter Part II</a></small>

Note: L18 Sketch v2 applies the exact same conceptual lens as L17 Sketch v2. Tuesday ended with a promptless/simple-class 20x20 digit denoiser and three open gaps: rich guidance, speed/resolution at scale, and real evaluation. Tonight solves each gap in order while keeping the core diffusion recipe unchanged.

---

## Tonight's arc: from the digit model to a production tool

0. **Recap**: the big ideas of L17 (5-minute break after part 3)
1. **Goals, properties & examples**: what turns a 20×20 digit denoiser into a production tool?
2. **Guidance**: how does `f(x_t, t, c)` listen to a condition, and what does forcing it cost?
3. **Space & scale**: compressed latents, captions via attention, DiT
4. **Speed**: straight paths (flow matching, reflow) and distillation from 1,000 steps to 4
5. **Pipeline control & 3D**: ControlNet on depth/normals, inpainting, SDEdit, score distillation
6. **Evaluation & limits**: FID, precision/recall, CLIP score, memorization, and **HW8**

<small>Reading: <a href="../textbook/diffusion-models.html#part-2">Diffusion Models (Sketch v2, Part II)</a> · Live comparison: <a href="../../lectures/L18-diffusion-2/index.html">current L18</a></small>

Note: State the unifying thesis right away: every modern production upgrade leaves L17's diffusion engine intact and modifies one of three knobs: what goes into the denoiser, what space x lives in, or how straight the sampling path is.

---

### 0. Recap: the big ideas of L17

<small>(~8 min)</small>

Note: Five slides, one big idea each: the goal, the thermodynamic idea, the exact denoiser, training, sampling. Ask the room for each before revealing it.

---

## Recap 1: the goal is novel images

- **goal**: draw new images that look like the training set, without copying it
- examples: new digits, faces, textures, renders
- the training set is a cloud of points in pixel space (a 20×20 digit is one point in 400 dimensions); a new image is a new point **near** that cloud
- copying a training image is easy and worthless; drawing a plausible new one is the problem

Note: Everything below serves this goal. The two ways to fail are blur (an average of images) and memorization (a copy of one).

---

## Recap 2: the idea comes from thermodynamics

<div style="text-align:center;"><img src="../../textbook/figures/diff-spiral-forward6.svg" class="media-shot" style="max-height:200px;" alt="spiral data points spreading into a Gaussian cloud at t = 0, 0.05, 0.1, 0.3, 0.6 and 1"></div>

- **forward** (easy, no learning): destroy structure by adding Gaussian noise until only noise is left, like ink diffusing in water
- **reverse** (the hard part): undo it in many small steps; each small step is a simple denoising problem
- the network learns to approximate the **exact denoiser**, the best possible answer to each small step

Note: Sohl-Dickstein et al. 2015 took the idea from non-equilibrium statistical physics: a slow diffusion process destroys structure, and if each step is small, the reverse of each step is simple enough to learn.

---

## Recap 3: the forward jump and the exact denoiser

<div class="def"><span class="tag">Definition (forward jump and exact denoiser)</span>

```text
   forward:   x_t = √ᾱ_t · x₀ + √(1 − ᾱ_t) · ε
   weights:   wᵢ  = softmax( −‖x_t − √ᾱ_t · x⁽ⁱ⁾‖² / (2(1 − ᾱ_t)) )
   denoiser:  x̂₀  = Σᵢ wᵢ x⁽ⁱ⁾  =  E[x₀ | x_t, c]
```

- ε (epsilon): Gaussian noise; `ᾱ_t` (alpha-bar): the picture's share at level t, set by the schedule; x⁽ⁱ⁾: training image i; x̂₀: the best guess of the clean image

</div>

- the exact denoiser is a weighted **average of training images**: an average at high noise, the nearest image at low noise
- run exactly, it only reproduces training images: it **memorizes**

Note: The exact formula is the ideal answer to "which clean image produced x_t?" over the training set. Its flaw is the goal's flaw: it can only return training images or blends of them.

---

## Recap 4: training data and training

```text
   x0, c = random_batch(images)                  # clean images and their classes
   t     = uniform(0, 1)                         # a random noise level
   eps   = normal(0, 1, shape=x0.shape)          # fresh Gaussian noise
   xt    = sqrt(abar(t)) * x0 + sqrt(1 - abar(t)) * eps     # the training input
   loss  = mean((net(xt, t, c) - x0)**2)         # plain regression toward x0
```

- training pairs are free: every draw of `(x₀, t, ε)` makes a new input `x_t` with a known answer `x₀`
- minimizing squared error makes `net(x_t, t, c)` approximate the exact denoiser's average
- the network is **smooth**, so it cannot store the lookup exactly: between training images it **draws** new ones

Note: This is why diffusion generalizes: the regression target is the exact denoiser, but the network's approximation of it is what produces novel images.

---

## Recap 5: sampling (unchanged tonight)

<div class="def"><span class="tag">Definition (L17's forward jump and DDIM reverse step)</span>

```text
   forward:   x_t   = √ᾱ_t · x₀ + √(1 − ᾱ_t) · ε
   guess:     x̂₀    = net(x_t, t, c)
   implied:   ε̂     = (x_t − √ᾱ_t · x̂₀) / √(1 − ᾱ_t)
   DDIM:      x_t′  = √ᾱ_t′ · x̂₀ + √(1 − ᾱ_t′) · ε̂
```

- x₀: clean image; x_t: image at noise level t (0 clean to 1 static); ε (epsilon): Gaussian noise; c: condition (or none)
- `ᾱ_t`, `ᾱ_t′` (alpha-bar): signal share at t and next lower level t′; hats mark estimates

</div>

- start from pure noise; guess `x̂₀`, then re-noise to a slightly lower level; repeat
- tonight's thesis: every method changes **what goes into `x̂₀`**, **where `x` lives**, or **the path shape**; the engine stays

Note: One clean recap slide anchoring everything to L17 and HW8.

---

### 1. Goals, desirable properties, and examples

<small>(~5 min)</small>

Note: Start from the real gaps left open at the end of L17, write down the production rubric, show real examples, and pin down our 3-line L17 starting point.

---

## Where L17 left us, and the four gaps to close

Tuesday's 1,002,064-weight MLP proved the diffusion recipe works on 20×20 digits, but four gaps stand between it and a production graphics tool:

| gap left by L17 | what a real tool needs | tonight's answer |
| --- | --- | --- |
| **weak control** | obey text prompts, negative prompts, depth, edges, sketches | conditioning, **CFG**, cross-attention, **ControlNet**, **SDEdit** |
| **tiny resolution** | 512×512+ color images on one consumer GPU (graphics processing unit) | **latent diffusion** (VAE compression, 48× smaller) |
| **slow sampling** | interactive 4 to 20 steps instead of 1,000 | **flow matching**, reflow, progressive distillation |
| **blind evaluation** | nearest-neighbor distance misses blur, variety & prompt fit | **FID**, **precision & recall**, **CLIP** score, extraction tests |

Note: Tie directly back to L17's closing evaluation slide Every section tonight directly closes one row of this table.

---

## Examples of what we are building tonight

<div style="text-align:center;"><img src="../../media/generative/cfg-row.jpg" class="media-shot" style="width:100%; max-height:200px;" alt="same prompt and seed at guidance weights 2.5 to 30 growing sharper then oversaturated"><small class="credit">guidance weight w: 2.5 to 30 (MrAlanKoh · CC BY-SA 4.0)</small></div>

<div style="display:flex; gap:14px; justify-content:center; align-items:flex-end; margin-top:10px;">
<div style="text-align:center;"><img src="../../media/generative/controlnet-depth.jpg" class="media-shot" style="max-height:240px;" alt="depth map of a toy robot at a lectern turned into a stormtrooper in the exact same pose"><small class="credit">ControlNet depth control (lllyasviel · Apache-2.0)</small></div>
<div style="text-align:center;"><img src="../../media/ai/hair-render-source.jpg" class="media-shot" style="max-height:240px;" alt="primitive hair render"><small class="credit">primitive render</small></div>
<div style="text-align:center;"><img src="../../media/ai/hair-render-realistic.jpg" class="media-shot" style="max-height:240px;" alt="realistic edit of hair render"><small class="credit">Gemini realistic edit</small></div>
</div>

Note: Show the three control modes students will understand by the end of tonight: tuning how hard a prompt pulls (guidance), imposing exact 3D pose from a depth map (ControlNet), and starting from a rough render (SDEdit / image-to-image).

---

### 2. Guided generation: what function should the network learn?

<small>(~24 min)</small>

Note: Apply our function-approximation lens to guidance: we know the network approximates a local denoiser. How do we pass a condition c into that function, and why is plain conditioning often too weak?

---

## Five ways a condition `c` enters the denoiser

| mechanism | how the network reads `c` | used in |
| --- | --- | --- |
| **embedding added** | learned vector per class, added to hidden state | class-conditional U-Nets; the time code in many models |
| **cross-attention** | image regions attend to caption word vectors at every layer | Stable Diffusion, Imagen |
| **concatenation** | a class code, or a spatial image (mask, low-res) stacked onto `x_t` | course digit net (class code); inpainting, super-resolution |
| **adapter** | trainable encoder copy reads `c`, adds features to frozen net | ControlNet |
| **guidance** | amplifies conditional minus unconditional guess at sampling time | stacks with **all** of the above |

- the first four decide **what the network sees**; guidance decides **how hard the sampler listens**

Note: Separate input plumbing (rows 1 to 4) from sampler steering (row 5). Guidance is orthogonal and combines with any input mechanism.

---

## Inside the inputs: class slot and sinusoidal time

The course's digit network (1,002,064 weights) concatenates three vectors into one flat input:

```text
   [ noisy image: 400 numbers | time t: 64 numbers | class c: 64 numbers ]  →  528 numbers

   digit c = 0 … 9   →  learned 64-vector for that digit
   "no class" (∅)    →  an eleventh learned 64-vector
```

- **time `t` becomes 64 sines & cosines** at 32 frequencies (same Fourier idea as L15 & L19): slow waves mark rough position in the run; fast waves separate neighboring steps
- **one coin flip in training** (drop `c` to `∅` with probability **0.15**): one network learns **both** `net(x_t, t, c)` and `net(x_t, t, ∅)` with shared weights
- drop too rarely -> weak unconditional baseline; too often -> weak conditional guess (10 to 20 % is standard)

Note: the 15% label dropout we glimpsed in L17 exists specifically so one network supplies both estimates that classifier-free guidance needs.

---

## Classifier-free guidance (CFG)

Plain conditioning (`w = 1`) often produces muddy, hesitant prompt matches. Run the network **twice** per step (with `c` and with `∅`) and **extrapolate past** the conditional guess (Ho & Salimans 2022):

<div class="def"><span class="tag">Definition (classifier-free guidance)</span>

```text
   x̂₀  ←  x̂₀(∅)  +  w · ( x̂₀(c) − x̂₀(∅) )
```

- x̂₀(c): clean guess given condition c; x̂₀(∅): guess for "no class" (∅, empty set); w: guidance weight

</div>

<div style="display:flex; gap:18px; align-items:center;"><div style="flex:0 0 52%; font-size:0.78em;">

- `w = 0`: ignores `c`; `w = 1`: plain conditioning; `w > 1`: exaggerates `c`
- Stable Diffusion's "guidance scale" is this `w`; Ho & Salimans's weight is this `w − 1`
- guiding `x̂₀` or `ε̂` gives the **same** step
- **cost**: two forward passes per step (**doubles** compute)

</div><div style="flex:1 1 48%;">
<img src="../../textbook/figures/diff-net-guidance.png" class="media-shot" style="width:100%; max-height:215px;" alt="digits requested as 3 from eight fixed noises across guidance weights 0, 1, 2, 4, and 8">
<small>asked for a 3; rows w = 0, 1, 2, 4, 8</small>
</div></div>

Note: Walk through the rows of diff-net-guidance.png: w = 0 draws whatever digit the noise was closest to; w = 1 draws varied 3s; w = 2 to 4 makes bolder, more typical 3s; w = 8 blots and clamps.

---

## History and negative prompts

Why is it called *classifier-free*? Dhariwal & Nichol (2021) first steered samplers with a **separate classifier** trained on noisy images at every noise level (only worked for fixed class lists like ImageNet's 1,000 classes).

- **Ho & Salimans (2022)** showed via Bayes' rule that `x̂₀(c) − x̂₀(∅)` points in the same direction as the classifier gradient, removing the extra network and unlocking free-form **captions** and **depth**

**Negative prompts** reuse the same formula: put what you **do not** want into the `∅` slot (still two passes, as for plain CFG)

<div class="problem-card"><b>Guidance with a negative prompt</b><p>x̂₀(neg) + w · (x̂₀(c) − x̂₀(neg))</p><p>steps toward prompt c and away from negative caption neg (two passes, as for plain CFG)</p></div>

- typing `"blurry, extra fingers"` pushes away from the model's own notion of those (and can over-correct at high `w`)

Note: Negative prompts are not an extra feature or architecture: they simply replace the empty-prompt slot with a caption to push away from.

---

<!-- .slide: class="demo-full" -->

## The guidance knob, live (trained network)

<div class="cockpit" data-demo="diffusion-net" data-controls="guide,steps"><pre class="viz-fallback">  trained 1M-weight MLP denoiser on 60,000 MNIST digits
  buttons: digit condition    guide: classifier-free weight w    steps: DDIM count
  watch nearest-training-digit distance stay well above 0 at every w
  MNIST (LeCun, Cortes, Burges) · CC BY-SA 3.0</pre></div>

Note: Pick digit 3. Predict before clicking: w = 0 ignores the label; w = 1 gives varied 3s; w = 2 to 4 thickens and narrows variety; w = 8 blots. Notice nearest-digit distance stays well above 0: guidance makes samples more typical, not copies.

---

<!-- .slide: class="demo-full" -->

## Guidance on L17's exact lookup denoiser, live

<div class="cockpit" data-demo="diffusion-digits" data-controls="smooth,guide"><pre class="viz-fallback">  2,000 MNIST digits (20×20); exact posterior-mean denoiser
  digit buttons: condition (3)    guide: CFG weight w    smooth: bandwidth h
  at smooth = 0 (exact), distance stays 0.000 at every w; at smooth = 3, rising w pulls back toward training 3s
  MNIST (LeCun, Cortes, Burges) · CC BY-SA 3.0</pre></div>

Note: A check that connects back to L17: on the exact denoiser (smooth = 0), raising w changes nothing at the end because one training digit already holds weight 1. With smooth = 3, raising w slides soft hybrids back toward crisp training 3s and saturates strokes.

---

## Tradeoff: guidance buys prompt fit, costs variety and saturation

| `w` | pixels clamped at full white (eight 3s, 30 steps) | visual effect |
| --- | --- | --- |
| 1 | 7.3 % | varied, natural 3s |
| 2 | 8.8 % | bolder |
| 4 | 10.9 % | thick, increasingly alike |
| 8 | 15.9 % | blotched, clipped at the rail |

<img src="../../media/generative/cfg-row.jpg" class="media-shot" style="max-height: 112px;" alt="same prompt and seed at guidance scales 2.5, 7.5, 12.5, 20 and 30 growing saturated">
<small class="credit">MrAlanKoh · CC BY-SA 4.0 · via Wikimedia Commons</small>

- at scale, text-to-image sits near `w ≈ 7`; past that, colors clip and layouts collapse
- **two clean repairs**: (1) **rescale** instead of clipping; (2) apply `w` only in the **middle** of sampling

Note: Every doubling of w pushes more pixels to the display rail. Let's inspect both repairs next.

---

## Repair 1: dynamic thresholding (rescale, do not clip)

Imagen (Saharia et al. 2022, arXiv:2205.11487) rescales an overshooting estimate so bright pixels keep their relative contrast:

<div class="def"><span class="tag">Definition (dynamic thresholding)</span>

```text
   s        =  a high percentile of pixel magnitudes |x̂₀|, at least 1
   rescale  =  clip x̂₀ to [−s, s], then divide by s
```

- x̂₀: the guided clean-image estimate (one value per pixel)

</div>

```text
   guided estimate (5 pixels):  ( 1.1,  −0.1,  0.4,  −0.9,  1.3 )
   plain clip to [−1, 1]:       ( 1.0,  −0.1,  0.4,  −0.9,  1.0 )    brightest two flattened together
   rescale by s = 1.3:          ( 0.846, −0.077, 0.308, −0.692, 1.0 )  relative ratios preserved
```

- clipping erases differences past `1.0`, causing posterized saturation; rescaling keeps structure intact (and remaining steps restore contrast)

Note: On five pixels s is simply the max (1.3); in a full image s is a high percentile like the 99.5th so a handful of outlier pixels do not dim the whole frame.

---

## Repair 2: guidance interval (guide only where it helps)

Kynkäänniemi et al. (2024, arXiv:2404.07724): guidance is **harmful at high noise**, **unnecessary at low noise**, and helpful only in the **middle**

```text
   30 steps, guidance every step:       30 × 2 = 60 network passes
   guidance on 10 middle steps only:    20 × 1 + 10 × 2 = 40 passes     (one-third cheaper)
```

- a pass: one evaluation of the network; a guided step needs two, with `c` and with `∅`

- **at high noise**: every guess is near the dataset mean; extrapolating it shoves all seeds toward the **same** layout (killing variety)
- **at low noise**: the object is already decided; guidance only cranks up contrast
- restricting `w` to the middle improved ImageNet-512 **FID** (Fréchet inception distance; lower is better) from **1.81** to **1.40**

Note: Better quality, more variety, and 33% faster sampling just by turning guidance off at the two ends of the noise schedule.

---

### 3. What space should `x` live in? Latents, text, and architecture

<small>(~22 min)</small>

Note: Second big gap from L17: our digit network ran on 400 pixel numbers. A 512x512 RGB photograph has 786,432 numbers How do we scale resolution, captions, and network size?

---

## Three scalings: from our digit MLP to Stable Diffusion

| | course digit net | Stable Diffusion (2022) |
| --- | --- | --- |
| **the point `x`** | 20×20 gray (400 numbers) | **64×64×4 latent** (16,384 numbers) for a 512×512×3 image |
| **the condition `c`** | class index (64-vector) | **caption** via CLIP (contrastive language-image pretraining) text encoder |
| **the network** | 3-layer MLP (`10⁶` weights) | U-Net, later DiT (diffusion transformer), `~10⁹` weights |
| **schedule, loss, sampler, CFG** | | **identical** |

<img src="../../textbook/figures/diff-guidance-latent.svg" class="media-shot" style="max-height: 118px;" alt="left: guidance as extrapolation; right: latent diffusion encoder, denoiser with cross-attention, and decoder">

Note: Pause on the last row of the table: the math from L17 did not change. Only three engineering pieces scale: the point space, the condition representation, and the denoiser backbone.

---

## Scaling the point: latent diffusion (48× smaller)

Denoising 786,432 pixel numbers 1,000 times per image is unaffordable. **Latent diffusion** (Rombach et al. 2022 = Stable Diffusion) compresses once, diffuses in latent space, and decodes once:

<div class="def"><span class="tag">Definition (latent diffusion)</span>

```text
   z = E(x)                 encode image once
   sample z by diffusion    run the entire L17 recipe on z
   x = D(z)                 decode once
```

- x: 512×512×3 image (786,432 numbers); z: 64×64×4 latent (16,384 numbers, **48× fewer**); E, D: encoder and decoder

</div>

```text
   numbers pushed through the denoiser per image:
     1,000 steps on pixels:    786,432,000
        30 steps on latents:       491,520      (1,600× fewer: 48× from the latent, 33× from fewer steps)
```

- latent space holds **layout, shape, and color**; the decoder re-synthesizes fine high-frequency texture

Note: This single change moved text-to-image from data-center clusters onto consumer gaming GPUs.

---

## Why a VAE (variational autoencoder) sits behind the latent

Why not use a plain autoencoder? Diffusion samples land **between** training latents; a plain decoder has "holes" and outputs garbled artifacts between points.

A **VAE** (Kingma & Welling 2013) fixes that by training on **neighborhoods**:
- the **encoder** maps each image to a small Gaussian **cloud** (center + spread), not a single point
- the **decoder** trains on random draws from that cloud, so every point in the neighborhood decodes cleanly
- a gentle penalty pulls clouds toward a standard bell curve: **no holes** in latent space

Note: This explains why Stable Diffusion's autoencoder is specifically a VAE with perceptual and adversarial losses, and why its latents are smooth enough for diffusion to sample between training points.

---

## Tradeoff: what 8× downsampling costs

Each latent cell summarizes an **8×8 block** of pixels (4,096 cells for a 512×512 image). Everything *inside* a cell is invented by the VAE decoder, not denoised

<img src="../../lectures/L18-diffusion-2/figures/latent-blocks.svg" class="media-shot" style="max-height: 220px;" alt="12-pixel letter A spanning 1.5 latent cells and 32-pixel face spanning 16 cells">

- **small text, distant faces, and fingers** occupy only a handful of latent cells: that is why latent models misspell signs and draw six fingers first
- modern fixes: more latent channels (**16** instead of 4 in SD3 / Flux) and higher base resolutions

Note: Concrete pixel arithmetic explains the most famous artifacts of AI image generation immediately.

---

## Scaling the condition: text via cross-attention

Replace the 64-number class slot with a sequence of **word vectors**, read by **cross-attention** at every layer:

<img src="../../lectures/L18-diffusion-2/figures/cross-attention.svg" class="media-shot" style="max-height: 200px;" alt="image regions sending queries to caption words so region 1 attends to red cube and region 2 attends to blue sphere">

- each **image region** sends a **query**; each **caption word** offers a **key** and **value**
- different regions listen to different words: that is how `"red cube left of blue sphere"` puts each object in its place
- **practical limit**: CLIP's text tower truncates at **77 tokens**; words past token 77 silently vanish

Note: Connect directly to L15's attention mechanism: queries from the image latent, keys and values from the text encoder.

---

## Bonus: attention maps are editable, and text encoders matter

A word's cross-attention weights across image regions form a **2D spatial map** of where that word acts.

- **Prompt-to-Prompt** (Hertz et al. 2022): generate once and save the attention maps; swap `"cube"` -> `"sphere"` and replay with the saved maps -> **only the object changes**, layout stays locked

| model | text encoder | trained on | strength |
| --- | --- | --- | --- |
| Stable Diffusion v1 | CLIP ViT-L/14 (vision transformer) | image-caption pairs | knows visual appearance |
| **Imagen** (Saharia et al. 2022) | **T5** (frozen language model) | text only | knows composition, counting, negation |

- Imagen's headline finding: scaling the **language model** improved image-text alignment **much more** than scaling the image denoiser (modern systems often pair CLIP + T5)

Note: Notice how cross-attention unlocks local word-level editing (our L17 editability property) and why modern systems invest heavily in large language encoders.

---

## Scaling the denoiser backbone: MLP -> U-Net -> DiT

- **course digit net**: 3-layer MLP (`10⁶` weights, 15 min on CPU)
- **2020 to 2022 (DDPM, SD v1/v2)**: **U-Net** (convolutional encoder-decoder with skip connections + attention at coarse scales)
- **2023 onward (DiT, Peebles & Xie 2023; SD3, Flux, Sora)**: **diffusion transformer**: patchify the latent into tokens and stack transformer blocks; quality scales cleanly with compute

```text
   64×64×4 latent, 2×2 patches  →  32×32 = 1,024 tokens (16 numbers each)
   one full self-attention layer scores every pair:  1,024² = 1,048,576 scores
```

- remember that `n²` token-pair bill: it becomes the central bottleneck of **video diffusion** in Lecture 20

Note: Highlight continuity: the architecture evolved twice while the noise, loss, sampler, and CFG stayed unchanged. Flag the 1,024-squared score count as a direct bridge to L20.

---

## Break (5 minutes)

<div style="text-align:center; font-size:2em; margin-top:1.5em;">5-minute break</div>

Note: Halfway: recap, goals, guidance and scale are done (about 60 minutes). Restart with speed.

---

### 4. How do we make sampling fast? Straight paths & distillation

<small>(~14 min)</small>

Note: Third gap from L17: why did DDPM need 1,000 steps and DDIM 20 to 50? Because diffusion paths curve. Straighten the path or distill the trajectory and step counts drop to 1 to 4.

---

## Flow matching: straighten the path

<div style="display:flex; gap:18px; align-items:center;"><div style="flex:0 0 50%; font-size:0.78em;">

- diffusion paths curve because signal and noise scale at nonlinear rates
- **flow matching** (Lipman et al. 2022; Liu et al. 2022) joins each clean image `x₀` and noise `z` (L17's ε) by a **straight line**: `x_t = (1 − t)·x₀ + t·z`
- train the net by plain MSE to predict the constant **velocity** `z − x₀` along that line
- an Euler step (`Δt` along the current velocity) is exact on one straight line; the learned field is only **close** to straight (crossing pairs bend it, next slide), so far fewer steps suffice

</div><div style="flex:1 1 50%;">
<img src="../../textbook/figures/diff-flow-paths.svg" class="media-shot" style="width:100%; max-height:370px;" alt="six particles under DDIM vs flow matching showing straighter flow paths">
<small>same 6 starts: DDIM (curved) vs. flow matching (straight)</small>
</div></div>

Note: Same MSE loss, same conditioning, same CFG, simpler algebra, straighter trajectories. This is the formulation behind Stable Diffusion 3 and Flux.

---

## Straighter paths halve error at low step budgets

Exact denoiser on the 2D spiral (300 samples, mean distance to data; lower is better):

| steps | DDIM mean distance | flow matching mean distance |
| --- | --- | --- |
| 10 | 0.0641 | **0.0342** |
| 20 | 0.0197 | **0.0099** |
| 50 | 0.0086 | 0.0077 |
| 100 | 0.0081 | 0.0055 |

<img src="../../textbook/figures/diff-sampler-steps.svg" class="media-shot" style="max-height: 118px;" alt="mean distance vs step count for DDPM, DDIM, and flow matching on a log axis">

- at 10 to 20 steps (the interactive budget), straight flow paths cut discretization error in half

Note: Numbers from textbook/figures/numbers.json (samplerSteps).

---

## Crossing paths, reflow, and distillation

<img src="../../lectures/L18-diffusion-2/figures/reflow-crossing.svg" class="media-shot" style="max-height: 135px;" alt="random pairings cross so the average velocity bends; reflow re-pairs along non-crossing model trajectories so paths stay straight">

- **reflow (rectified flow)**: random pairs cross and bend; re-pairing each `z` with the model's own non-crossing output straightens paths toward 1 to 4 steps

<div style="font-size: 0.88em;">

| method | idea | steps |
| --- | --- | --- |
| DDPM (2020) / DDIM (2021) | stochastic reverse chain / deterministic ODE | 1,000 / 20 to 50 |
| **progressive distillation** (2022) | student learns 2 teacher steps in 1; repeat 8× (guidance distillation, Meng et al. 2023, folds CFG in too) | 1,024 -> **4** |
| **consistency models** (2023) | map every point on an ODE trajectory straight to `x₀` | **1 to 2** |

</div>

Note: Guided 50-step sampling costs 100 network evaluations; a 4-step guidance-distilled model costs 4 evaluations (25x fewer).

---

### 5. Spatial & 3D control: back to the graphics pipeline

<small>(~18 min)</small>

Note: Text alone cannot place a chair at exact coordinates or keep a character's pose. Now connect diffusion directly to our CSS 551 rendering pipeline: depth, normals, masks, rough renders, and 3D scenes.

---

## ControlNet: exact structure from your renderer

<div class="two"><div style="font-size: 0.82em;">

**ControlNet** (Zhang et al. 2023) trains a copy of the frozen encoder on depth, normals, or edges, wired back via **zero-initialized** layers:

- at step 0, zero-init leaves the frozen model **unchanged**
- frozen backbone keeps appearance; copy learns *"respect this geometry"*
- **graphics bridge**: your renderer already outputs exact depth and normals

</div><div>

<img src="../../media/generative/controlnet-depth.jpg" class="media-shot" style="max-height: 230px;" alt="depth map of a toy robot at a lectern turned into a stormtrooper in the same pose">
<small class="credit">lllyasviel/ControlNet README · Apache-2.0</small>

</div></div>

Note: Zero-initialized residual connections (zero convolutions) are a recurring trick across adapters and LoRAs: start from an identity perturbation so pretraining is never destroyed.

---

## Graphics pitfall: your depth buffer is NOT a ControlNet depth map

<img src="../../lectures/L18-diffusion-2/figures/depth-buffer.svg" class="media-shot" style="max-height: 225px;" alt="perspective depth buffer curving steeply near the camera and flattening far away against linear depth">

- a perspective projection stores `1/d` (non-linear): with `near = 1, far = 8`, half the buffer's range is spent by distance **1.78**, squeezing everything from 3 to 8 into the top quarter
- feed raw z-buffer values to ControlNet and the background looks like a **flat gray wall**
- **fix**: linearize back to camera-space distance `d` first, then map to the model's convention

Note: Direct callback to CSS 551's viewing lecture: understanding the perspective depth row prevents a silent ControlNet failure.

---

## Exporting conditions from your own renderer

<div class="def"><span class="tag">Definition (pipeline condition encodings)</span>

```text
   normals:   RGB = (n + 1) / 2 · 255
   depth:     (far − d) / (far − near)       (near bright; check model convention)
   edges:     silhouettes & creases, white on black
```

- n: view-space unit normal; RGB: red, green, blue; d: linearized distance; near, far: clip planes

</div>

```text
   worked check:   n = (0, 0.6, 0.8)         →  (128, 204, 230)
                   near = 1, far = 8, d = 2  →  0.857  →  219 of 255
```

- **inpainting (concatenation)**: Stable Diffusion inpainting feeds **9 channels** (`4` noisy latent + `4` masked image latent + `1` mask), with the 5 new input channels **zero-initialized**: cheapest spatial conditioning of all

Note: Always verify conventions (`+y` up vs down in normal maps; near-bright vs near-dark in depth maps) before feeding engine buffers into a pretrained adapter.

---

## SDEdit: start from a sketch or rough render

**SDEdit** (Meng et al. 2021): noise a rough input to intermediate time `t₀`, then run DDIM to `0` (spiral sketch `(0.9, 0.9)`, 20 steps):

```text
   t₀ = 0.2  →  lands at (0.467, 0.377)   dist to data 0.016   moved from sketch 0.678
   t₀ = 0.5  →  lands at (0.517, 0.248)   dist to data 0.006   moved from sketch 0.756
   t₀ = 0.8  →  lands at (0.156, 0.084)   dist to data 0.010   moved from sketch 1.104
```

<div style="display:flex; gap:18px; justify-content:center; align-items:flex-start;">
<div style="text-align:center;"><img src="../../media/ai/hair-render-source.jpg" style="max-height:145px; width:auto; border-radius:6px;" alt="primitive hair render"><small class="credit">course primitive render</small></div>
<div style="text-align:center;"><img src="../../media/ai/hair-render-realistic.jpg" style="max-height:145px; width:auto; border-radius:6px;" alt="realistic Gemini edit"><small class="credit">Gemini: "more realistic"</small></div>
</div>

- small `t₀` preserves composition closely; large `t₀` invents freely ("denoise strength" slider)

Note: Connects directly to L17's editability property: the coarse-to-fine property of diffusion lets you inject your own layout at intermediate t0 and let the denoiser paint photorealistic detail on top.

---

## Bridge to 3D: score distillation sampling (DreamFusion)

Can a **2D** text-to-image denoiser build a **3D** scene with **no 3D training data**? **DreamFusion** (Poole et al. 2022) turns the frozen 2D denoiser into a critic of renders:

```text
   repeat:
     render the 3D scene from a random camera        (differentiable renderer, L19)
     noise the render to a random level t
     ask the frozen 2D denoiser for its clean guess given the prompt
     nudge the 3D scene parameters toward that guess (gradients flow through renderer only)
```

<img src="../../lectures/L18-diffusion-2/figures/sds-toy.svg" class="media-shot" style="max-height: 155px;" alt="score distillation pulling 12 starts to one clump off the spiral vs DDIM carrying them to 12 points on the spiral">

- **why it fails**: SDS **averages** instead of sampling (pulls all 12 spiral starts to one off-data clump), needs extreme guidance (`w = 100` -> saturated colors), and scores each view alone (grows extra **Janus faces**). Lecture 20 shows how the field fixed this.

Note: Clean handoff to L19 (differentiable 3D scenes) and L20 (multi-view and feed-forward 3D generation).

---

### 6. Evaluating production generators & stepping back

<small>(~16 min)</small>

Note: Close the loop on L17's open evaluation problem: nearest-neighbor distance checks memorization, but how do we score realism, variety, and prompt alignment?

---

## Judging distribution quality: FID

Generated images have no single reference photo, so **FID** (Fréchet inception distance, Heusel et al. 2017) compares two **feature clouds** (2,048 features per image):

- matches mean and covariance of real vs. generated embeddings (`0` = identical; compare only at equal sample count, e.g. 50,000)
- **blind spot 1**: **exact copies score best** FID cannot catch memorization
- **blind spot 2**: only sees what its features see (great FID can still draw six fingers)

```text
   toy 2-feature FID on digits:
     half of real data vs. other half   0.12     exact copier (memorized)   0.40
     blurred average                    0.65     guided network (w = 2)     0.88
     uniform noise                     59.7
```

Note: Notice how the memorizing exact denoiser scores better than our trained network on FID because exact copies match the training distribution perfectly

---

## Splitting FID: precision and recall

Kynkäänniemi et al. (2019, arXiv:1904.06991) separate fidelity from variety using nearest-neighbor balls (`k = 3` in practice):

<img src="../../lectures/L18-diffusion-2/figures/precision-recall.svg" class="media-shot" style="max-height: 205px;" alt="precision and recall using nearest-neighbor balls on real and generated points">

- **precision**: fraction of generated samples landing **on** the real data (fidelity)
- **recall**: fraction of real data **covered** by generated samples (variety)
- raising CFG `w` **raises precision** (typical, sharp) and **lowers recall** (less variety); FID mixes both into one number

Note: That ties evaluation directly back to CFG: precision vs. recall is literally the quantitative version of CFG's prompt-fit vs. variety tradeoff.

---

## Judging prompt fit & originality: CLIP score and extraction tests

**CLIP score** embeds image and caption into the same space and takes their **cosine similarity** (dot product of unit vectors):

```text
   image embedding   (0.6, 0.8, 0)
   caption A         (0.8, 0.6, 0)   →   cosine 0.96   (strong match)
   caption B         (0,   0.6, 0.8) →   cosine 0.48   (weak match)
```

- measures prompt following, **not** visual quality (a blurry image matching the caption can score high)

**Memorization test** (Carlini et al. 2023): generate many samples per caption, filter for near-identical repeats, match against training data -> extracted **>1,000 training images** from production models (duplicated training images memorize first).

- **four-metric scorecard**: **FID** (distribution) + **precision/recall** (fidelity vs. variety) + **CLIP** (prompt match) + **nearest-neighbor check** (originality)

Note: Every metric has a blind spot; together they cover the four properties we set out in Lecture 17.

---

## What image diffusion still breaks vs. what graphics keeps

| failure of image diffusion | why it happens | what the graphics pipeline keeps |
| --- | --- | --- |
| 6 fingers, misspelled signs | fine detail invented by VAE decoder inside 8×8 cells | exact geometry and glyph curves |
| cannot move camera 1 inch | no 3D scene or camera exists | view matrix `V` & projection `P`, per frame |
| small edit re-rolls image | no persistent object state | edit one scene-graph node, re-render |
| contradictory shadows | no light sources or physics | explicit lights and light transport |

- **the merged field**: use the pipeline for **structure, camera, and control**, and diffusion for **appearance**

Note: Clean bridge to L19 (putting the 3D camera and scene back in) and L20 (merging both worlds).

---

## Quick check 1: raising the guidance weight `w`

Classifier-free guidance uses `x̂₀(∅) + w · (x̂₀(c) − x̂₀(∅))` at each step. What happens when you raise `w` well above 1 (say from 1 to 7)?

<div class="pi-options">
<div><b>A.</b> Samples match the condition more strongly and vary less; too large a w saturates them.</div>
<div><b>B.</b> Samples vary more, because two network passes add twice as much random noise.</div>
<div><b>C.</b> Samples follow the condition less, because the unconditional term grows with w.</div>
<div><b>D.</b> Nothing changes visually; w only cuts the number of sampling steps needed.</div>
</div>

Note: Answer: A. Higher w sharpens the distribution (higher precision, lower recall) and eventually pushes pixels onto the display rail (saturation).

---

## Quick check 2: what latent diffusion trades

Stable Diffusion denoises a 64×64×4 latent instead of a 512×512×3 image. What is the main gain, and where does it fail first?

<div class="pi-options">
<div><b>A.</b> 48× fewer numbers to denoise; fails first on small text, distant faces, and fingers inside 8×8 blocks.</div>
<div><b>B.</b> No noise schedule is needed in latent space; fails first on large background colors.</div>
<div><b>C.</b> Exact pixel reconstruction of training images; fails first on memory bandwidth.</div>
<div><b>D.</b> One-step sampling with no denoiser loop; fails first on captions longer than 77 tokens.</div>
</div>

Note: Answer: A. 512x512x3 / (64x64x4) = 48x fewer numbers. Each latent cell covers an 8x8 pixel block, so tiny text, faces, and fingers are mostly invented by the VAE decoder.

---

## HW8: diffusion and learned scenes

Due **Fri Dec 11, 11:59 PM** (last day accepted; no late token). JS or Python; six functions checked against the text:

<div style="font-size: 0.78em;">

| Function | Test case | Expected output |
| --- | --- | --- |
| `denoise(x, t, data)` | spiral, step 15 of 50 | `x̂₀ = (0.0367, 0.1490)` |
| `ddimStep(x, x0hat, t1, t2)` | one DDIM step | `(0.8534, 1.0442)` |
| `sampleDDIM(starts, data, 50)` | first 60 starts | mean dist `0.0090` |
| `renderRay(σ, colors, δ)` | L19's 5 samples | `C = (0.791, 0.217, 0.226)`, `T = 0.0672` |
| `projectSplat(s, 30°, t, f)` | L19's worked splat | radii `40.11, 10.00 px` at `30.0°` |
| `compositeSplats(row, u)` | 3 splats at `u = 0.45` | `C = (0.468, 0.223, 0.348)`, `T = 0.2354` |

</div>

- σ (sigma): density; δ (delta): step; C: color; T: transmittance left; compare against the library, do not call it
- <a href="../../homework/hw08/index.html">HW8 page</a> has the skeletons and tolerances

Note: Top three functions come from L17/L18; bottom three come from next Tuesday's L19 (Learned Scenes).

---

## Wrap & key papers

- **Guidance** (`CFG`) trades variety for prompt fit at 2× cost; **rescaling** and **middle-only intervals** fix saturation and variety loss
- **Latents** (48× smaller via VAE), **cross-attention** (word-to-region), and **flow matching / distillation** (1,000 -> 4 steps) scale L17's unchanged engine into production
- **ControlNet**, **SDEdit**, and **SDS** link diffusion back to 3D geometry; **FID + precision/recall + CLIP + novelty** measure every axis

<div style="font-size: 0.72em;">

| Key papers | |
| --- | --- |
| Kingma & Welling 2013 (VAE) · Heusel et al. 2017 (FID) · Radford et al. 2021 (CLIP) | Ho & Salimans 2022 (CFG) · Rombach et al. 2022 (Latent Diffusion) · Lipman/Liu 2022 (Flow/Reflow) |
| Poole et al. 2022 (DreamFusion) · Zhang et al. 2023 (ControlNet) · Peebles & Xie 2023 (DiT) | **Read**: <a href="../textbook/diffusion-models.html#part-2">Chapter Part II</a> · **Out**: HW8 (Dec 11) · **Quiz 7**: tonight to Dec 6 |

</div>

Note: Close cleanly with the three takeaways, paper provenance, and logistics. Next lecture: Learned Scenes (NeRF and 3D Gaussian Splatting).
