<!--
  CSS 551 · L19 wrap (2 min).
  CUT 2026-10-08: the three multiple-choice discussion questions (a two-sample ray, a splat's
  footprint, the smallest splat); the freed 6 minutes are questions and buffer.
  Re-sequenced 2026-10-25 (was L18): the HW8 walk-through moved to Lecture 18, when HW8 goes out;
  HW8 is due Friday December 11.
-->

### Quick checks, and the wrap

<small>(~8 min)</small>


---

## Check 1: what training never saw

A room is reconstructed as a NeRF from photos that never looked behind the sofa. What appears behind the sofa in a novel view?

<div class="pi-options">
<div><b>A.</b> A smooth continuation of the sofa, since neural networks are smooth.</div>
<div><b>B.</b> Empty space, since density defaults to zero wherever no ray hit.</div>
<div><b>C.</b> A training error, since every 3D point must be seen by at least one camera.</div>
<div><b>D.</b> Whatever density is convenient, such as floaters, since no photo constrains it.</div>
</div>


---

## Check 2: when two splats swap depth order

Two overlapping translucent splats (red and green, each α = 0.7) sit at nearly the same depth. As the camera turns slightly, their centers swap order. What does the viewer see?

<div class="pi-options">
<div><b>A.</b> Popping: the pixel jumps abruptly from mostly red to mostly green in one frame.</div>
<div><b>B.</b> A smooth blend between red and green, since Gaussians have soft edges.</div>
<div><b>C.</b> Nothing changes: front-to-back blending gives the same color in either order.</div>
<div><b>D.</b> A hole, because both splats are culled when their depths match.</div>
</div>


---

## Wrap

- A learned scene is **one place, learned from its photographs**: a field rendered by an integral, or Gaussians rendered by your rasterizer with your `V` and a Jacobian of your `P`
- Both composite front to back with the same `C = Σ Tᵢαᵢcᵢ`; they differ in **what a sample is** and **how many there are**

- **Read**: <a href="../../textbook/learned-scenes.html">Learned Scenes</a>
- **Due**: HW8, Friday December 11, 11:59 PM (no late token: the last day work is accepted)
- **Quiz 8**, on Canvas: Thursday December 10, 8 PM to Sunday December 13, 11:59 PM; Lectures 18 to 20 and HW8

