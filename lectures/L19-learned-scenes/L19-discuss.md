<!--
  CSS 551 · L19 quick checks and wrap, promoted from sketch/L19-learned-scenes/L19-sketch.md on 2026-12-08.
  reveal.js: FLAT deck ("---" only); "Note:" speaker notes; MathJax via lib/deck-math.js.
-->

## Quick check 1: what training never saw

A room is reconstructed as a NeRF from photos that never looked behind the sofa. What appears behind the sofa in a novel view?

<div class="pi-options">
<div><b>A.</b> A smooth continuation of the sofa, since neural networks are smooth.</div>
<div><b>B.</b> Empty space, since density defaults to zero wherever no ray hit.</div>
<div><b>C.</b> A training error, since every 3D point must be seen by at least one camera.</div>
<div><b>D.</b> Whatever density is convenient, such as floaters, since no photo constrains it.</div>
</div>


---

## Quick check 2: a highlight that moves

A 3DGS capture of a glossy teapot: as you orbit, the **highlight slides** across the lid, but the **teapot's outline stays put**. Which stored numbers produce each?

<div class="pi-options">
<div><b>A.</b> Highlight: the splats' centers shift with the camera. Outline: the opacities.</div>
<div><b>B.</b> Highlight: the view-dependent color (48 of the 59 numbers). Outline: center, scale, rotation, and opacity, which ignore direction.</div>
<div><b>C.</b> Highlight: the depth sort reorders splats as the camera moves. Outline: the SfM points.</div>
<div><b>D.</b> Both come from the opacity, which 3DGS stores per viewing direction.</div>
</div>


---

## Wrap & reading

- **NeRF** represents a scene as a function `$F(\mathbf{p}, \mathbf{d}) = (\mathbf{c}, \sigma)$` and renders it with the compositing law `$C = \sum T_i\, \alpha_i\, \mathbf{c}_i$`
- **3D Gaussian splatting** keeps the photo-matching loss and returns to rasterized primitives (project, sort, blend), reaching **134 fps**
- both use the same compositing math (`renderRay`, `projectSplat`, `compositeSplats` in **HW8**) and leave **relighting** and **inventing new 3D assets** to **Lecture 20**

- **Read**: <a href="../../textbook/learned-scenes.html">Learned Scenes</a> · **Due**: HW8, Fri Dec 11, 11:59 PM · **Quiz 8**: Thu Dec 10 to Sun Dec 13

