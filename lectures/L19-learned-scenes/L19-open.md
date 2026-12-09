<!--
  CSS 551 · L19 opening, promoted from sketch/L19-learned-scenes/L19-sketch.md on 2026-12-08.
  reveal.js: FLAT deck ("---" only); "Note:" speaker notes; MathJax via lib/deck-math.js.
-->

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 19: Learned Scenes (NeRF and 3D Gaussian Splatting)**

> Flip the rendering arrow: ordinary photographs of a real place go in, and a re-renderable 3D scene comes out, with no artist modeling a single triangle.

<small>Autumn 2026 · Tue 5:45–7:45 PM (online) · Dr. Marcel Gavriliu</small>


---

## Tonight's arc

1. **Goal**: inverse rendering and the live bonsai
2. **Building blocks**: cameras and rays, poses from SfM (structure from motion), the compositing law, fitting through a renderer
3. **NeRF**: the scene as a function `$F(\mathbf{p}, \mathbf{d}) = (\mathbf{c}, \sigma)$`, its samples along a ray (HW8), Volume Lab
4. **Training NeRF**: random rays, and what training cannot see
5. **3D Gaussian splatting**: projection, sort and blend (HW8), popping, growing and pruning splats
6. **Close**: evaluation, choosing a representation, scene vs. image

<small>Reading: the course text, <a href="../../textbook/learned-scenes.html">Learned Scenes</a>; details in the supplement after the wrap.</small>

