# Human Heart pilot model: source, licence and status

**Status: preview only, awaiting rights review.** Served only by the player lab, which returns 404 on production. Do not upload to the asset library or use in a published lesson until a rights reviewer signs off below.

## Attribution (wording required by the licensor)

> BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International

- Licence page (checked 1 Dec 2026, page dated 2025-02-27): https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html
- Licence terms: https://creativecommons.org/licenses/by/4.0/
- Dataset: BodyParts3D 4.0, `isa_BP3D_4.0_obj_99.zip`

## Changes made (CC BY 4.0 requires saying so)

1. Geometry taken from the browser-ready copy of BodyParts3D 4.0 in https://github.com/ashemag/human-atlas (`public/models`, commit `1c38bf3`). That project converted the official OBJ files to metres with Y up and simplified each structure with meshoptimizer (0.2 % relative error). Its own attribution file says the same.
2. `scripts/cee/pilot/build_heart_glb.py` selects the dataset's "heart" concept (FMA7088), the wall of ventricle, the cardiac veins (FMA12846) and the 14 great-vessel segments that meet the heart. The long descending aorta and lower inferior vena cava are left out.
3. Recentred on the heart, scaled ×25 for the player, given display colours, and packed as one GLB with one named node per dataset structure. The valve leaflets and cusps are grouped under one node per valve, using the valve named in each part's own name.
4. Colours follow the teaching convention for blood: deoxygenated blue (venae cavae, pulmonary trunk and arteries, right-side chambers), oxygenated red (pulmonary veins, aorta, left-side chambers).
5. Blood-flow routes, the four-chamber cut and camera views are computed from this geometry by the same script (see the draft lesson's review notes).

Only geometry and the dataset's English structure names and FMA IDs are used. The human-atlas project's written descriptions are **not** used: nobody has reviewed them.

## Files

| File | What it is |
|---|---|
| `heart-bp3d4.glb` | The model: 62 named nodes, 83,354 triangles, 1.9 MB. Passes the upload pipeline's checks. |
| `heart-bp3d4-front.png` | Front view of the outside of the model, the 2D view for devices without 3D. Same licence and changes. |
| `parts.json` | Every source mesh used (BodyParts3D ID, name, FMA ID), the layers and the GLB's SHA-256. |

The player manifest is generated next to the code, at `src/lib/cee-visual/pilot/heart.manifest.json`.

## Before production use

- [ ] Rights reviewer confirms CC BY 4.0 covers this use and the attribution placement in the player.
- [ ] Subject expert reviews the part names, the layer grouping, the colours and the draft lesson in `draft/` (text, scenes, cycle phases, questions).
- [ ] The reviewed text is entered in the CMS and approved through the normal workflow.
