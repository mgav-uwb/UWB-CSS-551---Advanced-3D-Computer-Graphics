<!--
  CSS 551 · SKETCH DECK v2 · L17: Diffusion Models I
  Restructured around Marcel's conceptual spine:
    1. End goals & desirable properties (novel, varied, editable, stable, controllable) + examples
    2. Review neural nets as function approximators -> ask: WHAT function should we approximate?
    3. Forward & backward diffusion foundations from non-equilibrium thermodynamics
       (interleaved with Gaussian noise, schedule, square roots, SNR, 2D spiral & reverse steps)
    4. Identify the exact denoiser as the target function to approximate, and its tradeoffs
       (exact = memorizes; bandwidth = blurs; network smoothness = crisp + novel)
    5. Training process, starting-noise geometry (thin shells), and evaluation for the promptless version
    6. Stepping back: generative families & the 3-line recipe

  Minute plan (120 min, 45 slides total, ~96 min teaching + 24 min questions/buffer):
    0:00  Title & Tonight (2 slides)                                              2 min
    0:02  1. Goals, desirable properties & examples (5 slides)                   10 min
    0:12  2. Function approximation: what function should we learn? (5 slides)   12 min
    0:24  3. Forward & backward diffusion foundations (13 slides)                30 min
    0:54  4. The exact denoiser as target function & tradeoffs (8 slides)        18 min
    1:12  5. Training, thin shells & evaluation (promptless) (9 slides)          18 min
    1:30  6. Stepping back & wrap (3 slides)                                      6 min
    1:36  Questions, HW8 preview, buffer                                         24 min
-->

## CSS 551

### Advanced 3D Computer Graphics

<span class="sketch-pill">Sketch v2 · Function-First L17</span>

**Lecture 17: Diffusion Models I**

> “The essential idea, inspired by non-equilibrium statistical physics, is to systematically and slowly destroy structure in a data distribution through an iterative forward diffusion process. We then learn a reverse diffusion process that restores structure in data, yielding a highly flexible and tractable generative model of the data.”

<small>Sohl-Dickstein, Weiss, Maheswaranathan and Ganguli, 2015, arXiv:1503.03585</small>

Note: Sketch v2 follows Marcel's spine: start with the goals, desirable properties and examples; recall neural nets as function approximators and ask what function makes generation possible; build the forward and reverse thermodynamic foundations interleaved with Gaussian noise and the schedule; identify the exact denoiser as the function to approximate and inspect its tradeoffs; then cover training, thin shells and evaluation for the promptless model.

---

## Tonight: from the goal to the function

1. **The goal & desirable properties**: generating **new** images with guidance, and what counts as working
2. **Examples**: text-to-image, render-to-real, and our laptop digit generator
3. **Function approximation**: neural nets learn `y = f(x)`; **which function `f`** makes generation possible?
4. **Thermodynamic foundations**: destroying structure forward (Gaussian noise, schedule, square roots) and reversing it step by step
5. **The target function**: the **exact denoiser**, why it memorizes, and why a smooth network generalizes
6. **Training & evaluation** (promptless version): plain regression, thin shells, novelty vs. quality

<small>Companion chapter sketch: <a href="../textbook/diffusion-models.html">Diffusion Models (Sketch v2)</a> · <a href="../index.html">Back to /sketch/</a></small>

Note: Six clear beats. Every mathematical object (Gaussian noise, schedule, square roots, posterior mean, DDIM step, thin shells) arrives strictly in dependency order and directly answers how to approximate a function that satisfies our opening design goals.

---

### 1. The goal, desirable properties, and examples

<small>(~10 min)</small>

Note: Define what we are trying to build and what success looks like before touching a single equation.

---

## The goal: generating new images with guidance

Up to now, **you** built the geometry, materials and lights, and the pipeline rendered pixels. Now we ask a generator to produce **new images** steered by some form of guidance:

- **a text prompt**: *"a solarpunk city street at dawn, matte painting"*
- **a class label**: *"draw a handwritten 3"*
- **a sketch or rough render**: keep the pose and layout, supply photorealistic detail
- **pipeline buffers** (depth, normals, edges, masks): keep exact 3D structure, synthesize appearance

- notice the common pattern: guidance specifies **what** we want, but leaves millions of pixel choices open

Note: State the end goal plainly. Whether the steering signal is a sentence, a class index, a rough render or a depth buffer, the generator must invent a plausible, brand-new image consistent with that guidance.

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

Note: This table is the scoring rubric for the whole lecture. Whenever we test an idea (one-step regression, the exact denoiser, bandwidth smoothing, DDIM vs. DDPM, neural approximation), we will check it directly against these five rows.

---

## Example 1: text prompts and render-to-real

<div style="display: flex; gap: 10px; justify-content: center; align-items: flex-start;">
<div style="flex: 1 1 0; min-width: 0;"><img src="../../media/generative/gallery-1.jpg" class="media-shot" style="max-height: 215px;" alt="generated solarpunk city street"><small class="credit">prompt: "solarpunk city street..." (CC0)</small></div>
<div style="flex: 1 1 0; min-width: 0;"><img src="../../media/ai/hair-render-source.jpg" class="media-shot" style="max-height: 215px;" alt="primitive hair render"><small class="credit">this course's primitive hair render</small></div>
<div style="flex: 1 1 0; min-width: 0;"><img src="../../media/ai/hair-render-realistic.jpg" class="media-shot" style="max-height: 215px;" alt="realistic edit of the hair render"><small class="credit">Gemini: "make a more realistic version"</small></div>
</div>

- **left**: from a text prompt alone; lighting, foliage and reflection all learned from data
- **middle → right**: guided by our own rough render; pose, framing and hair motion survive while skin, face and cloth are invented

Note: Two concrete targets at production scale: pure text-to-image (Stable Diffusion) and render-guided editing (our own hair simulation restyled by Gemini). Both check originality, realism, variety and control.

---

<!-- .slide: class="demo-full" -->

## Example 2: our own miniature generator (live)

<div class="cockpit" data-demo="diffusion-net" data-controls="steps"><pre class="viz-fallback">  the course's trained class-conditional denoiser (1,002,064 weights, 15 minutes
  of training on a laptop CPU, 60,000 MNIST digits) samples 12 digits from noise
  buttons: which digit (class guidance)    steps: how many DDIM steps
  MNIST (LeCun, Cortes, Burges) · CC BY-SA 3.0</pre></div>

Note: Now show the miniature version we will completely dissect tonight: 1 million weights, 15 minutes on a laptop CPU. Click 3 and 7: twelve distinct, crisp, novel digits (every sample sits ~0.47 per pixel from its nearest training digit). Tonight we build the promptless and simple-class mechanism behind this box; Thursday (L18) scales it up to text prompts, guidance strength, latents and depth buffers.

---

### 2. Neural networks as function approximators

<small>(~12 min)</small>

Note: Bridge from Lecture 15: we already know what a neural network can do. The real question is how to turn image generation into a function a neural network can actually learn.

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

Note: Students already understand supervised regression from L15 and HW7. Framing diffusion as "which function do we hand to a function approximator?" turns the rest of the lecture into a clean design deduction.

---

## Attempt 1: learn `f(prompt) → image`?

Suppose we train a network directly on `(prompt, image)` or `(class, image)` pairs:

- **fails on variety**: a function is deterministic, so `f("3")` outputs **one** 3 forever
- **fails on sharpness**: thousands of different 3s share the input `"3"`, so squared error forces `f("3")` to output the **blurry average of all 3s**
- **conclusion**: the input needs a **source of extra choices** (which slant, which stroke, which lighting) that the prompt leaves unspecified: **random noise `ε`**

- why not draw each pixel independently instead? Every pixel's histogram would match, yet the result is **static** (a 20×20 black-and-white joint table has **2⁴⁰⁰** entries)

Note: Attempt 1 immediately fails two items on our checklist (variety and sharpness). Adding a random noise vector epsilon as an input solves the determinism bottleneck in principle: different noise, different image.

---

## Attempt 2: learn `f(noise) → image` in one jump?

Give the network pure random noise `ε` and train it with squared error to output a clean image in **one step**:

- pure static carries no trace of **which** training image it is paired with, so squared error outputs the **average** of all of them: a gray blur, off the data
- now change the input: a **slightly noisy image**, a clean image with a little static added; only **one** clean image is nearby, so `f(slightly noisy image) → clean image` is **one-to-one** and sharp
- so learn the small, well-posed undo, and apply it **many times**

Note: This is the pivot of the whole lecture. One giant jump from pure noise to clean image is still ambiguous under regression (GANs and VAEs tried to make one-shot generators work with adversarial critics or latent bottlenecks, trading away stability or sharpness). Cleaning up a small amount of noise, by contrast, is a well-posed, one-to-one function a network learns well. The exact curves behind this argument appear with the target function in Section 4.

---

## One big jump vs. many small steps

<img src="../../textbook/figures/diff-big-jump.svg" class="media-shot" style="max-height: 330px;" alt="300 starting noises on the spiral: one big jump plus 5 more steps ends all 300 on one training point; 30 small steps end them on 179 different training points">

- one big jump sends **every** start to the same guess, the average of the data: their spread is 0.0002
- later steps cannot undo it: the differences between the starts are **gone**, so 5 more steps snap all 300 onto **one** training point
- 30 small steps keep the starts apart: they end on **179** different training points

Note: The demo's single path showed where one jump lands; this shows why it cannot be repaired. Take 300 different starting noises. One big jump from pure noise to the denoiser's guess lands every one of them at the same place, the average of the data, because at that noise level the guess is the same for every input. Whatever comes after starts from 300 copies of one point, so it ends in one place: five more denoising steps snap all 300 onto the same training point. Variety is not lost at the end; it is lost at the first step, when the information that made the starts different was thrown away. Thirty small steps never throw it away: each step keeps most of the current point, and the 300 starts land on 179 different training points. Figure: tools/gen-lecture-figures-score.mjs (exact denoiser on the spiral). The live view is still available as diffusion-path, view cloud, preset "one big step".

---

### 3. Diffusion foundations: non-equilibrium thermodynamics

<small>(~30 min)</small>

Note: Now build the forward and backward machinery in dependency order, interleaving Gaussian noise, the schedule, and the square roots right where the thermodynamic picture needs them.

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

Note: Ground the name "diffusion". In non-equilibrium thermodynamics, diffusion destroys complex structure monotonically until only equilibrium noise remains. If each forward nudge is small enough, each tiny reverse step is tractable to approximate with a neural network.

---

## The forward process: destroying a picture step by step

Start with a clean image `x₀`. Make a chain of images, each a little noisier than the last, until only **pure Gaussian noise** remains:

<img src="../../textbook/figures/diff-noise-steps.svg" class="media-shot" style="max-height: 205px;" alt="a digit 7 noised in ten steps, with per-step noise beta and remaining picture share alpha-bar under each image">

- each image is made from the one before it: **shrink** slightly and **add** a little fresh noise
- fine detail drowns first; the 7's coarse bar and stroke survive to step 6; nothing here is learned
- by step 10 (`ᾱ = 0`), **every** image has become the same featureless noise

Note: Show the forward chain concretely on a handwritten 7. Notice the coarse-to-fine destruction: edges vanish early, overall shape survives longest (the cosine-basis hierarchy from L16 seen in time).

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

Note: Read the two terms aloud: keep most of the previous image and add a tiny amount of fresh noise. Without the shrink factor, variance would blow up across the chain instead of converging to standard noise.

---

## Mathematical construct 1: Gaussian noise

<img src="../../textbook/figures/diff-noise-kinds.svg" class="media-shot" style="max-height: 265px;" alt="Gaussian, uniform and salt-and-pepper noise beside a digit: histograms and neighbor agreement 0.00 vs 0.80">

<div class="def"><span class="tag">Definition (Gaussian noise)</span>

Every pixel gets its **own independent** draw from the bell curve: mean `0`, spread (standard deviation) `1`. 68 % land within 1 of 0; 95 % within 2. Written `ε ~ N(0, I)`.

</div>

- uniform noise has a flat histogram; salt-and-pepper ruins a few pixels; real digits have **structure** (neighbor agreement `0.80` vs. `0.00` in every noise)

Note: Interleave the definition of Gaussian noise right where the forward step uses epsilon_k. Emphasize two things: independence (zero neighbor correlation, unlike any real image) and the bell-shaped histogram.

---

## Why diffusion specifically needs Gaussian noise

<img src="../../textbook/figures/diff-noise-sums.svg" class="media-shot" style="max-height: 175px;" alt="histograms of 1, 3, and 30 uniform nudges added together converging to a bell curve within 2 percent">

- **closure under addition**: independent Gaussians add into **one wider Gaussian** (variances add), collapsing 1,000 forward steps into **one jump** so training never runs the loop
- **universality (central limit theorem)**: small nudges of *any* shape add up to a bell curve anyway (within 2 % after 30 nudges, above)
- **isotropic & cheap**: the bell treats every pixel direction alike; two uniform numbers make two Gaussians (Box-Muller)

Note: Four reasons, with closure under addition as the mathematical workhorse: without it, every training step would have to simulate the entire forward chain.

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

Note: Because Gaussians combine, we replace the 1,000-step chain by one continuous noise level t in [0, 1] and one closed-form blend. Alpha-bar is the number to remember: how much of the picture survives at level t.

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

Note: Variances add times weights SQUARED, which is why the weights are square roots of alpha-bar and 1 minus alpha-bar. And the comparison plot explains why modern models replace DDPM's linear schedule with cosine (or SNR-uniform) schedules.

---

<!-- .slide: class="demo-full" -->

## Watching the forward jump on a real picture (live)

<div class="cockpit" data-demo="diffusion-image" data-controls="t"><pre class="viz-fallback">  left: x(0), the Cornell render (128×128×3 = 49,152 numbers)
  right: x(t) = √ᾱ · x(0) + √(1 − ᾱ) · noise, for the t on the slider
  t = 0.3: ᾱ 0.787, SNR 5.7 dB    t = 0.5: ᾱ 0.494, SNR −0.1 dB    t = 0.9: SNR −16.1 dB</pre></div>

Note: Drag t across the Cornell box (49,152 pixels). At t = 0.3 grainy but clear; at t = 0.5 (0 dB) signal and noise have equal variance; by 0.8 pure static. Nothing is learned here; every picture reaches the same Gaussian equilibrium.

---

## Now reverse it: seeing the whole space on two pixels

Pretend an image has two pixels: 400 points on a spiral in the plane.

<img src="../../textbook/figures/diff-spiral-forward6.svg" class="media-shot" style="max-height: 200px;" alt="400 spiral points walked forward at t = 0, 0.05, 0.1, 0.3, 0.6 and 1: already blurred at 0.1, a standard Gaussian at 1">

- forward diffusion dissolves the spiral into a standard 2D Gaussian by `t = 1` (the exact same cloud for a ring, moons, or a million photos)
- to **generate** a new point, we start from that Gaussian cloud and **walk backward** from `t = 1` to `t = 0`

Note: Now cross the bridge from forward diffusion to backward diffusion. Because any dataset becomes the same standard Gaussian at t = 1, the reverse process always starts from a distribution we can sample trivially.

---

## Starting-noise geometry: thin shells in high dimensions

<img src="../../textbook/figures/diff-shell-rings.svg" class="media-shot" style="max-height: 270px;" alt="400 noise draws at their distance from zero: 2 pixels blob, 20 pixels ring, 400 pixels thin shell at radius 20">

- each noise pixel adds ~1 to squared length, so 400 pixels sum to ~400: every noise draw lands at radius **√400 = 20 ± 0.7** (like 400 coin flips near 200 heads)
- almost **no** Gaussian draw lands near the origin: that needs all 400 pixels small **at once**
- every training digit, noised all the way, lands on this shell: sampling **starts where the network was trained**

Note: Before walking backward, one geometric fact explains two classic sampling bugs: high-dimensional Gaussian noise lives on a thin spherical shell of radius sqrt(d).

---

<!-- .slide: class="demo-full" -->

## Digits on the thin shell, live

<div class="cockpit" data-demo="diffusion-path" data-controls="view:shell,lock"><pre class="viz-fallback">  500 digits (class colors) and 400 pure-noise images (gray) at true distance from zero
  t = 0: digits at 18.5, each class leaning its own way; t = 1: digits at 20.0, mixed into the gray ring</pre></div>

Note: Press t = 0, pick class 0, then drag t to 1: the radius barely moves (18.5 to 20.0, thanks to the square roots) while class directions scramble completely into the gray ring. Sampling starts right where training ended.

---

## Heavy noise hides which digit it came from

<img src="../../textbook/figures/diff-shell-crowd.svg" class="media-shot" style="max-height: 330px;" alt="one 3 noised three ways; histograms of its distance to the 2,000 training digits: heavy noise, a single spike with the true 3 number 54; medium, the 3 just nearest; light, the 3 clearly nearest">

- **heavy** noise: every digit is about equally far (18.96 to 19.20), so the best guess is the **average** of all of them; **light** noise: the true 3 stands apart and takes all the weight
- sampling runs this backwards with no true digit: it starts at the average, and small tilts in the noise settle the **broad shape first**, then the detail

Note: The same question the denoiser answers, measured on the course's digits. Take one 3, add noise, and ask how far the noisy image is from each training digit. Under heavy noise the answer is the same for all of them, to within a quarter: the noisy image carries almost no evidence, its own 3 is number 54 in the ranking, and the best guess is the average of everything. Under medium noise the 3 creeps ahead but several digits are nearly as close, so the guess blends a few. Under light noise the 3 stands apart. Sampling has no true digit, but it lives through the same three stages in reverse: the first steps head for the average, which is why every run starts as a gray blur; tiny tilts in the noise toward one broad shape or another get amplified as the noise falls; the class and outline settle early and the detail late. The figure is computed by tools/gen-lecture-figures-shell.mjs, pixel values from minus 1 to 1 as in the demos.

---

## The backward direction: a field of arrows

At each noise level, arrows from every noisy point toward its denoised guess `x̂₀`:

<img src="../../textbook/figures/diff-score-fields6.svg" class="media-shot" style="max-height: 265px;" alt="arrows from noisy points toward denoiser guesses at t = 0.8, 0.5, 0.2, 0.15, 0.1 and 0.05">

- at `t = 0.8`: guesses sit near the **average** in the middle; do **not** jump straight there
- instead, take a **small nudge** toward `x̂₀` down to a slightly lower noise level `t′`, and ask again
- as `t` falls (`0.8 → 0.5 → 0.2 → 0.15 → 0.1 → 0.05`), the arrows sharpen from the center onto the spiral's arms (**the score field**)

Note: This connects the physics picture directly to the reverse sampler. Because the high-noise guess is blurry, you move only partway toward it, lowering the noise level one notch, and let the next, slightly less noisy step resolve more structure.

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

Note: Against the properties table: DDIM gives repeatability and editability via inversion; DDPM trades repeatability for extra stochastic variety at the exact same accuracy. At the last step (t-prime = 0, alpha-bar = 1), both return x-hat-zero directly.

---

<!-- .slide: class="demo-full" -->

## Reversing diffusion on dots, live

<div class="cockpit" data-demo="diffusion-2d" data-controls="steps,stochastic"><pre class="viz-fallback">  start from pure noise; ask the denoiser "where was the data?"
  steps times, nudging to a lower noise level each time: the spiral reassembles
  drag steps:  5 (0.103, between arms) → 20 (0.020) → 50 (0.009, crisp)
  stochastic:  DDIM (repeatable) vs DDPM (fresh noise each step)</pre></div>

Note: Predict first: at 5 steps, will particles reach the spiral? Run at 20 steps: watch the cloud contract toward the average, then resolve onto the arms. Turn on the arrow field once. Drop to 5 steps (0.103), raise to 50 (0.009). Toggle stochastic to compare DDIM and DDPM.

---

## DDIM inversion

A deterministic sampler can be **run backward**: from an image to the noise that produces it.

- image → noise (inversion) → the **same** noise → the same image back, up to step error
- edit in between: change the condition (the class, a caption) and sample from the inverted noise; layout and pose survive, content changes
- this is the basis of many diffusion image editors; DDPM, which injects fresh noise, has no such inverse

Note: A property that follows from determinism, noted in the DDIM paper. Because one noise maps to one image, one can go backward and find the noise that produces a given image, then sample again with a different condition. Editing tools use this to keep a photograph's composition while changing its content. The stochastic sampler forgets its start, so it cannot be inverted this way.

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

Note: A concrete consequence of the shell. Two independent noise vectors in 400 dimensions are almost perpendicular, so their average is shorter by a factor of root 2. Every noise the model saw in training had length about 20, so the midpoint is unlike any training input and decodes to a pale, low-contrast image. Slerp, the quaternion interpolation from the rotation lecture, keeps the length and gives a smooth morph between the two samples.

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

Note: Line 7, denoise(x, ts[k]), is the only unknown piece of the algorithm. That brings us straight to section 4: what exact function is denoise(x, t), and what happens if we compute it exactly versus approximating it with a neural network?

---

### 4. The exact denoiser as the function to approximate

<small>(~18 min)</small>

Note: Return directly to our central question from Section 2: what is the exact mathematical function denoise(x_t, t) that minimizes squared error, and what are the tradeoffs between computing it exactly and approximating it with a neural network?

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

Note: This is the function the network is asked to approximate. By Bayes' rule, the posterior mean is a distance-weighted softmax average of the training images. Let's plug this exact function into our sampler on real 20x20 digits and check it against our desirable properties.

---

<!-- .slide: class="demo-full" -->

## Tradeoff 1: the exact denoiser on digits (live)

<div class="cockpit" data-demo="diffusion-digits" data-controls="steps"><pre class="viz-fallback">  2,000 MNIST digits (20×20) = the training set; a digit is a 400-vector
  start from noise; the exact posterior-mean denoiser walks back `steps` times
  distance 0.000, verdict "memorized": an exact denoiser only returns the set
  MNIST (LeCun, Cortes, Burges) · CC BY-SA 3.0</pre></div>

Note: Predict first: will any of the twelve samples be original? Click three or four: distance 0.000, verdict "memorized". The exact function is sharp and varied across the dataset, yet it completely FAILS originality: it is a lookup table with extra steps. And for billions of photographs, measuring distances to every training image at every step is impractical.

---

<!-- .slide: class="demo-full" -->

## Watching the lookup table commit, live

<div class="cockpit" data-demo="diffusion-path" data-controls="view:coarse"><pre class="viz-fallback">  top: the noisy sample at each step; bottom: the denoiser's guess for it
  seed 1: starts as gray average; largest weight 0.38 at step 6, >0.99 by step 9;
  ends on training digit #1882, a 2; coarse shape settles before fine detail</pre></div>

Note: Watch how a sample commits coarse-to-fine: first the gray average of all 2,000 digits, then broad shape, then by step 9 a single training digit captures >99% of the weight and locks in an exact copy.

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

Note: If we keep the weights from collapsing to one-hot, we lose sharpness before we get clean novelty. That ceiling is why we need a neural network approximator, not just for speed, but for generalization itself.

---

<!-- .slide: class="demo-full" -->

## Averaging on digits, live

<div class="cockpit" data-demo="diffusion-digits" data-controls="smooth"><pre class="viz-fallback">  same 2,000 digits, same walk; drag smooth (the bandwidth h):
    exact  → every sample is a training digit (distance 0.000, memorized)
    h = 3  → blends of neighbors: new digits, distance ≈ 0.29, "novel", soft
    h = 5  → one blurry average of everything (0.43)</pre></div>

Note: Drag smooth to 3 (novel, but soft and mushy) and to 5 (every sample is the same gray blur). An exact lookup table is trapped between copying and blurring.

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

Note: We started by asking what function to approximate. Now we know: approximate the exact posterior-mean denoiser. Computing it exactly fails on speed and originality; approximating it with a smooth neural net solves both at once, at the cost of small denoiser errors.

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

Note: Important clarification before training: DDPM trained its network to predict epsilon, our digit network predicts x0, score models predict nabla log p_t, and Stable Diffusion 2 predicts velocity v. They are the exact same denoiser in different coordinates.

---

### 5. Training and evaluation (promptless version)

<small>(~18 min)</small>

Note: Now assemble the training loop for the promptless (unconditional / simple-class) model, examine the high-dimensional starting-noise geometry (thin shells), and evaluate the finished model against our opening desirable properties.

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

Note: Notice how clean this promptless training loop is: pick an image, pick a random noise level t, jump straight to x_t with one Gaussian draw, and minimize squared error. The class c is one more input, replaced by "no class" 15 percent of the time, so the same network draws with or without it; Thursday's lecture expands c into text and depth control.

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

Note: Dropping the class 15% of the time trains the exact same network to be BOTH promptless (unconditional) and class-conditional, setting up classifier-free guidance in Lecture 18.

---

## Consequence: starting off the shell

- the interpolation slide's lesson: a linear midpoint of two noises is **14.1** long, off the shell; slerp stays at **20**
- **starting off the shell breaks the trained network**:
  - **3× too long**: unseen input → garbage strokes; **0.7× too short**: faint, thin digits
  - **nonzero terminal SNR**: if training's noisiest step keeps a trace of mean brightness, early models cannot generate pure black or white images (Lin et al. 2023)

Note: Connects the thin-shell geometry straight to editability (smooth morphing via slerp) and real-world brightness bugs.

---

<!-- .slide: class="demo-full" -->

## Other starts, live

<div class="cockpit" data-demo="diffusion-path" data-controls="view:starts,lock"><pre class="viz-fallback">  the start: Gaussian noise or something else, optionally prescaled; both denoisers walk 30 steps from it
  exact lookup: always ends on a training digit (from a training digit, that same digit)
  trained network from Gaussian noise: ends 6.1 to 14.8 from the nearest training digit
  smooth noise at mean 0, variance 1: 17.6 away; all white: 19.0 away (prescaling fixes length, not structure)</pre></div>

Note: Why sampling starts from Gaussian noise, tested. Pick a start: uniform or salt-and-pepper noise at length 20 lands about as well as Gaussian noise, because the first steps see only its length and its lack of structure. Smooth noise and a flat image do not: prescaling gives them the right length but not the right structure, and the network ends 17.6 and 19.0 from any digit. The exact lookup always ends on a training digit, whatever the start. Built by css551-demos (diffusion-path, view:starts).

---

## Evaluating the promptless model: novelty vs. quality

<img src="../../textbook/figures/diff-net-trajectory.png" class="media-shot" style="max-height: 110px;" alt="network drawing a 5 across 30 steps">

<img src="../../textbook/figures/diff-net-steps.png" class="media-shot" style="max-height: 145px;" alt="network with 3, 5, 10 and 30 steps from the same eight noises">

- **1. Originality**: RMS distance to nearest training digit (`< 0.06` = copy). Network averages **0.47** (real leave-one-out: **0.49**); duplicated web images can still be memorized (Carlini et al. 2023)
- **2. Novelty ≠ quality**: 3 steps and 30 steps both sit at distance **0.48 to 0.51**, yet 3 steps look crude
- **3. Next (L18)**: distribution quality & variety (**FID**, **precision & recall**) and prompt alignment (**CLIP**)

Note: Close the loop on evaluation for our promptless/simple-class generator. Nearest-neighbor distance catches memorization (originality), step-count sweeps measure discretization accuracy, and notice the gap: distance alone cannot tell a blurry 3-step digit from a crisp 30-step one. That directly motivates Lecture 18's evaluation metrics (FID, precision/recall, CLIP score).

---

## Diagnosing errors: three failure rows

| error source | where it comes from | measured on |
| --- | --- | --- |
| **step** error | too few, too large reverse steps (Euler drift) | spiral exact denoiser: `0.103` (5 steps) → `0.009` (50 steps) |
| **denoiser** error | neural net only approximates the posterior mean | network digits: crisp & novel, occasional malformed stroke |
| **data** limits | finite coverage, duplicates, bias | exact denoiser: `0.000` copies; duplicated web images extracted |

<img src="../../textbook/figures/diff-steps-curve.svg" class="media-shot" style="max-height: 170px;" alt="Euler in 3 calls misses by 0.46; Heun in 6 calls misses by 0.07">

- every advance since 2020 targets one row: better solvers/distillation, larger architectures, or cleaner/deduplicated data

Note: A clean diagnostic checklist whenever a diffusion model underperforms.

---

### 6. Stepping back, and wrap

<small>(~6 min)</small>

Note: Place diffusion among the five generative families now that every trade is concrete, lock in the 3-line summary, and hand off to Lecture 18 (conditioning, guidance, latents, text, ControlNet, evaluation at scale).

---

## Why many small steps

- from a very noisy value, the clean one can be **several separate possibilities**: with training values −1 and +1, it was one or the other, never in between
- a model that outputs **one bell curve** per step cannot represent two separate peaks: it would put its peak in the middle, where there is no data
- over a **small** step the next state is close to a single bell curve, so the model is accurate: hence many small steps, and special training for few-step samplers

Note: The reason for many steps, on the smallest example. Two training values, minus 1 and plus 1, and a noisy observation in between: the clean value is one of the two, with some odds each. A single Gaussian jump straight to the end would sample between them, where there is no data. Over a short interval of noise the next state is nearly Gaussian and the model is accurate. Distilled one-step models are trained differently precisely to escape this. The two-point numbers are in the supplement.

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

Note: Now every row of this table connects directly to our desirable-properties checklist from slide 5.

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

Note: The photographable summary slide.

---

## Wrap (Sketch v2)

- **The question**: a deterministic network cannot jump `prompt → image` (no variety, blurs); breaking generation into **small reverse diffusion steps** turns it into a well-posed denoising function
- **The target & tradeoff**: the exact optimal denoiser is a lookup table that **memorizes**; approximating it with a smooth neural network trained by plain regression buys **originality, sharpness, variety and stability**
- **Next (L18)**: scaling this promptless recipe with **guidance**, **text cross-attention**, **latents**, **ControlNet**, and **FID / precision-recall**

- **Companion chapter sketch**: <a href="../textbook/diffusion-models.html">Diffusion Models (Sketch v2)</a>
- **Compare with current live L17**: <a href="../../lectures/L17-diffusion-1/index.html">AU26 L17 Deck</a> · <a href="../index.html">Back to /sketch/</a>

Note: End of L17 Sketch v2.
