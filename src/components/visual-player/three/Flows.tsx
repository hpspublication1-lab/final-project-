'use client';

/**
 * Flow paths (e.g. blood flow): a faint tube along each path, arrowheads that
 * show the direction even when nothing moves, and particles that travel along
 * it unless motion is reduced or paused.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Flow } from '@/lib/cee-visual/schemas';

type FlowDef = Flow;

const COLOURS: Record<FlowDef['kind'], string> = {
  deoxygenated: '#4D7CFE',
  oxygenated: '#FF4B4B',
  other: '#F5C542',
};

const SPEED = 0.9; // model units per second at speed 1
const PARTICLE_GAP = 0.22;
const ARROW_GAP = 0.6;

function FlowPath({
  points,
  colour,
  moving,
  speed,
}: {
  points: [number, number, number][];
  colour: string;
  moving: boolean;
  speed: number;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        points.map((p) => new THREE.Vector3(...p)),
        false,
        'centripetal'
      ),
    [points]
  );
  const length = useMemo(() => curve.getLength(), [curve]);
  const tube = useMemo(
    () => new THREE.TubeGeometry(curve, Math.max(64, Math.round(length * 40)), 0.035, 8, false),
    [curve, length]
  );
  const arrowCount = Math.max(1, Math.floor(length / ARROW_GAP));
  const particleCount = Math.max(2, Math.floor(length / PARTICLE_GAP));
  const arrows = useRef<THREE.InstancedMesh>(null);
  const particles = useRef<THREE.InstancedMesh>(null);
  const phase = useRef(0);

  useEffect(() => () => tube.dispose(), [tube]);

  // Arrowheads: fixed, pointing along the path.
  useEffect(() => {
    const mesh = arrows.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < arrowCount; i++) {
      const u = (i + 0.5) / arrowCount;
      q.setFromUnitVectors(up, curve.getTangentAt(u).normalize());
      m.compose(curve.getPointAt(u), q, new THREE.Vector3(1, 1, 1));
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    invalidate();
  }, [curve, arrowCount, invalidate]);

  const place = () => {
    const mesh = particles.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    for (let i = 0; i < particleCount; i++) {
      const u = (i / particleCount + phase.current) % 1;
      m.makeTranslation(curve.getPointAt(u));
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  useEffect(place);

  useFrame((_, delta) => {
    if (!moving) return;
    phase.current = (phase.current + (Math.min(delta, 0.1) * SPEED * speed) / length) % 1;
    place();
    invalidate();
  });

  return (
    <group>
      <mesh geometry={tube} renderOrder={2}>
        <meshBasicMaterial color={colour} transparent opacity={0.28} depthWrite={false} />
      </mesh>
      <instancedMesh ref={arrows} args={[undefined, undefined, arrowCount]} renderOrder={3}>
        <coneGeometry args={[0.075, 0.2, 12]} />
        <meshBasicMaterial color={colour} />
      </instancedMesh>
      {moving && (
        <instancedMesh ref={particles} args={[undefined, undefined, particleCount]} renderOrder={3}>
          <sphereGeometry args={[0.05, 10, 10]} />
          <meshBasicMaterial color={colour} />
        </instancedMesh>
      )}
    </group>
  );
}

export default function Flows({
  flows,
  moving,
  speed,
}: {
  flows: readonly FlowDef[];
  moving: boolean;
  speed: number;
}) {
  return (
    <group>
      {flows.map((f) =>
        f.paths.map((p, i) => (
          <FlowPath
            key={`${f.key}-${i}`}
            points={p as [number, number, number][]}
            colour={COLOURS[f.kind]}
            moving={moving}
            speed={speed}
          />
        ))
      )}
    </group>
  );
}

export const FLOW_COLOURS = COLOURS;
