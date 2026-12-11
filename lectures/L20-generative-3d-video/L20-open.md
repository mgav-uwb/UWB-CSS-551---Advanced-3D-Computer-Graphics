<!--
  CSS 551 · L20 opening, revised 2026-12-10 for narrative clarity and self-contained definitions.
  reveal.js: FLAT deck ("---" only); "Note:" speaker notes; MathJax via lib/deck-math.js.
-->

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 20: Generative 3D, Video, Neural Rendering, and What Stays Hard**

> DreamFusion (2022) made 3D objects from text with no 3D training data, by using a 2D image model as a critic of rendered views.

<small>Poole et al., arXiv:2209.14988</small>

<small>Autumn 2026 · Thu 5:45–7:45 PM (in person) · Dr. Marcel Gavriliu</small>


---

## Tonight's arc: two ways to merge graphics and AI

1. **The gap**: generated images and video, read with a renderer's eye: what breaks without a 3D scene
2. **Direction 1a · Generative 3D**: three routes from a prompt or photo to a 3D asset, starting with **score distillation (SDS)**
3. **Direction 1b · Video and world models**: the `n²` attention bill, **render then restyle**, and playable neural games (**GameNGen**, live **Pong**)
4. **Direction 2 · Networks inside the renderer**: keeping the exact 3D engine and accelerating it (temporal accumulation, upscaling, denoising, frame generation)
5. **What still stays hard + the merged field**: relighting (live **inverse rendering lab**), **VR** latency, and **data, compute, and provenance**

<small>Reading: the course text, <a href="../../textbook/generative-3d-video.html">Generative 3D and Video</a>.</small>

