<!--
  CSS 551 · Diffusion models I (topic deck, L17). Restructured 2026-12-03 from the sketch deck (Marcel's spine: goal and
  properties, function approximation, forward and reverse foundations, the exact denoiser as target, training and evaluation,
  stepping back). Mounted by lectures/L17-diffusion-1/index.html after L17-open.md (title), before L17-discuss.md (wrap).
  reveal.js FLAT deck; notes follow "Note:"; never two "_" on one markdown line outside code.
-->

## Tonight: from the goal to the function

1. **The goal & desirable properties**: generating **new** images with guidance, and what counts as working
2. **Examples**: text-to-image, render-to-real, and our laptop digit generator
3. **Function approximation**: neural nets learn `y = f(x)`; **which function `f`** makes generation possible?
4. **Thermodynamic foundations**: destroying structure forward (Gaussian noise, schedule, square roots) and reversing it step by step
5. **The target function**: the **exact denoiser**, why it memorizes, and why a smooth network generalizes
6. **Training & evaluation** (promptless version): plain regression, thin shells, novelty vs. quality

Reading: [Diffusion Models](../../textbook/diffusion-models.html), Sections 1 to 6


---

### 1. The goal, desirable properties, and examples

<small>(~10 min)</small>


---

## The goal: generating new images with guidance

Up to now, **you** built the geometry, materials and lights, and the pipeline rendered pixels. Now we ask a generator to produce **new images** steered by some form of guidance:

- **a text prompt**: *"a solarpunk city street at dawn, matte painting"*
- **a class label**: *"draw a handwritten 3"*
- **a sketch or rough render**: keep the pose and layout, supply photorealistic detail
- **pipeline buffers** (depth, normals, edges, masks): keep exact 3D structure, synthesize appearance

- notice the common pattern: guidance specifies **what** we want, but leaves millions of pixel choices open


---

## Desirable properties of a generator

If we build an image generator, what must be true for it to be genuinely useful?

| property | what it means | what failure looks like |
| --- | --- | --- |
| **originality** | draws images nobody painted or photographed | memorizing and returning training copies |
| **variety** | one prompt ("a 3", "a cat") yields many distinct images | mode collapse: the same image every time |
| **sharpness & realism** | crisp edges, coherent structure across the whole image | gray blur or incoherent static |
| **editability & control** | reproducible from a seed; can iterate and change one part | every tweak re-rolls the whole picture |
| **training stability** | converges reliably without delicate balancing | adversarial games oscillating or collapsing |

- keep this checklist in mind: **every design choice tonight exists to satisfy one of these rows**


---

## Example 1: text prompts and render-to-real

<div style="display: flex; gap: 10px; justify-content: center; align-items: flex-start;">
<div style="flex: 1 1 0; min-width: 0;"><img src="../../media/generative/gallery-1.jpg" class="media-shot" style="max-height: 215px;" alt="generated solarpunk city street"><small class="credit">prompt: "solarpunk city street..." (CC0)</small></div>
<div style="flex: 1 1 0; min-width: 0;"><img src="../../media/ai/hair-render-source.jpg" class="media-shot" style="max-height: 215px;" alt="primitive hair render"><small class="credit">this course's primitive hair render</small></div>
<div style="flex: 1 1 0; min-width: 0;"><img src="../../media/ai/hair-render-realistic.jpg" class="media-shot" style="max-height: 215px;" alt="realistic edit of the hair render"><small class="credit">Gemini: "make a more realistic version"</small></div>
</div>

- **left**: from a text prompt alone; lighting, foliage and reflection all learned from data
- **middle → right**: guided by our own rough render; pose, framing and hair motion survive while skin, face and cloth are invented


---

<!-- .slide: class="demo-full" -->

## Example 2: our own miniature generator (live)

<div class="cockpit" data-demo="diffusion-net" data-controls="steps"><pre class="viz-fallback">  the course's trained class-conditional denoiser (1,002,064 weights, 15 minutes
  of training on a laptop CPU, 60,000 MNIST digits) samples 12 digits from noise
  buttons: which digit (class guidance)    steps: how many DDIM steps
  MNIST (LeCun, Cortes, Burges) · CC BY-SA 3.0</pre></div>


---

### 2. Neural networks as function approximators

<small>(~12 min)</small>


---

## Recall: what a neural network actually does

From the neural networks lecture (L15): a neural network is a **smooth, deterministic function approximator**.

```text
   given training pairs (xᵢ, yᵢ):
     choose weights θ (theta) to minimize average squared error   mean( ‖f_θ(xᵢ) − yᵢ‖² )
```

- **deterministic**: the same input `x` always produces the exact same output `f_θ(x)`
- **smooth**: between training examples, `f_θ` interpolates cleanly rather than jumping abruptly
- **averaged when ambiguous**: if the same input `x` pairs with several different targets `y`, squared error pushes `f_θ(x)` to their **mean**

- **the central question of tonight**: **what function `f` should we approximate** so a deterministic, smooth network gives us **original, varied, sharp, editable** images?


---

## Attempt 1: learn `f(prompt) → image`?

Suppose we train a network directly on `(prompt, image)` or `(class, image)` pairs:

- **fails on variety**: a function is deterministic, so `f("3")` outputs **one** 3 forever
- **fails on sharpness**: thousands of different 3s share the input `"3"`, so squared error forces `f("3")` to output the **blurry average of all 3s**
- **conclusion**: the input needs a **source of extra choices** (which slant, which stroke, which lighting) that the prompt leaves unspecified: **random noise `ε`**

- why not draw each pixel independently instead? Every pixel's histogram would match, yet the result is **static** (a 20×20 black-and-white joint table has **2⁴⁰⁰** entries)


---

## Attempt 2: learn `f(noise) → image` in one jump?

Give the network pure random noise `ε` and train it with squared error to output a clean image in **one step**:

- pure static carries no trace of **which** training image it is paired with, so squared error outputs the **average** of all of them: a gray blur, off the data
- now change the input: a **slightly noisy image**, a clean image with a little static added; only **one** clean image is nearby, so `f(slightly noisy image) → clean image` is **one-to-one** and sharp
- so learn the small, well-posed undo, and apply it **many times**


---

## One big jump vs. many small steps

<img src="../../textbook/figures/diff-big-jump.svg" class="media-shot" style="max-height: 360px;" alt="300 starting noises on the spiral: one big jump sends all of them to a small cloud at the center, and the small steps after it end on 44 training points near the center; 31 small steps end them on 193 training points spread over the whole spiral">

- at heavy noise every guess is the data's **average**, so one big jump sends all 300 starts into a small cloud at the center
- the small steps after it can only reach training points **near** the center: 44, all on the inner coil
- small steps all the way keep the starts apart: they end on **193** points over the whole spiral


---

### 3. Diffusion foundations: non-equilibrium thermodynamics

<small>(~30 min)</small>


---

## The inspiration: non-equilibrium thermodynamics

Sohl-Dickstein et al. (2015, arXiv:1503.03585) borrowed an idea from statistical physics (ink spreading in water, heat diffusing through metal):

- **forward diffusion**: a structured distribution (a drop of ink, or our dataset of real images) slowly dissolves into a simple, featureless equilibrium (**pure Gaussian noise**) through many small random nudges
- **why small steps matter**: reversing the whole process in one leap is intractable, but reversing **one tiny step** has the same simple shape as the forward step and can be learned
- **Ho, Jain & Abbeel (2020, DDPM, denoising diffusion probabilistic models)** turned this physics picture into a simple, scalable image generator

```text
   forward (fixed):    real image  ──▶  … tiny random nudges …  ──▶  pure Gaussian noise
   reverse (learned):  real image  ◀──  … tiny learned undos …  ◀──  fresh Gaussian noise
```


---

## The forward process: destroying a picture step by step

Start with a clean image `x₀`. Make a chain of images, each a little noisier than the last, until only **pure Gaussian noise** remains:

<img src="../../textbook/figures/diff-noise-steps.svg" class="media-shot" style="max-height: 205px;" alt="a digit 7 noised in ten steps, with per-step noise beta and remaining picture share alpha-bar under each image">

- each image is made from the one before it: **shrink** slightly and **add** a little fresh noise
- fine detail drowns first; the 7's coarse bar and stroke survive to step 6; nothing here is learned
- by step 10 (`ᾱ = 0`), **every** image has become the same featureless noise


---

## One forward step

<div class="def"><span class="tag">Definition (one forward noise step)</span>

```text
   x_k  =  √(1 − β_k) · x_(k−1)   +   √β_k · ε_k
           keep most of the image      add a little fresh noise
```

- k: step number from 1 to T; `x_k`: image after k steps; `β_k` (beta): noise share added at step k, in (0, 1)
- `ε_k` (epsilon): fresh Gaussian noise drawn independently at step k

</div>

- DDPM used `T = 1,000` tiny steps (`β` rising from `0.0001` to `0.02`)
- **why shrink by `√(1 − β_k)`?** Without shrinking, pixel values keep growing (on the 10-step digit strip, typical pixel size grows from `0.93` to `2.12`); shrinking keeps total spread constant


---

## Mathematical construct 1: Gaussian noise

<img src="../../textbook/figures/diff-noise-kinds.svg" class="media-shot" style="max-height: 265px;" alt="Gaussian, uniform and salt-and-pepper noise beside a digit: histograms and neighbor agreement 0.00 vs 0.80">

<div class="def"><span class="tag">Definition (Gaussian noise)</span>

Every pixel gets its **own independent** draw from the bell curve: mean `0`, spread (standard deviation) `1`. 68 % land within 1 of 0; 95 % within 2. Written `ε ~ N(0, I)`.

</div>

- uniform noise has a flat histogram; salt-and-pepper ruins a few pixels; real digits have **structure** (neighbor agreement `0.80` vs. `0.00` in every noise)


---

## Why diffusion specifically needs Gaussian noise

<img src="../../textbook/figures/diff-noise-sums.svg" class="media-shot" style="max-height: 175px;" alt="histograms of 1, 3, and 30 uniform nudges added together converging to a bell curve within 2 percent">

- **closure under addition**: independent Gaussians add into **one wider Gaussian** (variances add), collapsing 1,000 forward steps into **one jump** so training never runs the loop
- **universality (central limit theorem)**: small nudges of *any* shape add up to a bell curve anyway (within 2 % after 30 nudges, above)
- **isotropic & cheap**: the bell treats every pixel direction alike; two uniform numbers make two Gaussians (Box-Muller)


---

## Construct 2: the schedule and one-jump shortcut

Because independent Gaussians add, multiplying the survival factors gives step `k` in **one equation**:

<div class="def"><span class="tag">Definition (the schedule and the forward jump)</span>

```text
   ᾱ_k  =  (1 − β₁) · (1 − β₂) ⋯ (1 − β_k)        picture's share after k steps
   x_t  =  √ᾱ_t · x₀   +   √(1 − ᾱ_t) · ε          jump straight to any noise level t
```

- x₀: clean image; ε: one standard Gaussian draw standing in for all steps; t = k/T: noise level from 0 (clean) to 1 (static)
- `ᾱ_t`, short for ᾱ(t) (alpha-bar): remaining picture share, fixed before training (1 at t = 0, 0 at t = 1)

</div>

<img src="../../textbook/figures/diff-schedule.svg" class="media-shot" style="max-height: 140px;" alt="cosine schedule alpha-bar and its square-root weights, with SNR crossing 0 dB at t = 0.5">

- **chosen, not learned**: the schedule decides which noise levels the network practices on


---

## Why the square roots, and which schedule

<div class="thm"><span class="tag">Theorem (variance stays 1 at every level)</span>

```text
   Var(x_t)  =  ᾱ_t · Var(x₀)  +  (1 − ᾱ_t) · Var(ε)  =  ᾱ_t · 1 + (1 − ᾱ_t) · 1  =  1
   SNR(t)    =  picture's variance / noise's variance  =  ᾱ_t / (1 − ᾱ_t)
```

- x₀: clean image; ε: Gaussian noise; x_t: blend at t; `ᾱ_t`: schedule at t; Var: spread squared; SNR: signal-to-noise ratio

</div>

<img src="../../textbook/figures/diff-schedules.svg" class="media-shot" style="max-height: 160px;" alt="cosine schedule vs DDPM linear beta schedule">

- **square roots** keep input scale fixed across all `t` (digits measured: spread `0.78 → 1.00`)
- DDPM's **linear** `β` schedule left only 8 % signal by `t = 0.5` (wasting half of training on static); the **cosine** schedule (Nichol & Dhariwal 2021) keeps ~50 % (0 dB) at `t = 0.5`


---

<!-- .slide: class="demo-full" -->

## Watching the forward jump on a real picture (live)

<div class="cockpit" data-demo="diffusion-image" data-controls="t"><pre class="viz-fallback">  left: x(0), the Cornell render (128×128×3 = 49,152 numbers)
  right: x(t) = √ᾱ · x(0) + √(1 − ᾱ) · noise, for the t on the slider
  t = 0.3: ᾱ 0.787, SNR 5.7 dB    t = 0.5: ᾱ 0.494, SNR −0.1 dB    t = 0.9: SNR −16.1 dB</pre></div>


---

## Now reverse it: seeing the whole space on two pixels

Pretend an image has two pixels: 400 points on a spiral in the plane.

<img src="../../textbook/figures/diff-spiral-forward6.svg" class="media-shot" style="max-height: 200px;" alt="400 spiral points walked forward at t = 0, 0.05, 0.1, 0.3, 0.6 and 1: already blurred at 0.1, a standard Gaussian at 1">

- forward diffusion dissolves the spiral into a standard 2D Gaussian by `t = 1` (the exact same cloud for a ring, moons, or a million photos)
- to **generate** a new point, we start from that Gaussian cloud and **walk backward** from `t = 1` to `t = 0`


---

## Starting-noise geometry: thin shells in high dimensions

<img src="../../textbook/figures/diff-shell-rings.svg" class="media-shot" style="max-height: 270px;" alt="400 noise draws at their distance from zero: 2 pixels blob, 20 pixels ring, 400 pixels thin shell at radius 20">

- each noise pixel adds ~1 to squared length, so 400 pixels sum to ~400: every noise draw lands at radius **√400 = 20 ± 0.7** (like 400 coin flips near 200 heads)
- almost **no** Gaussian draw lands near the origin: that needs all 400 pixels small **at once**
- every training digit, noised all the way, lands on this shell: sampling **starts where the network was trained**


---

<!-- .slide: class="demo-full" -->

## Digits on the thin shell, live

<div class="cockpit" data-demo="diffusion-path" data-controls="view:shell,lock"><pre class="viz-fallback">  500 digits (class colors) and 400 pure-noise images (gray) at true distance from zero
  t = 0: digits at 18.5, each class leaning its own way; t = 1: digits at 20.0, mixed into the gray ring</pre></div>


---

## Heavy noise hides which digit it came from

<img src="../../textbook/figures/diff-shell-crowd.svg" class="media-shot" style="max-height: 330px;" alt="one 3 noised three ways; histograms of its distance to the 2,000 training digits: heavy noise, a single spike with the true 3 number 54; medium, the 3 just nearest; light, the 3 clearly nearest">

- **heavy** noise: every digit is about equally far (18.96 to 19.20), so the best guess is the **average** of all of them; **light** noise: the true 3 stands apart and takes all the weight
- sampling runs this backwards with no true digit: it starts at the average, and small tilts in the noise settle the **broad shape first**, then the detail


---

## The backward direction: a field of arrows

At each noise level, arrows from every noisy point toward its denoised guess `x̂₀`:

<img src="../../textbook/figures/diff-score-fields6.svg" class="media-shot" style="max-height: 265px;" alt="arrows from noisy points toward denoiser guesses at t = 0.8, 0.5, 0.2, 0.15, 0.1 and 0.05">

- at `t = 0.8`: guesses sit near the **average** in the middle; do **not** jump straight there
- instead, take a **small nudge** toward `x̂₀` down to a slightly lower noise level `t′`, and ask again
- as `t` falls (`0.8 → 0.5 → 0.2 → 0.15 → 0.1 → 0.05`), the arrows sharpen from the center onto the spiral's arms (**the score field**)


---

## The backward step: DDIM and DDPM

<div class="def"><span class="tag">Definition (the DDIM reverse step)</span>

```text
   guess            x̂₀   = denoise(x_t, t)
   implied noise    ε̂    = (x_t − √ᾱ_t · x̂₀) / √(1 − ᾱ_t)
   next level       x_t′ = √ᾱ_t′ · x̂₀ + √(1 − ᾱ_t′) · ε̂
```

- x_t: current noisy image; x̂₀, ε̂: guesses of clean image and implied noise; `ᾱ_t`, `ᾱ_t′`: picture's share now and at next, lower level t′

</div>

- read it as: **re-noise the current guess slightly less**, reusing the noise believed to be in `x_t` (HW8's `ddimStep`)
- **DDIM** (denoising diffusion implicit models, Song et al. 2021): no fresh noise → **deterministic** (one start = one image) and **invertible** (image → noise → edited image: **editability**)
- **DDPM**: swaps part of `ε̂` for **fresh** Gaussian noise each step → different sample per run, **same accuracy**


---

<!-- .slide: class="demo-full" -->

## Reversing diffusion on dots, live

<div class="cockpit" data-demo="diffusion-2d" data-controls="steps,stochastic"><pre class="viz-fallback">  start from pure noise; ask the denoiser "where was the data?"
  steps times, nudging to a lower noise level each time: the spiral reassembles
  drag steps:  5 (0.103, between arms) → 20 (0.020) → 50 (0.009, crisp)
  stochastic:  DDIM (repeatable) vs DDPM (fresh noise each step)</pre></div>


---

## DDIM inversion

A deterministic sampler can be **run backward**: from an image to the noise that produces it.

- image → noise (inversion) → the **same** noise → the same image back, up to step error
- edit in between: change the condition (the class, a caption) and sample from the inverted noise; layout and pose survive, content changes
- this is the basis of many diffusion image editors; DDPM, which injects fresh noise, has no such inverse


---

## Interpolating between two noises

Every starting noise for a digit has length close to **20** (√400: the image-space lecture's thin shell). The straight-line midpoint of two of them:

```text
   length of (ε₁ + ε₂) / 2   ≈   20 / √2   =   14.1
```

- ε₁, ε₂: two starting noises, 400 Gaussian numbers each, both of length about 20
- two random noises are nearly perpendicular, so their average is shorter by √2
- no real noise is that short: the model never saw such an input, and the result comes out washed out
- **spherical interpolation** (slerp) moves along the great circle between the two, keeping the length at 20: the rotation lecture's slerp, applied to noise


---

## The sampler in code, and step cost

```js
// DDIM: start from noise, step t down to 0; d pixels (starts at 0.999 so √ᾱ > 0)
let x = gaussianNoise(d, rng);         // d Gaussian numbers: the starting noise
const ts = timeline(steps, 0.999);     // steps + 1 levels, evenly from 0.999 to 0
for (let k = 0; k < steps; k++) {      // one step, from level ts[k] to ts[k + 1]
  const a = alphaBar(ts[k]);           // the picture's share now
  const an = alphaBar(ts[k + 1]);      // its share at the next, lower level
  const x0 = denoise(x, ts[k]);        // the target function we approximate
  for (let i = 0; i < d; i++) {        // every pixel
    const e = (x[i] - Math.sqrt(a) * x0[i]) / Math.sqrt(1 - a);  // implied noise
    x[i] = Math.sqrt(an) * x0[i] + Math.sqrt(1 - an) * e;        // nudge to next level
  }
}
```

- **cost**: one `denoise` call per step (DDIM is Euler's method on a curved path; **Heun** and **DPM-Solver** cut steps; **flow matching** and **distillation** in L18 cut them further)


---

### 4. The exact denoiser as the function to approximate

<small>(~18 min)</small>


---

## The target function: the exact denoiser

For a finite training set `{x⁽¹⁾, …, x⁽ᴺ⁾}`, what function `denoise(x_t, t)` uniquely minimizes average squared error?

<div class="def"><span class="tag">Definition (the exact denoiser, posterior mean; HW8 `denoise`)</span>

```text
   dᵢ  = ‖x_t − √ᾱ_t · x⁽ⁱ⁾‖
   wᵢ  = softmax( −dᵢ² / (2(1 − ᾱ_t)) )
   x̂₀  = Σᵢ wᵢ x⁽ⁱ⁾
```

- x⁽ⁱ⁾: training image i; `ᾱ_t`: picture's share at t; dᵢ: distance to scaled image i; wᵢ: softmax weight (closer weighs more, sums to 1); x̂₀: weighted average

</div>

- subtract the largest logit first (softmax guard), or low-noise weights underflow to `0 / 0`
- **high noise**: equal weights → **average image** (blur); **low noise**: one-hot weight → **nearest training image**
- with a class `c`: average over class `c`'s images only, `x̂₀ = E[x₀ | x_t, c]`


---

<!-- .slide: class="demo-full" -->

## Tradeoff 1: the exact denoiser on digits (live)

<div class="cockpit" data-demo="diffusion-digits" data-controls="steps"><pre class="viz-fallback">  2,000 MNIST digits (20×20) = the training set; a digit is a 400-vector
  start from noise; the exact posterior-mean denoiser walks back `steps` times
  distance 0.000, verdict "memorized": an exact denoiser only returns the set
  MNIST (LeCun, Cortes, Burges) · CC BY-SA 3.0</pre></div>


---

<!-- .slide: class="demo-full" -->

## Watching the lookup table commit, live

<div class="cockpit" data-demo="diffusion-path" data-controls="view:coarse"><pre class="viz-fallback">  top: the noisy sample at each step; bottom: the denoiser's guess for it
  seed 1: starts as gray average; largest weight 0.38 at step 6, >0.99 by step 9;
  ends on training digit #1882, a 2; coarse shape settles before fine detail</pre></div>


---

## Tradeoff 2: can smoothing rescue the formula?

<div class="problem-card"><b>The digits</b><p>2,000 MNIST digits, 20 × 20</p></div>

<div class="def"><span class="tag">Definition (bandwidth)</span>

h: a floor under the assumed noise: `1 − ᾱ_t` becomes `1 − ᾱ_t + h²`, so the weights never collapse onto one image

</div>



<img src="../../textbook/figures/diff-digits-bandwidth.png" class="media-shot" style="max-height: 150px;" alt="twelve samples per row at bandwidths 0, 1.5, 3 and 5 from the same twelve noises">

| bandwidth h | 0 | 1.5 | 3 | 5 |
| --- | --- | --- | --- | --- |
| mean distance to nearest training digit | 0.000 | 0.016 | 0.29 | 0.43 |
| what you get | copies | still copies | novel blends, thick and soft | one blur of everything |

- **no bandwidth gives both crispness and originality**: a pixel average can only mix existing strokes, never invent one


---

<!-- .slide: class="demo-full" -->

## Averaging on digits, live

<div class="cockpit" data-demo="diffusion-digits" data-controls="smooth"><pre class="viz-fallback">  same 2,000 digits, same walk; drag smooth (the bandwidth h):
    exact  → every sample is a training digit (distance 0.000, memorized)
    h = 3  → blends of neighbors: new digits, distance ≈ 0.29, "novel", soft
    h = 5  → one blurry average of everything (0.43)</pre></div>


---

## Exact formula vs. neural network approximation

| | exact denoiser formula | trained neural network |
| --- | --- | --- |
| answers by | distances to **every** training image, weighted average | one pass through fixed weights; no training images stored |
| cost per step | grows linearly with dataset size (unusable at 10⁹ images) | fixed: **1,002,064** weights θ (theta) |
| stores | the entire dataset verbatim | compressed regularities: strokes and shapes shared across digits |
| near `t = 0` | snaps to nearest example: **memorizes** | smooth between examples: **invents crisp, new digits** |
| failure mode | 100 % copying; fails originality | approximation error (occasional malformed strokes); duplicates can still be memorized |

- **the key tradeoff**: the network gives up exactness; its smoothness is what turns a lookup table into a generator


---

## What the network can output (four equivalent views)

The forward formula ties clean image `x₀` and noise `ε` together, so the network can predict any of four equivalent quantities:

<div class="def"><span class="tag">Definition (clean image vs. noise prediction)</span>

```text
   ε̂  =  (x_t − √ᾱ_t · x̂₀) / √(1 − ᾱ_t)
```

- x̂₀: clean-image guess (the course's network); ε̂: guess of **all** noise in x_t (DDPM, Stable Diffusion 1); `ᾱ_t`: schedule at t

</div>

- **same information**, different units: clean image `x̂₀`, total noise `ε̂`, score `∇log p_t`, or **velocity `v̂`** (a blend well-conditioned at both ends, Stable Diffusion 2)
- whichever target we choose, the network always predicts **all the way back to `t = 0`**, not just one step's noise


---

### 5. Training and evaluation (promptless version)

<small>(~18 min)</small>


---

## Training, in eight lines of plain regression

Using the Gaussian one-jump shortcut, training is supervised regression against a target the trainer constructs itself:

```text
   for step in range(N):                           # N training steps
       x0, c = random_batch(images)               # clean training images and their classes
       t   = uniform(0, 1, size=batch)             # a random noise level per image
       eps = normal(0, 1, shape=x0.shape)          # fresh Gaussian noise per pixel
       xt  = sqrt(abar(t)) * x0 + sqrt(1 - abar(t)) * eps     # forward jump in one line
       loss = mean((net(xt, t, c) - target)**2)    # squared error; c: the class or none; course: target = x0
       loss.backward()                             # gradient for every weight
       optimizer.step()                            # Adam moves weights downhill
```

- **satisfies stability**: no adversary to balance, no mode-collapse tug-of-war; every draw of `(t, eps)` makes a fresh training pair
- **pitfall (loss never hits zero)**: at high noise, many clean images explain `x_t`, so even the optimal denoiser pays that irreducible variance; a nonzero plateau is expected


---

## The course's trained network, by the numbers

```text
   data         60,000 MNIST handwritten digits, 20 × 20 pixels (400 numbers)
   network      3 hidden layers of 512 units, 1,002,064 weights θ, predicts x₀
   inputs       noisy digit (400), sinusoidal time code for t (64), class slot (64; 15 % dropped to "no class")
   training     ~15 minutes on a laptop CPU (21 million noisy training pairs seen)
```

<img src="../../textbook/figures/diff-net-samples.png" class="media-shot" style="max-height: 225px;" alt="one hundred novel digits drawn by the course's network, ten per class">

- 100 generated digits (30 DDIM steps): **every row sharp, varied, and original** (mean distance to nearest training digit **0.47**, closest **0.18**)


---

## Consequence: starting off the shell

- the interpolation slide's lesson: a linear midpoint of two noises is **14.1** long, off the shell; slerp stays at **20**
- **starting off the shell breaks the trained network**:
  - **3× too long**: unseen input → garbage strokes; **0.7× too short**: faint, thin digits
  - **nonzero terminal SNR**: if training's noisiest step keeps a trace of mean brightness, early models cannot generate pure black or white images (Lin et al. 2023)


---

<!-- .slide: class="demo-full" -->

## Other starts, live

<div class="cockpit" data-demo="diffusion-path" data-controls="view:starts,lock"><pre class="viz-fallback">  the start: Gaussian noise or something else, optionally prescaled; both denoisers walk 30 steps from it
  exact lookup: always ends on a training digit (from a training digit, that same digit)
  trained network from Gaussian noise: ends 6.1 to 14.8 from the nearest training digit
  smooth noise at mean 0, variance 1: 17.6 away; all white: 19.0 away (prescaling fixes length, not structure)</pre></div>


---

## Evaluating the promptless model: novelty vs. quality

<img src="../../textbook/figures/diff-net-trajectory.png" class="media-shot" style="max-height: 110px;" alt="network drawing a 5 across 30 steps">

<img src="../../textbook/figures/diff-net-steps.png" class="media-shot" style="max-height: 145px;" alt="network with 3, 5, 10 and 30 steps from the same eight noises">

- **1. Originality**: RMS distance to nearest training digit (`< 0.06` = copy). Network averages **0.47** (real leave-one-out: **0.49**); duplicated web images can still be memorized (Carlini et al. 2023)
- **2. Novelty ≠ quality**: 3 steps and 30 steps both sit at distance **0.48 to 0.51**, yet 3 steps look crude
- **3. Next (L18)**: distribution quality & variety (**FID**, **precision & recall**) and prompt alignment (**CLIP**)


---

## Diagnosing errors: three failure rows

| error source | where it comes from | measured on |
| --- | --- | --- |
| **step** error | too few, too large reverse steps (Euler drift) | spiral exact denoiser: `0.103` (5 steps) → `0.009` (50 steps) |
| **denoiser** error | neural net only approximates the posterior mean | network digits: crisp & novel, occasional malformed stroke |
| **data** limits | finite coverage, duplicates, bias | exact denoiser: `0.000` copies; duplicated web images extracted |

<img src="../../textbook/figures/diff-steps-curve.svg" class="media-shot" style="max-height: 170px;" alt="Euler in 3 calls misses by 0.46; Heun in 6 calls misses by 0.07">

- every advance since 2020 targets one row: better solvers/distillation, larger architectures, or cleaner/deduplicated data


---

### 6. Stepping back, and wrap

<small>(~6 min)</small>


---

## Why many small steps

- from a very noisy value, the clean one can be **several separate possibilities**: with training values −1 and +1, it was one or the other, never in between
- a model that outputs **one bell curve** per step cannot represent two separate peaks: it would put its peak in the middle, where there is no data
- over a **small** step the next state is close to a single bell curve, so the model is accurate: hence many small steps, and special training for few-step samplers


---

## Where diffusion sits: the generative model families

| family | a sample is made by | strength | weakness |
| --- | --- | --- | --- |
| VAE, variational autoencoder (2013) | decoding a random code | one pass | blurry |
| GAN, generative adversarial network (2014) | generator trained against a critic | sharp, one pass | unstable, drops modes |
| autoregressive (2016) | one pixel or token at a time | exact likelihood | one step per pixel |
| flow (2016) | an invertible network on noise | exact likelihood | restricted networks |
| **diffusion** (2015 / 2020) | many small denoising steps | stable, sharp, diverse | many network calls |

- diffusion trades **sampling speed** (tens of network calls) for the **easiest, most stable training** of the five: plain regression against a target it makes itself


---

## The whole method, one slide

<div class="def"><span class="tag">Definition (diffusion, in three lines)</span>

```text
   destroy   x_t = √ᾱ_t · x₀ + √(1 − ᾱ_t) · ε       fixed thermodynamic forward jump
   learn     net(x_t, t, c) ≈ x₀                     plain regression toward exact denoiser
   sample    x̂₀ = net(x_t, t, c)                     clean guess
             ε̂ from x̂₀                               implied noise
             x_t′ = √ᾱ_t′ · x̂₀ + √(1 − ᾱ_t′) · ε̂     re-noise slightly less (DDIM)
```

- x₀: clean image; x_t: noisy image at level t; ε: Gaussian noise; c: the condition (a class), or none
- `ᾱ_t`, `ᾱ_t′`: picture's share now and next

</div>

- the exact denoiser **memorizes**; a smooth neural network approximation **draws**

