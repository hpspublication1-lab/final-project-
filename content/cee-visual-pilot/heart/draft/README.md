# Human Heart pilot: draft lesson

**Status: DRAFT, awaiting expert review.** Written by Claude at the owner's request (2 Dec 2026) so the pilot can be seen end to end. Students never see it: it is used only by preview-only pages that answer 404 on production.

`heart-lesson.draft.json` holds every piece of teaching text in one place, so a reviewer can read and correct it in one sitting:

| Part | Used for |
|---|---|
| `lesson` | Title, summary, five objectives, five note sections |
| `hotspotExplanations` | The text shown when a student chooses each of the 50 parts |
| `flows`, `section` | Names of the two blood-flow paths and the four-chamber cut |
| `cycle` | The five cardiac-cycle phases: name, duration, caption, which valves are open, which chambers contract |
| `scenes` | The nine guided scenes of blueprint file 07, with what each shows (camera, layers, cut, flow, cycle, labels) |
| `questions` | Nine single-best-answer questions, each with its answer, explanation, objective and the scene it tests |
| `practice` | Six "find the part" tasks |
| `reviewNotes` | What the reviewer should check first (phase durations, schematic valve motion, flow routes, colours, SA node) |

`references` lists the sources the text was checked against (OpenStax Anatomy and Physiology 2e, CC BY 4.0).

## After changing it

```
python3 scripts/cee/pilot/build_heart_glb.py <human-atlas checkout> content/cee-visual-pilot/heart src/lib/cee-visual/pilot/heart.manifest.json
npx vitest run src/lib/cee-visual/__tests__/pilotHeart.test.ts
```

The build fails if a part has no explanation, an explanation names a part the model doesn't have, or a scene names a layer, cut, flow, phase or label that doesn't exist.

## To publish it for real

The lesson has to go through the CMS like any other: a writer enters the reviewed text, objectives are linked to the verified MEC syllabus, the model is uploaded and scanned (decision D7), and a reviewer and publisher approve it. This file is the source for that, not a shortcut around it.
