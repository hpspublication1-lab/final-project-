'use client';

/**
 * three.js renderer for MODEL_3D visuals (decision D2). Loaded only through
 * next/dynamic from VisualPlayerShell, so no other page carries three.js.
 *
 * It does what the shell asks (layers, highlights, camera) and reports what
 * happened (loaded, failed, context lost, part picked). It keeps no lesson
 * state of its own.
 */
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { Flow, VisualAssetManifest } from '@/lib/cee-visual/schemas';
import { fileNodeNames } from './gltfNames';
import CycleAnimator, { type CycleCommand } from './three/CycleAnimator';
import Flows from './three/Flows';
import { StudioLighting, tissueMaterial } from './three/look';
import ModelLabels, { type LabelItem } from './three/ModelLabels';

type Vec3 = [number, number, number];
export interface CameraPose {
  position: Vec3;
  target: Vec3;
}

export interface Model3DRendererProps {
  url: string;
  manifest: VisualAssetManifest;
  visibleLayers: ReadonlySet<string>;
  highlight: readonly string[];
  selectedHotspotId: string | null;
  camera: CameraPose | null;
  /** Change to re-apply `camera` even if it is the same pose. */
  cameraNonce: number;
  reducedMotion: boolean;
  onLoaded(): void;
  onProgress(fraction: number | null): void;
  onError(code: string): void;
  onSelectHotspot(id: string): void;
  /** Practice: every click on the model, as the listed part it hit (null if none). */
  onModelClick?(hotspotId: string | null): void;
  onContextLost(): void;
  onContextRestored(): void;
  onInteract(): void;
  /** Lab only: lets the test page simulate a lost WebGL context. */
  onDebugReady?(api: { loseContext(): void }): void;
  /** Visual editor only: read the current view, and hear which part was clicked. */
  editor?: EditorHooks;
  /** Layers drawn see-through (only matters for visible layers). */
  ghostLayers?: ReadonlySet<string>;
  /** Show this node; everything else becomes faint and can't be clicked. */
  isolateNode?: string | null;
  /** Cut through the model: the side the normal points away from is removed. */
  section?: { point: Vec3; normal: Vec3 } | null;
  /** Flow paths to draw. */
  flows?: readonly Flow[];
  /** The cycle to play (manifest.model.cycle), and what to show. */
  cycleCommand?: CycleCommand;
  /** While a cycle plays, each new phase. */
  onCyclePhase?(key: string): void;
  /** Hotspots to label on the model. */
  labels?: readonly string[];
}

export interface EditorHooks {
  onReady(api: { getCamera(): CameraPose }): void;
  /** The file name of the clicked part (nearest named node), and the point clicked in model space. */
  onPick(pick: { nodeName: string | null; point: Vec3 }): void;
}

// Bytes are kept per URL for the page's lifetime, so recovering from a lost
// context doesn't download the model again (and works after the URL expires).
const byteCache = new Map<string, ArrayBuffer>();

async function fetchModel(url: string, onProgress: (f: number | null) => void, signal: AbortSignal): Promise<ArrayBuffer> {
  const cached = byteCache.get(url);
  if (cached) return cached;
  const res = await fetch(url, { signal, credentials: 'omit', cache: 'no-store' });
  if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { code: `HTTP_${res.status}` });
  const total = Number(res.headers.get('content-length')) || 0;
  if (!res.body || !total) {
    onProgress(null);
    const buf = await res.arrayBuffer();
    byteCache.set(url, buf);
    return buf;
  }
  const reader = res.body.getReader();
  const out = new Uint8Array(total);
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (received + value.length > total) throw Object.assign(new Error('size mismatch'), { code: 'SIZE_MISMATCH' });
    out.set(value, received);
    received += value.length;
    onProgress(received / total);
  }
  if (received !== total) throw Object.assign(new Error('truncated'), { code: 'TRUNCATED' });
  byteCache.set(url, out.buffer);
  return out.buffer;
}

interface LoadedModel {
  scene: THREE.Group;
  /** node name (as written in the file) → meshes under it */
  meshesByNode: Map<string, THREE.Mesh[]>;
  objectsByNode: Map<string, THREE.Object3D>;
  /** object → node name as written in the file */
  nameOf: Map<THREE.Object3D, string>;
  bounds: THREE.Sphere;
  caps: THREE.Mesh[];
}

function prepare(gltf: GLTF): LoadedModel {
  const scene = gltf.scene;
  const meshesByNode = new Map<string, THREE.Mesh[]>();
  // By the file's names: three.js rewrites names with spaces, dots, colons or slashes.
  const { objectsByName: objectsByNode, nameOf } = fileNodeNames(gltf);
  scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      const mesh = o as THREE.Mesh;
      // Own copy of each material, so highlighting one part never tints another that shares it.
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(tissueMaterial) : tissueMaterial(mesh.material);
      for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
        m.userData.base = { opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite };
      }
    }
  });
  // Cut faces: the inside of a cut part, drawn in a darker shade of its colour. Shown only while a cross-section is on.
  const caps: THREE.Mesh[] = [];
  const owners: THREE.Mesh[] = [];
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.isCap) return;
    const src = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
    const colour = (src.color ?? new THREE.Color('#999999')).clone().multiplyScalar(0.62);
    const cap = new THREE.Mesh(mesh.geometry, new THREE.MeshBasicMaterial({ color: colour, side: THREE.BackSide }));
    cap.userData.isCap = true;
    cap.visible = false;
    cap.raycast = () => {};
    mesh.userData.cap = cap;
    caps.push(cap);
    owners.push(mesh);
  });
  // Attached after the traversal: adding children while traversing would visit them too.
  owners.forEach((m, i) => m.add(caps[i]));
  for (const [name, obj] of objectsByNode) {
    const meshes: THREE.Mesh[] = [];
    obj.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !o.userData.isCap) meshes.push(o as THREE.Mesh);
    });
    meshesByNode.set(name, meshes);
  }
  const bounds = new THREE.Box3().setFromObject(scene).getBoundingSphere(new THREE.Sphere());
  return { scene, meshesByNode, objectsByNode, nameOf, bounds, caps };
}

function dispose(scene: THREE.Object3D) {
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
      m.dispose();
    }
  });
}

const NO_KEYS: ReadonlySet<string> = new Set();

// Warm amber: stands out against both the reds and blues typical of anatomy models.
const HIGHLIGHT = new THREE.Color('#FFB020');

type Mode = 'shown' | 'ghost' | 'hidden';
const RANK: Record<Mode, number> = { hidden: 0, ghost: 1, shown: 2 };

function isUnder(o: THREE.Object3D | null, root: THREE.Object3D | undefined): boolean {
  for (let n = o; n; n = n.parent) if (n === root) return true;
  return false;
}

function shownInScene(o: THREE.Object3D | null): boolean {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return true;
}

const materialsOf = (mesh: THREE.Mesh) => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]);

/** Layer visibility, see-through layers, isolation and the cross-section, applied to every mesh. */
function applyAppearance(
  model: LoadedModel,
  manifest: VisualAssetManifest,
  visible: ReadonlySet<string>,
  ghost: ReadonlySet<string>,
  isolateNode: string | null,
  plane: THREE.Plane | null
) {
  const mode = new Map<string, Mode>();
  for (const l of manifest.model?.layers ?? []) {
    const m: Mode = visible.has(l.key) ? (ghost.has(l.key) ? 'ghost' : 'shown') : 'hidden';
    // A node in several layers takes the most visible of them.
    for (const n of l.nodeNames) if (!mode.has(n) || RANK[m] > RANK[mode.get(n)!]) mode.set(n, m);
  }
  for (const [name, m] of mode) {
    const obj = model.objectsByNode.get(name);
    if (obj) obj.visible = m !== 'hidden';
  }
  const ghostRoots = [...mode].filter(([, m]) => m === 'ghost').map(([n]) => model.objectsByNode.get(n));
  const isolated = isolateNode ? model.objectsByNode.get(isolateNode) : undefined;
  const clip = plane ? [plane] : null;
  model.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.isCap) return;
    const awayFromIsolated = Boolean(isolated) && !isUnder(mesh, isolated);
    const ghosted = awayFromIsolated || ghostRoots.some((g) => g && isUnder(mesh, g));
    mesh.userData.ghost = ghosted;
    for (const m of materialsOf(mesh)) {
      const base = m.userData.base as { opacity: number; transparent: boolean; depthWrite: boolean };
      if (ghosted) {
        m.transparent = true;
        m.opacity = Math.min(base.opacity, awayFromIsolated ? 0.045 : 0.16);
        m.depthWrite = false;
      } else {
        m.transparent = base.transparent;
        m.opacity = base.opacity;
        m.depthWrite = base.depthWrite;
      }
      if ((m.clippingPlanes?.length ?? 0) !== (clip?.length ?? 0)) {
        m.clippingPlanes = clip;
        m.needsUpdate = true;
      }
    }
    const cap = mesh.userData.cap as THREE.Mesh | undefined;
    if (cap) {
      cap.visible = Boolean(plane) && !ghosted;
      const cm = cap.material as THREE.Material;
      if ((cm.clippingPlanes?.length ?? 0) !== (clip?.length ?? 0)) {
        cm.clippingPlanes = clip;
        cm.needsUpdate = true;
      }
    }
  });
}

function applyHighlight(model: LoadedModel, names: ReadonlySet<string>) {
  for (const [name, meshes] of model.meshesByNode) {
    const on = names.has(name);
    for (const mesh of meshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        if (!std.emissive) continue;
        if (std.userData.baseEmissive === undefined) {
          std.userData.baseEmissive = std.emissive.getHex();
          std.userData.baseIntensity = std.emissiveIntensity;
        }
        std.userData.highlighted = on;
        if (on) {
          std.emissive.copy(HIGHLIGHT);
          std.emissiveIntensity = 0.6;
        } else {
          std.emissive.setHex(std.userData.baseEmissive as number);
          std.emissiveIntensity = std.userData.baseIntensity as number;
        }
      }
    }
  }
}

function CameraRig({
  pose,
  nonce,
  reducedMotion,
  defaultTarget,
}: {
  pose: CameraPose | null;
  nonce: number;
  reducedMotion: boolean;
  defaultTarget: THREE.Vector3;
}) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update(): void } | null;
  const invalidate = useThree((s) => s.invalidate);
  const anim = useRef<{ fromPos: THREE.Vector3; fromTarget: THREE.Vector3; toPos: THREE.Vector3; toTarget: THREE.Vector3; t: number } | null>(null);
  const applied = useRef(false);

  useEffect(() => {
    if (!controls) return;
    if (!pose) {
      if (!applied.current) {
        controls.target.copy(defaultTarget);
        controls.update();
        applied.current = true;
        invalidate();
      }
      return;
    }
    const toPos = new THREE.Vector3(...pose.position);
    const toTarget = new THREE.Vector3(...pose.target);
    // The first pose is applied instantly; later ones animate unless motion is reduced.
    if (reducedMotion || !applied.current) {
      applied.current = true;
      camera.position.copy(toPos);
      controls.target.copy(toTarget);
      controls.update();
      anim.current = null;
      invalidate();
      return;
    }
    anim.current = { fromPos: camera.position.clone(), fromTarget: controls.target.clone(), toPos, toTarget, t: 0 };
    invalidate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, controls]);

  useFrame((_, delta) => {
    const a = anim.current;
    if (!a || !controls) return;
    a.t = Math.min(1, a.t + delta / 0.9);
    const e = a.t < 0.5 ? 4 * a.t ** 3 : 1 - (-2 * a.t + 2) ** 3 / 2; // ease in-out
    camera.position.lerpVectors(a.fromPos, a.toPos, e);
    controls.target.lerpVectors(a.fromTarget, a.toTarget, e);
    controls.update();
    if (a.t >= 1) anim.current = null;
    else invalidate();
  });
  return null;
}

/** Gives the visual editor the current view, for "use this view" buttons. */
function EditorBridge({ hooks }: { hooks: EditorHooks }) {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3 } | null;
  useEffect(() => {
    const r = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z].map((x) => Math.round(x * 1000) / 1000) as Vec3;
    hooks.onReady({ getCamera: () => ({ position: r(camera.position), target: r(controls?.target ?? new THREE.Vector3()) }) });
  }, [hooks, camera, controls]);
  return null;
}

function Scene(props: Model3DRendererProps & { model: LoadedModel }) {
  const { model, manifest, visibleLayers, highlight, selectedHotspotId, onSelectHotspot, onInteract } = props;
  const invalidate = useThree((s) => s.invalidate);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3 } | null;
  const ghostLayers = props.ghostLayers ?? NO_KEYS;
  const isolateNode = props.isolateNode ?? null;
  const plane = useMemo(
    () => (props.section ? new THREE.Plane().setFromNormalAndCoplanarPoint(new THREE.Vector3(...props.section.normal).normalize(), new THREE.Vector3(...props.section.point)) : null),
    [props.section]
  );
  const isCut = useCallback((p: THREE.Vector3) => Boolean(plane && plane.distanceToPoint(p) < -1e-4), [plane]);

  const hotspotByNode = useMemo(() => {
    const m = new Map<string, string>();
    for (const h of manifest.hotspots) if (h.targetNode && !m.has(h.targetNode)) m.set(h.targetNode, h.id);
    return m;
  }, [manifest.hotspots]);

  const selected = manifest.hotspots.find((h) => h.id === selectedHotspotId) ?? null;
  const highlightSet = useMemo(() => {
    const s = new Set(highlight);
    if (selected?.targetNode) s.add(selected.targetNode);
    return s;
  }, [highlight, selected]);

  useEffect(() => {
    applyAppearance(model, manifest, visibleLayers, ghostLayers, isolateNode, plane);
    invalidate();
  }, [model, manifest, visibleLayers, ghostLayers, isolateNode, plane, invalidate]);

  // Isolating a part brings it into view, keeping the direction the student is looking from.
  const [focus, setFocus] = useState<{ pose: CameraPose; n: number } | null>(null);
  useEffect(() => setFocus(null), [props.cameraNonce]);
  useEffect(() => {
    const obj = isolateNode ? model.objectsByNode.get(isolateNode) : undefined;
    if (!obj || !controls) return;
    const sphere = new THREE.Box3().setFromObject(obj).getBoundingSphere(new THREE.Sphere());
    const dir = camera.position.clone().sub(controls.target).normalize();
    const pos = sphere.center.clone().add(dir.multiplyScalar(Math.max(sphere.radius * 3.4, 1.4)));
    setFocus((f) => ({ pose: { position: [pos.x, pos.y, pos.z], target: [sphere.center.x, sphere.center.y, sphere.center.z] }, n: (f?.n ?? 0) + 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isolateNode, model]);

  const labelItems = useMemo((): LabelItem[] => {
    const ids = props.labels ?? [];
    return ids
      .map((id) => manifest.hotspots.find((h) => h.id === id))
      .filter((h): h is NonNullable<typeof h> => Boolean(h))
      .map((h) => ({ id: h.id, label: h.label, nodeName: h.targetNode, position: h.position as Vec3 | undefined }));
  }, [props.labels, manifest.hotspots]);
  const occluders = useCallback(() => {
    const out: THREE.Object3D[] = [];
    for (const meshes of model.meshesByNode.values()) for (const m of meshes) if (!m.userData.ghost && shownInScene(m)) out.push(m);
    return out;
  }, [model]);

  useEffect(() => {
    applyHighlight(model, highlightSet);
    invalidate();
  }, [model, highlightSet, invalidate]);

  const labelPosition = useMemo((): Vec3 | null => {
    if (!selected) return null;
    if (selected.position) return selected.position;
    const obj = selected.targetNode ? model.objectsByNode.get(selected.targetNode) : undefined;
    if (!obj) return null;
    const box = new THREE.Box3().setFromObject(obj);
    const c = box.getCenter(new THREE.Vector3());
    return [c.x, box.max.y + 0.15, c.z];
  }, [selected, model]);

  const pick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 6) return; // a drag, not a click
    // Raycasting ignores visibility: let the click pass through parts that are hidden, see-through or cut away.
    if (!shownInScene(e.object) || e.object.userData.ghost || isCut(e.point)) return;
    e.stopPropagation();
    if (props.editor) {
      let n: THREE.Object3D | null = e.object;
      while (n && !model.nameOf.has(n)) n = n.parent;
      const r = (x: number) => Math.round(x * 1000) / 1000;
      props.editor.onPick({ nodeName: n ? model.nameOf.get(n)! : null, point: [r(e.point.x), r(e.point.y), r(e.point.z)] });
    }
    let o: THREE.Object3D | null = e.object;
    while (o) {
      const name = model.nameOf.get(o);
      const id = name === undefined ? undefined : hotspotByNode.get(name);
      if (id) {
        props.onModelClick?.(id);
        onSelectHotspot(id);
        return;
      }
      o = o.parent;
    }
    props.onModelClick?.(null);
  };

  return (
    <>
      <StudioLighting />
      <primitive object={model.scene} onClick={pick} />
      {props.flows && props.flows.length > 0 && <Flows flows={props.flows} moving={!props.reducedMotion} speed={1} />}
      {manifest.model?.cycle && props.cycleCommand && (
        <CycleAnimator
          cycle={manifest.model.cycle}
          objectsByNode={model.objectsByNode}
          command={props.cycleCommand}
          reducedMotion={props.reducedMotion}
          onPhase={props.onCyclePhase}
        />
      )}
      {labelItems.length > 0 && <ModelLabels items={labelItems} objectsByNode={model.objectsByNode} occluders={occluders} isCut={isCut} plane={plane} />}
      {manifest.hotspots
        .filter((h) => !h.targetNode && h.position)
        .map((h) => (
          <mesh key={h.id} position={h.position} onClick={(e) => (e.stopPropagation(), props.onModelClick?.(h.id), onSelectHotspot(h.id))}>
            <sphereGeometry args={[0.06, 16, 16]} />
            <meshStandardMaterial color={h.id === selectedHotspotId ? '#00BFA5' : '#5243E0'} />
          </mesh>
        ))}
      {selected && labelPosition && (
        <Html position={labelPosition} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <span className="whitespace-nowrap rounded-md bg-[rgba(9,13,26,0.88)] px-2 py-1 text-xs font-semibold text-white shadow">
            {selected.label}
          </span>
        </Html>
      )}
      <CameraRig
        pose={focus?.pose ?? props.camera}
        nonce={props.cameraNonce * 1000 + (focus?.n ?? 0)}
        reducedMotion={props.reducedMotion}
        defaultTarget={model.bounds.center}
      />
      {props.editor && <EditorBridge hooks={props.editor} />}
      <OrbitControls
        makeDefault
        enableDamping={!props.reducedMotion}
        minDistance={model.bounds.radius * 0.4}
        maxDistance={model.bounds.radius * 6}
        onStart={onInteract}
      />
    </>
  );
}

export default function Model3DRenderer(props: Model3DRendererProps) {
  const { url, onLoaded, onError, onProgress, onContextLost, onContextRestored, onDebugReady } = props;
  const [model, setModel] = useState<LoadedModel | null>(null);
  const callbacks = useRef({ onLoaded, onError, onProgress, onContextLost, onContextRestored });
  callbacks.current = { onLoaded, onError, onProgress, onContextLost, onContextRestored };
  // React Three Fiber forces the old context to be lost ~500 ms after unmount.
  // That is cleanup, not a crash, so a retired renderer reports nothing.
  const retired = useRef(false);
  useEffect(() => {
    retired.current = false;
    return () => {
      retired.current = true;
    };
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    let loaded: LoadedModel | null = null;
    (async () => {
      try {
        const bytes = await fetchModel(url, (f) => callbacks.current.onProgress(f), ctrl.signal);
        const gltf = await new GLTFLoader().parseAsync(bytes, '');
        if (ctrl.signal.aborted) return dispose(gltf.scene);
        loaded = prepare(gltf);
        setModel(loaded);
      } catch (e) {
        if (ctrl.signal.aborted) return;
        const code = (e as { code?: string }).code ?? 'PARSE_FAILED';
        callbacks.current.onError(code);
      }
    })();
    return () => {
      ctrl.abort();
      if (loaded) dispose(loaded.scene);
    };
  }, [url]);

  const initial = props.manifest.model?.initialCamera;
  const fitPosition = useMemo((): Vec3 => {
    if (initial) return initial.position;
    if (!model) return [0, 0, 6];
    const r = model.bounds.radius || 1;
    const c = model.bounds.center;
    return [c.x, c.y + r * 0.4, c.z + r * 2.6];
  }, [initial, model]);

  if (!model) return null;

  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true, powerPreference: 'default' }}
      camera={{ fov: 40, near: 0.05, far: Math.max(100, model.bounds.radius * 20), position: fitPosition }}
      onCreated={({ gl }) => {
        gl.localClippingEnabled = true;
        const canvas = gl.domElement;
        canvas.addEventListener('webglcontextlost', (e) => {
          e.preventDefault(); // allows the browser to restore the context
          if (!retired.current) callbacks.current.onContextLost();
        });
        canvas.addEventListener('webglcontextrestored', () => {
          if (!retired.current) callbacks.current.onContextRestored();
        });
        onDebugReady?.({
          loseContext: () => {
            const ext = gl.getContext().getExtension('WEBGL_lose_context');
            ext?.loseContext();
            window.setTimeout(() => ext?.restoreContext(), 1200);
          },
        });
        onLoaded();
      }}
    >
      <Scene {...props} model={model} />
    </Canvas>
  );
}
