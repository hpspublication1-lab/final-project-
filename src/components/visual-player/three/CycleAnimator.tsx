'use client';

/**
 * Plays a cycle (e.g. the cardiac cycle) on the model. For the phase on show:
 * - each valve listed as open shrinks back toward its rim, so the opening
 *   shows, and turns green; every other valve stays shut in its own colour;
 * - the parts the phase contracts shrink slightly toward their group's centre.
 *
 * This is schematic motion that shows open/closed and contracting/relaxed
 * states, not a simulation of tissue movement. With reduced motion, states
 * change without movement.
 */
import { useFrame, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Cycle } from '@/lib/cee-visual/schemas';

export interface CycleCommand {
  /** null: cycle off (model at rest). */
  phaseKey: string | null;
  playing: boolean;
  speed: number;
  /** Changes when the phase is chosen again, to restart from its beginning. */
  nonce: number;
}

const OPEN_SCALE = 0.42; // valve leaflets at this fraction of their size, in the valve's plane
const CONTRACT_SCALE = 0.93;
// Open valves turn green; closed ones keep their own colour. The phase's text also names the open valves,
// so nothing depends on telling colours apart.
const OPEN_TINT = new THREE.Color('#16C784');

interface Part {
  obj: THREE.Object3D;
  centre: THREE.Vector3;
  normal?: THREE.Vector3;
  current: number; // 1 = rest
  meshes: THREE.Mesh[];
}

function verticesOf(obj: THREE.Object3D): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  obj.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert();
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const pos = mesh.geometry.getAttribute('position');
    const toLocal = new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld);
    const step = Math.max(1, Math.floor(pos.count / 1500));
    for (let i = 0; i < pos.count; i += step)
      out.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(toLocal));
  });
  return out;
}

/** Smallest principal axis of a point cloud: the normal of a roughly flat valve. */
function planeNormal(points: THREE.Vector3[], centre: THREE.Vector3): THREE.Vector3 {
  const c = [0, 0, 0, 0, 0, 0]; // xx xy xz yy yz zz
  for (const p of points) {
    const x = p.x - centre.x,
      y = p.y - centre.y,
      z = p.z - centre.z;
    c[0] += x * x;
    c[1] += x * y;
    c[2] += x * z;
    c[3] += y * y;
    c[4] += y * z;
    c[5] += z * z;
  }
  const M = new THREE.Matrix3().set(c[0], c[1], c[2], c[1], c[3], c[4], c[2], c[4], c[5]);
  // Inverse power iteration on (M + εI) converges to the smallest eigenvector.
  const shift = new THREE.Matrix3().set(1e-9, 0, 0, 0, 1e-9, 0, 0, 0, 1e-9);
  const A = new THREE.Matrix3().copy(M);
  for (let i = 0; i < 9; i++) A.elements[i] += shift.elements[i];
  const inv = A.clone().invert();
  let v = new THREE.Vector3(0.3, 0.5, 0.8).normalize();
  for (let i = 0; i < 40; i++) v = v.applyMatrix3(inv).normalize();
  return v;
}

function meshesOf(obj: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  obj.traverse((o) => (o as THREE.Mesh).isMesh && out.push(o as THREE.Mesh));
  return out;
}

function setMatrix(part: Part, scale: number) {
  const { obj, centre, normal } = part;
  const m = new THREE.Matrix4();
  if (normal) {
    // Shrink within the valve's plane only: I − (1 − s)(I − nnᵀ)
    const n = normal,
      k = 1 - scale;
    m.set(
      1 - k * (1 - n.x * n.x),
      k * n.x * n.y,
      k * n.x * n.z,
      0,
      k * n.y * n.x,
      1 - k * (1 - n.y * n.y),
      k * n.y * n.z,
      0,
      k * n.z * n.x,
      k * n.z * n.y,
      1 - k * (1 - n.z * n.z),
      0,
      0,
      0,
      0,
      1
    );
  } else {
    m.makeScale(scale, scale, scale);
  }
  const t = new THREE.Matrix4().makeTranslation(centre.x, centre.y, centre.z);
  const back = new THREE.Matrix4().makeTranslation(-centre.x, -centre.y, -centre.z);
  obj.matrixAutoUpdate = false;
  obj.matrix.copy(t.multiply(m).multiply(back));
  obj.matrixWorldNeedsUpdate = true;
}

/** Colours a valve green (open) or red (closed), or back to its own colour. A highlight wins. */
function tint(meshes: THREE.Mesh[], colour: THREE.Color | null, amount: number) {
  for (const mesh of meshes) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const std = m as THREE.MeshStandardMaterial;
      if (!std.color || !std.emissive) continue;
      if (std.userData.cycleBase === undefined) std.userData.cycleBase = std.color.getHex();
      if (std.userData.highlighted) continue;
      std.color.setHex(std.userData.cycleBase);
      if (colour) std.color.lerp(colour, amount);
    }
  }
}

export default function CycleAnimator({
  cycle,
  objectsByNode,
  command,
  reducedMotion,
  onPhase,
}: {
  cycle: Cycle;
  objectsByNode: Map<string, THREE.Object3D>;
  command: CycleCommand;
  reducedMotion: boolean;
  onPhase?(key: string): void;
}) {
  const invalidate = useThree((s) => s.invalidate);

  const { valves, groups } = useMemo(() => {
    const valves = new Map<string, Part>();
    for (const name of cycle.valves) {
      const obj = objectsByNode.get(name);
      if (!obj) continue;
      const pts = verticesOf(obj);
      const box = new THREE.Box3().setFromPoints(pts);
      const centre = box.getCenter(new THREE.Vector3());
      valves.set(name, {
        obj,
        centre,
        normal: planeNormal(pts, centre),
        current: 1,
        meshes: meshesOf(obj),
      });
    }
    // Parts that contract in exactly the same phases move together, around their shared centre.
    const signature = new Map<string, string[]>();
    for (const p of cycle.phases)
      for (const n of p.contract) signature.set(n, [...(signature.get(n) ?? []), p.key]);
    const bySig = new Map<string, string[]>();
    for (const [n, sig] of signature)
      bySig.set(sig.join('|'), [...(bySig.get(sig.join('|')) ?? []), n]);
    const groups = new Map<string, Part>();
    for (const names of bySig.values()) {
      const objs = names
        .map((n) => objectsByNode.get(n))
        .filter((o): o is THREE.Object3D => Boolean(o));
      const box = new THREE.Box3();
      for (const o of objs) box.expandByObject(o);
      const centre = box.getCenter(new THREE.Vector3());
      for (const [i, o] of objs.entries())
        groups.set(names[i], { obj: o, centre, current: 1, meshes: [] });
    }
    return { valves, groups };
  }, [cycle, objectsByNode]);

  const total = useMemo(() => cycle.phases.reduce((s, p) => s + p.durationMs, 0), [cycle]);
  const clock = useRef(0);
  const lastPhase = useRef<string | null>(null);

  // Restart from the chosen phase.
  useEffect(() => {
    if (command.phaseKey === null) return;
    let t = 0;
    for (const p of cycle.phases) {
      if (p.key === command.phaseKey) break;
      t += p.durationMs;
    }
    clock.current = t;
    lastPhase.current = null;
    invalidate();
  }, [command.phaseKey, command.nonce, cycle, invalidate]);

  // Back to rest when the cycle is switched off, and when the component goes away.
  const restAll = useCallback(() => {
    for (const p of [...valves.values(), ...groups.values()]) {
      p.current = 1;
      p.obj.matrix.identity();
      p.obj.matrixAutoUpdate = true;
      p.obj.updateMatrix();
    }
    for (const v of valves.values()) tint(v.meshes, null, 0);
    invalidate();
  }, [valves, groups, invalidate]);
  const off = command.phaseKey === null;
  useEffect(() => {
    if (off) restAll();
  }, [off, restAll]);
  useEffect(() => restAll, [restAll]);

  useFrame((_, delta) => {
    if (command.phaseKey === null) return;
    const animate = command.playing && !reducedMotion;
    if (animate)
      clock.current = (clock.current + Math.min(delta, 0.1) * 1000 * command.speed) % total;
    let t = clock.current;
    let phase = cycle.phases[0];
    for (const p of cycle.phases) {
      if (t < p.durationMs) {
        phase = p;
        break;
      }
      t -= p.durationMs;
    }
    if (phase.key !== lastPhase.current) {
      lastPhase.current = phase.key;
      if (animate) onPhase?.(phase.key);
    }
    // Ease toward each part's target; jump straight there when not animating.
    const k = animate
      ? 1 - Math.exp(-Math.min(delta, 0.1) * 14 * Math.max(command.speed, 0.25) * 4)
      : 1;
    let moving = false;
    for (const [name, v] of valves) {
      const open = phase.open.includes(name);
      const target = open ? OPEN_SCALE : 1;
      v.current += (target - v.current) * k;
      if (Math.abs(target - v.current) > 1e-3) moving = true;
      setMatrix(v, v.current);
      tint(v.meshes, open ? OPEN_TINT : null, 0.8);
    }
    for (const [name, g] of groups) {
      const target = phase.contract.includes(name) ? CONTRACT_SCALE : 1;
      g.current += (target - g.current) * k;
      if (Math.abs(target - g.current) > 1e-3) moving = true;
      setMatrix(g, g.current);
    }
    if (animate || moving) invalidate();
  });

  return null;
}
