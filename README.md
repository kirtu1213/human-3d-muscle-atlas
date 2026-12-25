# Human 3D Skeletal Muscle Phenotypic Atlas

Interactive web portal accompanying:

> **Three-dimensional muscle MRI reveals distinct spatial signatures of aging and cardiometabolic disease**  
> Guilin Zhang, Yusheng Guo, Yangyang Yin, Jing Li, Yanjie Yang, Xiaona Fu, Yi Ren, Jie Lou, Yi Li, Weiwei Liu, Bingxin Gong, Zhefeng Wang, Chanyuan Liu, Feng Pan, Jijun Wu & Lian Yang*  
> (*Correspondence: `yanglian@hust.edu.cn`)

- **Live interactive portal**: https://kirtu1213.github.io/human-3d-muscle-atlas/
- **Resource scope**: 32 trunk, hip and thigh muscles across 94,121 UK Biobank adults (3,788 repeat pairs) and 24 anatomically matched domains in 14,817 Wuhan Union Hospital (WHUH) clinical patients (125 repeat pairs).
- **Views included**:
  1. **Atlas overview** — interactive WebGL 3D anatomical viewer (including synchronized aging vs. type 2 diabetes split view)
  2. **Normative centiles** — sex- and age-specific UK Biobank reference curves (P10–P90 at 170 cm across ages 55–83 years)
  3. **Aging & disease** — cross-cohort aging, repeat-MRI trajectories, phenome-wide 202-disease risk, and cross-state cardiometabolic profiles
  4. **Genetics & eQTL** — 108 conditional GWAS signals, muscle eQTL colocalization, *NFIB*/*FGF9*/*TSPAN9* 32-muscle effects, PGS validation, and *HOX* enrichment
  5. **Multi-omics & data** — 249 Nightingale NMR biomarkers, 2,922 Olink plasma proteins, external clamp insulin-resistance gradients, and downloadable aggregate JSON/CSV tables

## Data governance & privacy

This repository distributes **only aggregate, summary-level research tables** (`data/*.json`, `data/*.csv`) and the static browser application. No individual-level UK Biobank or WHUH imaging, clinical, or genetic data are included.

## Analysis code availability

The full analysis and figure-generation code repository is maintained privately during peer review and will be made publicly available on GitHub and archived on Zenodo with a persistent DOI upon publication.

## Local preview

```bash
python -m http.server 8000 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8000/` in a modern WebGL-enabled browser.

## Licenses

- Aggregate research tables (`data/*`): [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Adapted 3D anatomical geometry (`assets/atlas3d.*`): adapted from BodyParts3D 3.0, DBCLS under [CC BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/)
- Static web portal code: MIT License (see [LICENSE.md](LICENSE.md))
