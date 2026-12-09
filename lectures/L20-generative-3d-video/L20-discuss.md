<!--
  CSS 551 · L20 quick checks and wrap, promoted from sketch/L20-generative-3d-video/L20-sketch.md on 2026-12-08.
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

## Course wrap

- **generative 3D and video are consistency problems**: across views of one object and frames of one clip; a pipeline supplies consistency, a generative model must learn or borrow it
- **world models** (GameNGen) and **networks inside the renderer** (upscaling, frame generation, accumulation, VR reprojection) are the two directions of the merge
- **every frontier row stands on the pipeline**: cameras, projections, depth buffers, materials, frame loops

- **Read**: <a href="../../textbook/diffusion-models.html">Diffusion Models</a> §8, §10; <a href="../../textbook/learned-scenes.html">Learned Scenes</a> §9
- **Due**: HW8, Fri Dec 11, 11:59 PM · **Quiz 8**: Thu Dec 10 to Sun Dec 13
- **Final exam**: Thu Dec 17, 5:45 PM (Part 1: 25 MC questions on paper; Part 2: 50-min essay on Canvas; bring a charged laptop and a handwritten cheat sheet)

