<!--
  CSS 551 · TOPIC DECK · Coordinate networks (the core, ~30 min, 17 content slides).
  A topic is a reusable stretch of slides that a lecture page mounts as one
  <section data-markdown="../../topics/coordinate-networks.md"> among others; it carries no
  session logistics (no title, Thursday, homework, wrap) and no "Part N" numbering.
  See topics/README.md for the contract.

  Marcel (2026-10-05): "add a lecture on image learning nets as a way for students to understand the
  function approximation nature. We can discuss SIREN too."

  TEACHES: an image as a function from pixel coordinates to colour; fitting one image with a small
  multilayer perceptron as pure function approximation (inputs, outputs, loss, Adam on mini-batches
  of pixels, what memorizing one signal means, PSNR); spectral bias (Rahaman et al. 2019) measured
  region by region; Fourier feature mapping (Tancik et al. 2020) and positional encoding
  (Mildenhall et al. 2020), each worked on one pixel, and the frequency-scale trade-off measured
  on and between the pixels; SIREN (Sitzmann et al. 2020), its derivative property, its
  initialization worked and what breaks without it, and ω₀; multiresolution hash encoding
  (Müller et al. 2022) with the spatial hash worked on four vertices; the same recipe for shapes and
  radiance fields; the papers.
  NEEDS:   topics/neural-nets-embeddings.md (a network is a function, ReLU, gradient descent, Adam,
           mini-batches, the sinusoidal time code, overfitting). Mounted after it in L14.
  DEMOS:   data-demo="coord-net" data-controls="sigma,omega" (demo-full).
  FIGURES: ../../textbook/figures/nn-coordnet-{fits,sigma,omega}.png, computed by
           lectures/L15-neural-nets-embeddings/analysis/coord-net-figures.mjs.
  NUMBERS: every parameter count and PSNR is from
           lectures/L15-neural-nets-embeddings/analysis/coord-net-numbers.mjs
           (numbers-coord-net.json), which runs lib/core/coord-net.js with the demo's own settings
           (2 hidden layers of 48, Adam, 256 random pixels per step, seed 1): the demo shows the
           same values at the same step. PSNR ↔ MSE conversions and ratios are arithmetic on those.
  CITATIONS (confirmed through the arXiv API 2026-10-05; DOI through Crossref):
           Rahaman et al., arXiv:1806.08734 (ICML 2019); Mildenhall et al., arXiv:2003.08934;
           Tancik et al., arXiv:2006.10739; Sitzmann et al., arXiv:2006.09661;
           Müller et al., arXiv:2201.05989, DOI 10.1145/3528223.3530127 (ACM TOG 41(4), 102).

  EDIT 2026-10-08: the two multiple-choice Check slides cut (region ranking, the blobs picture); the region
  table and the exhibit already carry their numbers, and the exhibit's note gains the Fourier-on-blobs point.

  GOALS: function approximation in graphics terms: one image as f(x, y), spectral bias, frequency encodings;
    the bridge to NeRF in the learned-scenes lecture.
  OUTCOMES (students can): explain spectral bias from a per-region PSNR table; compute a positional (octave)
    encoding of one coordinate; predict the effect of the frequency scale (too low blurs, too high is noise
    between the samples).
  CUT 2026-11-13: the scale pitfall, SIREN's initialization and its omega table, the two hash-grid slides and
    the papers moved, in order, to coordinate-networks-supplement.md (after the wrap); the learned-scenes lecture
    teaches hash grids again. Corrected: the SIREN trains at a tenth of the others' learning rate; hash levels
    776 and 2048.

  POLISHED 2026-11-19 (Marcel: "let's apply the formula and illustration polish we used in previous
           lectures"): every formula typeset (MathJax, the ASCII kept as aria-label); the network's layers and
           the Fourier rows as tables; new generated figure nn-posenc-octaves (tools/gen-lecture-figures-neural.mjs,
           the ASCII table as alt); the figures set at a readable size. Every number recomputed.
  RE-SEQUENCED 2026-11-19 (Marcel: "are we using concepts before they are analyzed?", then "proceed ... split dense
           slides"): the three-network comparison (four-panel figure and PSNR table) moved after the SIREN slides, since
           it showed SIREN and its omega before they were introduced; the blur slide shows only target and ReLU
           (nn-coordnet-blur.png, written by analysis/coord-net-figures.mjs, which now writes only on change). Split for
           density: the MLP | its training; memorizing | PSNR; Fourier features | one pixel; SIREN | its derivative
           (the shifted sine written out). "Low frequencies" tied to the antialiasing lecture's frequencies. New
           statements, checked: 2 x 48 + 48 x 48 + 48 x 3 = 2,544 multiply-adds; 32 x 48 + 48 = 1,584; 4,083 - 2,643
           = 1,440; 10^0.939 = 8.7; d/dx sin = a shifted sine.

  reveal.js: FLAT (every slide a top-level "---" section, never "--"). Notes
  follow "Note:". Display math is a raw <div class="tex"> block typeset by MathJax (lib/deck-math.js;
  TeX inside, the ASCII form as aria-label, no blank line inside); inline math is a code span written
  `$...$`. Never two "_" on one markdown line outside a code fence;
  backtick names with underscores. No <small> on math. Demo embeds live on
  demo-full slides (a short ## title + the embed div + its viz-fallback pre).
  Paths are relative to the lecture page (lectures/LNN-slug/index.html).
  ACRONYMS 2026-11-19 (Marcel: "remember to define any and all acronyms on first use"): each acronym is spelled
           out at its first use in this file, slides and notes alike; citation venues (ICML, NeurIPS, ECCV, ACM TOG)
           and product names stay as names. Each Greek letter is named in parentheses at its first use (Marcel: "greek
           letters should get the pronounciation in parens when first introduced").
  EDIT 2026-11-30 FOLLOWABLE SLIDES (playbook v1.6 section 3b, v1.7 rule 7): formula cards with their symbols inside (the
  loss on one image, PSNR with its two worked values split off, Fourier features, positional encoding, SIREN, a sine
  unit's derivative); compound bullets split. No slides added.
-->

### Coordinate networks

<small>(~30 min) · reading: <a href="../../textbook/neural-nets-embeddings.html">Neural Networks and Embeddings</a>, Section 9</small>


---

## An image is a function

A picture of 64 × 64 pixels is a table of 4,096 colours. Read it as a function instead:

<div class="tex" style="font-size:0.72em" role="img" aria-label="f : (x, y) ∈ [−1, 1]²  →  (r, g, b) ∈ [0, 1]³
pixel (i, j) = (10, 20)     x = (10 + 0.5)/64 · 2 − 1 = −0.6719
                            y = (20 + 0.5)/64 · 2 − 1 = −0.3594
f(−0.6719, −0.3594) = (0.95, 0.35, 0.20)        inside the orange disc">
\[
\begin{gathered}
f : (x, y) \in [-1, 1]^2 \;\to\; (r, g, b) \in [0, 1]^3 \\[8pt]
\begin{aligned}
&\text{pixel } (i, j) = (10, 20) && x = \tfrac{10 + 0.5}{64} \cdot 2 - 1 = -0.6719 \\
& && y = \tfrac{20 + 0.5}{64} \cdot 2 - 1 = -0.3594 \\
& && f({-0.6719},\ {-0.3594}) = (0.95,\ 0.35,\ 0.20) \quad \text{(the orange disc)}
\end{aligned}
\end{gathered}
\]
</div>

- the table stores `$f$` at 4,096 points; a **coordinate network** is an MLP (multilayer perceptron) `$f_\theta$`, with weights `$\theta$` (theta), that can be evaluated at **any** `$(x, y)$`
- the same idea fits a shape, `$(x, y, z) \to \text{distance}$`, or a scene, `$(x, y, z, \text{direction}) \to (\text{density}, \text{colour})$`


---

## Fitting one image with an MLP

The network the exhibit trains: two inputs, two hidden layers of 48 ReLU (rectified linear unit) units, three outputs.

| layer | computes | weights |
| ----- | -------- | ------- |
| input | `$p = (x, y)$`, 2 numbers | |
| hidden 1 | `$h = \operatorname{ReLU}(W_1 p + b_1)$` | 2 × 48 + 48 = 144 |
| hidden 2 | `$h = \operatorname{ReLU}(W_2 h + b_2)$` | 48 × 48 + 48 = 2,352 |
| output | `$W_3 h + b_3 = (r, g, b)$` | 48 × 3 + 3 = 147 |
| total | | **2,643** |

- each count is the rule for a layer from `$n$` inputs to `$m$` outputs: `$n m + m$` weights


---

## Training on one image

<div class="def"><span class="tag">Definition (the loss on one image)</span>
<div class="tex" role="img" aria-label="loss         L = (1/3B) Σ over B pixels, 3 channels: ( f_θ(xᵢ, yᵢ) − cᵢ )²">
\[ L = \frac{1}{3B} \sum_{B \text{ pixels, 3 channels}} \big( f_\theta(x_i, y_i) - c_i \big)^2 \]
</div>

- `$\Sigma$` (capital sigma) sums over the batch; `$c_i$` is pixel `$i$`'s true colour; `$f_\theta$`: the network with weights θ (theta)

</div>

- the optimizer is Adam (adaptive moment estimation), learning rate `$\eta = 0.005$` (eta), on mini-batches of `$B = 256$` random pixels
- the **training set** is the 4,096 pixels of **one** image; there is no test image
- one step: 256 pixels × 2,544 multiply-adds forward, about twice that backward


---

## What "memorizing one signal" means

<div class="tex" role="img" aria-label="the image      4,096 pixels × 3 = 12,288 numbers
the network    2,643 weights               4.6 times fewer numbers">
\[
\begin{aligned}
&\text{the image} && 4{,}096 \text{ pixels} \times 3 = 12{,}288 \text{ numbers} \\
&\text{the network} && 2{,}643 \text{ weights: } 4.6 \text{ times fewer numbers}
\end{aligned}
\]
</div>

- a perfect fit would be **compression**: the weights would reproduce 12,288 numbers from 2,643
- the network is overfit **by design**; the only question is how close it gets
- a trained coordinate network **is** the image: to display it, evaluate it at every pixel centre


---

## Measuring the fit: PSNR

The **peak signal-to-noise ratio** (PSNR) of colours in [0, 1], from the **mean squared error** (MSE):

<div class="def"><span class="tag">Definition (PSNR)</span>
<div class="tex" role="img" aria-label="PSNR = 10 log₁₀( 1 / MSE )     peak signal-to-noise ratio, colours in [0, 1]">
\[ \text{PSNR} = 10 \log_{10} \big( 1 / \text{MSE} \big) \text{ dB} \]
</div>

- MSE: the mean of the squared colour differences; PSNR is measured in decibels (dB); every **+10 dB** is **10 times** less squared error; higher is better

</div>

<div class="tex" role="img" aria-label="MSE 0.0658 → 11.82 dB;  MSE 0.00757 → 21.21 dB">
\[ \text{MSE } 0.0658 \to 11.82 \text{ dB}, \qquad \text{MSE } 0.00757 \to 21.21 \text{ dB} \]
</div>

- the two values are the plain network and the Fourier-feature network after 2000 steps, a few slides on


---

## A ReLU network on raw coordinates blurs

<img src="../../textbook/figures/nn-coordnet-blur.png" class="media-shot" style="height: 220px;" alt="two 64 by 64 panels: the test card, and the ReLU fit after 2000 steps, blurred">
<span class="credit">target · ReLU on raw (x, y), 2000 steps</span>

| region of the test card (ReLU, 2000 steps) | pixels | PSNR |
| ------------------------------------------ | ------ | ---- |
| smooth backdrop | 1,656 | **23.54 dB** |
| a ring along the disc's edge | 216 | 18.72 dB |
| stripes, period 16 down to 3 pixels | 1,296 | 11.29 dB |
| checkerboard, 4-pixel squares | 928 | **7.56 dB** |

- whole image: 11.82 dB at 2000 steps, 12.10 dB at 4000; learning rate 0.001, 0.005, 0.02: 11.63, 11.82, 11.99 dB


---

## Spectral bias

A network trained by gradient descent fits the **low frequencies** of its target first (slow variation, few cycles across the image: the frequencies of the antialiasing lecture) and the high frequencies late or never (Rahaman et al., ICML 2019, arXiv:1806.08734).

- a ReLU network is **continuous and piecewise linear** in (x, y): its pieces are large and its derivatives piecewise constant; a 4-pixel checkerboard needs a fold every 4 pixels in both directions
- in the neural tangent kernel (NTK) analysis, gradient descent shrinks each frequency component of the error at a rate that falls with frequency (Tancik et al. 2020)
- the same bias is useful elsewhere: it is why networks interpolate smoothly between training examples


---

## Fourier features

Feed the network sines and cosines of the coordinates instead of the coordinates (Tancik et al., NeurIPS 2020, arXiv:2006.10739):

<div class="def"><span class="tag">Definition (Fourier features)</span>
<div class="tex" style="font-size:0.8em" role="img" aria-label="γ(v) = ( cos 2πBv, sin 2πBv ),    v ∈ [0, 1]² the pixel's position
B: 16 × 2, entries ~ N(0, σ²), drawn once, fixed">
\[ \begin{gathered} \gamma(\mathbf{v}) = \big( \cos 2\pi B \mathbf{v},\ \sin 2\pi B \mathbf{v} \big), \qquad \mathbf{v} \in [0, 1]^2 \text{ the pixel's position} \\ B: 16 \times 2,\ \text{entries} \sim \mathcal{N}(0, \sigma^2), \text{ drawn once, fixed} \end{gathered} \]
</div>

- `$\gamma$` (gamma) names the mapping, `$\pi$` (pi) is the circle constant, `$\sigma$` (sigma) is the spread of `$B$`'s entries

</div>

- each row `$\mathbf{b}$` of `$B$` is a plane wave across the image, with `$\lvert \mathbf{b} \rvert$` cycles per image width
- `$B$` is drawn once and **never trained**; its 16 rows give the network 32 inputs
- the network now combines waves that already oscillate at the needed rates


---

## Fourier features, one pixel

Pixel (10, 20): `$\mathbf{v} = (0.1641,\ 0.3203)$`, `$\sigma = 6$`; the first two of the 16 rows:

| row of `$B$` | `$\mathbf{b}$` | `$2\pi\, \mathbf{b} \cdot \mathbf{v}$` | (cos, sin) |
| ------------ | --------------- | ------------------------------------------- | ---------- |
| 1 | (−6.6166, −2.0136) | −10.8731 | (−0.1222, 0.9925) |
| 2 | (−2.6317, −3.6818) | −10.1228 | (−0.7661, 0.6427) |

- 32 inputs make the first layer 32 × 48 + 48 = 1,584 weights: 4,083 in all, 1,440 more than the plain network


---

## Positional encoding

NeRF (neural radiance fields; Mildenhall et al., ECCV 2020) uses fixed octaves in place of random B:

<div class="def"><span class="tag">Definition (positional encoding)</span>
<div class="tex" style="font-size:0.82em" role="img" aria-label="γ(p) = ( sin 2ᵏπp, cos 2ᵏπp ),   k = 0 … L−1,   for each coordinate p">
\[ \gamma(p) = \big( \sin 2^k \pi p,\ \cos 2^k \pi p \big), \qquad k = 0 \dots L - 1, \quad \text{for each coordinate } p \]
</div>

- k: the octave, each doubling the frequency; L: the number of octaves

</div>

<div style="display:flex; gap:18px; align-items:center;"><div style="flex:0 0 35%; font-size:0.72em;">

- worked: `$p = x = -0.6719$`, `$L = 6$`
- on 64 pixels across `$[-1, 1]$`, the `$32\pi$` pair has a period of **2 pixels**, the grid's finest
- NeRF uses `$L = 10$` for position and `$L = 4$` for direction; transformers code positions the same way

</div><div style="flex:1 1 65%;">
<img src="../../textbook/figures/nn-posenc-octaves.svg" style="width:100%; max-height:330px;" alt="p = x = −0.6719, L = 6
k        0         1         2         3         4         5
freq     π         2π        4π        8π        16π       32π
sin   −0.8577    0.8819   −0.8315    0.9239   −0.7071    1.0000
cos   −0.5141   −0.4714   −0.5556   −0.3827   −0.7071    0.0000">
</div></div>


---

## The frequency scale: a trade-off

<img src="../../textbook/figures/nn-coordnet-sigma.png" class="media-shot" style="max-height: 150px;" alt="Fourier-feature fits at sigma 1, 6 and 48 after 2000 steps: blurred, sharp, speckled">
<span class="credit">Fourier features at σ = 1, 6, 48; 2000 steps each</span>

| σ (cycles per width) | 1 | 3 | 6 | 12 | 24 | 48 |
| -------------------- | - | - | - | -- | -- | -- |
| PSNR on the pixels | 14.79 | 20.04 | **21.21** | 18.72 | 15.55 | 15.11 |
| PSNR between the pixels | 18.06 | **22.58** | 21.03 | 16.34 | 9.12 | 9.02 |

- small σ: only slow waves, the result blurs like the plain network
- large σ: waves faster than the 32-cycle limit of the grid; the fit passes near the pixels and is **noise in between**


---

## SIREN: sine as the activation

A sinusoidal representation network (SIREN; Sitzmann et al., NeurIPS 2020, arXiv:2006.09661) keeps the raw coordinates and replaces ReLU with a sine in every hidden layer:

<div class="def"><span class="tag">Definition (SIREN)</span>
<div class="tex" role="img" aria-label="h₁ = sin( ω₀ (W₁ p + b₁) )     h₂ = sin( ω₀ (W₂ h₁ + b₂) )
f  = W₃ h₂ + b₃                ω₀ = 30">
\[ \begin{gathered} h_1 = \sin\!\big( \omega_0 (W_1 p + b_1) \big), \qquad h_2 = \sin\!\big( \omega_0 (W_2 h_1 + b_2) \big) \\ f = W_3 h_2 + b_3, \qquad \omega_0 = 30 \end{gathered} \]
</div>

- p: the coordinates; h₁, h₂: the hidden layers; W, b: weights and biases; `$\omega_0$` (omega zero) scales every frequency, as `$\sigma$` does for Fourier features

</div>

- the input layer is itself a bank of plane waves, now **trained**
- deeper layers build sums and products of waves (sin a · sin b is a sum of waves at a ± b), so depth multiplies the available frequencies


---

## The derivative of a SIREN is a SIREN

<div class="thm"><span class="tag">Theorem (a sine unit's derivative)</span>
<div class="tex" role="img" aria-label="d/dx sin(ω₀(w x + b)) = ω₀ w cos(ω₀(w x + b)) = ω₀ w sin(ω₀(w x + b) + π/2)">
\[ \frac{d}{dx} \sin\!\big( \omega_0 (w x + b) \big) = \omega_0 w \cos\!\big( \omega_0 (w x + b) \big) = \omega_0 w \sin\!\big( \omega_0 (w x + b) + \tfrac{\pi}{2} \big) \]
</div>

- one unit with input x, weight w, bias b and frequency scale ω₀

</div>

- the derivative of a sine unit is a shifted, scaled sine unit, so gradients and Laplacians of the fitted signal are smooth and meaningful
- a ReLU network's second derivative is zero almost everywhere: it cannot be fitted to a gradient or a differential equation
- the paper fits images, audio, video, signed distance functions (SDFs), and solutions of the Poisson, Helmholtz and wave equations


---

## Fourier features and SIREN fix the blur

<img src="../../textbook/figures/nn-coordnet-fits.png" class="media-shot" style="max-height: 190px;" alt="four 64 by 64 panels: the test card, the ReLU fit (blurred), the Fourier-feature fit and the SIREN fit after 2000 steps">
<span class="credit">target · ReLU on raw (x, y) · ReLU + Fourier features, σ = 6 · SIREN, ω₀ = 30; 2000 steps each</span>

- whole image at step 2000: ReLU 11.82, Fourier features 21.21, SIREN 18.89 dB
- with Fourier features the stripes rise from 11.29 to 22.30 dB and the checkerboard from 7.56 to 18.74 dB; the backdrop stays near 23 dB
- 9.4 dB over the plain network: the error is **8.7 times** smaller


---

## PSNR during training

PSNR of the whole image, same picture, same Adam optimizer and batches (the SIREN at a tenth of the learning rate, 0.0005):

| step | 0 | 100 | 300 | 1000 | 2000 | 4000 |
| ---- | - | --- | --- | ---- | ---- | ---- |
| ReLU, raw (x, y), 2,643 weights | 7.09 | 11.33 | 11.49 | 11.67 | 11.82 | 12.10 |
| ReLU + Fourier features (σ = 6), 4,083 | 5.89 | 11.58 | 14.57 | 19.24 | **21.21** | **22.27** |
| SIREN (ω₀ = 30), 2,643 | 5.35 | **12.95** | **16.01** | 18.14 | 18.89 | 20.16 |

- the SIREN learns fastest early (16.01 dB at step 300); Fourier features pass it by step 1000
- the SIREN has the plain network's 2,643 weights: its gain is not extra capacity


---

<!-- .slide: class="demo-full" -->

## Exhibit: three networks learn one picture

<div class="cockpit" data-demo="coord-net" data-controls="sigma,omega"><pre class="viz-fallback">  a 64 × 64 test card and three networks fitting it, live, side by side:
  ReLU on raw (x, y), ReLU on Fourier features (slider σ), SIREN (slider ω₀)
  each step: 256 random pixels, mean squared error, one Adam step
  PSNR at step 2000 (pauses there): ReLU 11.82, Fourier (σ = 6) 21.21, SIREN (ω₀ = 30) 18.89 dB
  σ = 1: blurred (14.79);  σ = 48: speckled (15.11);  ω₀ = 1: blurred (11.05)
  picture "blobs" (low frequencies only): ReLU 41.54, Fourier 37.83, SIREN 52.30 dB</pre></div>


---

## One recipe, many signals

| signal | coordinate network | output | fitted to |
| ------ | ------------------ | ------ | --------- |
| image | (x, y) | (r, g, b) | the pixels |
| video | (x, y, t) | (r, g, b) | the frames |
| shape | (x, y, z) | signed distance | surface points, gradient length 1 (SIREN) |
| radiance field | (x, y, z, direction) | (density, r, g, b) | photographs, through volume rendering (NeRF) |

- all four use the same parts: an encoding (Fourier, octaves, sines or hash grids), an MLP, a loss, Adam
- a radiance field is a coordinate network whose loss compares **rendered** pixels with photographs; the learned-scenes lecture renders one

