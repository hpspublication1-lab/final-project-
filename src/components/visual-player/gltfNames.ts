/**
 * three.js renames glTF nodes when it loads them: whitespace becomes "_" and
 * ".", ":", "/", "[" and "]" are dropped ("Left Ventricle" → "Left_Ventricle",
 * "heart.001" → "heart001"), and repeated names get a suffix. Manifests name
 * parts exactly as the file does (that is what the upload checks read), so the
 * player must look parts up by the file's names, not by three.js's.
 */
import type * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface FileNames {
  /** File node name → the object three.js made for it (first one if the name repeats). */
  objectsByName: Map<string, THREE.Object3D>;
  /** Object → the file node name it came from. */
  nameOf: Map<THREE.Object3D, string>;
}

export function fileNodeNames(gltf: Pick<GLTF, 'scene' | 'parser'>): FileNames {
  const nodes = ((gltf.parser.json as { nodes?: { name?: unknown }[] }).nodes ?? []) as { name?: unknown }[];
  const objectsByName = new Map<string, THREE.Object3D>();
  const nameOf = new Map<THREE.Object3D, string>();
  gltf.scene.traverse((o) => {
    const index = gltf.parser.associations.get(o)?.nodes;
    const name = index === undefined ? undefined : nodes[index]?.name;
    if (typeof name !== 'string' || name.length === 0) return;
    nameOf.set(o, name);
    if (!objectsByName.has(name)) objectsByName.set(name, o);
  });
  return { objectsByName, nameOf };
}
