'use client';

/**
 * Labels pinned to parts of the model. Positions follow the camera every
 * frame; whether each label shows (not hidden behind another part, not
 * overlapping a label earlier in the list) is worked out once the camera
 * settles, so animation stays smooth.
 */
import { Html } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

export interface LabelItem {
  id: string;
  label: string;
  nodeName?: string;
  position?: [number, number, number];
}

/**
 * Candidate pin points on the part's surface: first the one nearest its middle,
 * then points spread over it, so a label can still show when one side is hidden.
 */
function anchorsFor(item: LabelItem, objectsByNode: Map<string, THREE.Object3D>): THREE.Vector3[] {
  if (item.position) return [new THREE.Vector3(...item.position)];
  const obj = item.nodeName ? objectsByNode.get(item.nodeName) : undefined;
  if (!obj) return [];
  obj.updateWorldMatrix(true, true);
  const centre = new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());
  const pts: THREE.Vector3[] = [];
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.isCap) return;
    const pos = mesh.geometry.getAttribute('position');
    const step = Math.max(1, Math.floor(pos.count / 1500));
    for (let i = 0; i < pos.count; i += step)
      pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld));
  });
  if (!pts.length) return [];
  let first = pts[0];
  for (const p of pts) if (p.distanceToSquared(centre) < first.distanceToSquared(centre)) first = p;
  // Farthest-point sampling: each next candidate is the point farthest from those already chosen.
  const out = [first];
  const d = pts.map((p) => p.distanceToSquared(first));
  for (let k = 0; k < 15; k++) {
    let bi = 0;
    for (let i = 1; i < pts.length; i++) if (d[i] > d[bi]) bi = i;
    if (d[bi] < 1e-6) break;
    out.push(pts[bi]);
    for (let i = 0; i < pts.length; i++) d[i] = Math.min(d[i], pts[i].distanceToSquared(pts[bi]));
  }
  return out;
}

/** Room kept clear at the bottom of the view for the scene's caption bar. */
const BOTTOM_RESERVE = 52;

/**
 * A point well inside a part's cut face: the outline where the plane crosses the
 * part's triangles, then the grid point inside that outline farthest from it.
 */
function cutInterior(obj: THREE.Object3D, plane: THREE.Plane): THREE.Vector3 | null {
  const n = plane.normal;
  const u = new THREE.Vector3(1, 0, 0);
  if (Math.abs(n.dot(u)) > 0.9) u.set(0, 1, 0);
  u.sub(n.clone().multiplyScalar(n.dot(u))).normalize();
  const v = new THREE.Vector3().crossVectors(n, u);
  const origin = plane.coplanarPoint(new THREE.Vector3());
  const segs: [number, number, number, number][] = [];
  const a = new THREE.Vector3(),
    b = new THREE.Vector3(),
    c = new THREE.Vector3();
  obj.updateWorldMatrix(true, true);
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.isCap) return;
    const pos = mesh.geometry.getAttribute('position');
    const idx = mesh.geometry.getIndex();
    const count = idx ? idx.count : pos.count;
    for (let t = 0; t < count; t += 3) {
      const ia = idx ? idx.getX(t) : t,
        ib = idx ? idx.getX(t + 1) : t + 1,
        ic = idx ? idx.getX(t + 2) : t + 2;
      a.fromBufferAttribute(pos, ia).applyMatrix4(mesh.matrixWorld);
      b.fromBufferAttribute(pos, ib).applyMatrix4(mesh.matrixWorld);
      c.fromBufferAttribute(pos, ic).applyMatrix4(mesh.matrixWorld);
      const da = plane.distanceToPoint(a),
        db = plane.distanceToPoint(b),
        dc = plane.distanceToPoint(c);
      const hits: THREE.Vector3[] = [];
      for (const [p, q, dp, dq] of [
        [a, b, da, db],
        [b, c, db, dc],
        [c, a, dc, da],
      ] as [THREE.Vector3, THREE.Vector3, number, number][]) {
        if (dp < 0 !== dq < 0) hits.push(p.clone().lerp(q, dp / (dp - dq)));
      }
      if (hits.length === 2) {
        const [h1, h2] = hits.map((h) => h.sub(origin));
        segs.push([h1.dot(u), h1.dot(v), h2.dot(u), h2.dot(v)]);
      }
    }
  });
  if (segs.length < 3) return null;
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const [x1, y1, x2, y2] of segs) {
    minX = Math.min(minX, x1, x2);
    maxX = Math.max(maxX, x1, x2);
    minY = Math.min(minY, y1, y2);
    maxY = Math.max(maxY, y1, y2);
  }
  const inside = (x: number, y: number) => {
    let crossings = 0;
    for (const [x1, y1, x2, y2] of segs)
      if (y1 > y !== y2 > y && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) crossings++;
    return crossings % 2 === 1;
  };
  const distToOutline = (x: number, y: number) => {
    let best = Infinity;
    for (const [x1, y1, x2, y2] of segs) {
      const dx = x2 - x1,
        dy = y2 - y1,
        len = dx * dx + dy * dy || 1e-12;
      const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len));
      best = Math.min(best, Math.hypot(x - x1 - t * dx, y - y1 - t * dy));
    }
    return best;
  };
  let best: [number, number] | null = null;
  let bestD = 0;
  const N = 20;
  for (let i = 1; i < N; i++)
    for (let j = 1; j < N; j++) {
      const x = minX + ((maxX - minX) * i) / N,
        y = minY + ((maxY - minY) * j) / N;
      if (!inside(x, y)) continue;
      const d = distToOutline(x, y);
      if (d > bestD) {
        bestD = d;
        best = [x, y];
      }
    }
  return best
    ? origin.clone().add(u.clone().multiplyScalar(best[0])).add(v.clone().multiplyScalar(best[1]))
    : null;
}

type Placement = 'right' | 'left' | 'up' | 'down';
const PLACEMENTS: Placement[] = ['right', 'left', 'up', 'down'];
const PILL_TRANSFORM: Record<Placement, string> = {
  right: 'translate(8px, -50%)',
  left: 'translate(calc(-100% - 8px), -50%)',
  up: 'translate(-50%, calc(-100% - 9px))',
  down: 'translate(-50%, 9px)',
};

function isUnder(o: THREE.Object3D | null, root: THREE.Object3D | undefined): boolean {
  for (let n = o; n; n = n.parent) if (n === root) return true;
  return false;
}

function shownInScene(o: THREE.Object3D | undefined): boolean {
  for (let n: THREE.Object3D | null | undefined = o; n; n = n.parent) if (!n.visible) return false;
  return Boolean(o);
}

export default function ModelLabels({
  items,
  objectsByNode,
  occluders,
  isCut,
  plane,
}: {
  items: readonly LabelItem[];
  objectsByNode: Map<string, THREE.Object3D>;
  /** Meshes that can hide a label (shown, not see-through). */
  occluders(): THREE.Object3D[];
  /** True for points removed by a cross-section. */
  isCut(p: THREE.Vector3): boolean;
  /** The cross-section, when one is on. */
  plane?: THREE.Plane | null;
}) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const anchors = useMemo(
    () =>
      items.map((it) => ({
        item: it,
        candidates: anchorsFor(it, objectsByNode),
        shown: null as THREE.Vector3 | null,
      })),
    [items, objectsByNode]
  );
  const els = useRef<(HTMLDivElement | null)[]>([]);
  const lastCam = useRef(new THREE.Matrix4());
  const timer = useRef<number | undefined>(undefined);
  const settled = useRef(false);
  const cutCache = useRef(new Map<string, THREE.Vector3 | null>());

  const decide = () => {
    const ray = new THREE.Raycaster();
    const camPos = camera.getWorldPosition(new THREE.Vector3());
    const meshes = occluders();
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    const W = size.width;
    const H = size.height;

    const why = (point: THREE.Vector3, node: THREE.Object3D | undefined): string => {
      if (isCut(point)) return 'cut-away';
      const ndc = point.clone().project(camera);
      if (ndc.z > 1 || Math.abs(ndc.x) > 0.98 || Math.abs(ndc.y) > 0.96) return 'off-screen';
      const dir = point.clone().sub(camPos);
      const dist = dir.length();
      ray.set(camPos, dir.normalize());
      ray.far = dist + 0.05;
      const hit = ray.intersectObjects(meshes, false).find((h) => !isCut(h.point));
      return hit && hit.distance < dist - 0.06 && !isUnder(hit.object, node)
        ? 'behind-another-part'
        : 'visible';
    };

    anchors.forEach((a, i) => {
      const el = els.current[i];
      const pill = el?.lastElementChild as HTMLElement | null;
      if (!el || !pill) return;
      const node = a.item.nodeName ? objectsByNode.get(a.item.nodeName) : undefined;
      let state = 'no-anchor';
      a.shown = null;
      if (a.item.nodeName && !shownInScene(node)) state = 'part-hidden';
      else {
        const candidates = [...a.candidates];
        // A cut part: first try a point inside its cut face, where the part shows most clearly.
        if (plane && node) {
          const key = `${node.uuid}:${plane.normal.toArray().join(',')}:${plane.constant}`;
          if (!cutCache.current.has(key)) cutCache.current.set(key, cutInterior(node, plane));
          const inner = cutCache.current.get(key);
          if (inner) candidates.unshift(inner.clone().addScaledVector(plane.normal, 0.002));
        }
        const w = pill.offsetWidth;
        const h = pill.offsetHeight;
        for (const c of candidates) {
          const reason = why(c, node);
          if (reason !== 'visible') {
            if (state === 'no-anchor') state = reason; // report the first candidate's reason
            continue;
          }
          const v = c.clone().project(camera);
          const px = ((v.x + 1) / 2) * W;
          const py = ((1 - v.y) / 2) * H;
          const rectFor = (pl: Placement) =>
            pl === 'right'
              ? { x: px + 8, y: py - h / 2, w, h }
              : pl === 'left'
                ? { x: px - 8 - w, y: py - h / 2, w, h }
                : pl === 'up'
                  ? { x: px - w / 2, y: py - 9 - h, w, h }
                  : { x: px - w / 2, y: py + 9, w, h };
          const free = (r: { x: number; y: number; w: number; h: number }) =>
            r.x >= 2 &&
            r.y >= 2 &&
            r.x + r.w <= W - 2 &&
            r.y + r.h <= H - BOTTOM_RESERVE &&
            !placed.some(
              (p) =>
                r.x < p.x + p.w + 4 &&
                p.x < r.x + r.w + 4 &&
                r.y < p.y + p.h + 2 &&
                p.y < r.y + r.h + 2
            );
          const choice = PLACEMENTS.find((pl) => free(rectFor(pl)));
          if (!choice) {
            state = 'overlaps';
            continue; // another visible point on the part may have room
          }
          a.shown = c;
          state = 'shown';
          el.style.transform = `translate(${px}px, ${py}px)`;
          pill.style.transform = PILL_TRANSFORM[choice];
          placed.push(rectFor(choice));
          break;
        }
      }
      el.dataset.state = state;
      el.style.visibility = state === 'shown' ? 'visible' : 'hidden';
    });
  };

  useEffect(() => {
    settled.current = false;
    invalidate();
  }, [anchors, invalidate]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useFrame(() => {
    anchors.forEach(({ candidates, shown }, i) => {
      const el = els.current[i];
      const point = shown ?? candidates[0];
      if (!el || !point) return;
      const v = point.clone().project(camera);
      el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px)`;
    });
    if (!camera.matrixWorld.equals(lastCam.current) || !settled.current) {
      lastCam.current.copy(camera.matrixWorld);
      settled.current = true;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        decide();
      }, 140);
    }
  });

  return (
    <Html fullscreen zIndexRange={[15, 0]} style={{ pointerEvents: 'none' }}>
      <div aria-hidden="true">
        {anchors.map(({ item }, i) => (
          <div
            key={item.id}
            ref={(el) => {
              els.current[i] = el;
            }}
            data-label-id={item.id}
            className="absolute left-0 top-0"
            style={{ visibility: 'hidden' }}
          >
            <span className="absolute -left-[3px] -top-[3px] h-1.5 w-1.5 rounded-full bg-white shadow ring-1 ring-black/40" />
            <span
              className="absolute left-0 top-0 whitespace-nowrap rounded bg-[rgba(9,13,26,0.82)] px-1.5 py-0.5 text-[11px] font-medium leading-tight text-white shadow"
              style={{ transform: PILL_TRANSFORM.right }}
            >
              {item.label}
            </span>
          </div>
        ))}
      </div>
    </Html>
  );
}
