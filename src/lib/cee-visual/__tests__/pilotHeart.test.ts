import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { sha256Hex, validateAssetBytes } from '../assetPipeline';
import { HEART_LAB_PRACTICE, heartLabLesson, heartManifest } from '../pilot/heartLab';
import { LessonContent } from '../schemas';
import { inspectGlb } from '../validators/glb';
import { checkManifest } from '../validators/manifest';
import rawManifest from '../pilot/heart.manifest.json';

const DIR = 'content/cee-visual-pilot/heart';
const glb = new Uint8Array(readFileSync(`${DIR}/heart-bp3d4.glb`));
const png = new Uint8Array(readFileSync(`${DIR}/heart-bp3d4-front.png`));
const parts = JSON.parse(readFileSync(`${DIR}/parts.json`, 'utf8'));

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

  it('has a manifest whose parts, layers and tour all point at nodes in the file', () => {
    const report = inspectGlb(glb);
    const check = checkManifest(rawManifest, report);
    expect(check.errors).toEqual([]);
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

  it('uses only dataset names, and says the teaching text is still to come', () => {
    const names = new Set<string>(parts.sourceMeshes.map((m: { name: string }) => m.name));
    for (const v of ['Mitral valve', 'Tricuspid valve', 'Aortic valve', 'Pulmonary valve'])
      names.add(v); // group nodes, named from their leaflets
    for (const h of heartManifest.hotspots) {
      expect(names.has(h.label)).toBe(true);
      expect(h.explanation).toMatch(/needs expert review\.$/);
    }
  });

  it('every valve leaflet names the valve it is grouped under', () => {
    const view = new DataView(glb.buffer, glb.byteOffset);
    const json = JSON.parse(new TextDecoder().decode(glb.slice(20, 20 + view.getUint32(12, true))));
    const nodes: { name: string; children?: number[] }[] = json.nodes;
    const valves = heartManifest.model!.layers.find((l) => l.key === 'valves')!;
    expect([...valves.nodeNames].sort()).toEqual([
      'Aortic valve',
      'Mitral valve',
      'Pulmonary valve',
      'Tricuspid valve',
    ]);
    let leaflets = 0;
    for (const v of valves.nodeNames) {
      const node = nodes.find((n) => n.name === v)!;
      expect(node.children?.length).toBeGreaterThan(0);
      for (const c of node.children!) {
        expect(nodes[c].name.toLowerCase().endsWith(v.toLowerCase())).toBe(true);
        leaflets++;
      }
    }
    expect(leaflets).toBe(11);
  });

  it('has a PNG fallback and a lab lesson the server would accept', () => {
    expect(Array.from(png.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(LessonContent.safeParse(heartLabLesson).success).toBe(true);
  });

  it('lab practice answers are real parts', () => {
    const ids = new Set(heartManifest.hotspots.map((h) => h.id));
    for (const t of HEART_LAB_PRACTICE) expect(ids.has(t.answer)).toBe(true);
  });
});
