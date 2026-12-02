<!--
  CSS 551 · L17 · Tuesday December 1, 2026 (week 10, online): Diffusion models I.
  Plan C lecture shell (lectures/README.md). index.html mounts, in order: this file (title +
  tonight), ../../topics/diffusion-1.md (~90 min), L17-discuss.md (wrap), then
  ../../topics/diffusion-1-supplement.md (time permitting, or reading).
  Re-sequenced 2026-10-25 (was L16, Tuesday November 24, the week of Thanksgiving): the first meeting
  after the Thanksgiving break; diffusion models II follows on Thursday.

  reveal.js: FLAT deck; notes follow "Note:"; plain-unicode math, no KaTeX; never two "_" on one
  markdown line outside a code fence.

  DEMO EMBEDS (all demo-full, in the topic): diffusion-image (t), diffusion-2d (t), diffusion-2d (steps,stochastic),
  diffusion-digits (steps), diffusion-digits (smooth), diffusion-net (steps); diffusion-path (view:cloud, after "What if
  the noise starts far away?"; view:coarse and view:commit, after "Digits, the exact denoiser"); in the supplement,
  diffusion-path (view:highdim). Drop order if time runs short: the commit view, then the coarse view.
  NUMBERS: tools/gen-lecture-figures-d1.mjs writes analysis/numbers-d1.json (this folder), the
  source of every computed value in L15, L16 and L17.

  Minute plan (120 min, Tue 5:45-7:45 PM synchronous online):
    0:00  Title and tonight                                   2 min
    0:02  Diffusion models I (topic, 50 content slides)     112 min
    1:54  Wrap                                                2 min
    1:56  Questions and buffer; the supplement if time        4 min
  CUT 2026-10-08: the four discussion questions; their 16 minutes are questions and buffer.
  EDIT 2026-11-24 LESS MATH (Marcel: "PCA, eigenvalues, hilbert spaces... way over the math level of
  the class. can the following lectures use less math?"): the topic is a conceptual core of 38 slides;
  its derivations and worked numbers are topics/diffusion-1-supplement.md, mounted after the wrap.
  Tonight's bullets follow. DDPM, DDIM and HW are spelled out at first use.
  EDIT 2026-11-30 FOLLOWABLE SLIDES (playbook v1.6 section 3b; AU26/planning/course-wide-todo.md): code commented line by
  line, symbols defined on every formula slide, two problem cards; no slides added. The definitions add about 2 minutes
  of reading: 106 of 120, buffer 10. Cut first if short: the commit view, then the coarse view.
  EDIT 2026-12-01 NOISE AND SCHEDULE (Marcel: "it would be good to define more clearly: gaussian noise (how is it different
  than other noise, or random images); the schedule (what is it?)"): four slides added at the start of the forward process
  (the problem, one noise step, Gaussian noise, why Gaussian), the schedule slide rewritten as a definition, the forward
  process renamed "Jumping to any step" with each symbol read out, and a slide "Why the square roots" (the variance stays 1;
  the signal-to-noise ratio), after Marcel's breakdown of the forward equation. Five slides added: about 116 minutes for the
  topic, 120 with the title and wrap, so no buffer. Drop the commit view and the coarse view (about 6 minutes together)
  to get a buffer back; next, the generative-families table (about 3).
  EDIT 2026-12-01 EPIGRAPH (Marcel: "should we also include something like: The essential idea, inspired by non-equilibrium
  statistical physics, ..."): the title slide quotes Sohl-Dickstein et al.'s 2015 abstract (wording checked against
  arXiv:1503.03585), replacing the DDPM 1,000-steps fact, which the "One noise step" slide now states.
  EDIT 2026-12-01 FORMULA AGAINST NETWORK: one more core slide, "The exact formula and the network": the topic is now about
  118 minutes, 122 with the title and wrap, 2 over. Drop the commit view and the coarse view (about 6 minutes) to finish at
  about 116 with 4 to spare; next, the generative-families table (about 3).
-->

## CSS 551

### Advanced 3D Computer Graphics

**Lecture 17: Diffusion Models I**

> “The essential idea, inspired by non-equilibrium statistical physics, is to systematically and slowly destroy structure in a data distribution through an iterative forward diffusion process. We then learn a reverse diffusion process that restores structure in data, yielding a highly flexible and tractable generative model of the data.”

<small>Sohl-Dickstein, Weiss, Maheswaranathan and Ganguli, 2015, arXiv:1503.03585</small>

<small>Autumn 2026 · Tue 5:45–7:45 PM (online) · Dr. Marcel Gavriliu</small>


---

## Tonight

- where diffusion sits among the **generative model families**
- **destroy**: add Gaussian noise to a picture step by step, on a schedule; nothing is learned
- **thin shells**: why sampling cannot start in the wrong place, and why heavy noise hides which image it came from
- **the denoiser**: the best guess for a finite dataset is a weighted average of it; it blurs at high noise and copies at low noise
- **learn**: a network trained by plain regression to make that guess
- **sample**: re-noise the guess a little less, step by step; DDIM (denoising diffusion implicit models) and DDPM (denoising diffusion probabilistic models); steps are the cost
- from **lookup table** to **network**: digits copied, blended, then drawn

Reading: [Diffusion Models](../../textbook/diffusion-models.html), Sections 1 to 4 and 6

