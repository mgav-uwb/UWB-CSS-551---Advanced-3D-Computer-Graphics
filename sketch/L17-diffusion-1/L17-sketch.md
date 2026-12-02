<!--
  CSS 551 · SKETCH DECK · L17: Diffusion Models I (Problem-First Restructuring)
  Draft prototype for review in /sketch/L17-diffusion-1/.
  Narrative shift: instead of 18 slides of noise/schedule/shell plumbing before seeing a single
  generated sample, open with the live target, watch a 1-step denoiser fail, discover the staircase
  of small nudges geometrically, and introduce Gaussian noise, schedules, square roots, exact
  lookup vs. network, thin shells and the family taxonomy only when a student's own question demands them.

  Minute plan (120 min, 42 slides total, ~92 min teaching + 28 min questions/buffer):
    0:00  Title and tonight (2 slides)                               2 min
    0:02  Act 1: The target and why one step fails (6 slides)       12 min
    0:14  Act 2: Sampling as small nudges (8 slides)                20 min
    0:34  Act 3: Training and why the plumbing exists (9 slides)    20 min
    0:54  Act 4: Exact lookup table vs. trained network (8 slides)  18 min
    1:12  Act 5: Thin shells and starting noise (5 slides)          10 min
    1:22  Act 6: Stepping back, quick check and wrap (4 slides)     10 min
    1:32  Questions, HW8 preview, buffer                            28 min
-->

## CSS 551

### Advanced 3D Computer Graphics

<span class="sketch-pill">Sketch · Problem-First L17</span>

**Lecture 17: Diffusion Models I**

> “The essential idea, inspired by non-equilibrium statistical physics, is to systematically and slowly destroy structure in a data distribution through an iterative forward diffusion process. We then learn a reverse diffusion process that restores structure in data, yielding a highly flexible and tractable generative model of the data.”

<small>Sohl-Dickstein, Weiss, Maheswaranathan and Ganguli, 2015, arXiv:1503.03585</small>

Note: This sketch flips the lecture from bottom-up (noise machinery first) to problem-first: see digits generated in minute 2, try the naive 1-step denoiser and watch it fail, discover the staircase of small nudges on the 2D spiral, and introduce every piece of plumbing (Gaussian noise, schedule, square roots, thin shells, taxonomy) only at the exact moment a concrete question needs it.

---

## Tonight: six questions in order

- **Act 1**: Why not generate an image in **one** denoising step? (and why it blurs)
- **Act 2**: How **many small nudges** walk pure static onto the data (DDIM, denoising diffusion implicit models, and DDPM, denoising diffusion probabilistic models)
- **Act 3**: How to **train** a denoiser at every noise level without running 1,000 steps (why **Gaussian noise**, the **schedule**, and the **square roots**)
- **Act 4**: What the ideal denoiser really is: why an **exact formula** only copies and a **trained network** invents new digits
- **Act 5**: **Thin shells**: why starting noise must live on the shell, and why blending two noises needs slerp
- **Act 6**: Where diffusion sits among generative models

<small>Companion sketch chapter: <a href="../textbook/diffusion-models.html">Diffusion Models (Restructured Sketch)</a> · <a href="../index.html">Back to /sketch/</a></small>

Note: Notice the order: students see the goal and the failure of 1-step generation first, then the geometric walk of sampling, then the training/noising plumbing that makes it cheap, then lookup-vs-network, then thin shells, and finally the generative-model taxonomy once they have lived the mechanism.

---

### Act 1: Why one denoising step fails

<small>(~12 min)</small>

Note: Start with the destination, then try the simplest idea anyone would invent first, and watch it fail.

---

<!-- .slide: class="demo-full" -->

## What we are building tonight (live preview)

<div class="cockpit" data-demo="diffusion-net" data-controls="steps"><pre class="viz-fallback">  the course's trained class-conditional denoiser (1,002,064 weights, 15 minutes
  of training on a laptop, 60,000 MNIST digits) samples 12 digits from noise
  buttons: which digit (conditioning)    steps: how many DDIM steps
  MNIST (LeCun, Cortes, Burges) · CC BY-SA 3.0</pre></div>

Note: Spend 30 seconds here, not 5 minutes. Run on 3s and 7s at 30 steps: twelve fresh digits nobody ever wrote, drawn from pure static by a 1-million-weight network trained in 15 minutes on a laptop CPU. Tell the room: by the end of tonight you will know every line of code behind this box, and why it takes 30 steps instead of 1.

---

## The naive attempt: one step from static

Goal: turn pure static into a clean image. Why not train a network to do it **in one jump**?

<img src="../../textbook/figures/diff-1d-denoiser.svg" class="media-shot" style="max-height: 215px;" alt="the exact denoiser on two data values, minus 1 and plus 1, at four noise levels: flat near 0 at heavy noise, sharp step at light noise">

- **heavy noise** (right curve, blue): a noisy value could have come from −1 **or** +1; the best squared-error guess is the **average** (0), where there is no data
- for digits: one jump from pure static outputs a **gray blur of every digit**
- **light noise** (sharpest curve): only one clean point is nearby, so the guess is **crisp and unambiguous**

Note: This is the core dilemma of generation. One jump from pure noise is a one-to-many problem: static could have come from any digit, so squared error forces a network to average all possibilities into gray mush. Undoing a tiny amount of noise, by contrast, is easy and one-to-one.

---

<!-- .slide: class="demo-full" -->

## One big step vs. thirty small steps, live

<div class="cockpit" data-demo="diffusion-path" data-controls="view:cloud"><pre class="viz-fallback">  the spiral; shaded: the noised-data cloud at the current step; arrows: the denoiser's pull
  one big step from pure noise lands at the data's mean (-0.014, 0.095), 0.127 from any data point
  30 small steps stay inside the cloud and land about 0.01 from the spiral</pre></div>

Note: Click "one big step" FIRST! Watch the particle jump straight to the spiral's center of mass, completely off the data. That is the gray blur on two pixels. Then run 30 small steps: the particle stays inside the shaded cloud as the cloud tightens onto the spiral, and lands cleanly on an arm. Ask: how did 30 tiny steps solve what 1 step could not?

---

## The diffusion insight: a staircase of easy problems

- jumping straight from pure static to a sharp digit is **too ambiguous**
- cleaning up a **slightly** noisy image is **easy**
- **diffusion's trick**: connect pure static to real images with a **staircase of small noise levels**

```text
   destroy:   walk real images into static, step by step          (fixed arithmetic)
   learn:     a network that guesses the clean image at any level (plain regression)
   sample:    start from static, nudge toward the guess, repeat   (many easy steps)
```

- noise is **not** the only input: the condition (a class, a caption) says **what** to draw; the starting noise picks **which one**

Note: One slide that names the whole lecture. The 2015 paper (Sohl-Dickstein et al., arXiv:1503.03585) proposed this staircase; DDPM (Ho, Jain & Abbeel 2020, arXiv:2006.11239) made it work at scale. Everything else tonight is just answering the natural questions this 3-line recipe raises.

---

## Why not just draw each pixel independently?

Before we build the walk: why is making a picture hard in the first place?

- if you learned each pixel's own brightness distribution and drew pixels independently, every pixel's **histogram** would be right, and the picture would be **static**
- a stroke exists only in the **joint** correlations between pixels: for 400 black-or-white pixels, a full table of the joint distribution has **2⁴⁰⁰** entries
- diffusion represents that joint distribution **without the table**, as a sequence of small denoising steps

Note: One concise slide framing why independent sampling fails and why the staircase is really a tractable representation of a high-dimensional joint distribution.

---

### Act 2: Sampling as small nudges

<small>(~20 min)</small>

Note: Before writing any schedule algebra, see how the reverse walk works geometrically on a 2-pixel dataset you can see all at once.

---

## A dataset you can see: two-pixel images

400 points on a spiral in the plane: each point is an "image" with two pixels.

<img src="../../textbook/figures/diff-spiral-forward.svg" class="media-shot" style="max-height: 255px;" alt="400 spiral points walked forward: by t = 0.6 the spiral is gone, by t = 1 the cloud is a standard Gaussian">

- at `t = 0`: the clean data (the spiral); at `t = 1`: plain Gaussian noise
- any dataset (a ring, two moons, a million photos) dissolves into the **same** Gaussian cloud at `t = 1`
- two dimensions let us watch every rule tonight before moving to 400-pixel digits

Note: The visual trick for the rest of the lecture: pretend an image has two pixels. The spiral plays the role of natural images, and the empty plane around it is static. Because every dataset dissolves to the same standard Gaussian at t = 1, sampling always knows where to start.

---

## Don't jump to the blur: take a small nudge

<img src="../../textbook/figures/diff-score-fields.svg" class="media-shot" style="max-height: 280px;" alt="the exact denoiser's arrows on the spiral at four noise levels: t = 0.8 points to the middle; t = 0.5 and 0.2 spread toward the arms; t = 0.01 lands on training points">

- at `t = 0.8`, every guess (black dot) is near the **average** in the middle: jumping straight there fails
- instead, move **partway** along the arrow to a slightly lower noise level (`t = 0.8 → 0.78`), then ask the denoiser again
- as noise falls, the arrows sharpen from the middle (`0.8`) toward the **arms** (`0.5, 0.2`) and finally onto the data (`0.01`)

Note: This is the mental model that prevents the classic "why are we adding noise back?" confusion. At high noise, your clean-image guess x-hat-zero is blurry, so you only trust it a little: nudge the point slightly toward the guess (reducing the noise level one notch) and re-evaluate. Each step narrows the ambiguity until the broad shape and then the fine detail commit.

---

<!-- .slide: class="demo-full" -->

## The mechanism, live on dots

<div class="cockpit" data-demo="diffusion-2d" data-controls="steps,stochastic"><pre class="viz-fallback">  start from pure noise; ask the exact denoiser "where was the data?"
  steps times, nudging to a lower noise level each time: the spiral reassembles
  drag steps:  5 (points stop between the arms) → 20 → 50 (crisp)
  stochastic:  DDIM (same start, same landing) vs DDPM (fresh noise each step)
  DDIM: 5 steps 0.103, 20 steps 0.020, 50 steps 0.009</pre></div>

Note: Predict first: at 5 steps, will the particles reach the arms? Run at 20 steps: the cloud first contracts toward the center (high-noise average), then resolves into arms. Turn on the arrow field in the gear menu once so students connect this live walk to the 4-panel figure. Drop steps to 5 (0.103, stuck between arms), raise to 50 (0.009, crisp). Toggle stochastic to show DDIM (deterministic) vs. DDPM (fresh noise each step).

---

## Writing the nudge as a rule: the DDIM step

How do you move from `x_t` slightly toward the guess `x̂₀` so it sits at the exact next noise level `t′`?

<div class="def"><span class="tag">Definition (the DDIM step)</span>

```text
   guess            x̂₀   = denoise(x_t, t)
   implied noise    ε̂    = (x_t − √ᾱ_t · x̂₀) / √(1 − ᾱ_t)
   next level       x_t′ = √ᾱ_t′ · x̂₀ + √(1 − ᾱ_t′) · ε̂
```

- x_t: current noisy image; x̂₀, ε̂: guesses of clean image and noise; `ᾱ_t`, `ᾱ_t′` (alpha-bar): picture's share now and at next, lower level t′

</div>

- read it as: **blend the guess with less of the noise believed to be in the picture** (HW8's `ddimStep`)
- **DDIM** (Song, Meng & Ermon 2021) reuses `ε̂` (deterministic: one start → one image); **DDPM** swaps part of `ε̂` for **fresh** noise (different sample each run, same accuracy)

Note: Now the "re-noise to a lower level" formula makes intuitive sense: you are keeping most of the current noise direction so you don't collapse to the blurry average, while increasing the clean-image share from alpha-bar_t to alpha-bar_t-prime. At the final step t-prime = 0, alpha-bar = 1, so no noise remains and you return x-hat-zero itself.

---

## The sampler, in code

```js
// DDIM: start from noise, step the noise level down to 0; d pixels
let x = gaussianNoise(d, rng);         // d Gaussian numbers: the starting noise
const ts = timeline(steps, 0.999);     // steps + 1 levels, evenly from 0.999 to 0
for (let k = 0; k < steps; k++) {      // one step, from level ts[k] to ts[k + 1]
  const a = alphaBar(ts[k]);           // the picture's share now
  const an = alphaBar(ts[k + 1]);      // its share at the next, lower level
  const x0 = denoise(x, ts[k]);        // the guess: network or exact weighted average
  for (let i = 0; i < d; i++) {        // every pixel
    const e = (x[i] - Math.sqrt(a) * x0[i]) / Math.sqrt(1 - a);  // implied noise
    x[i] = Math.sqrt(an) * x0[i] + Math.sqrt(1 - an) * e;        // re-noise, less
  }
}
// x is the sample: at the last step an = 1, so x = x0
```

- one **denoise** call per step: the step count is the cost of a sample
- starts at `t = 0.999`, not `1`: at `t = 1`, `ᾱ = 0`, and a noise-predicting network would divide by `√ᾱ = 0`

Note: The entire sampler in ten lines of loop body. HW8's JavaScript and Python tracks implement this exact inner update. Notice that nothing about how denoise works is hardcoded here: plug in the exact formula or a billion-weight transformer and the loop is identical.

---

## The cost of a sample: steps and curved paths

<img src="../../textbook/figures/diff-steps-curve.svg" class="media-shot" style="max-height: 205px;" alt="a gray curved path followed in three big steps: Euler (DDIM, 3 calls) drifts outside and misses by 0.46; Heun (6 calls) averages both ends and misses by 0.07">

| mean distance to the spiral, by steps | 5 | 10 | 20 | 50 | 100 |
| --- | --- | --- | --- | --- | --- |
| DDIM (deterministic) | 0.103 | 0.064 | 0.020 | 0.009 | 0.008 |
| DDPM (fresh noise) | 0.096 | 0.067 | 0.020 | 0.009 | 0.008 |

- a classifier calls its network **once**; a sampler calls it once **per step** (30 calls ≈ 30 million multiply-adds per digit)
- DDIM is **Euler's method** along a curved path; better solvers (**Heun**, **DPM-Solver**) and straight-path training (Diffusion models II) cut the steps

Note: Connect directly to the animation lecture's Euler integrator. Taking huge steps along a curved trajectory drifts off the curve; smaller steps converge until the spacing floor of the 400 training points (0.008). Both DDIM and DDPM are equally accurate at every step count.

---

## DDIM inversion: running the walk backward

Because DDIM adds no fresh noise, one starting noise maps to one image, and the walk can be **run in reverse**:

- image → noise (inversion) → the **same** noise → the same image back, up to step error
- edit in between: swap the condition (the class or caption) and sample forward from the inverted noise; layout and pose survive while content changes
- DDPM injects fresh noise at every step, so it has no such inverse

Note: A direct practical payoff of determinism. Editing tools invert a real photograph to its starting noise, change the caption, and run DDIM forward to restyle the image while preserving composition.

---

### Act 3: Training, and why the plumbing exists

<small>(~20 min)</small>

Note: Students now know WHAT the denoiser has to do at sampling time. Now every piece of forward-process math answers a concrete engineering question: how do we generate training pairs at any noise level cheaply and stably?

---

## Training, in eight lines

To train a denoiser for every noise level `t`, make noisy pairs from clean images and minimize **squared error**:

```text
   for step in range(N):                           # N training steps
       x0  = random_batch(images)                  # clean images, with their labels
       t   = uniform(0, 1, size=batch)             # a random noise level per image
       eps = normal(0, 1, shape=x0.shape)          # fresh Gaussian noise per pixel
       xt  = sqrt(abar(t)) * x0 + sqrt(1 - abar(t)) * eps     # jump straight to level t
       loss = mean((net(xt, t, label) - target)**2)  # squared error; the course: target = x0
       loss.backward()                             # slope of the loss for every weight
       optimizer.step()                            # Adam moves every weight downhill
```

- plain **regression** against a target the trainer made itself: no adversary to balance
- **three immediate questions** raised by lines 4 and 5: why Gaussian noise? what is `abar(t)`? why the square roots?

Note: Putting the training loop right here motivates the next six slides. Students see line 5 ("jump straight to level t") and immediately want to know why Gaussian noise allows that shortcut, what the schedule abar(t) is, and why there are square roots on both weights.

---

## The forward chain: a picture into noise

Conceptually, the forward process destroys a picture `x₀` in a chain of small steps until only static remains:

<img src="../../textbook/figures/diff-noise-steps.svg" class="media-shot" style="max-height: 205px;" alt="a digit 7 noised in ten steps, with per-step noise beta and remaining picture share alpha-bar under each image">

- each image comes from the one before it: shrink slightly, add a little fresh noise (`x_k = √(1 − β_k) x_(k−1) + √β_k ε_k`)
- fine detail drowns first; the 7's coarse bar and stroke survive to step 6; nothing here is learned
- running 1,000 steps per training example would be far too slow: **we need a shortcut**

Note: Show the chain first so students see the physical picture (ink spreading in water), then point out the computational bottleneck: simulating 1,000 steps inside every training iteration would waste almost all of our compute.

---

## Why diffusion uses Gaussian noise

<img src="../../textbook/figures/diff-noise-kinds.svg" class="media-shot" style="max-height: 215px;" alt="Gaussian, uniform and salt-and-pepper noise beside a digit: histograms and neighbor agreement 0.00 vs 0.80">

- **Gaussian noise**: every pixel gets an independent bell-curve draw (mean 0, spread 1; 68 % within 1, 95 % within 2); real images have neighbor agreement 0.80, noise has 0.00
- **the shortcut property**: adding Gaussian noise to Gaussian noise gives **Gaussian noise** (only wider), so 1,000 small steps collapse into **one single draw**
- also: small nudges of *any* shape add up to a bell (central limit theorem), and the bell treats every direction in image space alike

Note: Answer question #1 ("why Gaussian?"). Uniform and salt-and-pepper noise do not stay the same family when added together, whereas Gaussians are closed under addition: independent Gaussians add their variances. That single property is what turns a 1,000-step chain into one line of training code.

---

## The schedule, and jumping to any step

<div class="def"><span class="tag">Definition (the schedule and the forward jump)</span>

```text
   ᾱ_k  =  (1 − β₁) · (1 − β₂) ⋯ (1 − β_k)          picture's share after k steps
   x_t  =  √ᾱ_t · x₀   +   √(1 − ᾱ_t) · ε            jump straight to any level t
```

- x₀: clean picture; ε (epsilon): one draw of standard Gaussian noise; t = k/T: noise level from 0 (clean) to 1 (static)
- β (beta): per-step noise; `ᾱ_t` (alpha-bar): remaining picture share, fixed in advance (1 at t = 0, 0 at t = 1)

</div>

<img src="../../textbook/figures/diff-schedule.svg" class="media-shot" style="max-height: 170px;" alt="the cosine schedule alpha-bar and its square-root weights, with SNR crossing 0 dB at t = 0.5">

- **chosen, not learned**: the schedule decides which noise levels the network practices on

Note: Answer question #2 ("what is abar(t)?"). It is the cumulative fraction of the clean picture surviving after k steps, parameterized continuously by t in [0, 1]. Because Gaussian noises add, we never simulate the loop during training: we jump straight to any random t in one formula.

---

## Why the square roots

<div class="thm"><span class="tag">Theorem (the spread stays the same)</span>

```text
   Var(x_t)  =  ᾱ_t · Var(x₀)  +  (1 − ᾱ_t) · Var(ε)
             =  ᾱ_t · 1        +  (1 − ᾱ_t) · 1          =  1
```

- x₀: clean picture; ε: Gaussian noise; x_t: blend at t; `ᾱ_t`: picture's share; Var: spread squared
- independent parts add variances times weights **squared** (`ᾱ_t` + (1 − `ᾱ_t`) = 1)

</div>

- the values never **blow up** or **shrink to zero**: the network sees inputs of the same scale at every `t` (digits measured: spread 0.78 to 1.00)

<div class="def"><span class="tag">Definition (signal-to-noise ratio)</span>

```text
   SNR(t)  =  picture's variance / noise's variance  =  ᾱ_t / (1 − ᾱ_t)
```

- t: noise level; `ᾱ_t`: picture's share; 0 decibels (dB) at `t = 0.5` where picture and noise are equal

</div>

Note: Answer question #3 ("why the square roots?"). Without the square roots, variance would shrink in the middle of the schedule (if weights summed to 1) or blow up (if you only added noise without shrinking the image). Squaring the root weights makes the total variance stay 1 across the entire schedule.

---

## Which schedule?

<img src="../../textbook/figures/diff-schedules.svg" class="media-shot" style="max-height: 230px;" alt="cosine vs linear schedule on the same axes">

- DDPM's original **linear** β schedule (0.0001 to 0.02 over 1,000 steps) destroyed the picture too early: at `t = 0.5`, only 8 % of its strength was left
- half of training was wasted on near-pure static
- the **cosine** schedule (Nichol & Dhariwal 2021) keeps ~50 % at `t = 0.5` and spaces difficulty evenly from clean to static

Note: A quick design lesson: the schedule sets the curriculum. Linear beta spent half the training budget on images where almost nothing was left to learn; the cosine schedule fixed that.

---

<!-- .slide: class="demo-full" -->

## A real picture, dissolving (live)

<div class="cockpit" data-demo="diffusion-image" data-controls="t"><pre class="viz-fallback">  left: x(0), the Cornell render (128×128×3 = 49,152 numbers)
  right: x(t) = √ᾱ · x(0) + √(1 − ᾱ) · noise, for the t on the slider
  t = 0.3: ᾱ 0.787, SNR 5.7 dB    t = 0.5: ᾱ 0.494, SNR −0.1 dB    t = 0.9: SNR −16.1 dB</pre></div>

Note: Drag t slowly across the Cornell box. At 0.3 it is grainy but clear; at 0.5 (0 dB, equal picture and noise) walls are barely guesses; by 0.8 nothing survives. Remind the room: nothing is learned here; this is the single jump formula applied to 49,152 numbers at once.

---

## What the network predicts, and why loss never hits zero

<div class="def"><span class="tag">Definition (clean image vs. noise prediction)</span>

```text
   ε̂  =  (x_t − √ᾱ_t · x̂₀) / √(1 − ᾱ_t)
```

- x̂₀: guess of clean image (the course's network); ε̂: guess of **all** noise in x_t (DDPM, Stable Diffusion 1); `ᾱ_t`: schedule at t

</div>

- **same information**, different units: either predicts the whole way back to `t = 0`, not one step's noise; **velocity** blends both and behaves well at both ends
- **pitfall (loss never reaches zero)**: at heavy noise, many digits could have produced `x_t`, so even the optimal denoiser misses by that genuine uncertainty; a plateau above zero is normal, not a bug

Note: Two practical facts before moving to Act 4. First, predicting x0 vs. epsilon vs. velocity are algebraically interchangeable (the choice only moves numerical conditioning). Second, students training a diffusion model for the first time panic when MSE stops falling well above zero; that floor is the irreducible uncertainty of noisy images.

---

### Act 4: Lookup table vs. trained network

<small>(~18 min)</small>

Note: Now the deepest conceptual twist of the evening: if we had infinite compute and could compute the EXACT optimal denoiser for our training set, what would it do? It would only copy! The network's smoothness is what makes generation work.

---

## The exact denoiser: optimal for a finite dataset

Given a noisy `x_t` and `t`, what guess minimizes squared error over a finite training set `{x⁽¹⁾, …, x⁽ᴺ⁾}`?

<div class="def"><span class="tag">Definition (the exact denoiser, for a finite training set)</span>

```text
   dᵢ  = ‖x_t − √ᾱ_t · x⁽ⁱ⁾‖
   wᵢ  = softmax( −dᵢ² / (2(1 − ᾱ_t)) )
   x̂₀  = Σᵢ wᵢ x⁽ⁱ⁾
```

- x⁽ⁱ⁾: training image i; `ᾱ_t`: picture's share at t; dᵢ: distance to scaled image i; wᵢ: weight (closer weighs more, sums to 1); x̂₀: weighted average

</div>

- this weighted average is the **posterior mean**: the exact target our squared-error regression tries to learn (HW8's `denoise`; subtract the largest logit first to avoid underflow!)
- with a class `c`: average over class `c`'s images only, `x̂₀ = E[x₀ | x_t, c]`

Note: Walk the three lines: measure how far x_t is from every scaled training image, turn distances into softmax weights, and take the weighted average. At heavy noise all weights are equal (the gray blur); at tiny noise the nearest training image gets weight 1.000 (exact copy).

---

<!-- .slide: class="demo-full" -->

## Digits, the exact denoiser (live)

<div class="cockpit" data-demo="diffusion-digits" data-controls="steps"><pre class="viz-fallback">  2,000 MNIST digits (20×20) = the training set; a digit is a 400-vector
  start from noise; the exact posterior-mean denoiser walks back `steps` times
  distance 0.000, verdict "memorized": an exact denoiser only returns the set
  MNIST (LeCun, Cortes, Burges) · CC BY-SA 3.0</pre></div>

Note: Predict first: will any of the 12 digits be new? Click three or four samples: every single one matches a training digit with distance 0.000, verdict "memorized". State the punchline plainly: the mathematically exact denoiser for a finite training set is just an expensive lookup table!

---

<!-- .slide: class="demo-full" -->

## From a blur to one digit, live

<div class="cockpit" data-demo="diffusion-path" data-controls="view:coarse"><pre class="viz-fallback">  top: the noisy sample at each step; bottom: the denoiser's guess for it
  seed 1: starts as the average gray blur; largest weight 0.38 at step 6, >0.99 by step 9;
  ends on training digit #1882, a 2; coarse shape settles before fine detail</pre></div>

Note: Show how a sample commits coarse-to-fine. Early on the guess is the gray average of all 2,000 digits; broad strokes settle first, then by step 9 one training digit captures >99% of the softmax weight and locks in an exact copy.

---

## The bandwidth knob, and its ceiling

Keep weights from becoming one-hot: give softmax a minimum width `h` (a **bandwidth**) so it keeps averaging to the end.

<img src="../../textbook/figures/diff-digits-bandwidth.png" class="media-shot" style="max-height: 185px;" alt="twelve samples per row at bandwidths 0, 1.5, 3 and 5 from the same twelve noises">

| bandwidth h | 0 | 1.5 | 3 | 5 |
| --- | --- | --- | --- | --- |
| mean distance to nearest training digit | 0.000 | 0.016 | 0.29 | 0.43 |
| what you get | copies | still copies | novel blends, thick and soft | one blur of the whole set |

- **no bandwidth gives crisp and new digits**: an average can only mix existing strokes, never invent one

Note: Try to rescue the lookup table by forcing it to keep averaging. At h = 1.5 it still copies; at h = 3 it makes mushy blends; at h = 5 every sample collapses to the same blur. That ceiling is the real argument for a neural network.

---

<!-- .slide: class="demo-full" -->

## Digits nobody wrote, by averaging (live)

<div class="cockpit" data-demo="diffusion-digits" data-controls="smooth"><pre class="viz-fallback">  same 2,000 digits, same walk; drag smooth (the bandwidth h):
    exact  → every sample is a training digit (distance 0.000, memorized)
    h = 3  → blends of neighbors: new digits, distance ≈ 0.29, "novel", soft
    h = 5  → one blurry average of everything (0.43)</pre></div>

Note: Drag smooth to 3 and inspect: novel, but mushy. Drag to 5: identical gray blurs. Now contrast this hand-made ceiling with what the trained network we saw in minute 2 actually did.

---

## Exact formula vs. trained network

| | the exact formula | the course's network |
| --- | --- | --- |
| answers by | distances to **every** training image, weighted average | one pass through 3 × 512 layers; no lookup |
| cost per step | grows with dataset size | fixed: **1,002,064** weights θ (theta), 15 min on CPU |
| stores | the training set itself | compressed strokes and shapes shared across digits |
| takes `t`, `c` | through `ᾱ_t` and filtering to class `c` | noisy digit, wave code for `t`, learned `c` (15 % dropped) |
| near `t = 0` | snaps to nearest example: **memorizes** | smooth between examples: **draws crisp, new digits** |

- large models still memorize duplicated training images (Carlini et al. 2023; measured in L18); demos flag `< 0.06` per pixel as a copy

Note: This is the conceptual centerpiece of L17. A million weights cannot store 60,000 digits verbatim, so gradient descent compresses shared stroke structure into a smooth function. That smoothness is what turns a lookup table into a true generator.

---

## A network has no ceiling

<img src="../../textbook/figures/diff-net-samples.png" class="media-shot" style="max-height: 225px;" alt="one hundred digits drawn by the course's network, ten per class">

<img src="../../textbook/figures/diff-net-trajectory.png" class="media-shot" style="max-height: 145px;" alt="the network drawing a 5 across a 30-step run">

- 100 digits nobody wrote (30 DDIM steps): mean distance to nearest training digit **0.47** per pixel (closest **0.18**), matching how far training digits sit from each other (0.49)
- bottom: from pure static and the label, the guess is already a soft 5; slant and loop settle early, crisp edges late

Note: Return to the network from minute 2 now that students understand every piece. The samples are both crisp AND as far from the training set as real digits are from one another, breaking the lookup table's copy-or-blur ceiling.

---

### Act 5: Thin shells and starting noise

<small>(~10 min)</small>

Note: One subtle geometric fact about high dimensions that explains two real bugs students and practitioners run into: why averaging two starting noises ruins a morph, and why starting with noise that is too big or too small breaks a trained network.

---

## Noise lives on a thin shell

<img src="../../textbook/figures/diff-shell-rings.svg" class="media-shot" style="max-height: 285px;" alt="400 noise images at their distance from the all-zero image: 2 pixels blob, 20 pixels ring at 4.4, 400 pixels thin ring at 20">

- each noise pixel has squared value about **1** on average, so 400 pixels sum to ~400: distance ≈ √400 = **20**
- like 400 coin flips landing near 200 heads, almost every draw lands at **20 ± 0.7**
- none lands near the center: that would require all 400 pixels to be small **at once**

Note: Intuition without heavy math: in 2 dimensions a Gaussian is a blob centered at the origin, but in 400 dimensions the draws live on a thin spherical shell of radius 20, thickness 0.7.

---

<!-- .slide: class="demo-full" -->

## Digits on the shell, live

<div class="cockpit" data-demo="diffusion-path" data-controls="view:shell,lock"><pre class="viz-fallback">  500 digits (class colors) and 400 pure-noise images (gray) at true distance from zero
  t = 0: digits at 18.5, each class leaning its own way; t = 1: digits at 20.0, classes mixed in the gray ring</pre></div>

Note: Press t = 0, click class 0 to see where clean 0s sit (distance ~18.5, clustered by direction), then drag t toward 1: distance barely moves (18.5 → 20.0, thanks to the square roots!) while direction scrambles into the gray noise ring. That is why sampling starts right where training ended.

---

## Consequence 1: interpolating two noises needs slerp

Every starting noise for a digit sits on the shell of length **20**. Take the straight-line midpoint of two independent noises `ε₁, ε₂`:

```text
   length of (ε₁ + ε₂) / 2   ≈   20 / √2   =   14.1      (far inside the shell!)
```

- two random 400-vectors are nearly perpendicular, so their average is shorter by √2
- the network **never** saw a length-14 input during training, so a linear morph comes out **washed out and thin**
- **spherical interpolation (slerp)** (the rotation lecture's slerp, applied to noise) moves along the shell at constant length 20

Note: A direct, memorable graphics callback: quaternion slerp from Week 2 solves noise interpolation in 400 dimensions for the exact same geometric reason (staying on the sphere!).

---

## Consequence 2: starting off the shell

- starting **on** the shell (`length ≈ 20`): every training digit is equally far (`~27 ± 0.5`), so there is no wrong neighborhood to miss; tiny tilts settle the broad shape first, then detail
- starting **off** the shell breaks a trained network:
  - **too long** (3× noise): out-of-distribution input → garbage strokes
  - **too short** (0.7×, like a linear midpoint): faint, thin digits
  - **schedule mismatch**: if training's noisiest step keeps a trace of the image (nonzero terminal SNR), pure-noise sampling cannot generate solid black or pure white pictures (Lin et al. 2023)

Note: Connects the thin-shell geometry straight to real production bugs (including why early Stable Diffusion struggled to draw dark scenes or solid white backgrounds).

---

### Act 6: Stepping back

<small>(~10 min)</small>

Note: Now that students have seen, run, and understood diffusion start to finish, place it in the landscape of generative models and lock in the 3-line summary.

---

## Three sources of error in a sample

| error | where it comes from | seen on |
| --- | --- | --- |
| **step** error | too few, too large steps | spiral with exact denoiser: 0.103 at 5 steps → 0.009 at 50 |
| **denoiser** error | the network only approximates the exact weighted average | network samples: new digits, occasional malformed strokes |
| **data** limits | finite data, duplicates, coverage gaps | exact denoiser on digits: exact copies |

- every paper since 2020 targets one row: faster solvers/distillation, better network architectures, or cleaner/larger datasets

Note: A clean diagnostic lens: whenever a generated image looks wrong, ask which row failed.

---

## The generative model families

| family | a sample is made by | strength | weakness |
| --- | --- | --- | --- |
| VAE, variational autoencoder (2013) | decoding a random code | one pass | blurry |
| GAN, generative adversarial network (2014) | generator trained against a critic | sharp, one pass | unstable, drops modes |
| autoregressive (2016) | one pixel or token at a time | exact likelihood | one step per pixel |
| flow (2016) | an invertible network on noise | exact likelihood | restricted networks |
| **diffusion** (2015 / 2020) | many small denoising steps | stable, sharp, diverse | many network calls |

- diffusion trades **sampling cost** (tens of calls) for the **easiest training** of the five: plain regression against a target it makes itself

Note: Placing this table at the end instead of slide 3 lets every single cell land with real meaning: students now know firsthand why diffusion is stable to train (MSE regression) and why sampling costs tens of calls.

---

## The whole method, one slide

<div class="def"><span class="tag">Definition (diffusion, in three lines)</span>

```text
   destroy   x_t = √ᾱ_t · x₀ + √(1 − ᾱ_t) · ε      nothing is learned
   learn     net(x_t, t, c) ≈ x₀                   plain squared-error regression
   sample    x̂₀ = net(x_t, t, c)                   the guess
             ε̂ from x̂₀                             implied noise
             x_t′ = √ᾱ_t′ · x̂₀ + √(1 − ᾱ_t′) · ε̂   nudge to a lower noise level
```

- x₀: clean image; x_t: it at noise level t; ε: Gaussian noise; c: condition (class, caption), or none; `ᾱ_t`, `ᾱ_t′`: picture's share now and next

</div>

- the exact denoiser **memorizes**; a smooth trained network **draws**

Note: The photographable summary slide. Everything tonight boils down to these three lines plus the smoothness insight.

---

## Wrap (Sketch)

- one denoising jump from static averages every possibility into blur; **many small nudges** let structure commit coarse to fine
- Gaussian noise makes training jump to any noise level in **one line**; the exact denoiser **copies**, while a trained network's smoothness **invents** new images

- **Companion sketch chapter**: <a href="../textbook/diffusion-models.html">Diffusion Models (Problem-First Sketch)</a>
- **Compare with current live L17**: <a href="../../lectures/L17-diffusion-1/index.html">AU26 L17 Deck</a> · <a href="../index.html">Back to /sketch/</a>

Note: End of the L17 problem-first sketch deck. Compare the feel of opening with the live generator and the 1-step failure against the current bottom-up sequence.
