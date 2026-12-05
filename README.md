# Beyond Non-Collapse in Physical JEPAs: Interactive Demo

**Live demo:** https://alialfatemi.github.io/beyond-noncollapse-jepa-demo/

This static demo accompanies *Beyond Non-Collapse: Scale Symmetry, Predictive Sufficiency, and Physical
Identifiability in Shared-Encoder JEPAs*. The authors are Ali Alfatemi, Yuanhong Wu and Nikoloz Khmaladze, who
contributed equally. The work began as a course project for Deep Learning, NYU, Fall 2026.

The demo uses frozen convolutional JEPA encoders (VICReg and PSBL regularization) trained on The Well
`active_matter` simulations. It shows that a representation can be numerically non-collapsed and still identify
the physical parameters (α, ζ) poorly.

## Scope

- **Contents:** 12 validation clips, each model's precomputed predictions for them, and aggregate charts and
  tables.
- **Excluded:** model weights, training-split features or labels, probe parameters, an inference runtime and
  test-split samples.
- **Which results:** all aggregate numbers come from the course-phase study. They are three seeds (0–2) at
  epochs 8, 16 and 30 on validation, plus that study's one-time test evaluation of the epoch-30 checkpoints
  (aggregates only). The source of each value is in the `source` fields of `assets/results.json`. The manuscript
  reports a separate, later five-seed validation study, and its numbers are not shown here.
- **Release mode:** `assets/MANIFEST.json` records it (`public-static`) and the SHA-256 of every shipped file.

## Reading the numbers

- **Aggregates** are the mean and standard deviation over three seeds of the MSE on training-z-scored labels.
  Lower is better.
- **Clip predictions** come from one checkpoint (seed 0, epoch 30) and are in raw physical units. They are
  illustrations: twelve clips do not estimate performance.
- **Quantization impact** is the largest difference between the embeddings of the 8-bit clips and the
  full-precision input. It is at most 4.1·10⁻⁵ over the 12 clips (`assets/clips/clips.json`,
  `max_abs_diff_quantization`).
- **Clip selection** is deterministic and documented in `assets/clips/SELECTION_MANIFEST.json`:
  1. Sort the 24 validation trajectories by (α, ζ).
  2. Take 12 evenly spaced trajectories.
  3. Use the middle window of each.

## Run locally

```bash
python -m http.server 8000   # then open http://localhost:8000
```

The page makes no third-party requests: it has no analytics and no remote fonts. A Content Security Policy is set
in a `<meta>` tag. GitHub Pages cannot send custom headers, so `X-Content-Type-Options` and `frame-ancestors` are
not enforced there.

## Release gate

`check_public.py` runs in CI on every push. It fails the push if any of the following is found:
- model weights or training-derived artifacts;
- test-split samples;
- external script URLs;
- overstated claims;
- a file whose hash does not match `assets/MANIFEST.json`.

## Data, attribution and license

See [`NOTICE.md`](NOTICE.md).
- **Data:** The Well `active_matter` (Ohana et al., 2024), CC BY 4.0. Only the validation split is shown.
- **Encoder architecture:** Qu et al. (2026).
- **License:** none is granted for this project's code, weights or derived artifacts.
