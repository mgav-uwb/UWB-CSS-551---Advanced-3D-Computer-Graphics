<!--
  CSS 551 · L16 · Tuesday November 24, 2026 (week 9, online): The space of images.
  Plan C lecture shell (lectures/README.md). index.html mounts, in order: this file (title +
  tonight), ../../topics/image-space.md (~93 min), L16-discuss.md (HW7 Part 3 and the wrap),
  then ../../topics/image-space-supplement.md (~13 min, time permitting: the integral, keep k × k live, PCA, eigenfaces).
  Re-sequenced 2026-10-25 (was L15, Thursday November 19, opened by paper Quiz 5): a Tuesday online
  meeting with no quiz; the HW7 walk-through moved to Lecture 15; HW7 goes out tonight (moved here 2026-11-09).

  reveal.js: FLAT deck; notes follow "Note:"; plain-unicode math, no KaTeX; never two "_" on one
  markdown line outside a code fence.

  DEMO EMBEDS (demo-full, in the topic): dims-lab (view:highdims), after the thin shell; dct-lab (view:bases, view:rebuild),
  after the digit in the cosine basis; diffusion-image (t), used as a PSNR meter; in the supplement dct-lab (view:lowpass).

  Minute plan (120 min, Tue 5:45-7:45 PM synchronous online):
    0:00  Title and tonight                                   2 min
    0:02  The space of images (topic, 57 slides)             93 min
    1:35  HW7 Part 3 walk-through (Parts 1 and 2 in L15)      3 min
    1:38  Wrap                                                2 min
    1:40  Questions, HW6 and HW7 help; buffer                20 min
  CUT 2026-10-08: the three multiple-choice discussion questions and four topic Check slides.
  EDIT 2026-11-30 FOLLOWABLE SLIDES (playbook v1.6 section 3b, v1.7 rule 7; AU26/planning/course-wide-todo.md): acronyms
  spelled out on Tonight and the HW7 slide; the topic got formula cards, defined symbols and commented code. Slide counts
  unchanged; about 3 minutes of extra reading against the 20-minute buffer.
-->

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 16: The Space of Images**

> A 256 × 256 RGB image is a single point in a space of 196,608 dimensions.

<small>computed: 256 × 256 × 3</small>

<small>Autumn 2026 · Tue 5:45–7:45 PM (online) · Dr. Marcel Gavriliu</small>


---

## Tonight

- an image is a **point** in a space too large to count, and a **function**; pixels are samples; sRGB (standard red, green, blue) is not light; a render is a stack of images
- high dimensions: distances concentrate, the cube is all corners, a Gaussian is a thin shell
- **bases**: cosine and Fourier; the convolution theorem
- what linear algebra does to images: **filters**, borders, sharpening, **pyramids**, resampling, **histograms**, noise, **JPEG** (Joint Photographic Experts Group) compression
- comparing two images: **PSNR** (peak signal-to-noise ratio) and **SSIM** (structural similarity) worked, what they reward, and averaging
- the sheet of meaningful images, **measured**; inverse problems, null spaces and priors; why a concept has **no inverse**

Reading: [The Space of Images](../../textbook/image-space.html)

