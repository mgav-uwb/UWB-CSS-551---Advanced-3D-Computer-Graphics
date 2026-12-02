<!--
  CSS 551 · L20 wrap (2 min), the last meeting.
  Re-sequenced 2026-10-25 (was L19): HW8 due Friday December 11; Quiz 8 on Canvas; the final exam.
  CUT 2026-10-08: the six multiple-choice discussion questions (the attention bill, one pixel to one
  splat, relighting, networks in the frame loop, foveation, accumulating frames); the freed 18
  minutes are questions and buffer.
-->


### Quick checks, and the wrap

<small>(~8 min)</small>


---

## Check 1: the attention bill of longer video

A video model's clip grows from 16 frames to 120 frames at the same resolution (7.5× more frames). What happens to the cost of **full space-time attention**?

<div class="pi-options">
<div><b>A.</b> It grows with the square of the token count: about 56 times as many scores.</div>
<div><b>B.</b> It grows 7.5 times, in direct proportion to the number of frames.</div>
<div><b>C.</b> It stays the same, because attention only runs within each frame separately.</div>
<div><b>D.</b> It grows 7.5 times, while factorized attention grows 56 times.</div>
</div>


---

## Check 2: why world models noise their context

During training, GameNGen adds noise to the past context frames it feeds the model. Why?

<div class="pi-options">
<div><b>A.</b> To compress the context frames so more of them fit in GPU memory.</div>
<div><b>B.</b> To keep the model from memorizing the game's graphics instead of its rules.</div>
<div><b>C.</b> So the model learns to correct imperfect past frames instead of compounding its own drift.</div>
<div><b>D.</b> To generate more varied levels than the original game contained.</div>
</div>


---

## Wrap

- Networks inside the renderer and inside the headset reuse the pipeline's buffers: jitter, motion vectors, depth, the head pose
- Generative 3D and video are **consistency problems**: between views of one object, between frames of one clip; the pipeline supplies consistency for free, the generator has to learn it
- The field is merging from both sides: generators that use your cameras and renderers, and renderers with networks in the loop; **every row stands on the pipeline**

- **Read**: <a href="../../textbook/diffusion-models.html">Diffusion Models</a>, Sections 8 and 10; <a href="../../textbook/learned-scenes.html">Learned Scenes</a>, Section 9
- **Due**: HW8, tomorrow at 11:59 PM. **Quiz 8**, on Canvas: tonight 8 PM to Sunday 11:59 PM
- **Final exam**: Thursday December 17, 5:45 PM, UW2-305, cumulative

