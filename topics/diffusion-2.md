<!--
  CSS 551 · Diffusion models II (topic deck, L18). Restructured 2026-12-03 from the sketch deck: recap of L17's big ideas,
  goals, guidance, space and scale, (5-minute break), speed, pipeline control and 3D, evaluation. Mounted by
  lectures/L18-diffusion-2/index.html after L18-open.md (title), before L18-discuss.md (quick checks, HW8, wrap).
  reveal.js FLAT deck; notes follow "Note:"; never two "_" on one markdown line outside code.
-->

## Tonight: from the digit model to a production tool

0. **Recap**: the big ideas of L17 (5-minute break after part 3)
1. **Goals & examples**: what a production tool needs
2. **Guidance**: how the denoiser follows a condition, and the cost
3. **Space & scale**: compressed latents, captions via attention, DiT (diffusion transformer)
4. **Speed**: flow matching, reflow, distillation (1,000 steps to 4)
5. **Control & 3D**: ControlNet, inpainting, SDEdit (stochastic differential editing), score distillation
6. **Evaluation**: FID (Fréchet inception distance), precision/recall, CLIP (contrastive language-image pretraining) score; **HW8** (homework 8)

<small>Reading: the course text, <a href="../../textbook/diffusion-models.html">Diffusion Models</a>, Sections 7 to 11</small>


---

### 0. Recap: the big ideas of L17

<small>(~8 min)</small>


---

## Recap 1: the goal is novel images

- **goal**: draw new images that look like the training set, without copying it
- examples: new digits, faces, textures, renders
- the training set is a cloud of points in pixel space (a 20×20 digit is one point in 400 dimensions); a new image is a new point **near** that cloud
- copying a training image is easy and worthless; drawing a plausible new one is the problem


---

## Recap 2: the idea comes from thermodynamics

<div style="text-align:center;"><img src="../../textbook/figures/diff-spiral-forward6.svg" class="media-shot" style="max-height:200px;" alt="spiral data points spreading into a Gaussian cloud at t = 0, 0.05, 0.1, 0.3, 0.6 and 1"></div>

- **forward** (easy, no learning): destroy structure by adding Gaussian noise until only noise is left, like ink diffusing in water
- **reverse** (the hard part): undo it in many small steps; each small step is a simple denoising problem
- the network learns to approximate the **exact denoiser**, the best possible answer to each small step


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


---

## Recap 5: sampling (unchanged tonight)

<div class="def"><span class="tag">Definition (DDIM: denoising diffusion implicit models)</span>

```text
   forward:   x_t   = √ᾱ_t · x₀ + √(1 − ᾱ_t) · ε
   guess:     x̂₀    = net(x_t, t, c)
   implied:   ε̂     = (x_t − √ᾱ_t · x̂₀) / √(1 − ᾱ_t)
   DDIM:      x_t′  = √ᾱ_t′ · x̂₀ + √(1 − ᾱ_t′) · ε̂
```

- x₀: clean image; x_t: noisy at level t; ε (epsilon): Gaussian noise; c: condition
- `ᾱ_t`, `ᾱ_t′` (alpha-bar): signal share at t and next lower level t′

</div>

- from noise: guess `x̂₀`, re-noise a little less, repeat
- tonight's thesis: every method changes **what goes into `x̂₀`**, **where `x` lives**, or **the path shape**; the engine stays


---

### 1. Goals, desirable properties, and examples

<small>(~5 min)</small>


---

## Where L17 left us: four gaps

Tuesday's MLP (multilayer perceptron) works on 20×20 digits; four gaps remain before a production tool:

| gap left by L17 | what a real tool needs | tonight's answer |
| --- | --- | --- |
| **weak control** | obey text prompts, negative prompts, depth, edges, sketches | conditioning, **CFG** (classifier-free guidance), cross-attention, **ControlNet**, **SDEdit** |
| **tiny resolution** | 512×512+ color images on one consumer GPU (graphics processing unit) | **latent diffusion** (VAE, variational autoencoder, compression, 48× smaller) |
| **slow sampling** | interactive 4 to 20 steps instead of 1,000 | **flow matching**, reflow, progressive distillation |
| **blind evaluation** | nearest-neighbor distance misses blur, variety & prompt fit | **FID**, **precision & recall**, **CLIP** score, extraction tests |


---

## Examples of what we are building tonight

<div style="text-align:center;"><img src="../../media/generative/cfg-row.jpg" class="media-shot" style="width:100%; max-height:200px;" alt="same prompt and seed at guidance weights 2.5 to 30 growing sharper then oversaturated"><small class="credit">guidance weight w: 2.5 to 30 (MrAlanKoh · CC BY-SA 4.0)</small></div>

<div style="display:flex; gap:14px; justify-content:center; align-items:flex-end; margin-top:10px;">
<div style="text-align:center;"><img src="../../media/generative/controlnet-depth.jpg" class="media-shot" style="max-height:240px;" alt="depth map of a toy robot at a lectern turned into a stormtrooper in the exact same pose"><small class="credit">ControlNet depth control (lllyasviel · Apache-2.0)</small></div>
<div style="text-align:center;"><img src="../../media/ai/hair-render-source.jpg" class="media-shot" style="max-height:240px;" alt="primitive hair render"><small class="credit">primitive render</small></div>
<div style="text-align:center;"><img src="../../media/ai/hair-render-realistic.jpg" class="media-shot" style="max-height:240px;" alt="realistic edit of hair render"><small class="credit">Gemini realistic edit</small></div>
</div>


---

### 2. Guided generation: what function should the network learn?

<small>(~24 min)</small>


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


---

## History and negative prompts

Why is it called *classifier-free*? Dhariwal & Nichol (2021) first steered samplers with a **separate classifier** trained on noisy images at every noise level (only worked for fixed class lists like ImageNet's 1,000 classes).

- **Ho & Salimans (2022)** showed via Bayes' rule that `x̂₀(c) − x̂₀(∅)` points in the same direction as the classifier gradient, removing the extra network and unlocking free-form **captions** and **depth**

**Negative prompts** reuse the same formula: put what you **do not** want into the `∅` slot (still two passes, as for plain CFG)

<div class="problem-card"><b>Guidance with a negative prompt</b><p>x̂₀(neg) + w · (x̂₀(c) − x̂₀(neg))</p><p>steps toward prompt c and away from negative caption neg (two passes, as for plain CFG)</p></div>

- typing `"blurry, extra fingers"` pushes away from the model's own notion of those (and can over-correct at high `w`)


---

<!-- .slide: class="demo-full" -->

## The guidance knob, live (trained network)

<div class="cockpit" data-demo="diffusion-net" data-controls="guide,steps"><pre class="viz-fallback">  trained 1M-weight MLP denoiser on 60,000 MNIST digits
  buttons: digit condition    guide: classifier-free weight w    steps: DDIM count
  watch nearest-training-digit distance stay well above 0 at every w
  MNIST (LeCun, Cortes, Burges) · CC BY-SA 3.0</pre></div>


---

<!-- .slide: class="demo-full" -->

## Guidance on L17's exact lookup denoiser, live

<div class="cockpit" data-demo="diffusion-digits" data-controls="smooth,guide"><pre class="viz-fallback">  2,000 MNIST digits (20×20); exact posterior-mean denoiser
  digit buttons: condition (3)    guide: CFG weight w    smooth: bandwidth h
  at smooth = 0 (exact), distance stays 0.000 at every w; at smooth = 3, rising w pulls back toward training 3s
  MNIST (LeCun, Cortes, Burges) · CC BY-SA 3.0</pre></div>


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


---

### 3. What space should `x` live in? Latents, text, and architecture

<small>(~22 min)</small>


---

## Three scalings: from our digit MLP to Stable Diffusion

| | course digit net | Stable Diffusion (2022) |
| --- | --- | --- |
| **the point `x`** | 20×20 gray (400 numbers) | **64×64×4 latent** (16,384 numbers) for a 512×512×3 image |
| **the condition `c`** | class index (64-vector) | **caption** via CLIP (contrastive language-image pretraining) text encoder |
| **the network** | 3-layer MLP (`10⁶` weights) | U-Net, later DiT (diffusion transformer), `~10⁹` weights |
| **schedule, loss, sampler, CFG** | | **identical** |

<img src="../../textbook/figures/diff-guidance-latent.svg" class="media-shot" style="max-height: 118px;" alt="left: guidance as extrapolation; right: latent diffusion encoder, denoiser with cross-attention, and decoder">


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


---

## Pixel diffusion vs. latent diffusion

<img src="../../textbook/figures/diff-pixel-vs-latent.svg" class="media-shot" style="max-height: 300px;" alt="top: noise of 786,432 numbers through a pixel denoiser for 1,000 steps to an image; bottom: noise of 16,384 numbers through a latent denoiser for 30 steps, then a VAE decoder once to the image; the VAE encoder is used only in training">

- the denoiser, loss, schedule and sampler are **unchanged**; only the space they run in shrinks
- two new pieces, trained **before** the diffusion model and then frozen: an **encoder** E (image to latent, training only) and a **decoder** D (latent to image, once per sample)


---

## Why a VAE (variational autoencoder)?

<div style="display:flex; gap:18px; align-items:center;"><div style="flex:0 0 46%; font-size:0.74em;">

- **autoencoder (AE)**: each image becomes **one point**; the gaps between points were never decoded in training, so a sample landing there decodes to garbage
- **VAE** (Kingma & Welling 2013): each image becomes a **cloud** (mean and spread); the decoder trains on random draws from it, and a penalty pulls all clouds toward one standard bell curve, so they **overlap and fill the space**
- diffusion samples land **between** training latents, so the space must have **no holes**

</div><div style="flex:1 1 54%;">
<img src="../../textbook/figures/diff-ae-vs-vae.svg" class="media-shot" style="width:100%; max-height:400px;" alt="left: an autoencoder puts each training image at one point with gaps between classes; right: a VAE puts each at an overlapping cloud inside a standard bell curve, so a point between classes is covered">
</div></div>


---

## Autoencoder vs. VAE, side by side

<div style="font-size:0.74em;">

| | autoencoder (AE) | variational autoencoder (VAE) |
| --- | --- | --- |
| **latent of one image** | one fixed point | a Gaussian: mean and spread |
| **latent space** | isolated points, gaps between | continuous, smooth, no holes |
| **loss** | reconstruction only (e.g. MSE) | reconstruction **+ KL** (Kullback-Leibler) divergence to a standard Gaussian |
| **same image twice** | the same code | a different draw each time; the decoder learns to tolerate it |
| **sharpness** | sharper on training inputs | slightly blurrier |
| **random latent → decoder** | usually nonsense | a plausible image |

</div>

- **AE** for compression, denoising, anomaly detection; **VAE** when new latents must decode (interpolation, diffusion)
- KL trades accuracy for smoothness; Stable Diffusion keeps it **small** so the decoder stays sharp


---

## Tradeoff: what 8× downsampling costs

Each latent cell summarizes an **8×8 block** of pixels (4,096 cells for a 512×512 image). Everything *inside* a cell is invented by the VAE decoder, not denoised

<img src="../../lectures/L18-diffusion-2/figures/latent-blocks.svg" class="media-shot" style="max-height: 220px;" alt="12-pixel letter A spanning 1.5 latent cells and 32-pixel face spanning 16 cells">

- **small text, distant faces, and fingers** occupy only a handful of latent cells: that is why latent models misspell signs and draw six fingers first
- modern fixes: more latent channels (**16** instead of 4 in Stable Diffusion 3 and Flux) and higher base resolutions


---

## CLIP: one space for images and captions

<div style="display:flex; gap:18px; align-items:center;"><div style="flex:0 0 44%; font-size:0.72em;">

- **problem**: the denoiser needs a caption as numbers that say what the **picture** should contain; a class index cannot say "a red cube left of a blue sphere"
- **CLIP** (contrastive language-image pretraining; Radford et al. 2021): an **image encoder** and a **text encoder**, each ending in a unit vector of the same length
- **training**: 400 million web image-caption pairs; in each batch, raise the similarity of every matching pair (diagonal) and lower all mismatched ones
- **result**: a caption's vector lands near the vectors of images it describes
- tonight it does two jobs: its **text encoder** feeds Stable Diffusion's denoiser, and the **CLIP score** later judges prompt fit

</div><div style="flex:1 1 56%;">
<img src="../../textbook/figures/diff-clip-contrastive.svg" class="media-shot" style="width:100%; max-height:400px;" alt="four images through an image encoder and four captions through a text encoder; a 4 by 4 table of similarities with the matching pairs on the diagonal pushed up and the rest pushed down">
</div></div>


---

## Scaling the condition: text via cross-attention

Replace the 64-number class slot with a sequence of **word vectors**, read by **cross-attention** at every layer:

<img src="../../lectures/L18-diffusion-2/figures/cross-attention.svg" class="media-shot" style="max-height: 200px;" alt="image regions sending queries to caption words so region 1 attends to red cube and region 2 attends to blue sphere">

- each **image region** sends a **query**; each **caption word** offers a **key** and **value**
- different regions listen to different words: that is how `"red cube left of blue sphere"` puts each object in its place
- **practical limit**: CLIP's text tower truncates at **77 tokens**; words past token 77 silently vanish


---

## Cross-attention maps are spatial blueprints

- at every denoising step, each image patch scores every caption word; take one word's scores (say `"cube"`) and lay them back on the image grid: a **2D heatmap**, the silhouette of where that word is being drawn
- so the **layout** of the image lives in the attention maps, word by word
- **Prompt-to-Prompt** (Hertz et al. 2022): generate once and save the maps; swap `"cube"` → `"sphere"` and rerun with the **saved maps injected**: the new object takes the same place and pose, and the lighting and background stay


---

## Why modern systems pair CLIP with T5

| encoder | trained on | strength | weakness |
| --- | --- | --- | --- |
| **CLIP** text encoder | image-caption pairs | visual appearance, styles, textures | 77-token limit; weak grammar, counting, negation |
| **T5** (a text-to-text transformer language model) | text only | relations, counting, negation, long prompts | never saw an image |

- **complementary blind spots**: CLIP is a visual dictionary; T5 understands the sentence
- **Imagen** (Saharia et al. 2022): a larger frozen text encoder (T5-XXL) fixed far more prompt-following errors than a larger image U-Net
- adopted since: Stable Diffusion 3 and Flux feed CLIP **and** T5 embeddings to the denoiser together


---

## Scaling the denoiser backbone: MLP -> U-Net -> DiT

- **course digit net**: 3-layer MLP (`10⁶` weights, 15 min on a CPU, central processing unit)
- **2020 to 2022 (DDPM, denoising diffusion probabilistic models; Stable Diffusion v1/v2)**: **U-Net** (convolutional encoder-decoder with skip connections + attention at coarse scales)
- **2023 onward (DiT, Peebles & Xie 2023; SD3, Flux, Sora)**: **diffusion transformer**: patchify the latent into tokens and stack transformer blocks; quality scales cleanly with compute

```text
   64×64×4 latent, 2×2 patches  →  32×32 = 1,024 tokens (16 numbers each)
   one full self-attention layer scores every pair:  1,024² = 1,048,576 scores
```

- remember that `n²` token-pair bill: it becomes the central bottleneck of **video diffusion** in Lecture 20


---

## Break (5 minutes)

<div style="text-align:center; font-size:2em; margin-top:1.5em;">5-minute break</div>


---

### 4. How do we make sampling fast? Straight paths & distillation

<small>(~16 min)</small>


---

## Flow matching: straight lines instead of arcs

Diffusion (`√ᾱ_t·x₀ + √(1 − ᾱ_t)·ε`) traces a **quarter-circle arc** (`(√ᾱ)² + (√(1 − ᾱ))² = 1`), so big Euler steps overshoot. **Flow matching** (Lipman et al. 2022; Liu et al. 2022) drops the square roots for a **straight line**:

<div class="def"><span class="tag">Definition (flow matching: blend, train, and sample)</span>

```text
   blend:   x_t      =  (1 − t)·x₀ + t·ε           straight segment from image (t = 0) to noise (t = 1)
   train:   loss     =  mean( ‖ v_θ(x_t, t) − (ε − x₀) ‖² )     predict the constant velocity ε − x₀
   sample:  x_{t−Δt} =  x_t − Δt · v_θ(x_t, t)     Euler steps backward from noise (t = 1) to image (0)
```

- x₀: clean image (or latent); ε (epsilon): standard Gaussian noise; t ∈ [0, 1]; v_θ: velocity net; Δt (delta t): step

</div>

- **L17's variance = 1?** variance dips mildly to `0.5` at `t = 0.5` (normalized nets absorb it); no `β_k`, `ᾱ_t`, or `√(1 − ᾱ_t)` blowup
- **same stack**: Stable Diffusion 3 and Flux pair flow matching with the same VAE latents, cross-attention, DiT, and CFG


---

## Crossing pairs and reflow

<img src="../../lectures/L18-diffusion-2/figures/reflow-crossing.svg" class="media-shot" style="max-height: 175px;" alt="left: random pairing between data and noise creates crossing straight lines so the learned average path bends; right: reflow re-pairs along the model's non-crossing paths so the lines stay straight">

- **crossing pairs**: random `(x₀, ε)` pairs form an X; at an intersection the network cannot tell which pair it is on, so MSE predicts the **average velocity** (L17's denoiser in disguise: `v = (x_t − x̂₀) / t`), bending the path
- **rectified flow (reflow; Liu et al. 2022)**: sample the trained model once to collect `(ε, generated x̃₀)` pairs, then **retrain** on those pairs
- ODE trajectories **never cross**, so retraining eliminates crossings and straightens paths toward **1 to 4 steps** (toy squared path length drops 100×: `8.08 → 0.08`)


---

## Measured: straighter paths halve error at low step budgets

<div style="display:flex; gap:18px; align-items:center;"><div style="flex:0 0 52%; font-size:0.78em;">

Exact denoiser on the 2D spiral (300 samples, mean distance to data; lower is better):

| steps | DDIM | flow matching |
| --- | --- | --- |
| 10 | 0.0641 | **0.0342** |
| 20 | 0.0197 | **0.0099** |
| 50 | 0.0086 | 0.0077 |
| 100 | 0.0081 | 0.0055 |

- at **10 to 20 steps** (the interactive budget), straighter flow paths cut Euler discretization error in half
- at 100 steps, both reach the dataset's own resolution

</div><div style="flex:1 1 48%; text-align:center;">
<img src="../../textbook/figures/diff-flow-paths.svg" class="media-shot" style="width:100%; max-height:330px;" alt="six particles from the same starts under curved DDIM vs straighter flow matching">
<small>same 6 starts: DDIM (curved) vs. flow matching (nearly straight)</small>
</div></div>


---

## From 1,000 steps to 4: distillation & consistency models

<div style="font-size: 0.86em;">

| method | idea | steps |
| --- | --- | --- |
| **DDPM** (2020) | stochastic reverse chain (fresh noise every step) | 1,000 |
| **DDIM** (2021) | deterministic ODE (larger steps, repeatable) | 20 to 50 |
| **flow matching + reflow** (2022) | straight paths from `(1 − t)x₀ + tε`, uncrossed by reflow | 4 to 20 |
| **progressive distillation** (2022) | student learns 2 teacher steps in 1; repeat 8× (guidance distillation, Meng et al. 2023, folds CFG in too) | 1,024 → **4** |
| **consistency models** (2023) | map every point along an ODE trajectory straight to its end `x₀` | **1 to 2** |

</div>

```text
   a guided 50-step sampler:                             50 steps × 2 passes = 100 network evaluations
   a 4-step sampler with guidance folded in:             4 evaluations       (25× fewer)
```


---

### 5. Spatial & 3D control: back to the graphics pipeline

<small>(~18 min)</small>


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


---

## Graphics pitfall: your depth buffer is NOT a ControlNet depth map

<img src="../../lectures/L18-diffusion-2/figures/depth-buffer.svg" class="media-shot" style="max-height: 225px;" alt="perspective depth buffer curving steeply near the camera and flattening far away against linear depth">

- a perspective projection stores `1/d` (non-linear): with `near = 1, far = 8`, half the buffer's range is spent by distance **1.78**, squeezing everything from 3 to 8 into the top quarter
- feed raw z-buffer values to ControlNet and the background looks like a **flat gray wall**
- **fix**: linearize back to camera-space distance `d` first, then map to the model's convention


---

## Exporting conditions from your own renderer

<div class="def"><span class="tag">Definition (pipeline condition encodings)</span>

```text
   normals:   RGB (red, green, blue) = (n + 1) / 2 · 255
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


---

## Bridge to 3D: score distillation sampling (SDS, DreamFusion)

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


---

### 6. Evaluating production generators & stepping back

<small>(~16 min)</small>


---

## Judging distribution quality: FID

Generated images have no single reference photo, so **FID** (Fréchet inception distance, Heusel et al. 2017) compares two **feature clouds** (2,048 features per image):

- matches mean and covariance of real vs. generated embeddings (`0` = identical; compare only at equal sample count, e.g. 50,000)
- **blind spot 1**: **exact copies score best**: FID cannot catch memorization
- **blind spot 2**: only sees what its features see (great FID can still draw six fingers)

```text
   toy 2-feature FID on digits:
     half of real data vs. other half   0.12     exact copier (memorized)   0.40
     blurred average                    0.65     guided network (w = 2)     0.88
     uniform noise                     59.7
```


---

## Splitting FID: precision and recall

Kynkäänniemi et al. (2019, arXiv:1904.06991) separate fidelity from variety using nearest-neighbor balls (`k = 3` in practice):

<img src="../../lectures/L18-diffusion-2/figures/precision-recall.svg" class="media-shot" style="max-height: 205px;" alt="precision and recall using nearest-neighbor balls on real and generated points">

- **precision**: fraction of generated samples landing **on** the real data (fidelity)
- **recall**: fraction of real data **covered** by generated samples (variety)
- raising CFG `w` **raises precision** (typical, sharp) and **lowers recall** (less variety); FID mixes both into one number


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


---

## What image diffusion still breaks vs. what graphics keeps

| failure of image diffusion | why it happens | what the graphics pipeline keeps |
| --- | --- | --- |
| 6 fingers, misspelled signs | fine detail invented by VAE decoder inside 8×8 cells | exact geometry and glyph curves |
| cannot move camera 1 inch | no 3D scene or camera exists | view matrix `V` & projection `P`, per frame |
| small edit re-rolls image | no persistent object state | edit one scene-graph node, re-render |
| contradictory shadows | no light sources or physics | explicit lights and light transport |

- **the merged field**: use the pipeline for **structure, camera, and control**, and diffusion for **appearance**

