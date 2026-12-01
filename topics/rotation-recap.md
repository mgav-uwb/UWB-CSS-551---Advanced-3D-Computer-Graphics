<!--
  CSS 551 · TOPIC DECK: Rotation, from 2D to Rodrigues, Euler angles, quaternions (~45 min, 39 slides).
  A topic is a reusable stretch of slides that a lecture page mounts as one
  <section data-markdown="../../topics/rotation-recap.md"> among others; it carries no
  logistics (no title, homework, wrap) and no "Part N" numbering.
  Lectures compose topics in their index.html; see lectures/README.md and topics/README.md.

  TEACHES (a slower second pass, for a room that needs the linear algebra rebuilt; 3x3 only, no
  homogeneous coordinates): what a rotation keeps; the 2D rotation derived from the angle-sum
  identities; Sung's worked (8, 4) by 45 degrees and the whole rectangle turned; the columns are where
  the axes land; the three axis rotations as 3x3 matrices; orthonormal columns, determinant +1, the
  transpose as inverse; order matters (two quarter turns on (1, 0, 0)); Rodrigues' formula derived in
  five steps (split, the along part stays, a second axis w = n x v, the 2D turn in the plane, add back
  and simplify), three checks, a tilted-axis example that ties back to the two quarter turns, the
  matrix form, the code in both tracks, the demo; Euler angles (yaw, pitch, roll; three turns in a row;
  Unity's and three.js's orders; gimbals and the lock; what locks: the angles, not the airplane);
  quaternions as rules, not derived (Hamilton's rules, the product as a dot and a cross, the rotation
  quaternion with the half angle stated, conjugate and inverse, the sandwich worked by hand,
  composition, unit length and the sign, slerp, the API in both tracks); one rotation, five definitions.
  RELATION to rotation-quaternions.md (the L04 topic, unchanged): this deck reuses its figures, demos and
  numbers; it drops the complex-number bridge and the half-angle derivation ("why the half angle", the
  half-angle demo), and adds the 2D derivation from the trig identities, Sung's two figures, the
  step-by-step Rodrigues derivation, the tilted-axis example, the K-matrix form and the Rodrigues code.
  NEEDS:   the linear-algebra recap topic (the projection split, the cross product, the angle-sum link);
           mount it after that topic.
  DEMOS:   axis-angle (angle,rodrigues), euler-gimbal (x,y,z,order,wiggle,own), quat-slerp
           (t,endAngle,method,flip,play,arc), rotation-ways (modes,mirror); all full-slide (demo-full),
           registry slugs, embeds copied from rotation-quaternions.md.
  NUMBERS: recomputed by node on 2026-10-20 against lib/core/xform.js (axisAngleMatrix,
           quatFromAxisAngle), lib/core/rot-reps.js (quatMul, quatConj, quatRotate, quatToAxisAngle,
           slerp, eulerMatrix) and lib/vendor/three.module.js (applyAxisAngle, setFromAxisAngle,
           multiply, premultiply, applyQuaternion, slerpQuaternions, Euler 'YXZ'); the rest are the
           L04 topic's numbers (textbook/figures/numbers-foundations.json, key rot).
  FIGURES: ../../textbook/figures/rot-*.svg (tools/gen-textbook-figures-foundations.mjs and
           tools/gen-textbook-figures-rotation-intuition.mjs); ../../topics/media/css451/sung-ch08-s18.webp
           and sung-ch08-s20.webp (slides 18 and 20 of Kelvin Sung's CSS 451 Chapter 8 deck, recovered
           in old/CSS-451/html-recovered/slides/).
  READING: ../../textbook/rotation.html.
  2026-10-22: display formulas typeset with MathJax (lib/deck-math.js); the ASCII form kept as each block's aria-label.
  SOURCE:  derived 2026-10-20 from rotation-quaternions.md (L04) and Sung's CSS 451 Chapter 8 slides
           (Sung, Shirley, Baer, Essentials of Interactive Computer Graphics).

  SIMPLIFIED 2026-10-20 (Marcel: first linear algebra for most of the room): cut the orthonormal-columns and
  determinant slide, Rodrigues as a matrix, and the slerp/nlerp/long-way demo; the Euler table names the engine's
  product and its gimbal rings (the two readings in the note). 36 slides, ~41 min.
  EDIT 2026-11-30 FOLLOWABLE SLIDES (playbook v1.6 section 3b; AU26/planning/course-wide-todo.md): the running example
  (v, n, theta) stated on the plan slide and carried on a problem card through steps 1 to 5; every line of slide code
  commented (Rodrigues, the two-API slide with named axes); phi, theta and capital omega named; the lock table's
  header names what it counts; ties named (storage order x, y, z, w against w-first texts; Unity's Euler order).
  Formula cards (section 3b.7): the axis rotations, Rodrigues' formula (step 5), the quaternion, its product, the
  quaternion of a rotation, the conjugate, composition; worked numbers stay outside the cards.
  reveal.js: FLAT (every slide a top-level "---" section, never "--"). Notes
  follow "Note:". Display math is a raw <div class="tex"> block typeset by MathJax
  (lib/deck-math.js; TeX inside, ASCII as aria-label, no blank line inside); tables stay
  fenced ```text. Never two "_" on one markdown line outside a code fence;
  backtick names with underscores. No <small> on math. Paths are relative to the
  lecture page that mounts this topic (lectures/LNN-slug/index.html).
-->

### Rotation: from 2D to Rodrigues, Euler angles, quaternions

<small>(~41 min) · reading: <a href="../../textbook/rotation.html">Rotation</a></small>


---

### Rotation matrices, a review

<small>(~9 min)</small>


---

## What a rotation must preserve

<img src="../../textbook/figures/rot-preserve.svg" alt="an F shape rotated keeps its lengths, its angles and its handedness; sheared, its lengths and angles change; mirrored, it turns over" style="height:250px">

A rotation keeps a rigid body rigid:

- **lengths** stay
- **angles** stay
- **handedness** stays (no mirror image)
- the **origin** stays put


---

## Rotating a point in 2D: the angle-sum identities

<img src="../../textbook/figures/rot-2d.svg" alt="the point (2, 1) rotated by 30 degrees about the origin lands at (1.232, 1.866); its length stays 2.236" style="height:165px">

<div class="tex" style="font-size:0.74em" role="img" aria-label="a point at radius r and angle φ:        x = r cos φ             y = r sin φ
turn it by θ, so its angle is φ + θ:    x' = r cos(φ + θ)       y' = r sin(φ + θ)
the angle sums:    cos(φ + θ) = cos φ cos θ − sin φ sin θ
                   sin(φ + θ) = sin φ cos θ + cos φ sin θ
multiply by r:     x' = x cos θ − y sin θ
                   y' = x sin θ + y cos θ">
\[
\begin{aligned}
\text{a point at radius } r \text{ and angle } \varphi\text{:} &\quad x = r\cos\varphi, \qquad y = r\sin\varphi \\
\text{turn it by } \theta\text{, so its angle is } \varphi + \theta\text{:} &\quad x' = r\cos(\varphi + \theta), \qquad y' = r\sin(\varphi + \theta) \\
\text{the angle sums:} &\quad \cos(\varphi + \theta) = \cos\varphi\cos\theta - \sin\varphi\sin\theta \\
&\quad \sin(\varphi + \theta) = \sin\varphi\cos\theta + \cos\varphi\sin\theta \\
\text{multiply by } r\text{:} &\quad x' = x\cos\theta - y\sin\theta \\
&\quad y' = x\sin\theta + y\cos\theta
\end{aligned}
\]
</div>

φ (phi): the point's angle; θ (theta): the turn. Positive θ turns counter-clockwise, x toward y. The identities: [trig cheat sheet](../../reference/trig-cheat-sheet.html), Sum and difference.


---

## Worked: (8, 4) turned by 45°

<img src="../../topics/media/css451/sung-ch08-s18.webp" alt="the operator R(45 degrees) turns the vertex (8, 4) to (2.83, 8.49) along a circle about the origin" style="height:340px">
<span class="credit">K. Sung, CSS 451 slides, ch. 8 (Sung, Shirley, Baer, Essentials of Interactive Computer Graphics)</span>

<div class="tex" style="font-size:0.7em" role="img" aria-label="x' = 8 cos 45° − 4 sin 45° = (8 − 4)(0.7071) = 2.828       length before: √(8² + 4²) = 8.944
y' = 8 sin 45° + 4 cos 45° = (8 + 4)(0.7071) = 8.485       length after:  √(2.828² + 8.485²) = 8.944">
\[
\begin{aligned}
x' &= 8\cos 45^\circ - 4\sin 45^\circ = (8 - 4)(0.7071) = 2.828 \\
y' &= 8\sin 45^\circ + 4\cos 45^\circ = (8 + 4)(0.7071) = 8.485 \\
&\text{length before: } \sqrt{8^2 + 4^2} = 8.944, \quad \text{after: } \sqrt{2.828^2 + 8.485^2} = 8.944
\end{aligned}
\]
</div>


---

## Rotate every vertex: the whole object turns

<img src="../../topics/media/css451/sung-ch08-s20.webp" alt="a rectangle with corners (5, 2), (8, 2), (8, 4), (5, 4) rotated by 45 degrees about the origin" style="height:340px">
<span class="credit">K. Sung, CSS 451 slides, ch. 8 (Sung, Shirley, Baer, Essentials of Interactive Computer Graphics)</span>

The same `R(45°)` on each corner: `(5, 2)` → `(2.121, 4.950)` and `(8, 2)` → `(4.243, 7.071)`. The bottom edge is 3 long before and after.


---

## The columns are where the axes go

<img src="../../textbook/figures/rot-columns-2d.svg" alt="the x and y axes land at the two columns of R(30 degrees); the point (2, 1) lands at 2 times column 0 plus 1 times column 1; the unit square lands on a unit square" style="height:300px">

`M (x, y) = x · column 0 + y · column 1`: feed `(1, 0)` and out comes column 0, where the x axis lands. **A rotation matrix is its rotated axes, stacked as columns.**


---

## Three axis rotations in 3D

<div class="def"><span class="tag">Definition (rotation about z, x and y by θ)</span>
<div class="tex" role="img" aria-label="           [ cos θ   −sin θ    0 ]
  R_z(θ) = [ sin θ    cos θ    0 ]        turns x toward y
           [   0        0      1 ]
           [ 1     0        0    ]
  R_x(θ) = [ 0   cos θ   −sin θ  ]        turns y toward z
           [ 0   sin θ    cos θ  ]
           [  cos θ   0   sin θ ]
  R_y(θ) = [    0     1     0   ]        turns z toward x, so x tips toward −z
           [ −sin θ   0   cos θ ]">
\[
\begin{aligned}
R_z(\theta) &= \begin{bmatrix} \cos\theta & -\sin\theta & 0 \\ \sin\theta & \cos\theta & 0 \\ 0 & 0 & 1 \end{bmatrix} && \text{turns } x \text{ toward } y \\[4pt]
R_x(\theta) &= \begin{bmatrix} 1 & 0 & 0 \\ 0 & \cos\theta & -\sin\theta \\ 0 & \sin\theta & \cos\theta \end{bmatrix} && \text{turns } y \text{ toward } z \\[4pt]
R_y(\theta) &= \begin{bmatrix} \cos\theta & 0 & \sin\theta \\ 0 & 1 & 0 \\ -\sin\theta & 0 & \cos\theta \end{bmatrix} && \text{turns } z \text{ toward } x\text{, so } x \text{ tips toward } {-z}
\end{aligned}
\]
</div>
</div>

- each is the 2D rotation, placed in the plane across its axis
- the axis's own row and column are 0 except a 1 on the diagonal: that axis does not move
- `R_y` looks flipped (`+sin θ` top right) because its plane is read z, then x


---

## Order matters: two quarter turns

<img src="../../textbook/figures/rot-noncommute.svg" alt="an airplane turned 90 degrees about x then 90 about y, and 90 about y then 90 about x: the final poses differ" style="height:230px">

<div class="tex" role="img" aria-label="R_x(90°) = [ 1 0  0 ]     R_y(90°) = [  0 0 1 ]
           [ 0 0 −1 ]                [  0 1 0 ]
           [ 0 1  0 ]                [ −1 0 0 ]
R_x(90°) R_y(90°) (1, 0, 0):    R_y first: (0, 0, −1),    then R_x: (0, 1, 0)
R_y(90°) R_x(90°) (1, 0, 0):    R_x first: (1, 0, 0),     then R_y: (0, 0, −1)">
\[
R_x(90^\circ) = \begin{bmatrix} 1 & 0 & 0 \\ 0 & 0 & -1 \\ 0 & 1 & 0 \end{bmatrix} \qquad R_y(90^\circ) = \begin{bmatrix} 0 & 0 & 1 \\ 0 & 1 & 0 \\ -1 & 0 & 0 \end{bmatrix}
\]
\[
\begin{aligned}
R_x(90^\circ)\,R_y(90^\circ)\,(1, 0, 0)\text{:} &\quad R_y \text{ first: } (0, 0, {-1}), \qquad \text{then } R_x\text{: } (0, 1, 0) \\
R_y(90^\circ)\,R_x(90^\circ)\,(1, 0, 0)\text{:} &\quad R_x \text{ first: } (1, 0, 0), \qquad \text{then } R_y\text{: } (0, 0, {-1})
\end{aligned}
\]
</div>

In `R2 R1 v` the **rightmost** matrix acts first. 2D turns commute (the angles add); 3D turns about different axes do not.


---

### Rodrigues' formula, step by step

<small>(~12 min)</small>


---

## Turn about any axis: the plan

<img src="../../textbook/figures/rot-rodrigues.svg" alt="v split into a frozen part along the axis n and a turning part across it" style="height:200px">

Turn `v` by `θ` about a **unit** axis `n` (right-hand rule: thumb along `n`, the fingers curl with the turn). The running example: `v = (1, 0.6, 0.3)`, `n = (0, 1, 0)`, `θ = 30°`.

1. split `v` into a part **along** `n` and a part **across** `n`
2. the along part does not move
3. build a second axis in the plane across `n`
4. turn the across part in that plane, exactly as in 2D
5. add the two parts back


---

## Step 1: split v along and across the axis

<div class="tex" style="font-size:0.7em" role="img" aria-label="v-par  = (v · n) n          the projection of v onto the unit axis: the along part
v-perp = v − v-par          what is left: the across part, perpendicular to n
v · n  = 1(0) + 0.6(1) + 0.3(0) = 0.6
v-par  = 0.6 (0, 1, 0) = (0, 0.6, 0)
v-perp = (1, 0.6, 0.3) − (0, 0.6, 0) = (1, 0, 0.3)          check: v-perp · n = 0">
\[
\begin{aligned}
v_\parallel &= (v \cdot n)\, n && \text{the projection of } v \text{ onto the unit axis: the along part} \\
v_\perp &= v - v_\parallel && \text{what is left: the across part, perpendicular to } n
\end{aligned}
\]
\[
\begin{aligned}
v \cdot n &= 1(0) + 0.6(1) + 0.3(0) = 0.6 \\
v_\parallel &= 0.6\,(0, 1, 0) = (0, 0.6, 0) \\
v_\perp &= (1, 0.6, 0.3) - (0, 0.6, 0) = (1, 0, 0.3) && \text{check: } v_\perp \cdot n = 0
\end{aligned}
\]
</div>

<div class="problem-card"><b>The example</b><p>v = (1, 0.6, 0.3)</p><p>n = (0, 1, 0), θ = 30°</p></div>

- **step 2**: `v-par` lies on the axis, and points on the axis do not move: `v-par` stays `(0, 0.6, 0)`


---

## Step 3: a second axis in the turning plane, w = n × v

<div class="tex" style="font-size:0.7em" role="img" aria-label="w = n × v = (1·0.3 − 0·0.6,  0·1 − 0·0.3,  0·0.6 − 1·1) = (0.3, 0, −1)
why n × v and n × v-perp are the same:   n × v = n × v-par + n × v-perp = 0 + n × v-perp
w is perpendicular to n and to v-perp:   w · n = 0          w · v-perp = 0.3(1) + 0 + (−1)(0.3) = 0
w is as long as v-perp:                  |w| = |n| |v-perp| sin 90° = |v-perp| = 1.044">
\[
w = n \times v = (1 \cdot 0.3 - 0 \cdot 0.6,\ \ 0 \cdot 1 - 0 \cdot 0.3,\ \ 0 \cdot 0.6 - 1 \cdot 1) = (0.3, 0, {-1})
\]
\[
\begin{aligned}
&\text{why } n \times v \text{ and } n \times v_\perp \text{ are the same: } \ n \times v = n \times v_\parallel + n \times v_\perp = 0 + n \times v_\perp \\
&w \text{ is perpendicular to } n \text{ and to } v_\perp\text{: } \ w \cdot n = 0, \quad w \cdot v_\perp = 0.3(1) + 0 + ({-1})(0.3) = 0 \\
&w \text{ is as long as } v_\perp\text{: } \ |w| = |n|\,|v_\perp| \sin 90^\circ = |v_\perp| = 1.044
\end{aligned}
\]
</div>

<div class="problem-card"><b>The example</b><p>v = (1, 0.6, 0.3)</p><p>n = (0, 1, 0), θ = 30°</p></div>

`v-perp` and `w`: two perpendicular arrows of the **same length**, both across `n`. They are the x and y axes of a little 2D picture.


---

## Step 4: turn inside the plane, as in 2D

<div class="problem-card"><b>The example</b><p>v = (1, 0.6, 0.3)</p><p>n = (0, 1, 0), θ = 30°</p></div>

<img src="../../textbook/figures/rot-rodrigues-plane.svg" alt="left: v, its frozen part along n, its turning part and w on the circle across the axis; right: that plane seen from the tip of n, where the turn is the 2D rotation by 30 degrees" style="height:270px">

In 2D, the x axis turned by θ is `cos θ (1, 0) + sin θ (0, 1)`. In the plane, `v-perp` plays x and `w` plays y:

<div class="tex" role="img" aria-label="v-perp' = cos θ v-perp + sin θ w = 0.866 (1, 0, 0.3) + 0.5 (0.3, 0, −1) = (1.016, 0, −0.240)">
\[
v_\perp' = \cos\theta\, v_\perp + \sin\theta\, w = 0.866\,(1, 0, 0.3) + 0.5\,(0.3, 0, {-1}) = (1.016, 0, {-0.240})
\]
</div>


---

## Step 5: add back, then simplify

<div class="tex" style="font-size:0.7em" role="img" aria-label="v' = v-par + v-perp'
   = (v · n) n  +  cos θ (v − (v · n) n)  +  sin θ (n × v)          substitute v-perp and w
   = cos θ v  +  (1 − cos θ)(v · n) n  +  sin θ (n × v)              collect the (v · n) n terms
worked:  v' = (0, 0.6, 0) + (1.016, 0, −0.240) = (1.016, 0.6, −0.240)
the library's R_y(30°) v = (1.016, 0.6, −0.240)">
\[
\begin{aligned}
v' &= v_\parallel + v_\perp' \\
   &= (v \cdot n)\, n + \cos\theta\, \big(v - (v \cdot n)\, n\big) + \sin\theta\, (n \times v) && \text{substitute } v_\perp \text{ and } w \\
   &= \cos\theta\, v + (1 - \cos\theta)(v \cdot n)\, n + \sin\theta\, (n \times v) && \text{collect the } (v \cdot n)\, n \text{ terms}
\end{aligned}
\]
\[
\text{worked: } v' = (0, 0.6, 0) + (1.016, 0, {-0.240}) = (1.016, 0.6, {-0.240}) = R_y(30^\circ)\, v
\]
</div>

<div class="problem-card"><b>The example</b><p>v = (1, 0.6, 0.3)</p><p>n = (0, 1, 0), θ = 30°</p></div>

<div class="thm"><span class="tag">Theorem (Rodrigues' rotation formula)</span>
<div class="tex" role="img" aria-label="v' = cos θ v + (1 − cos θ)(v · n) n + sin θ (n × v)">
\[ v' = \cos\theta\, v + (1 - \cos\theta)(v \cdot n)\, n + \sin\theta\, (n \times v) \]
</div>

- `n`: the unit axis; `θ`: the angle; one dot, one cross, three scalings, no matrix

</div>


---

## Three checks

<div class="tex" style="font-size:0.74em" role="img" aria-label="θ = 0:          cos 0 = 1, sin 0 = 0
                v' = v + 0 + 0 = v                                   no turn, no change
v along n:      v = a n,  so n × v = 0  and  (v · n) n = v
                v' = cos θ v + (1 − cos θ) v + 0 = v                  the axis stays put
n = (0, 0, 1):  v · n = z,   n × v = (−y, x, 0)
                v' = (x cos θ − y sin θ,  x sin θ + y cos θ,  z)      the rows of R_z(θ)">
\[
\begin{aligned}
\theta = 0\text{:} &\quad \cos 0 = 1, \ \sin 0 = 0 \\
&\quad v' = v + 0 + 0 = v && \text{no turn, no change} \\
v \text{ along } n\text{:} &\quad v = a\,n, \text{ so } n \times v = 0 \text{ and } (v \cdot n)\, n = v \\
&\quad v' = \cos\theta\, v + (1 - \cos\theta)\, v + 0 = v && \text{the axis stays put} \\
n = (0, 0, 1)\text{:} &\quad v \cdot n = z, \qquad n \times v = ({-y}, x, 0) \\
&\quad v' = (x\cos\theta - y\sin\theta,\ \ x\sin\theta + y\cos\theta,\ \ z) && \text{the rows of } R_z(\theta)
\end{aligned}
\]
</div>


---

## Worked: a tilted axis

`n = (1, 1, 1)/√3 = (0.577, 0.577, 0.577)`, `θ = 120°` (cos θ = −0.5, sin θ = 0.866, 1 − cos θ = 1.5), `v = (1, 0, 0)`:

<div class="tex" style="font-size:0.74em" role="img" aria-label="v · n = 0.577          (v · n) n = (0.333, 0.333, 0.333)          n × v = (0, 0.577, −0.577)
v' = −0.5 (1, 0, 0)  +  1.5 (0.333, 0.333, 0.333)  +  0.866 (0, 0.577, −0.577)
   = (−0.5 + 0.5 + 0,   0 + 0.5 + 0.5,   0 + 0.5 − 0.5) = (0, 1, 0)">
\[
v \cdot n = 0.577, \qquad (v \cdot n)\, n = (0.333, 0.333, 0.333), \qquad n \times v = (0, 0.577, {-0.577})
\]
\[
\begin{aligned}
v' &= {-0.5}\,(1, 0, 0) + 1.5\,(0.333, 0.333, 0.333) + 0.866\,(0, 0.577, {-0.577}) \\
&= ({-0.5} + 0.5 + 0,\ \ 0 + 0.5 + 0.5,\ \ 0 + 0.5 - 0.5) = (0, 1, 0)
\end{aligned}
\]
</div>

- the same turn sends y to z and z to x: it **cycles the three axes**
- it is the matrix `R_x(90°) R_y(90°)` of the order slide: two quarter turns are one 120° turn about the diagonal


---

## Real code: Rodrigues, both tracks

<div class="code-tabs">

```csharp
// turn v by angleDeg degrees about the unit axis n
static Vector3 RotateAboutAxis(Vector3 v, Vector3 n, float angleDeg)
{
    float theta = angleDeg * Mathf.Deg2Rad;   // degrees to radians
    float c = Mathf.Cos(theta);               // cos θ
    float s = Mathf.Sin(theta);               // sin θ
    Vector3 along = Vector3.Dot(v, n) * n;    // steps 1 and 2: stays
    Vector3 across = v - along;               // turns
    Vector3 w = Vector3.Cross(n, v);          // step 3: the second axis
    return along + c * across + s * w;        // steps 4 and 5: new vectors, v unchanged
}
// check: Quaternion.AngleAxis(angleDeg, n) * v gives the same vector
```

```javascript
// turn v by angle radians about the unit axis n (THREE.Vector3s)
function rotateAboutAxis(v, n, angle) {
  const c = Math.cos(angle);                            // cos θ
  const s = Math.sin(angle);                            // sin θ
  const along = n.clone().multiplyScalar(v.dot(n));     // steps 1 and 2: stays
  const across = v.clone().sub(along);                  // turns
  const w = new THREE.Vector3().crossVectors(n, v);     // step 3: the second axis
  across.multiplyScalar(c);                             // in place: c times across
  w.multiplyScalar(s);                                  // in place: s times w
  return along.add(across).add(w);                      // steps 4 and 5, summed into along
}
// check: v.clone().applyAxisAngle(n, angle) gives the same vector
```

</div>


---

<!-- .slide: class="demo-full" -->

## Rodrigues, live

<div class="cockpit" data-demo="axis-angle" data-controls="angle,rodrigues"><pre class="viz-fallback">  v = (1, 0.6, 0.3) about n = (0, 1, 0):
     v·n = 0.6     v-par = (0, 0.6, 0)     v-perp = (1, 0, 0.3)     w = n × v = (0.3, 0, -1)
  -- angle 30 deg ----------------------------------------------
     v' = cos θ v + (1 - cos θ)(v·n) n + sin θ (n × v) = (1.016, 0.6, -0.240)
     v' sweeps a circle of radius |v-perp| = 1.044 at height v·n = 0.6</pre></div>


---

### Euler angles and gimbal lock

<small>(~8 min)</small>


---

## Yaw, pitch, roll

<img src="../../textbook/figures/rot-yaw-pitch-roll.svg" alt="a Cessna 208 model with its three body axes: yaw about up, pitch about the wing axis, roll about the forward axis" style="height:370px">

- **yaw**: turn about the **up** axis (look left or right): Unity's `y`
- **pitch**: turn about the **side** (wing) axis (nose up or down): Unity's `x`
- **roll**: turn about the **forward** axis (bank the wings): Unity's `z`


---

## Euler angles: three turns in a row

<img src="../../textbook/figures/rot-euler-steps.svg" alt="Unity's Euler angles (20, 45, 10) built as roll 10 degrees about z, then pitch 20 about x, then yaw 45 about y, each about the fixed world axis" style="height:210px">

| engine | the three numbers build | the gimbal rings, outside in |
| --- | --- | --- |
| Unity, `Quaternion.Euler(x, y, z)` | `R_y R_x R_z` | y, x, z |
| three.js, default order `'XYZ'` | `R_x R_y R_z` | x, y, z |

The order is a convention: (20, 45, 10) under the two orders gives poses 15.2° apart.


---

## A gimbal is a ring on two pins

<img src="../../textbook/figures/rot-gimbal.svg" alt="a Cessna 208 model pitched 30 and 90 degrees: at 90 degrees, nose straight down, the inner and outer rotation axes coincide" style="height:260px">

A **gimbal** turns about the line through its two pins. Nest three: three Euler angles. Unity: `Y` outer, `X` middle, `Z` inner. The outer axis is fixed to the **world**; the inner axis is fixed to the **airplane** (its nose), so the middle turn carries it:

<div class="tex" style="font-size:0.66em" role="img" aria-label="R_x(x) ẑ = (0, -sin x, cos x)     (the outer turn y spins both together, so take y = 0)
x = 30°:  (0, -0.5, 0.866)        60° from ŷ: a distinct direction
x = 90°:  (0, -1, 0)              along ŷ: the airplane's nose axis lies on the world's ŷ">
\[
\begin{aligned}
R_x(x)\,\hat z &= (0, {-\sin x}, \cos x) && \text{(the outer turn } y \text{ spins both together, so take } y = 0\text{)} \\
x = 30^\circ\text{:} &\quad (0, {-0.5}, 0.866) && 60^\circ \text{ from } \hat y\text{: a distinct direction} \\
x = 90^\circ\text{:} &\quad (0, {-1}, 0) && \text{along } \hat y\text{: the airplane's nose axis lies on the world's } \hat y
\end{aligned}
\]
</div>


---

<!-- .slide: class="demo-full" -->

## Gimbal lock, live

<div class="cockpit" data-demo="euler-gimbal" data-controls="x,y,z,order,wiggle,own"><pre class="viz-fallback">  Unity order: outer Y (yaw), middle X (pitch), inner Z (roll)
  -- (x, y, z) = (20, 45, 10) --  x lands at (0.738, 0.163, -0.654)
                         inner axis 70° from the outer axis
  -- (x, y, z) = (90, 45, 10) --  inner axis = outer axis: LOCKED
                         wiggle outer and wiggle inner swing the airplane about the same axis (opposite senses)
  -- (x, y, z) = (89, 0, 0), turn the airplane 1° about its own fin axis --
                         the angles move by x -0.41°, y +45.00°, z +45.00°</pre></div>


---

## What locks: the angles, not the airplane

Turning the airplane about its own axes always works. What fails is **reading the pose back as three angles**. Turn it 1° about its own fin axis; Unity's angles move by:

```text
pitch x      y moves   z moves
  20°        1.06°     0.36°
  60°        2.00°     1.73°
  80°        5.74°     5.65°
  89°        45°       45°
```

- Euler angles are like longitude: at the pole, one small step can change it by 90°
- engines **store** quaternions (no nested axes to line up) and **show** Euler angles

> "How about sending me a fourth gimbal for Christmas?"

<small>Michael Collins, Apollo 11, when Houston warned that the guidance platform was near lock; air-to-ground transcript, 1969.</small>


---

### Quaternions: the rules

<small>(~11 min)</small>


---

## What a quaternion is

Four numbers, written with three imaginary units:

<div class="def"><span class="tag">Definition (quaternion)</span>
<div class="tex" role="img" aria-label="q = w + x i + y j + z k          stored as (x, y, z, w) in Unity and three.js
w: the scalar part               (x, y, z): the vector part, written qv">
\[
\begin{aligned}
q &= w + x\,i + y\,j + z\,k && \text{stored as } (x, y, z, w) \text{ in Unity and three.js} \\
w&\text{: the scalar part} && (x, y, z)\text{: the vector part, written } q_v
\end{aligned}
\]
</div>
</div>

Some texts write `(w, x, y, z)`; this course and both engines store `(x, y, z, w)`. Hamilton's rules for the units, carved into Broom Bridge, Dublin, on 16 October 1843:

<div class="tex" role="img" aria-label="i² = j² = k² = ijk = −1
ij = k     jk = i     ki = j
ji = −k    kj = −i    ik = −j          the order matters: ij ≠ ji">
\[
\begin{aligned}
& i^2 = j^2 = k^2 = ijk = -1 \\
& ij = k \qquad jk = i \qquad ki = j \\
& ji = -k \qquad kj = -i \qquad ik = -j && \text{the order matters: } ij \ne ji
\end{aligned}
\]
</div>


---

## The product: a dot and a cross

With `q = (qv, qw)` and `r = (rv, rw)`, the rules multiply out to:

<div class="def"><span class="tag">Definition (quaternion product)</span>
<div class="tex" role="img" aria-label="q r = ( qw rv + rw qv + qv × rv ,    qw rw − qv · rv )
        vector part                   scalar part">
\[
q\,r = \Big(\underbrace{q_w r_v + r_w q_v + q_v \times r_v}_{\text{vector part}},\ \ \underbrace{q_w r_w - q_v \cdot r_v}_{\text{scalar part}}\Big)
\]
</div>
</div>

Worked, `i j` with `i = (1, 0, 0, 0)` and `j = (0, 1, 0, 0)`: vector `0 + 0 + (1, 0, 0) × (0, 1, 0) = (0, 0, 1)`, scalar `0 − 0 = 0`, so `i j = (0, 0, 1, 0) = k`; swap the factors and the cross flips: `j i = −k`.

- the **dot** and the **cross** of the vector parts, plus scalings
- only the cross term changes when the order changes: `q r ≠ r q` in general


---

## A rotation as a quaternion

The rule: a turn by `θ` about the unit axis `n` is the quaternion

<div class="def"><span class="tag">Definition (the quaternion of a rotation)</span>
<div class="tex" role="img" aria-label="q = ( sin(θ/2) n ,  cos(θ/2) )          the half angle">
\[
q = \big(\sin(\theta/2)\, n,\ \ \cos(\theta/2)\big) \qquad \text{the half angle}
\]
</div>

- `n`: the unit axis; `θ`: the angle; unit length: `sin²(θ/2) + cos²(θ/2) = 1`

</div>

- no turn (`θ = 0`): `q = (0, 0, 0, 1)`, the **identity** quaternion

<div class="tex" role="img" aria-label="90° about z:   half angle 45°:   q = (0, 0, 0.7071, 0.7071)
30° about y:   half angle 15°:   q = (0, 0.259, 0, 0.966)            0.259² + 0.966² = 1
90° about x:   q = (0.7071, 0, 0, 0.7071)        90° about y:   q = (0, 0.7071, 0, 0.7071)">
\[
\begin{aligned}
90^\circ \text{ about } z\text{, half angle } 45^\circ\text{:} &\quad q = (0, 0, 0.7071, 0.7071) \\
30^\circ \text{ about } y\text{, half angle } 15^\circ\text{:} &\quad q = (0, 0.259, 0, 0.966) && 0.259^2 + 0.966^2 = 1 \\
90^\circ \text{ about } x\text{:} &\quad q = (0.7071, 0, 0, 0.7071) \\
90^\circ \text{ about } y\text{:} &\quad q = (0, 0.7071, 0, 0.7071)
\end{aligned}
\]
</div>


---

## Conjugate and inverse

<div class="def"><span class="tag">Definition (conjugate)</span>
<div class="tex" role="img" aria-label="q* = (−x, −y, −z, w)          the conjugate: flip the vector part
q q* = (0, 0, 0, 1)            for a unit q: the conjugate is the inverse">
\[
\begin{aligned}
q^* &= ({-x}, {-y}, {-z}, w) && \text{the conjugate: flip the vector part} \\
q\,q^* &= (0, 0, 0, 1) && \text{for a unit } q\text{: the conjugate is the inverse}
\end{aligned}
\]
</div>
</div>

Worked, 90° about z: `q* = (0, 0, −0.7071, 0.7071)`, the turn by −90° about z. With the product rule: vector `0.7071 (0, 0, −0.7071) + 0.7071 (0, 0, 0.7071) + 0 = 0`, scalar `0.7071² + 0.7071² = 1`.

- undoing a rotation costs one sign flip


---

## Rotate a vector: the sandwich, by hand

The rule: write the vector as a quaternion with zero scalar part, `(v, 0)`, and multiply on both sides:

<div class="tex" style="font-size:0.66em" role="img" aria-label="v' = q (v, 0) q*
q = 90° about z = (0, 0, 0.7071, 0.7071),   v = (1, 0, 0)
q (v, 0):   vector 0.7071 (1, 0, 0) + 0 + (0, 0, 0.7071) × (1, 0, 0) = (0.7071, 0.7071, 0)
            scalar 0.7071(0) − (0, 0, 0.7071) · (1, 0, 0) = 0
(that) q*:  vector 0 + 0.7071 (0.7071, 0.7071, 0) + (0.7071, 0.7071, 0) × (0, 0, −0.7071)
                 = (0.5, 0.5, 0) + (−0.5, 0.5, 0) = (0, 1, 0)
            scalar 0 − 0 = 0
v' = (0, 1, 0)                 x turned 90° about z lands on y">
\[
v' = q\,(v, 0)\,q^*, \qquad q = 90^\circ \text{ about } z = (0, 0, 0.7071, 0.7071), \qquad v = (1, 0, 0)
\]
\[
\begin{aligned}
q\,(v, 0)\text{:} &\quad \text{vector } 0.7071\,(1, 0, 0) + 0 + (0, 0, 0.7071) \times (1, 0, 0) = (0.7071, 0.7071, 0) \\
&\quad \text{scalar } 0.7071(0) - (0, 0, 0.7071) \cdot (1, 0, 0) = 0 \\
(\text{that})\, q^*\text{:} &\quad \text{vector } 0 + 0.7071\,(0.7071, 0.7071, 0) + (0.7071, 0.7071, 0) \times (0, 0, {-0.7071}) \\
&\quad \phantom{\text{vector }} = (0.5, 0.5, 0) + ({-0.5}, 0.5, 0) = (0, 1, 0) \\
&\quad \text{scalar } 0 - 0 = 0
\end{aligned}
\]
\[
v' = (0, 1, 0) \qquad x \text{ turned } 90^\circ \text{ about } z \text{ lands on } y
\]
</div>


---

## Composing = multiplying

<div class="thm"><span class="tag">Theorem (composition)</span>

`q1` first, then `q2`: the product **`q2 q1`** (the right factor acts first, as with matrices).

</div>

<div class="tex" style="font-size:0.64em" role="img" aria-label="qx = 90° about x = (0.7071, 0, 0, 0.7071)       qy = 90° about y = (0, 0.7071, 0, 0.7071)
qx qy:  vector 0.7071 (0, 0.7071, 0) + 0.7071 (0.7071, 0, 0) + (0.7071, 0, 0) × (0, 0.7071, 0)
             = (0, 0.5, 0) + (0.5, 0, 0) + (0, 0, 0.5) = (0.5, 0.5, 0.5)
        scalar 0.7071(0.7071) − 0 = 0.5
qx qy = (0.5, 0.5, 0.5, 0.5):   cos(θ/2) = 0.5, θ = 120°, axis (1, 1, 1)/√3       on (1, 0, 0): (0, 1, 0)
qy qx = (0.5, 0.5, −0.5, 0.5):  120° about (1, 1, −1)/√3                           on (1, 0, 0): (0, 0, −1)">
\[
q_x = 90^\circ \text{ about } x = (0.7071, 0, 0, 0.7071) \qquad q_y = 90^\circ \text{ about } y = (0, 0.7071, 0, 0.7071)
\]
\[
\begin{aligned}
q_x q_y\text{:} &\quad \text{vector } 0.7071\,(0, 0.7071, 0) + 0.7071\,(0.7071, 0, 0) + (0.7071, 0, 0) \times (0, 0.7071, 0) \\
&\quad \phantom{\text{vector }} = (0, 0.5, 0) + (0.5, 0, 0) + (0, 0, 0.5) = (0.5, 0.5, 0.5) \\
&\quad \text{scalar } 0.7071(0.7071) - 0 = 0.5
\end{aligned}
\]
\[
\begin{aligned}
q_x q_y = (0.5, 0.5, 0.5, 0.5)\text{:} &\quad \cos(\theta/2) = 0.5,\ \theta = 120^\circ\text{, axis } (1, 1, 1)/\sqrt{3}\text{; on } (1, 0, 0)\text{: } (0, 1, 0) \\
q_y q_x = (0.5, 0.5, {-0.5}, 0.5)\text{:} &\quad 120^\circ \text{ about } (1, 1, {-1})/\sqrt{3}\text{; on } (1, 0, 0)\text{: } (0, 0, {-1})
\end{aligned}
\]
</div>

The two quarter turns of the order slide, a third time: the same answers as `R_x(90°) R_y(90°)` and Rodrigues.


---

## Keep it a rotation: unit length, and q or −q

- **renormalize**: products of many quaternions drift off length 1 in floating point; divide by the length now and then
- **two quaternions per rotation**: `q` and `−q` give the same `v'` (the sandwich uses `q` twice, so the signs cancel)

<div class="tex" style="font-size:0.74em" role="img" aria-label="q  = (0, 0.259, 0, 0.966):        (1, 0, 0) turns to (0.866, 0, −0.5)
−q = (0, −0.259, 0, −0.966):      (1, 0, 0) turns to (0.866, 0, −0.5)
blending from q1 to q2: if q1 · q2 &lt; 0 (the four-number dot), use −q2: the short way round">
\[
\begin{aligned}
q = (0, 0.259, 0, 0.966)\text{:} &\quad (1, 0, 0) \text{ turns to } (0.866, 0, {-0.5}) \\
-q = (0, {-0.259}, 0, {-0.966})\text{:} &\quad (1, 0, 0) \text{ turns to } (0.866, 0, {-0.5})
\end{aligned}
\]
\[
\begin{aligned}
&\text{blending from } q_1 \text{ to } q_2\text{: if } q_1 \cdot q_2 \lt 0 \text{ (the four-number dot),} \\
&\text{use } {-q_2}\text{: the short way round}
\end{aligned}
\]
</div>


---

## Slerp: blending orientations

<img src="../../textbook/figures/rot-slerp.svg" alt="slerp walks the great arc; the plain average leaves the unit sphere" style="height:200px">

Unit quaternions are the points of length 1: a **sphere in 4D**. **Slerp** (spherical linear interpolation) walks the shortest arc on it, from `q1` at `t = 0` to `q2` at `t = 1`, at constant speed:

<div class="tex" style="font-size:0.66em" role="img" aria-label="slerp(q1, q2, t) = ( sin((1 − t)Ω) q1 + sin(tΩ) q2 ) / sin Ω            cos Ω = q1 · q2
q1 = identity (0, 0, 0, 1),  q2 = 120° about y = (0, 0.866, 0, 0.5):     cos Ω = 0.5, Ω = 60°
t = 1/2:   (0, 0.5, 0, 0.866), the quaternion of 60° about y: halfway, and still a rotation
plain average (q1 + q2)/2 = (0, 0.433, 0, 0.75): length 0.866, not a rotation">
\[
\operatorname{slerp}(q_1, q_2, t) = \frac{\sin((1 - t)\Omega)\, q_1 + \sin(t\Omega)\, q_2}{\sin\Omega}, \qquad \cos\Omega = q_1 \cdot q_2
\]
\[
\begin{aligned}
& q_1 = \text{identity } (0, 0, 0, 1), \ \ q_2 = 120^\circ \text{ about } y = (0, 0.866, 0, 0.5)\text{:} \quad \cos\Omega = 0.5,\ \Omega = 60^\circ \\
& t = 1/2\text{:} \quad (0, 0.5, 0, 0.866)\text{, the quaternion of } 60^\circ \text{ about } y\text{: halfway, and still a rotation} \\
& \text{plain average } (q_1 + q_2)/2 = (0, 0.433, 0, 0.75)\text{: length } 0.866\text{, not a rotation}
\end{aligned}
\]
</div>

Ω (capital omega): the angle between q1 and q2 on the 4D sphere.


---

## The same operations in Unity and three.js

<div class="code-tabs">

```csharp
// Unity: angles in degrees; a * b applies b first
Quaternion qx = Quaternion.AngleAxis(90f, Vector3.right);   // 90° about +x
Quaternion qy = Quaternion.AngleAxis(90f, Vector3.up);      // 90° about +y
Quaternion both = qx * qy;                          // qy first, then qx
Vector3 p = both * new Vector3(1, 0, 0);            // returns (0, 1, 0)
Quaternion back = Quaternion.Inverse(both);         // the conjugate
Quaternion half = Quaternion.Slerp(Quaternion.identity, both, 0.5f);   // halfway
Quaternion fromEuler = Quaternion.Euler(20f, 45f, 10f);   // R_y R_x R_z
```

```javascript
// three.js: angles in radians; a.multiply(b) is a b (b acts first), changing a
const xAxis = new THREE.Vector3(1, 0, 0);                   // +x
const yAxis = new THREE.Vector3(0, 1, 0);                   // +y
const qx = new THREE.Quaternion().setFromAxisAngle(xAxis, Math.PI / 2);   // 90° about +x
const qy = new THREE.Quaternion().setFromAxisAngle(yAxis, Math.PI / 2);   // 90° about +y
const both = qx.clone().multiply(qy);               // qy first, then qx; qx unchanged
const p = new THREE.Vector3(1, 0, 0).applyQuaternion(both);   // (0, 1, 0)
const back = both.clone().invert();                 // the conjugate
const identity = new THREE.Quaternion();            // (0, 0, 0, 1), no turn
const half = new THREE.Quaternion().slerpQuaternions(identity, both, 0.5);   // halfway
const e = new THREE.Euler(0.349, 0.785, 0.175, 'YXZ');      // (20°, 45°, 10°), Unity's order
const fromEuler = new THREE.Quaternion().setFromEuler(e);   // R_y R_x R_z
```

</div>


---

<!-- .slide: class="demo-full" -->

## One rotation, five definitions

<div class="cockpit" data-demo="rotation-ways" data-controls="modes,mirror"><pre class="viz-fallback">  define by: columns | axis-angle | quaternion | Euler | from-to; every readout is the same rotation
  -- default: R_y(30) --------------------------------------------
     columns      x lands at (0.866, 0, -0.5), y at (0, 1, 0), z at (0.5, 0, 0.866)
     axis-angle   (0, 1, 0), 30°
     quaternion   (0, 0.259, 0, 0.966)
     Euler        (0, 30, 0), Unity order
     from-to      (1, 0, 0) onto (0.866, 0, -0.5)</pre></div>

