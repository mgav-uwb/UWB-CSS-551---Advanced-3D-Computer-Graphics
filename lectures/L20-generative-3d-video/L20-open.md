<!--
  CSS 551 · L20 opening, promoted from sketch/L20-generative-3d-video/L20-sketch.md on 2026-12-08.
  reveal.js: FLAT deck ("---" only); "Note:" speaker notes; MathJax via lib/deck-math.js.
-->

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 20: Generative 3D, Video, Neural Rendering, and VR**

> Every generative problem tonight is a consistency problem: a pipeline gives 3D geometry, cameras, and physics for free; a generative model has to learn them from data.

<small>Autumn 2026 · Thu 5:45–7:45 PM (in person) · Dr. Marcel Gavriliu</small>


---

## Tonight's arc: merging graphics and generative AI

1. **Goals, properties, and real examples**: generated images and video read with a renderer's eye
2. **Generative 3D**: what an engine needs, and three routes from a prompt or photo to a 3D asset
3. **Generative video and world models**: the cost of attention over time, render then restyle, drift, **GameNGen** (a playable neural DOOM), live **GameNGen-Pong**
4. **Networks inside the renderer**: upscaling, frame generation, temporal accumulation, relighting (live **inverse rendering lab**), and virtual reality (VR)
5. **The merged field**, mapped back to CSS 551

<small>Reading: the course text, <a href="../../textbook/diffusion-models.html">Diffusion Models</a>, Sections 8 and 10, and <a href="../../textbook/learned-scenes.html">Learned Scenes</a>, Section 9.</small>

