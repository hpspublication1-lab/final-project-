import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sha256Hex, validateAssetBytes } from '../assetPipeline';
import {
  createHeartPreviewBackend,
  heartLabLesson,
  heartLessonContent,
  heartManifest,
  heartStudentLesson,
  HEART_LAB_PRACTICE,
} from '../pilot/heartLab';
import { LessonContent } from '../schemas';
import { inspectGlb } from '../validators/glb';
import { checkManifest } from '../validators/manifest';
import rawManifest from '../pilot/heart.manifest.json';
import draft from '../../../../content/cee-visual-pilot/heart/draft/heart-lesson.draft.json';

const DIR = 'content/cee-visual-pilot/heart';
const glb = new Uint8Array(readFileSync(`${DIR}/heart-bp3d4.glb`));
const png = new Uint8Array(readFileSync(`${DIR}/heart-bp3d4-front.png`));
const parts = JSON.parse(readFileSync(`${DIR}/parts.json`, 'utf8'));

// Bounding boxes of the file's nodes (children included), from the accessors' min/max.
const json = JSON.parse(
  new TextDecoder().decode(
    glb.slice(20, 20 + new DataView(glb.buffer, glb.byteOffset).getUint32(12, true))
  )
);
const nodes: { name: string; mesh?: number; children?: number[] }[] = json.nodes;
function bbox(name: string) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  const visit = (i: number) => {
    const n = nodes[i];
    if (n.mesh !== undefined)
      for (const p of json.meshes[n.mesh].primitives) {
        const a = json.accessors[p.attributes.POSITION];
        for (let k = 0; k < 3; k++) {
          lo[k] = Math.min(lo[k], a.min[k]);
          hi[k] = Math.max(hi[k], a.max[k]);
        }
      }
    (n.children ?? []).forEach(visit);
  };
  visit(nodes.findIndex((n) => n.name === name));
  return { lo, hi };
}
const within = (p: number[], name: string, pad = 0.15) => {
  const { lo, hi } = bbox(name);
  return p.every((x, k) => x >= lo[k] - pad && x <= hi[k] + pad);
};

describe('Human Heart pilot model (BodyParts3D 4.0)', () => {
  it('passes the same checks as an uploaded model', async () => {
    const r = await validateAssetBytes(
      'MODEL_3D',
      { mime: 'model/gltf-binary', sizeBytes: glb.length, sha256: sha256Hex(glb) },
      glb
    );
    expect(r.ok).toBe(true);
    expect(sha256Hex(glb)).toBe(parts.sha256);
  });

  it('has a manifest whose parts, layers, scenes and cycle all point at nodes in the file', () => {
    const report = inspectGlb(glb);
    expect(checkManifest(rawManifest, report).errors).toEqual([]);
    expect(report.duplicateNodeNames).toEqual([]);
    expect(heartManifest.hotspots).toHaveLength(50);
    expect(heartManifest.model?.layers.map((l) => l.key)).toEqual([
      'heart-wall',
      'chambers',
      'valves',
      'papillary-muscles',
      'coronary-arteries',
      'cardiac-veins',
      'great-vessels',
    ]);
  });

  it('labels parts with the dataset names, and every part has a draft explanation', () => {
    const names = new Set<string>(parts.sourceMeshes.map((m: { name: string }) => m.name));
    for (const v of ['Mitral valve', 'Tricuspid valve', 'Aortic valve', 'Pulmonary valve'])
      names.add(v);
    for (const h of heartManifest.hotspots) {
      expect(names.has(h.label)).toBe(true);
      expect(h.explanation && h.explanation.length > 30).toBe(true);
      expect(h.id.length).toBeLessThanOrEqual(64);
    }
  });

  it('groups each valve leaflet under the valve its name states', () => {
    const valves = heartManifest.model!.layers.find((l) => l.key === 'valves')!;
    expect([...valves.nodeNames].sort()).toEqual([
      'Aortic valve',
      'Mitral valve',
      'Pulmonary valve',
      'Tricuspid valve',
    ]);
    let leaflets = 0;
    for (const v of valves.nodeNames) {
      for (const c of nodes.find((n) => n.name === v)!.children!) {
        expect(nodes[c].name.toLowerCase().endsWith(v.toLowerCase())).toBe(true);
        leaflets++;
      }
    }
    expect(leaflets).toBe(11);
  });

  it('routes deoxygenated blood from the venae cavae to the pulmonary arteries, and oxygenated blood from the pulmonary veins to the aortic arch', () => {
    const flows = heartManifest.model!.flows!;
    const deoxy = flows.find((f) => f.kind === 'deoxygenated')!;
    const oxy = flows.find((f) => f.kind === 'oxygenated')!;
    expect(within(deoxy.paths[0][0], 'Superior vena cava')).toBe(true);
    expect(within(deoxy.paths[1][0], 'Inferior vena cava')).toBe(true);
    expect(within(deoxy.paths[0].at(-1)!, 'Right pulmonary artery')).toBe(true);
    expect(within(deoxy.paths[1].at(-1)!, 'Left pulmonary artery')).toBe(true);
    // Through the right heart's valves, in order.
    for (const path of deoxy.paths) {
      const iT = path.findIndex((p) => within(p, 'Tricuspid valve', 0));
      const iP = path.findIndex((p) => within(p, 'Pulmonary valve', 0));
      expect(iT).toBeGreaterThan(0);
      expect(iP).toBeGreaterThan(iT);
      expect(
        path.some((p) => within(p, 'Mitral valve', 0) && !within(p, 'Tricuspid valve', 0.3))
      ).toBe(false);
    }
    const veins = [
      'Right superior pulmonary vein',
      'Right inferior pulmonary vein',
      'Left superior pulmonary vein',
      'Left inferior pulmonary vein',
    ];
    oxy.paths.forEach((path, i) => {
      expect(within(path[0], veins[i])).toBe(true);
      expect(within(path.at(-1)!, 'Arch of aorta')).toBe(true);
      const iM = path.findIndex((p) => within(p, 'Mitral valve', 0));
      const iA = path.findIndex((p) => within(p, 'Aortic valve', 0));
      expect(iM).toBeGreaterThan(0);
      expect(iA).toBeGreaterThan(iM);
    });
  });

  it('cuts through all four chambers in the four-chamber view', () => {
    const s = heartManifest.model!.sections![0];
    const dot = (a: number[], b: number[]) => a.reduce((t, x, i) => t + x * b[i], 0);
    for (const cavity of ['right atrium', 'right ventricle', 'left atrium', 'left ventricle']) {
      const { lo, hi } = bbox(`Cavity of ${cavity}`);
      const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((m) => [
        m & 1 ? hi[0] : lo[0],
        m & 2 ? hi[1] : lo[1],
        m & 4 ? hi[2] : lo[2],
      ]);
      const sides = corners.map((c) =>
        Math.sign(
          dot(
            c.map((x, i) => x - s.point[i]),
            s.normal
          )
        )
      );
      expect(sides.includes(1) && sides.includes(-1)).toBe(true);
    }
  });

  it('opens and closes the valves as the reference describes, over an 0.8 s cycle', () => {
    const cycle = heartManifest.model!.cycle!;
    expect(cycle.phases.reduce((t, p) => t + p.durationMs, 0)).toBe(800);
    const open = Object.fromEntries(cycle.phases.map((p) => [p.key, [...p.open].sort()]));
    expect(open).toEqual({
      'atrial-systole': ['Mitral valve', 'Tricuspid valve'],
      'isovolumetric-contraction': [],
      'ventricular-ejection': ['Aortic valve', 'Pulmonary valve'],
      'isovolumetric-relaxation': [],
      'ventricular-filling': ['Mitral valve', 'Tricuspid valve'],
    });
    const contract = (k: string) => cycle.phases.find((p) => p.key === k)!.contract;
    expect(contract('atrial-systole')).toContain('Wall of right atrium');
    expect(contract('ventricular-ejection')).toContain('Wall of ventricle');
    expect(contract('ventricular-filling')).toEqual([]);
  });

  it('has nine scenes in the blueprint order, each question linked to one of them', () => {
    const scenes = heartManifest.sequences[0];
    expect(scenes.steps).toHaveLength(9);
    expect(scenes.steps[1].section).toBe('four-chamber');
    expect(scenes.steps[3].flows).toEqual(['deoxygenated']);
    expect(scenes.steps[4].flows).toEqual(['oxygenated']);
    expect(scenes.steps[5].cycle?.play).toBe(true);
    for (const q of draft.questions) {
      expect(q.scene).toBeGreaterThanOrEqual(0);
      expect(q.scene).toBeLessThan(9);
      expect(Object.keys(q.choices)).toEqual(['A', 'B', 'C', 'D']);
      expect(['A', 'B', 'C', 'D']).toContain(q.answer);
    }
  });

  it('has a PNG fallback, and lessons the server would accept', () => {
    expect(Array.from(png.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(LessonContent.safeParse(heartLessonContent).success).toBe(true);
    expect(LessonContent.safeParse(heartLabLesson).success).toBe(true);
  });

  it('practice answers are real parts', () => {
    const ids = new Set(heartManifest.hotspots.map((h) => h.id));
    for (const t of HEART_LAB_PRACTICE) expect(ids.has(t.answer)).toBe(true);
  });

  it('the preview backend completes the lesson with the server’s rules, and links wrong answers to their scenes', async () => {
    const b = createHeartPreviewBackend();
    expect(b.initialProgress.state).toBe('IN_PROGRESS');
    const seq = heartManifest.sequences[0];
    await b.sendEvents([
      { type: 'LESSON_OPENED', payload: {} },
      { type: 'PLAYER_READY', payload: { mode: '3d' } },
      ...heartLessonContent.sections.map((s) => ({
        type: 'SECTION_READ',
        payload: { sectionKey: s.key },
      })),
      ...seq.steps.map((_, i) => ({
        type: 'SEQUENCE_STEP',
        payload: { sequenceKey: seq.key, stepIndex: i },
      })),
      { type: 'SEQUENCE_COMPLETED', payload: { sequenceKey: seq.key } },
    ]);
    const answers = heartStudentLesson.questions.map((q, i) => ({
      questionRevisionId: q.id,
      choice: i === 1 ? 'A' : draft.questions[i].answer,
    }));
    const { graded, progress } = await b.submitAttempt(answers);
    expect(graded.score).toBe(draft.questions.length - 1);
    const wrong = graded.questions.find((q) => !q.correct)!;
    expect(wrong.revisit).toEqual({ sequenceKey: seq.key, stepIndex: draft.questions[1].scene });
    expect(progress.state).toBe('COMPLETED');
  });
});
