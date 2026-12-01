<!--
  CSS 551 · TOPIC DECK: Rasterization, how a projected triangle becomes pixels (~48 min, 33 slides).
  A topic is a reusable stretch of slides that a lecture page mounts as one
  <section data-markdown="../../topics/rasterization.md"> among others; no lecture
  logistics, no "Part N" numbering.

  TEACHES: the edge function as the which-side test, one pixel worked (E = 0.1264,
  0.1072, 0.1804); triangle setup (bounding box 90 of 144 pixels, per-step
  increments, fixed point at 1/256 pixel); the top-left rule on a shared diagonal
  (20 fragments to 16); barycentric weights as normalized edge functions (0.305,
  0.259, 0.436) and the interpolated color; near-plane clipping in clip space (a
  quadrilateral, two triangles); the depth buffer (13 of 16 drawn); early z and
  overdraw (6.2 M against 2.07 M shaded fragments); perspective-correct
  interpolation (u = 0.167, not 0.5); the over operator and premultiplied alpha;
  the GPU pipeline and the 8 ns per-pixel budget.
  NEEDS:   the vectors-review topic (the perp-dot product, the cross product); the viewing
           topic (clip coordinates, the divide, NDC).
  DEMOS:   data-demo="raster" data-controls="res,angle" (under the page's crop).
           data-demo="raster-walk" data-controls="res,angle" (a full slide): the Pineda slide's loop
           run line by line (lib/demos/raster-walk.js holds the code; tools/test-demos.mjs checks it
           against the slide).
  FIGURES: ../../textbook/figures/ras-*.svg (tools/gen-textbook-figures-pipeline.mjs).
  NUMBERS: textbook/figures/numbers-pipeline.json (ras.*).
  EDIT 2026-10-08: the perspective-correct slide's note derives why a/w and 1/w are linear on
           the screen. (L09's discussion questions were cut.)
  EDIT 2026-10-29: the setup-and-step slide is named Pineda's algorithm (Pineda, SIGGRAPH 1988); its loop
           keeps each edge's value and slopes in plain variables (no per-row array) and the slide
           states the slopes as the derivatives of E; the note names the opposite sign convention. A new
           slide, Pineda's algorithm pixel by pixel, embeds the raster-walk demo.
  EDIT 2026-11-30 FOLLOWABLE SLIDES (playbook v1.6 section 3b; AU26/planning/course-wide-todo.md): symbols defined on
           every formula slide, the clipping and GLSL code commented line by line, problem cards on early z and
           Bresenham's columns, winding (OpenGL counter-clockwise, Unity clockwise) and the depth tie named. The Pineda
           block is unchanged: tools/test-demos.mjs requires it to equal lib/demos/raster-walk.js line for line.

  reveal.js: FLAT; notes follow "Note:"; plain unicode math, no KaTeX; never two
  "_" on one markdown line outside a code fence (edge functions are written E12,
  E20, E01). Paths are relative to the lecture page (lectures/LNN-slug/index.html).
-->

### Rasterization: from a triangle to pixels

<small>(~48 min)</small>


---

## The problem

Viewing leaves each triangle as **three points** on the image plane. The screen is a **grid of pixels**. For every pixel, two questions:

- **is it inside?** test the pixel's **center** against the triangle
- **what color?** blend the three corners' attributes (color, normal, UV, depth) by where the center sits

The answer to both is the same three numbers per pixel, the **edge functions**. A GPU evaluates them for billions of pixel centers a second.


---

## The edge function

For a directed edge from **a** to **b** and a point **p** on the image plane:

<div class="def"><span class="tag">Definition (edge function)</span>

```text
   E_ab(p) = (bx − ax)(py − ay) − (by − ay)(px − ax)
           = z component of (b − a) × (p − a)
```

- a, b: the edge's start and end; p: the point tested; ax, ay: the coordinates of a (and so on)

</div>

- **positive** when p is to the **left** of the edge, zero **on** it, negative to the right
- it is twice the signed area of the triangle (a, b, p): the vectors topic's which-side test, in 2D
- for a counter-clockwise triangle v0 v1 v2, **p is inside exactly when E12, E20, E01 are all ≥ 0**

And it is **linear** in p: one pixel to the right adds a constant. Three additions per pixel, which is why it could be frozen into silicon (Pineda, 1988).


---

## Winding decides the front: culling for free

The twice-area that setup computes anyway carries a **sign**:

```text
   corners in the order v0, v1, v2:   twice-area = +0.414    counter-clockwise on screen: front, kept
   the same corners as v0, v2, v1:    twice-area = −0.414    clockwise on screen: back, culled
```

- a closed mesh shows the camera **about half** of its triangles' backs; culling drops them **before any pixel work**
- the test costs nothing: the sign is already in the setup
- a mesh with its index order reversed renders **inside out**: the front faces are culled and the back faces drawn
- which order is front is a convention: **counter-clockwise** in OpenGL and WebGL (the slides and demos), **clockwise** in Unity


---

## One pixel, by hand

<img src="../../textbook/figures/ras-edge-functions.svg" class="media-shot" style="max-height: 250px;" alt="the demo's triangle over a 12 by 12 pixel grid, pixel centers as dots, pixel (5, 6) outlined as inside and pixel (1, 9) dashed as outside">

```text
   v0 = (0.242, 0.143)   v1 = (0.877, 0.479)   v2 = (0.361, 0.858)      twice-area E01(v2) = 0.414
   pixel (5, 6) of 12×12:  center ((5 + ½)/12, (6 + ½)/12) = (0.458, 0.542)

   E12 = (0.361 − 0.877)(0.542 − 0.479) − (0.858 − 0.479)(0.458 − 0.877) = 0.1264
   E20 = (0.242 − 0.361)(0.542 − 0.858) − (0.143 − 0.858)(0.458 − 0.361) = 0.1072
   E01 = (0.877 − 0.242)(0.542 − 0.143) − (0.479 − 0.143)(0.458 − 0.242) = 0.1804    all ≥ 0: inside
```

Pixel (1, 9): E = (0.124, −0.161, 0.451), one negative, **outside**. Of 144 pixels, **28** pass (19.4 %).


---

## Triangle setup: visit only the box

The rasterizer does not test all 144 pixels. Once per triangle it computes:

- the **bounding box**, clamped to the screen: columns 2 to 10, rows 1 to 10, **90 pixels**
- each edge function at the box's first pixel center
- each edge function's **step** per pixel in x and in y (the coefficients of the linear form)

```text
   edge   ∂E/∂x    ∂E/∂y          at pixel (4, 6):  E = (22.741, 6.862, 30.019)   (pixel² units)
   E12   −4.548   −6.192          one step right, (5, 6):
   E20    8.580   −1.428             (22.741 − 4.548,  6.862 + 8.580,  30.019 − 4.032)
   E01   −4.032    7.620           = (18.193, 15.442, 25.987)  = 144 × (0.1264, 0.1072, 0.1804)
```

In hardware the vertices snap to **1/256 pixel** (8 sub-pixel bits): every E is an integer, and no rounding error accumulates along a row.


---

## Pineda's algorithm: setup, then three additions per pixel

```js
// once per triangle, in pixel units: each edge's slopes and its value at the box's first center
const sx12 = v1.y - v2.y, sy12 = v2.x - v1.x;   // E12: −4.548, −6.192
const sx20 = v2.y - v0.y, sy20 = v0.x - v2.x;   // E20:  8.580, −1.428
const sx01 = v0.y - v1.y, sy01 = v1.x - v0.x;   // E01: −4.032,  7.620
let row12 = edge(v1, v2, firstCenter);          // firstCenter = (xmin + ½, ymin + ½)
let row20 = edge(v2, v0, firstCenter);          // E20 at the first center
let row01 = edge(v0, v1, firstCenter);          // E01 at the first center
// per pixel: a sign test and three additions
for (let y = ymin; y <= ymax; y++) {            // each row of the box
  let e12 = row12, e20 = row20, e01 = row01;    // the row's start values
  for (let x = xmin; x <= xmax; x++) {          // each pixel of the row
    if (e12 >= 0 && e20 >= 0 && e01 >= 0) emit(x, y, e12, e20, e01);   // ÷ twiceArea = the weights
    e12 += sx12; e20 += sx20; e01 += sx01;      // one pixel right: add the x slopes
  }
  row12 += sy12; row20 += sy20; row01 += sy01;  // one row down: add the y slopes
}
```

The slopes are the derivatives of <span style="white-space:nowrap">E = (bx − ax)(py − ay) − (by − ay)(px − ax)</span>: <span style="white-space:nowrap">**∂E/∂x = ay − by**</span>, <span style="white-space:nowrap">**∂E/∂y = bx − ax**</span>. No multiplication in the inner loop and no pixel depends on another (Juan Pineda, 1988), so hardware runs the same arithmetic on **tiles** of pixels at once.


---

<!-- .slide: class="demo-full" -->

## Pineda's algorithm, pixel by pixel

<div class="cockpit" data-demo="raster-walk" data-controls="res,angle"><pre class="viz-fallback">  the loop of the previous slide, one line at a time, on the raster demo's triangle
  (corners as printed: v0 = (2.904, 1.716), v1 = (10.524, 5.748), v2 = (4.332, 10.296) at res 12)
  -- setup: box x 2 to 10, y 1 to 10 (90 pixels) ----------------------------------
     slopes  E12 (−4.548, −6.192)   E20 (8.580, −1.428)   E01 (−4.032, 7.620)
  -- pixel (5, 6): e12 = 18.193, e20 = 15.442, e01 = 25.987, all ≥ 0: emitted ------
  -- the end: 29 of 90 in the box, of 144 ------------------------------------------</pre></div>


---

## Shared edges: the top-left rule

<img src="../../textbook/figures/ras-fill-rule.svg" class="media-shot" style="max-height: 230px;" alt="two triangles sharing the diagonal of a 4 by 4 grid, the four pixel centers on the diagonal marked, drawn twice without a rule and once with it">

A pixel center **exactly on** a shared edge (E = 0) happens constantly: a diagonal through the grid hits one per row.

```text
   T1 = (0,0) (4,0) (4,4)     T2 = (0,0) (4,4) (0,4)      4 centers on the diagonal
   no rule:        T1 10 + T2 10 = 20 fragments for 16 pixels, 4 drawn twice
   top-left rule:  T1 10 + T2  6 = 16, none twice, no gap
```

A tie is drawn only if the edge is a **top** or **left** edge of its triangle. A transparent mesh at opacity α (alpha) = 0.5 drawn twice on the seam composites to **0.75**: a visible line.


---

## Barycentric weights: what color is it?

Divide the three edge functions by the twice-area and they are the pixel's **barycentric coordinates**, the weights that write p as a blend of the corners:

<div class="def"><span class="tag">Definition (barycentric weights)</span>

```text
   w0 = E12(p) / E01(v2)    w1 = E20(p) / E01(v2)    w2 = E01(p) / E01(v2)      w0 + w1 + w2 = 1
   attribute at p = w0 · a0 + w1 · a1 + w2 · a2
```

- E12(p), E20(p), E01(p): the pixel's three edge functions; E01(v2): the triangle's twice-area; a0, a1, a2: an attribute at the corners

</div>

```text
   pixel (5, 6):  w = (0.1264, 0.1072, 0.1804) / 0.414 = (0.305, 0.259, 0.436)

   color = 0.305 · red (0.92, 0.25, 0.20) + 0.259 · green (0.20, 0.75, 0.35) + 0.436 · blue (0.20, 0.45, 0.95)
         = (0.420, 0.467, 0.566)
```

- each weight is **1** at its own vertex, **0** on the opposite edge, linear between
- **every** per-vertex attribute is interpolated this way: color, normal, UV, depth


---

## Every attribute, the same three weights

Pixel (5, 6) again, weights w = (0.305, 0.259, 0.436). Give the corners a depth and a UV:

```text
   depth  z = (0.2, 0.5, 0.8):     0.305·0.2 + 0.259·0.5 + 0.436·0.8        = 0.539
   UV  (0,0), (1,0), (0,1):        u = 0.259,  v = 0.436
   a normal:                       blend the three, then renormalize (a blend of unit vectors is shorter)
```

- **depth** interpolated this way is exact: z/w is linear on the screen (w: the clip-space w, the depth in front of the eye)
- **UV** interpolated this way is **not**: it needs the ÷w correction (a few slides on)
- a vertex shader writes values at **three** corners; the rasterizer makes every value in between


---


## Weights are area ratios

<img src="../../textbook/figures/ras-barycentric.svg" class="media-shot" style="max-height: 250px;" alt="a triangle with a point p inside, split into three sub-triangles, each opposite one vertex and shaded by its area">

Join p to the three corners: three small triangles. Each weight is the area of the triangle **opposite** its vertex over the whole:

<div class="def"><span class="tag">Definition (barycentric weight as an area ratio)</span>

```text
   w0 = area(p, v1, v2) / area(v0, v1, v2)       p at v0: the opposite triangle is the whole, w0 = 1
                                                   p on edge v1 v2: it is flat, w0 = 0
```

</div>


---

<!-- .slide: class="demo-full" -->

## The triangle, live

<div class="cockpit" data-demo="raster" data-controls="res,angle"><pre class="viz-fallback">  one triangle (red, green, blue corners) over a res × res framebuffer;
  a pixel is drawn when its CENTER passes all three edge functions,
  and colored by the barycentric blend of the corners
  -- defaults: res = 12, angle = 15°, aa off ------------------------------
     pixels 144    covered 28    coverage 19.4 %    (true area 20.7 %)
     drag res → the same triangle, finer; drag angle → the stair-steps crawl</pre></div>


---

## Two ways to fill a triangle

| | scanline | half-space (edge functions) |
| --- | --- | --- |
| idea | walk the left and right edges down the rows; fill each **span** between them | test each pixel center against the three edges |
| order | one row after another, strictly | any order: tiles, blocks, in parallel |
| per pixel | one step along the span | three additions and a sign test |
| used by | software renderers of the 1970s to 1990s | every GPU since the 1990s |

Pineda (1988) described the half-space form for parallel hardware: each pixel's decision needs nothing from its neighbors, so thousands can be made at once.


---


## Pixels are shaded in 2×2 quads

A GPU runs the fragment shader on **2×2 blocks** of pixels, so that each pixel has neighbors for **finite differences** (the derivatives that pick a texture's mip level). A quad the triangle only partly covers still runs four times.

```text
   the demo's triangle at res 12:   28 covered pixels   in 11 quads   = 44 shader runs   (64 % useful)
   a triangle covering 1 pixel:      1 covered pixel    in  1 quad    =  4 shader runs   (25 % useful)
```

**Small triangles cost more per pixel.** Level of detail (the meshes topic) keeps triangles at several pixels each for this reason.


---

## Before the test: clipping at the near plane

A vertex behind the eye has **w < 0**; the divide flips it to the wrong side of the screen. So triangles are cut **before** the divide, in clip space, where the near plane is linear: `z + w ≥ 0`.

```text
   view-space v0 = (−0.8, 0.4, −3)   v1 = (1, 0.6, −2.4)   v2 = (0.3, −0.5, −0.4)   (v2 closer than near = 1)
   z + w through P:         4.571          3.200              −1.371      → two in, one out

   edge 1→2 crosses at t = 3.2 / (3.2 + 1.371) = 0.700
   edge 2→0 crosses at t = 1.371 / (1.371 + 4.571) = 0.231
   output: v0, v1, c12, c20  → a quadrilateral, fanned into (0,1,2) and (0,2,3)
```

- x, y, z, w: clip coordinates, after the projection P and before ÷w; t: how far along an edge the plane is crossed; c12, c20: the crossing points
- unclipped, v2 divides by w = 0.4 to NDC, normalized device coordinates, (1.02, −3.02, −4.43): off the cube and upside down


---

## Clipping against one plane, in code

```js
// Sutherland–Hodgman against the near plane: inside when z + w ≥ 0 (clip space)
function clipNear(poly) {             // poly: vertices [x, y, z, w], in order
  const out = [];                     // the clipped polygon, built in order
  for (let i = 0; i < poly.length; i++) {  // each edge a → b
    const a = poly[i], b = poly[(i + 1) % poly.length];  // % wraps to the first
    const da = a[2] + a[3], db = b[2] + b[3];  // z + w at each end: ≥ 0 is inside
    if (da >= 0) out.push(a);         // keep an inside vertex
    if ((da >= 0) !== (db >= 0)) {    // the edge crosses: emit the crossing
      const t = da / (da - db);       // edge 1→2: 3.2 / (3.2 + 1.371) = 0.700
      const c = [];                   // the crossing point
      for (let k = 0; k < 4; k++) c.push(a[k] + t * (b[k] - a[k]));  // x, y, z, w
      out.push(c);                    // emit it after a
    }
  }
  return out;                         // a triangle comes back with 0, 3 or 4 vertices
}
```

Every attribute (color, UV, normal) is interpolated with the **same t**.


---

## After the test: the depth buffer

<img src="../../textbook/figures/ras-zbuffer.svg" class="media-shot" style="max-height: 230px;" alt="two overlapping rectangles of pixels, A at constant depth 0.3 and B with depth rising left to right, with the resulting color and depth buffers">

Beside the color, keep per pixel the **depth of the nearest thing drawn so far**. Clear to 1 (far). A fragment writes only if it is **strictly nearer**: a tie keeps what was drawn first.

```text
   A: x 1..3, y 1..4, depth 0.3, drawn first      B: x 2..5, y 2..5, depth 0.2 + 0.1 (x − 2), drawn second
   x = 2:  B 0.2 < 0.3  → B wins (3 pixels)       x = 3:  B 0.3, not < 0.3 → discarded (3 pixels)
   B: 16 fragments, 13 drawn, 3 rejected.  Draw B first: the same picture.
```


---

## Pitfall: where depth precision goes

A 24-bit depth buffer stores z/w, which crowds its precision toward the **near** plane. The smallest depth step it can tell apart at distance d, near 0.1, far 1000:

```text
   d = 1        0.0000006
   d = 10       0.00006
   d = 100      0.006      (6 mm)
   d = 500      0.149      (15 cm: two walls 10 cm apart flicker)

   push the near plane to 1:    at d = 500 the step becomes 0.015  (ten times finer)
```

**Z-fighting** is two surfaces within one step of each other, trading pixels frame to frame. The fix is the near plane, not the far.


---


## The z-buffer was once too expensive

Catmull described the depth buffer in his 1974 Utah thesis (Straßer, independently, the same year). The idea was simple; the memory was not.

```text
   512 × 512 pixels × 2 bytes of depth        =    524,288 bytes   (1974: an expensive machine's worth)
   1920 × 1080 × 4 bytes (24 depth + 8 stencil) = 8,294,400 bytes   (today: a rounding error)
```

For a decade renderers sorted polygons (the painter's algorithm) or walked scanlines instead. When memory became cheap, the per-pixel test won because it needs **no sorting and no cases**.


---

## Early z: do not shade what will be hidden

<div class="problem-card"><b>The two rectangles</b><p>A: x 1..3, y 1..4, depth 0.3</p><p>B: x 2..5, y 2..5, depth 0.2 + 0.1 (x − 2)</p></div>

The depth test is drawn after the fragment shader, but a fragment that fails it was shaded for nothing. Hardware tests **first** whenever the shader does not write depth or discard.

```text
   the two rectangles:   A then B   28 shaded without early z,   25 with it
                         B then A   28 shaded without,           22 with it

   1920 × 1080, average overdraw 3:
      back to front     6,220,800 fragments shaded
      random order      3,801,600     (1 + ½ + ⅓ = 1.83 per pixel)
      front to back     2,073,600     (one per pixel)
```

Engines sort opaque draws **front to back**, or draw a cheap depth-only pass first so that shading has **zero overdraw**.


---

## Perspective-correct interpolation

<img src="../../textbook/figures/ras-perspective-correct.svg" class="media-shot" style="max-height: 150px;" alt="an edge receding from depth 1 to depth 5 with u from 0 to 1; the screen midpoint lies only a sixth of the way along the edge">

Screen-space weights are linear **on the screen**; attributes are linear **in the world**.

<div class="thm"><span class="tag">Theorem (perspective-correct interpolation)</span>

```text
   a/w and 1/w are linear on the screen:  interpolate both, then  a = (a/w) / (1/w)
```

- a: any attribute (here u); w: the clip-space w, the depth in front of the eye

</div>

```text
   A: x = −1, z = −1, u = 0      B: x = 1, z = −5, u = 1      screen x: −1 → 0.2
   screen midpoint (t = ½, x = −0.4):
      linear      u = 0.5                                     wrong
      1/w  = ½·(1/1) + ½·(1/5) = 0.6      depth 1/0.6 = 1.667
      u/w  = ½·(0/1) + ½·(1/5) = 0.1      u = 0.1 / 0.6 = 0.167
```

The screen's midpoint is a **sixth** of the way along the edge; without the division, a receding texture slides.


---

## Blending: the over operator

A fragment that passes the depth test can be **combined** with what is there instead of replacing it:

<div class="def"><span class="tag">Definition (the over operator, Porter and Duff 1984)</span>

```text
   C = α · Csrc + (1 − α) · Cdst
```

- α (alpha): the new fragment's opacity; Csrc: its color; Cdst: the color already there

</div>

```text
   red at α 0.5 over blue           → (0.5, 0, 0.5)
   green at α 0.5 over that         → (0.25, 0.5, 0.25)
   the two swapped                  → (0.5, 0.25, 0.25)      not commutative: sort back to front
```

**Premultiplied** color stores (αC, α). Filter a texel pair opaque red (1,0,0,1) and transparent (0,0,0,0) halfway, then composite over white:

```text
   straight:       color (0.5, 0, 0), α 0.5  → 0.5·(0.5,0,0) + 0.5·(1,1,1) = (0.75, 0.5, 0.5)   a dark fringe
   premultiplied:  (0.5, 0, 0, 0.5)          → (0.5,0,0) + 0.5·(1,1,1)     = (1, 0.5, 0.5)     correct
```


---

## Premultiplied alpha, pictured

<img src="../../textbook/figures/ras-premultiplied.png" class="media-shot" style="max-height: 300px;" alt="a red disc with a soft edge, magnified and composited over white twice: straight alpha shows a dark fringe, premultiplied alpha a clean edge">

The same soft-edged texture, filtered and composited over white. Straight alpha averages the transparent texels' **black** color into the edge; premultiplied alpha cannot, because a transparent texel's color is already zero.


---


## Transparency without a sort

Sorting per object fails when transparent objects **interpenetrate** or overlap in a cycle. Three standard answers:

- **depth peeling** (Everitt, 2001): render the scene several times, each pass peeling off the next-nearest layer with a second depth test; exact, one pass per layer
- **per-pixel lists**: store every transparent fragment of a pixel in a linked list, sort each list, composite; exact, memory unbounded
- **weighted blended** (McGuire and Bavoil, 2013): replace over with a weighted average that does not depend on order; one pass, approximate


---


## Lines: Bresenham

<img src="../../textbook/figures/ras-bresenham.svg" class="media-shot" style="max-height: 200px;" alt="the line from (0,0) to (7,3) over a pixel grid, the eight chosen pixels filled">

A line from (0, 0) to (7, 3): one pixel per column, and the row steps up when the line has risen past the midpoint. Bresenham (1965) did it with **integers only**:

<div class="def"><span class="tag">Definition (Bresenham's error update)</span>

```text
   err starts at 2·dy − dx                          here −1
   each column:   err ≤ 0 → same row,   err += 2·dy            +6
                  err > 0 → next row,   err += 2·(dy − dx)     −8
```

- dx, dy: the run and the rise (7 and 3); err: twice the line's height above the midpoint, times dx

</div>


---


## Bresenham, column by column

<div class="problem-card"><b>The line</b><p>(0, 0) to (7, 3); err starts at −1</p><p>err ≤ 0: same row, err += 6</p><p>err > 0: next row, err −= 8</p></div>

| x | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 |
| - | - | - | - | - | - | - | - | - |
| y | 0 | 0 | 1 | 1 | 2 | 2 | 3 | 3 |
| err at x: decides the row of x + 1 | −1 | 5 | −3 | 3 | −5 | 1 | −7 | −1 |

Eight pixels, no multiplication, no division, no floating point. The line is **aliased** by construction: each column is all or nothing, which the antialiasing topic fixes with Wu's method.


---

## The GPU pipeline

| stage | does | where it was taught |
| ----- | ---- | ------------------- |
| vertex shader | the model, view and projection matrices M, V, P per vertex; outputs clip coordinates | affine, scene graphs, viewing |
| clip, divide, viewport | near-plane clip, ÷w, to pixels; cull by the twice-area sign | viewing, here |
| rasterize | setup, edge functions, tie rule, barycentric, ÷w interpolation | here |
| fragment shader | per covered sample: texture lookups, lighting | texture mapping, illumination |
| depth test, blend | z compare (early when possible), over | here |


---

## Deferred shading: light the G-buffer

Forward shading lights every fragment, including the ones later overwritten. **Deferred** shading draws the geometry first into a **G-buffer** (normal, albedo, depth, roughness per pixel), then lights each pixel once.

```text
   1920 × 1080, 16 bytes per pixel               G-buffer 33.2 MB
   100 lights, overdraw 3:
      forward:          622,080,000 light evaluations
      deferred:         207,360,000        (one surface per pixel)
      tiled deferred:    16,588,800        (only the 8 lights that reach each 16×16 tile)
```


---


## Tile-based GPUs: keep the tile on chip

Most phone GPUs render in two passes:

1. **bin**: transform every triangle and record which screen **tiles** (16×16 or 32×32 pixels) it touches
2. **render each tile** in fast on-chip memory: all its triangles, depth test, blending; then write the finished tile to main memory **once**

Main-memory traffic, not arithmetic, is what costs power on a phone. A tile renderer never reads or writes depth to main memory at all.


---

## The budget

```text
   60 frames per second                   16.67 ms per frame
   1920 × 1080                            2,073,600 pixels
   pixels per second                      124,416,000
   time per pixel, if one core did it     8 ns
```

Eight nanoseconds is a few dozen instructions on one core. The GPU meets the budget by running **thousands** of pixels at once, and every technique in this topic (setup once, three additions per pixel, early z, no overdraw) exists to keep the per-pixel work small.


---

## The frame loop: two buffers and vsync

<img src="../../textbook/figures/ras-frame-loop.svg" class="media-shot" style="max-height: 200px;" alt="a timeline of display refreshes every 16.67 ms, with frames rendered into a back buffer and swapped at refresh boundaries">

The GPU draws into a **back buffer** while the display scans out the **front** one; at a refresh they **swap**. With vsync (vertical synchronization), a swap waits for the next refresh:

```text
   frame takes 16 ms   → shown at the next refresh: 60 fps
   frame takes 17 ms   → misses it, waits:  shown after 33.3 ms, 30 fps for that frame
   without vsync       → swap mid-scan: tearing, the top and bottom from different frames
```


---


## Varyings in GLSL: how each attribute interpolates

```glsl
// vertex shader; attributes uv, materialId, fade, position; uniforms M, V, P
out vec2 vUV;                        // smooth (the default): perspective-correct
flat out int vMaterial;              // flat: one vertex's value for the whole triangle
noperspective out float vFade;       // linear on the screen, no ÷w
void main() {                        // runs once per vertex
  vUV = uv;                          // pass the vertex's UV on
  vMaterial = materialId;            // its material number, an integer
  vFade = fade;                      // its fade value
  gl_Position = P * V * M * vec4(position, 1.0);   // clip coordinates
}

// fragment shader: the same names, already interpolated at this pixel
in vec2 vUV;                         // blended with the ÷w correction
flat in int vMaterial;               // the provoking (by default, last) vertex's value
noperspective in float vFade;        // blended linearly on the screen
```

The rasterizer's three weights, the ÷w correction and the tie rule all happen between these two programs, in hardware.

