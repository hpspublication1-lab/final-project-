import { describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { box, buildGlb, packMeshes, sphere } from '@/lib/cee-visual/validators/glbWriter';
import { inspectGlb } from '@/lib/cee-visual/validators/glb';
import { fileNodeNames } from '../gltfNames';

// Names of the kind real anatomy exports use: spaces, dots, colons, slashes.
const NAMES = ['Left Ventricle', 'heart.001', 'Valve: mitral', 'SA node/approx', 'Plain'];

async function load() {
  const { json, bin } = packMeshes([
    box(NAMES[0], 1, [0.8, 0.2, 0.2]),
    sphere(NAMES[1], 0.4, [0.2, 0.2, 0.8], [2, 0, 0], 8),
    box(NAMES[2], 0.5, [0.2, 0.8, 0.2], [-2, 0, 0]),
    box(NAMES[3], 0.3, [0.8, 0.8, 0.2], [0, 2, 0]),
    box(NAMES[4], 0.3, [0.5, 0.5, 0.5], [0, -2, 0]),
  ]);
  const glb = buildGlb(json, bin);
  const gltf = await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength) as ArrayBuffer, '');
  return { gltf, glb };
}

describe('fileNodeNames', () => {
  it('finds every part by the name in the file, though three.js renames it', async () => {
    const { gltf } = await load();
    const threeNames: string[] = [];
    gltf.scene.traverse((o) => o.name && threeNames.push(o.name));
    // The renaming this guards against is real:
    expect(threeNames).toContain('Left_Ventricle');
    expect(threeNames).toContain('heart001');
    expect(threeNames).not.toContain('Left Ventricle');

    const { objectsByName, nameOf } = fileNodeNames(gltf);
    for (const n of NAMES) {
      const obj = objectsByName.get(n);
      expect(obj, n).toBeDefined();
      expect(nameOf.get(obj!)).toBe(n);
    }
  });

  it('uses the same names the upload checks record, so manifests and the player agree', async () => {
    const { gltf, glb } = await load();
    const report = inspectGlb(glb);
    const { objectsByName } = fileNodeNames(gltf);
    for (const n of report.nodeNames) expect(objectsByName.has(n), n).toBe(true);
  });
});
