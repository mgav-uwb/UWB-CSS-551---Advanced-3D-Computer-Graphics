<!--
  CSS 551 · TOPIC DECK: Ray tracing, rays, intersections, Whitted, the BVH (~28 min, 16 slides; more in
  ray-tracing-supplement.md).
  A topic is a reusable stretch of slides that a lecture page mounts as one
  <section data-markdown="../../topics/ray-tracing.md"> among others; no lecture
  logistics, no "Part N" numbering.

  TEACHES: the rasterizer's loop turned inside out; the ray through a pixel from
  the camera basis (pixel (89, 62) → d = (−0.372, −0.370, −0.852)); ray against a
  sphere (t = 6.228; a miss at pixel (20, 20)); Möller–Trumbore on one triangle
  (det 4, u = v = 0.25, t = 1); the slab test on a box (t ∈ [1.02, 2.04]);
  instancing by transforming the ray, and the normal through the inverse transpose
  (33° error otherwise); Whitted recursion and the shadow ray (12 segments for two primary rays),
  reflection, Snell refraction and Fresnel for glass; shadow acne; the BVH
  (4.3 × 10¹¹ tests to about 2 × 10⁸ for the bunny at 1080p); distributed rays
  and the soft shadow's penumbra.
  NEEDS:   the viewing topic (the camera basis u, v, w); the illumination topic
           (N·L, R); the rasterization topic (edge functions, barycentric weights);
           the pbr topic (Fresnel) helps but is not required.
  DEMOS:   none (the renders are computed figures).
  FIGURES: ../../textbook/figures/rt-*.svg, rt-whitted.png, rt-soft-shadow.png
           (tools/gen-textbook-figures-motion.mjs, -motion-2.mjs).
  NUMBERS: textbook/figures/numbers-motion.json (rt.*).

  v2 (2026-10-05, L12 to ~80 slides): checks on the center ray, a triangle hit, a penumbra and BVH depth (the
  chapter's Exercises 1, 3, 6, 7); the ray that starts inside (Exercise 2); the refracted direction in vector
  form; total internal reflection (Exercise 5); one shadow ray with the light at t = 1. Numbers from node.

  EDIT 2026-10-08: the four multiple-choice Check slides cut (center ray, triangle hit, BVH depth, penumbra);
  the center ray, the BVH depth and the penumbra's dependence on light height moved into the notes of the
  slides they check. 26 slides.

  CUT 2026-11-12 (L13 polish, the meeting ran about 50 minutes over): the core keeps the 16 slides HW6 and path
  tracing build on; the dates, the three triangle outcomes, instancing (it needs the normal transform, which is
  in the illumination supplement), the worked refraction and total internal reflection, the SAH, depth of field
  and the hardware slide moved in order, text unchanged, to ray-tracing-supplement.md; "Fog and smoke" deleted
  (the path-tracing core teaches fog once). "The ray through a pixel" names HW6's camera (φ = 28°, S = 150), not
  the illumination demo's (50°). The ray and the sphere's quadratic typeset by MathJax.

  EDIT 2026-11-12 (Marcel: "seems shadow rays are not well defined"): the Whitted slide defines the shadow ray
  and shows rtl-whitted-shadow.svg (tools/gen-lecture-figures-rt.mjs) in place of rt-whitted-2d.svg, which drew
  x and y at different scales, put the eye below the floor and drew blocked shadow rays through their blocker;
  the pseudocode tests N·L > 0 before the shadow ray; the counts are the new figure's (12 segments, 5 shadow).

  reveal.js: FLAT; notes follow "Note:"; plain unicode math; never two "_" on one
  markdown line outside a code fence. Paths relative to the lecture page.
  EDIT 2026-11-30 FOLLOWABLE SLIDES (playbook v1.6 section 3b; AU26/planning/course-wide-todo.md): every line of the
  Whitted pseudo-code commented; symbols defined on every formula slide (pixel and screen coordinates, the sphere, the
  triangle's helpers, the slabs, Snell's angles); Greek letters named at first use; the refraction sign convention named;
  formula cards (rule 7): the camera ray, a ray meets a sphere, Moller-Trumbore, reflection and refraction.
-->

### Ray tracing

<small>(~28 min)</small>


---

## Turn the loop inside out

```text
   rasterizer:   for each triangle:  for each pixel it covers:   is this triangle nearest here?
   ray tracer:   for each pixel:     for each object:            which object does this ray hit first?
```

- the rasterizer **projects** geometry onto the screen; the tracer **searches** the scene from the eye
- a ray tracer gets **shadows, mirrors and refraction** by sending more rays from the hit point
- it pays per pixel a **search**, which a tree over the scene turns from linear to logarithmic

Appel cast rays for visibility and shadows in 1968; Whitted made the hit point a source of rays in 1980; since 2018 GPUs trace rays in dedicated hardware.


---

## The ray through a pixel

A ray: `r(t) = o + t·d`, `t ≥ 0`: origin o, direction d. The camera's ray through a pixel:

<div class="def"><span class="tag">Definition (the camera ray)</span>
<div class="tex" role="img" aria-label="sx = 2(px + ½)/S − 1,  sy = 1 − 2(py + ½)/S,  d = normalize(sx·tan(φ/2)·u + sy·tan(φ/2)·v − w),  o = e">
\[ s_x = \frac{2(p_x + \frac12)}{S} - 1, \quad s_y = 1 - \frac{2(p_y + \frac12)}{S} \qquad \mathbf o = \mathbf e \]
\[ \mathbf d = \operatorname{normalize}\big(s_x \tan\tfrac{\varphi}{2}\, \mathbf u + s_y \tan\tfrac{\varphi}{2}\, \mathbf v - \mathbf w\big) \]
</div>

- the viewing topic's camera: eye e; basis u right, v up, w backward; vertical field of view φ (phi); S × S pixels
- (px, py): the pixel's column and row from the top left; (sx, sy): its center on the screen, from −1 to 1

</div>

HW6's camera: e = (3, 3, 6), φ = 28°, S = 150, tan 14° = 0.2493.

```text
   u = (0.894, 0, −0.447)   v = (−0.183, 0.913, −0.365)   w = (0.408, 0.408, 0.816)
   pixel (89, 62):   (sx, sy) = (0.1933, 0.1667)
   d = normalize(0.0482·u + 0.0416·v − w) = (−0.372, −0.370, −0.852)
```

The projection matrix run **backward**: a pixel to the line of points that project there. No matrix, no divide.


---

## Ray against a sphere

<div class="thm"><span class="tag">Theorem (a ray meets a sphere)</span>
<div class="tex" role="img" aria-label="t² + 2 b t + c' = 0,  b = m·d,  c' = m·m − r²,  t = −b ± √(b² − c')">
\[ t^2 + 2bt + c' = 0, \quad b = \mathbf m \cdot \mathbf d, \quad c' = \mathbf m \cdot \mathbf m - r^2, \quad t = -b \pm \sqrt{b^2 - c'} \]
</div>

- the sphere: every point p at distance r (the radius) from the center c, `|p − c|² = r²`; substitute the ray `o + t d`, d of unit length
- m = o − c: the ray's origin seen from the center; b² − c' < 0: no real root, a miss

</div>

```text
   the demo's sphere, r = 1.2 at the origin, m = e = (3, 3, 6):
   b  = 3(−0.372) + 3(−0.370) + 6(−0.852) = −7.334
   c' = 54 − 1.44 = 52.56
   b² − c' = 53.78 − 52.56 = 1.222 > 0:    t = 7.334 ∓ 1.106 → entry 6.228, exit 8.439
   hit = e + 6.228 d = (0.683, 0.698, 0.697)    within 0.012 of the illumination topic's marked point
```

Pixel (20, 20): b² − c' = −1.887, no real root: a **miss**, the ray sees the background. The normal at a hit is (p − c)/r.


---

## Pitfall: a ray that starts inside

The ray from the sphere's center, `o = (0, 0, 0)`, `d = (0, 1, 0)`, against r = 1.2:

```text
   m = 0,  b = m·d = 0,  c' = m·m − r² = −1.44
   t = 0 ± √1.44 = ±1.2        the negative root is behind the origin
   hit at t = 1.2:  (0, 1.2, 0);   outward normal (p − c)/r = (0, 1, 0)
   d · n = +1 > 0:  the normal faces away from the ray
```

Take the smallest **positive** root, and flip the normal when `d · n > 0`. Every refraction ray inside glass is in this case.


---

## Ray against a triangle: Möller–Trumbore

Solve `o + t d = A + u e1 + v e2` for t, u, v at once (Cramer's rule):

<div class="def"><span class="tag">Definition (Möller–Trumbore)</span>

```text
   helpers     s = o − A,   p = d × e2,   q = s × e1
   det = e1·p     u = s·p / det     v = d·q / det     t = e2·q / det
   hit when u ≥ 0, v ≥ 0, u + v ≤ 1, t > 0;   det = 0: the ray is parallel
```

- corners A, B, C; edges e1 = B − A and e2 = C − A; u and v: how far the hit lies along each edge

</div>

```text
   A = (0,0,0)  B = (2,0,0)  C = (0,2,0);   o = (0.5, 0.5, 1),  d = (0, 0, −1)
   p = (2, 0, 0)   det = 4   u = 0.25   q = (0, 2, −1)   v = 0.25   t = 1
   hit (0.5, 0.5, 0),  barycentric (1 − u − v, u, v) = (0.5, 0.25, 0.25)
```

From (1.5, 1.5, 1): u = v = 0.75, u + v = 1.5 > 1, **outside**. The weights are the rasterizer's barycentric weights, in 3D.


---

## Ray against a box: three slabs

An axis-aligned box is three slabs. The x slab runs from x0 to x1; the ray's x components are ox and dx. The ray is inside the slab for `t ∈ [(x0 − ox)/dx, (x1 − ox)/dx]` (sorted), and the same for y and z; the box is hit when the three intervals **overlap**.

```text
   box [0,1]³,   o = (−1, 0.5, 0.5),   d = (0.981, 0.196, 0)
   x slab:  t ∈ [1.02, 2.04]
   y slab:  t ∈ [−2.55, 2.55]
   z slab:  dz = 0 and oz inside: no constraint
   overlap [1.02, 2.04]:  enters at t = 1.02,  at (0, 0.7, 0.5) on the left face
```

Enter at the **largest** lower bound, leave at the **smallest** upper bound. This test is what the acceleration tree runs millions of times.


---

## Whitted: the hit point sends rays

A **shadow ray** runs from a hit point to a light: blocked by anything **between**, the point is in **shadow**; unblocked, it is **lit**.

<img src="../../textbook/figures/rtl-whitted-shadow.svg" class="media-shot" style="max-height: 185px;" alt="A side view drawn to scale: a gray mirror circle and a blue glass circle resting on a floor, a light above, the eye at the upper left. Two black primary rays. The first hits the mirror where the light is behind the surface (an open dot: unlit, no shadow ray), reflects to the floor, and that floor point's dashed gray shadow ray toward the light is stopped by the mirror, marked with a red cross: in shadow. The second hits the glass from the front, and its dashed orange shadow ray reaches the light: lit. It reflects up and out, refracts through the glass and out to the floor, where its shadow ray reaches the light; the two hit points inside the glass have shadow rays blocked by the glass. Six hit points, twelve segments: 2 primary, 3 reflected, 2 refracted, 5 shadow rays (3 blocked, 2 lit).">

```text
   shade(ray, depth):                          # the color seen along one ray
      hit = nearest intersection               # the closest object the ray meets
      if none: return background               # the ray escaped the scene
      color = ambient                          # the constant stand-in for bounced light
      for each light:                          # direct light, one shadow ray each
         if N·L > 0 and shadow ray clear:      #   facing the light, nothing in between
            color += diffuse + specular        #   the local model's two terms
      if mirror and depth < max:               # a mirror: follow the reflection
         color += kr · shade(reflected ray, depth + 1)          # kr: its reflectance
      if glass and depth < max:                # glass: reflect and refract
         color += F · shade(reflected) + (1 − F) · shade(refracted)   # F: Fresnel
      return color                             # the sum, for this ray
```

One recursion; the image is a **tree of rays** per pixel.


---

## Reflection, refraction, Fresnel

<div class="def"><span class="tag">Definition (reflection and refraction)</span>

```text
   reflect:   r = d − 2 (d·n) n                 (the illumination topic's R, sign of L reversed)
   refract:   n1 sin θ1 = n2 sin θ2             (Snell)
              t = η d + (η cos θ1 − √(1 − η²(1 − cos² θ1))) n      √ of a negative: total internal reflection
```

- d: the unit direction **toward** the surface; n: the unit normal on the ray's side; n1, n2: the refractive indices before and after
- θ1, θ2 (theta): the angles from the normal; η (eta) = n1/n2

</div>

```text
   air → glass (n = 1.5):   30° → 19.47°      60° → 35.26°
   glass → air:  critical angle arcsin(1/1.5) = 41.81°; beyond it the ray stays inside

   Fresnel (Schlick), F0 = ((1 − 1.5)/(1 + 1.5))² = 0.04:
      0°  0.04     45°  0.042     60°  0.07     80°  0.41     89°  0.92
```

- F: the fraction reflected; F0: its value head-on. A window is nearly invisible face-on and a **mirror** at a grazing angle
- Whitted weights the reflected ray by F and the refracted ray by 1 − F


---

## The Whitted render

<img src="../../textbook/figures/rt-whitted.png" class="media-shot" style="max-height: 300px;" alt="three spheres over a checkered plane: a mirror sphere reflecting the floor upside down, a glass sphere showing an inverted view of the scene, a diffuse sphere, all with hard shadows">

320 × 200 = 64,000 primary rays, depth 4, three spheres and a plane, one point light.

- **has**: exact hard shadows, reflections of things off-screen, refraction through the glass (the inverted view)
- **lacks**: everything **soft**: point light, so hard shadow edges; one reflection ray, so perfect mirrors; a diffuse hit sends no rays, so no color bleeding


---

## How many rays does Whitted need?

Each hit on a glass surface spawns a **reflected** and a **refracted** ray, and each hit lit from the front sends a **shadow** ray toward each light:

```text
   the figure:   12 segments: 2 primary, 3 reflected, 2 refracted, 5 shadow (3 blocked)
   the 320 × 200 render:   64,000 primary rays, depth limit 4
      worst case per pixel:  1 + 2 + 4 + 8 + 16 = 31 rays (without shadow rays)
      worst case per frame:  1,984,000 rays, plus a shadow ray at every hit
```

The depth limit and Fresnel-weighted **cutoffs** (stop when a ray's weight is tiny) keep the tree small in practice.


---

## Worked: one shadow ray

A floor point `p = (2, 0, 0)`, a point light at `(2, 4, 0)`. Shadow ray `o = p`, **unnormalized** `d = light − p = (0, 4, 0)`, so the light is at t = 1:

```text
   blocker r = 1 at (2, 2, 0):      hits at t = 0.25 and 0.75    inside (ε, 1):   in shadow
   blocker r = 1 at (2, 5.5, 0):    hits at t = 1.125 and 1.625   beyond t = 1:    lit
```

- a shadow ray asks "**anything** in `(ε, 1)`?", with ε (epsilon) a tiny offset, not "what is nearest?"
- it stops at the first hit and never shades it; an object behind the light (t > 1) must not count


---

## Pitfall: shadow acne

A shadow ray that starts **exactly** at the hit point re-hits the same surface at `t ≈ 10⁻⁸` from rounding, and the surface shadows itself in speckles.

```text
   fix:  o_shadow = hit + ε · n        ε = 10⁻⁴ in the chapter's code
   or:   accept only hits with t > ε
```

- ε too small: acne returns at large scene scales
- ε too large: shadows detach from contact points (**peter-panning**) and thin objects are missed


---

## Acceleration: the bounding-volume hierarchy

<img src="../../textbook/figures/rt-bvh.svg" class="media-shot" style="max-height: 230px;" alt="a three-level box hierarchy over 14 triangles and one ray's traversal: the boxes tested and the leaves reached">

A binary tree of boxes: each node holds the box of everything below it. A ray descends only into boxes it hits, and skips any box beyond the nearest hit so far.

```text
   14 triangles, median split, depth 3:   15 box tests + 7 triangle tests   (brute force: 14 triangle tests)
   the bunny, 69,451 triangles, 1920×1080, 3 rays per pixel:
      brute force:  2,073,600 × 3 × 69,451 ≈ 4.3 × 10¹¹ tests
      BVH:          log₂ 69,451 = 16.1 levels → about 2 × 10⁸ tests,  2,000 times fewer
```


---

## Distributed rays: soft shadows

<img src="../../textbook/figures/rt-soft-shadow.png" class="media-shot" style="max-height: 230px;" alt="a sphere over a floor lit by a square area light: one shadow ray per pixel gives a hard shadow, sixteen give a soft penumbra with noise at its edge">

Cook, Porter and Carpenter, 1984: every hard edge in a Whitted image is an **integral replaced by one sample**. Send several rays, at random positions in the integral's domain, and average.

```text
   sphere r 0.5 at height 0.5; square light, side 1.2, at height 3
   umbra ends at radius 0.506, full light from 0.721:  penumbra 0.215 wide
   a point in its middle:  4 stratified light samples → 2 visible → 0.5     (exact 0.496)
                           1 sample at the light's center → blocked → 0     (wrongly black)
```

The same idea on the lens gives **depth of field**, on the shutter **motion blur**, on the lobe **glossy** reflection: N rays, noise falling as 1/√N.


---

## What Whitted cannot see

Whitted rays go only in **mirror** and **refraction** directions, and to the lights. Missing:

- **color bleeding**: the red wall's light on the white box (diffuse to diffuse)
- **caustics**: light focused by glass onto a floor (specular to diffuse, seen from the light's side)
- **soft indirect shadows** and light around corners
- **glossy** reflection (a lobe, not a mirror)

All are the rendering equation's integral over the **whole hemisphere**, which Whitted replaced by at most two directions. Path tracing restores it.


---

## Rasterize or trace?

| | rasterization | ray tracing |
| --- | --- | --- |
| loop | for each triangle, find its pixels | for each pixel, find its triangle |
| visibility | depth buffer | nearest hit along the ray |
| cost grows with | triangles × covered pixels | pixels × log(triangles) |
| shadows, reflections | extra passes and tricks (shadow maps, probes) | more rays |
| data structure | none needed (streams triangles) | a BVH, rebuilt when things move |

Games in 2026 do **both**: rasterize what the camera sees, trace rays for shadows, reflections and indirect light.

