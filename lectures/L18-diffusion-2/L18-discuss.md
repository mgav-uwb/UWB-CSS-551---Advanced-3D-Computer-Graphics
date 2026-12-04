<!--
  CSS 551 · L18 HW8 walk-through (5 min) and wrap (2 min).
  CUT 2026-10-08: the six multiple-choice discussion questions (guidance, the latent, the depth
  condition, one flow-matching step, rescale not clip, the latent's penalty); the freed 18 minutes
  are questions and buffer.
  Re-sequenced 2026-10-25 (was L17): HW8 goes out tonight (due Friday December 11), so the HW8
  walk-through moved here from the learned-scenes lecture. HW8 numbers from homework/hw08/expected.json,
  which match textbook/figures/numbers.json.
-->

### Quick checks, HW8, and the wrap

<small>(~12 min)</small>


---

## Check 1: raising the guidance weight

Classifier-free guidance uses `x̂₀(∅) + w · (x̂₀(c) − x̂₀(∅))` at each step. What happens when you raise `w` well above 1 (say from 1 to 7)?

<div class="pi-options">
<div><b>A.</b> Samples match the condition more strongly and vary less; too large a w saturates them.</div>
<div><b>B.</b> Samples vary more, because two network passes add twice as much random noise.</div>
<div><b>C.</b> Samples follow the condition less, because the unconditional term grows with w.</div>
<div><b>D.</b> Nothing changes visually; w only cuts the number of sampling steps needed.</div>
</div>


---

## Check 2: what latent diffusion trades

Stable Diffusion denoises a 64×64×4 latent instead of a 512×512×3 image. What is the main gain, and where does the method fail first?

<div class="pi-options">
<div><b>A.</b> 48× fewer numbers to denoise; fails first on small text, distant faces and fingers inside 8×8 blocks.</div>
<div><b>B.</b> No noise schedule is needed in latent space; fails first on large background colors.</div>
<div><b>C.</b> Exact pixel reconstruction of training images; fails first on memory bandwidth.</div>
<div><b>D.</b> One-step sampling with no denoiser loop; fails first on captions longer than 77 tokens.</div>
</div>


---

## HW8: diffusion and learned scenes

Due **Fri Dec 11, 11:59 PM** (last day accepted; no late token). JavaScript (JS) or Python; six functions checked against the text:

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
- <a href="../../homework/hw08/index.html">the HW8 page</a> has the skeletons and tolerances


---

## Wrap

- **Guidance** (`CFG`) trades variety for prompt fit at 2× cost; **rescaling** and **middle-only intervals** fix saturation and variety loss
- **Latents** (48× smaller via VAE), **cross-attention** (word-to-region), and **flow matching / distillation** (1,000 -> 4 steps) scale L17's unchanged engine into production
- **ControlNet**, **SDEdit**, and **SDS** link diffusion back to 3D geometry; **FID + precision/recall + CLIP + novelty** measure every axis

- **Read**: <a href="../../textbook/diffusion-models.html">Diffusion Models</a>, Sections 7 to 11
- **Out**: HW8, due Friday December 11, 11:59 PM
- **Quiz 7**, on Canvas: tonight 8 PM to Sunday December 6, 11:59 PM; Lectures 15 to 17, HW6 and HW7


---

## Gallery: what production models draw

<div style="display:flex; gap:10px; align-items:flex-end;">
<div style="flex:1 1 0; min-width:0; text-align:center;"><img src="../../media/generative/gallery-flux-valley-1.jpg" class="media-shot" style="max-height:230px; max-width:100%;" alt="generated mountain valley with a river and a house at sunset"><small class="credit">FLUX.1 · public domain</small></div>
<div style="flex:1 1 0; min-width:0; text-align:center;"><img src="../../media/generative/gallery-flux-valley-2.jpg" class="media-shot" style="max-height:230px; max-width:100%;" alt="the same valley prompt at sunset from a newer model"><small class="credit">FLUX 1.1, same prompt · public domain</small></div>
</div>

<div style="display:flex; gap:10px; align-items:flex-end; margin-top:8px;">
<div style="flex:1 1 0; min-width:0; text-align:center;"><img src="../../media/generative/gallery-flux-tailor.jpg" class="media-shot" style="max-height:230px; max-width:100%;" alt="an elderly tailor cutting polka-dot fabric by a shop window"><small class="credit">Flux · public domain</small></div>
<div style="flex:1 1 0; min-width:0; text-align:center;"><img src="../../media/generative/gallery-flux-fortress.jpg" class="media-shot" style="max-height:230px; max-width:100%;" alt="a fortress city in a mountain valley"><small class="credit">Flux · public domain</small></div>
<div style="flex:1 1 0; min-width:0; text-align:center;"><img src="../../media/generative/gallery-mj-apple.jpg" class="media-shot" style="max-height:230px; max-width:100%;" alt="a green apple on linen"><small class="credit">Midjourney · public domain</small></div>
</div>


---

## Gallery: impressive, and still not physics

<div style="display:flex; gap:10px; align-items:flex-end;">
<div style="flex:1 1 0; min-width:0; text-align:center;"><img src="../../media/generative/gallery-dalle3-mars-dome.jpg" class="media-shot" style="max-height:300px; max-width:100%;" alt="a city under a glass dome on Mars"><small class="credit">DALL·E 3 · public domain</small></div>
<div style="flex:1 1 0; min-width:0; text-align:center;"><img src="../../media/generative/gallery-mj-food.jpg" class="media-shot" style="max-height:300px; max-width:100%;" alt="a photoreal grilled dish with salad"><small class="credit">Midjourney · CC0</small></div>
<div style="flex:1 1 0; min-width:0; text-align:center;"><img src="../../media/generative/gallery-dalle3-mercury.jpg" class="media-shot" style="max-height:300px; max-width:100%;" alt="an astronaut on Mercury under a huge textured sun in a colored sky"><small class="credit">DALL·E 3 · public domain</small></div>
</div>

- the astronaut on **Mercury**: no atmosphere, yet a colored sky; the Sun drawn like a cratered moon, many times too large
- the model draws what such photos usually look like; it has no light source to obey (the "what still breaks" table)

