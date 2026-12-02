'use client';

/**
 * Lighting and materials for anatomy models: soft studio lighting from a
 * generated environment (no files fetched), and a slightly glossy, tissue-like
 * finish on the model's own colours.
 */
import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function StudioLighting() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    invalidate();
    return () => {
      scene.environment = null;
      env.dispose();
      room.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, invalidate]);
  return (
    <>
      <hemisphereLight args={['#fff6f0', '#3a4256', 0.55]} />
      <directionalLight position={[4, 6, 6]} intensity={1.6} />
      <directionalLight position={[-6, 1, -4]} intensity={0.55} color="#c9d6ff" />
    </>
  );
}

/** A glossier copy of a standard material, keeping its colour, maps and settings. */
export function tissueMaterial(source: THREE.Material): THREE.Material {
  if (
    !(source instanceof THREE.MeshStandardMaterial) ||
    source instanceof THREE.MeshPhysicalMaterial
  )
    return source.clone();
  const m = new THREE.MeshPhysicalMaterial();
  THREE.MeshStandardMaterial.prototype.copy.call(m, source);
  m.roughness = Math.min(source.roughness, 0.5);
  m.metalness = 0;
  m.clearcoat = 0.35;
  m.clearcoatRoughness = 0.38;
  m.sheen = 0.3;
  m.sheenRoughness = 0.55;
  m.sheenColor = source.color.clone().lerp(new THREE.Color('#ffffff'), 0.35);
  return m;
}
