<!--
  CSS 551 · L20 quick checks and wrap, revised 2026-12-10.
  reveal.js: FLAT deck ("---" only); "Note:" speaker notes; MathJax via lib/deck-math.js.
-->

## Quick check 1: the attention bill of longer video

A video model's clip grows from 16 frames to 120 frames at the same resolution (`7.5×` more frames). What happens to the cost of **full space-time attention**?

<div class="pi-options">
<div><b>A.</b> It grows with the square of the token count: about 56 times as many scores.</div>
<div><b>B.</b> It grows 7.5 times, in direct proportion to the number of frames.</div>
<div><b>C.</b> It stays the same, because attention only runs within each frame separately.</div>
<div><b>D.</b> It grows 7.5 times, while factorized attention grows 56 times.</div>
</div>


---

## Quick check 2: why GameNGen noises its context frames

During training, GameNGen adds Gaussian noise to the past 64 context frames it feeds the U-Net. Why?

<div class="pi-options">
<div><b>A.</b> To compress the context frames so more of them fit in TPU memory.</div>
<div><b>B.</b> To keep the model from memorizing DOOM's graphics instead of its rules.</div>
<div><b>C.</b> So the model learns to repair imperfect past frames instead of compounding its own drift.</div>
<div><b>D.</b> To generate brand-new levels that were not in the original DOOM game.</div>
</div>


---

## Quick check 3: what learns during score distillation

A DreamFusion run turns the prompt "a ceramic teapot" into a 3D object. During the run, which weights change?

<div class="pi-options">
<div><b>A.</b> Both: the NeRF learns the teapot and the denoiser learns this NeRF's style.</div>
<div><b>B.</b> Only the NeRF's: the denoiser stays frozen and only judges each render.</div>
<div><b>C.</b> Only the denoiser's: it is fine-tuned until its samples show a teapot.</div>
<div><b>D.</b> Neither: SDS samples one image per view, so nothing is trained.</div>
</div>


---

## Course wrap

<div style="font-size:0.9em;">

- **the gap**: generative models invent pixels with no 3D scene; classical pipelines hold explicit geometry, cameras, and physics
- **two ways to merge**: push 3D and time into generative models (**SDS and multi-view 3D, video, render-then-restyle, world models**), or put small networks inside the renderer (**TAA, upscaling, denoising, frame gen**)
- **three hard problems**: **relighting** (ill-posed), **VR** (`11.1 ms` / `<20 ms` lag), and **data, compute, and provenance**

- **Read**: <a href="../../textbook/generative-3d-video.html">Generative 3D and Video</a>
- **Due**: HW8, Fri Dec 11, 11:59 PM · **Quiz 8**: Thu Dec 10 (8 PM) to Sun Dec 13
- **Final exam**: Thu Dec 17, 5:45 PM (Part 1: 25 MC on paper; Part 2: 50-min essay on Canvas; bring a charged laptop and handwritten cheat sheet)

</div>

