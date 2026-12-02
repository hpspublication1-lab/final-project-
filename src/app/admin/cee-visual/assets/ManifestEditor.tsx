'use client';

/**
 * Parts, layers, guided tour and starting view for a 3D visual, edited against
 * a live preview in the same player students use. Saves the whole description
 * through PUT /asset-versions/:id/manifest, where the server checks every part
 * name against the model file again.
 *
 * Writing the explanations and captions is academic work: this screen only
 * records what the animator and subject expert write. Nothing here is generated.
 */
import { useMemo, useRef, useState } from 'react';
import VisualPlayerShell from '@/components/visual-player/VisualPlayerShell';
import type { CameraPose, EditorHooks } from '@/components/visual-player/Model3DRenderer';
import { VisualAssetManifest } from '@/lib/cee-visual/schemas';
import { checkManifest } from '@/lib/cee-visual/validators/manifest';
import { buttonPrimary, buttonSecondary, ceeAdmin, CeeAdminError, inputClass } from '../shared';

type Vec3 = [number, number, number];
type Manifest = VisualAssetManifest;
interface Nodes {
  nodeNames: string[];
  duplicateNodeNames: string[];
}
export interface EditorPreview {
  url: string;
  fallbackUrl: string | null;
  manifest: Manifest | null;
  nodes: Nodes | null;
}

interface PartDraft {
  id: string;
  label: string;
  targetNode: string;
  position: Vec3 | null;
  explanation: string;
}
interface LayerDraft {
  key: string;
  label: string;
  nodeNames: string[];
  visibleByDefault: boolean;
}
interface StepDraft {
  caption: string;
  seconds: number;
  camera: CameraPose | null;
  /** null: the layers students have on by default */
  visibleLayers: string[] | null;
  highlight: string[];
  /** Step settings this editor doesn't edit (cross-section, flows, cycle, labels…), kept as they are. */
  extra?: Record<string, unknown>;
}
interface TourDraft {
  key: string;
  title: string;
  steps: StepDraft[];
}
type PickTarget = { kind: 'part'; index: number } | { kind: 'layer'; index: number } | { kind: 'highlight'; index: number } | null;

const nextKey = (prefix: string, taken: string[]) => {
  let i = taken.length + 1;
  while (taken.includes(`${prefix}-${i}`)) i++;
  return `${prefix}-${i}`;
};
const fmt = (v: Vec3) => v.map((x) => x.toFixed(2)).join(', ');

function fromManifest(m: Manifest | null) {
  const parts: PartDraft[] = (m?.hotspots ?? []).map((h) => ({
    id: h.id,
    label: h.label,
    targetNode: h.targetNode ?? '',
    position: h.targetNode ? null : ((h.position as Vec3 | undefined) ?? null),
    explanation: h.explanation ?? '',
  }));
  const layers: LayerDraft[] = (m?.model?.layers ?? []).map((l) => ({ key: l.key, label: l.label, nodeNames: [...l.nodeNames], visibleByDefault: l.visibleByDefault }));
  const s = m?.sequences[0];
  const tour: TourDraft | null = s
    ? {
        key: s.key,
        title: s.title,
        steps: s.steps.map((st, i) => {
          const { atMs: _atMs, caption: _caption, camera: _camera, visibleLayers: _visible, highlight: _highlight, ...extra } = st;
          return {
            caption: st.caption,
            seconds: i < s.steps.length - 1 ? Math.max(1, Math.round((s.steps[i + 1].atMs - st.atMs) / 1000)) : 5,
            camera: (st.camera as CameraPose | undefined) ?? null,
            visibleLayers: st.visibleLayers ?? null,
            highlight: st.highlight ?? [],
            extra,
          };
        }),
      }
    : null;
  return { parts, layers, tour, initialCamera: (m?.model?.initialCamera as CameraPose | undefined) ?? null };
}

/** A filterable checklist of the model's parts. */
function PartChecklist({ nodes, chosen, onChange, label }: { nodes: Nodes; chosen: string[]; onChange(next: string[]): void; label: string }) {
  const [filter, setFilter] = useState('');
  const dupes = new Set(nodes.duplicateNodeNames);
  const shown = nodes.nodeNames.filter((n) => n.toLowerCase().includes(filter.trim().toLowerCase()));
  return (
    <fieldset className="space-y-1">
      <legend className="text-xs font-medium">
        {label} ({chosen.length} chosen)
      </legend>
      {nodes.nodeNames.length > 8 && <input className={inputClass} aria-label={`Filter ${label.toLowerCase()}`} placeholder="Filter by name" value={filter} onChange={(e) => setFilter(e.target.value)} />}
      <ul className="max-h-40 space-y-0.5 overflow-y-auto rounded-lg border border-border p-2">
        {shown.map((n) => (
          <li key={n}>
            <label className={`flex items-center gap-2 text-xs ${dupes.has(n) ? 'text-muted-foreground' : ''}`}>
              <input
                type="checkbox"
                checked={chosen.includes(n)}
                disabled={dupes.has(n)}
                onChange={(e) => onChange(e.target.checked ? [...chosen, n] : chosen.filter((x) => x !== n))}
              />
              <span className="break-all">{n}</span>
              {dupes.has(n) && <span>(name used more than once in the file; rename it in the model to use it)</span>}
            </label>
          </li>
        ))}
        {shown.length === 0 && <li className="text-xs text-muted-foreground">No part matches.</li>}
      </ul>
    </fieldset>
  );
}

export default function ManifestEditor({
  versionId,
  versionNumber,
  preview,
  onSaved,
  onClose,
}: {
  versionId: string;
  versionNumber: number;
  preview: EditorPreview;
  onSaved(message: string): Promise<void>;
  onClose(): void;
}) {
  const start = useMemo(() => fromManifest(preview.manifest), [preview.manifest]);
  const [parts, setParts] = useState<PartDraft[]>(start.parts);
  const [layers, setLayers] = useState<LayerDraft[]>(start.layers);
  const [tour, setTour] = useState<TourDraft | null>(start.tour);
  const [initialCamera, setInitialCamera] = useState<CameraPose | null>(start.initialCamera);
  const [pick, setPick] = useState<PickTarget>(null);
  const [lastPick, setLastPick] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ message: string; issues: string[] } | null>(null);
  const nodes: Nodes = useMemo(() => preview.nodes ?? { nodeNames: [], duplicateNodeNames: [] }, [preview.nodes]);
  const usable = useMemo(() => new Set(nodes.nodeNames.filter((n) => !nodes.duplicateNodeNames.includes(n))), [nodes]);
  const base = preview.manifest;

  // ── Build and check ───────────────────────────────────────────────────────
  const build = (): unknown => {
    if (!base) return null;
    let at = 0;
    const steps = (tour?.steps ?? []).map((st) => {
      const keptExtra = { ...(st.extra ?? {}) } as Record<string, unknown>;
      // A see-through layer that has since been removed is dropped, like visibleLayers.
      if (Array.isArray(keptExtra.ghostLayers)) keptExtra.ghostLayers = (keptExtra.ghostLayers as string[]).filter((k) => layers.some((l) => l.key === k));
      if (Array.isArray(keptExtra.labels)) keptExtra.labels = (keptExtra.labels as string[]).filter((id) => parts.some((pt) => pt.id === id));
      const out = {
        ...keptExtra,
        atMs: at,
        caption: st.caption.trim(),
        ...(st.camera ? { camera: st.camera } : {}),
        ...(st.visibleLayers ? { visibleLayers: st.visibleLayers.filter((k) => layers.some((l) => l.key === k)) } : {}),
        ...(st.highlight.length ? { highlight: st.highlight } : {}),
      };
      at += Math.round(st.seconds * 1000);
      return out;
    });
    return {
      ...base,
      model: {
        // Flows, sections and the cycle aren't edited here; keep them as they are.
        ...(base?.model?.flows ? { flows: base.model.flows } : {}),
        ...(base?.model?.sections ? { sections: base.model.sections } : {}),
        ...(base?.model?.cycle ? { cycle: base.model.cycle } : {}),
        format: 'glb',
        ...(initialCamera ? { initialCamera } : {}),
        layers: layers.map((l) => ({ key: l.key, label: l.label.trim(), nodeNames: l.nodeNames, visibleByDefault: l.visibleByDefault })),
      },
      hotspots: parts.map((p) => ({
        id: p.id,
        label: p.label.trim(),
        ...(p.targetNode ? { targetNode: p.targetNode } : p.position ? { position: p.position } : {}),
        ...(p.explanation.trim() ? { explanation: p.explanation.trim() } : {}),
      })),
      // Students see the first tour. Any further ones already saved are kept as they are.
      sequences: [...(tour && steps.length ? [{ key: tour.key, title: tour.title.trim(), steps }] : []), ...(base.sequences ?? []).slice(1)],
    };
  };

  const problems = (() => {
    const out: string[] = [];
    parts.forEach((p, i) => {
      const name = `Part ${i + 1}${p.label.trim() ? ` (“${p.label.trim()}”)` : ''}`;
      if (!p.label.trim()) out.push(`${name} needs a name students see.`);
      if (!p.targetNode && !p.position) out.push(`${name} needs a part of the model, or a point clicked on it.`);
    });
    layers.forEach((l, i) => {
      const name = `Layer ${i + 1}${l.label.trim() ? ` (“${l.label.trim()}”)` : ''}`;
      if (!l.label.trim()) out.push(`${name} needs a name students see.`);
      if (l.nodeNames.length === 0) out.push(`${name} needs at least one part of the model.`);
    });
    if (tour) {
      if (!tour.title.trim()) out.push('The guided tour needs a title.');
      if (tour.steps.length === 0) out.push('The guided tour needs at least one step, or remove the tour.');
      tour.steps.forEach((s, i) => {
        if (!s.caption.trim()) out.push(`Tour step ${i + 1} needs a caption.`);
        if (!(s.seconds >= 1 && s.seconds <= 600)) out.push(`Tour step ${i + 1}: show it for 1 to 600 seconds.`);
      });
    }
    if (out.length) return out;
    const c = checkManifest(build(), preview.nodes as never);
    return c.ok ? [] : c.errors.map((e) => e.message);
  })();

  // ── Live preview ──────────────────────────────────────────────────────────
  const [shown, setShown] = useState<{ manifest: Manifest; n: number } | null>(base ? { manifest: base, n: 0 } : null);
  const refresh = () => {
    const parsed = VisualAssetManifest.safeParse(build());
    if (parsed.success) setShown((s) => ({ manifest: parsed.data, n: (s?.n ?? 0) + 1 }));
  };
  const canRefresh = VisualAssetManifest.safeParse(build()).success;

  // Stable hooks for the renderer; they read the latest state through refs.
  const cameraApi = useRef<{ getCamera(): CameraPose } | null>(null);
  const [viewReady, setViewReady] = useState(false);
  const onPick = useRef<(p: { nodeName: string | null; point: Vec3 }) => void>(() => {});
  onPick.current = ({ nodeName, point }) => {
    const ok = nodeName !== null && usable.has(nodeName);
    setLastPick(nodeName ? (ok ? nodeName : `${nodeName} (can’t be used: the name appears more than once)`) : `a point at ${fmt(point)}`);
    if (!pick) return;
    if (pick.kind === 'part') {
      setParts((ps) => ps.map((p, i) => (i !== pick.index ? p : ok ? { ...p, targetNode: nodeName!, position: null } : { ...p, targetNode: '', position: point })));
      setPick(null);
    } else if (ok && pick.kind === 'layer') {
      setLayers((ls) => ls.map((l, i) => (i !== pick.index ? l : { ...l, nodeNames: l.nodeNames.includes(nodeName!) ? l.nodeNames.filter((x) => x !== nodeName) : [...l.nodeNames, nodeName!] })));
    } else if (ok && pick.kind === 'highlight') {
      setTour((t) =>
        t && { ...t, steps: t.steps.map((s, i) => (i !== pick.index ? s : { ...s, highlight: s.highlight.includes(nodeName!) ? s.highlight.filter((x) => x !== nodeName) : [...s.highlight, nodeName!] })) }
      );
    }
  };
  const hooks = useMemo<EditorHooks>(
    () => ({
      onReady: (api) => {
        cameraApi.current = api;
        setViewReady(true);
      },
      onPick: (p) => onPick.current(p),
    }),
    []
  );
  const previewRef = useRef<HTMLDivElement>(null);
  const startPick = (t: Exclude<PickTarget, null>) => {
    setPick((cur) => (cur && cur.kind === t.kind && cur.index === t.index ? null : t));
    previewRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const currentView = () => cameraApi.current?.getCamera() ?? null;

  const pickHint =
    pick?.kind === 'part'
      ? `Click the part (or a point) in the 3D view for part ${pick.index + 1}.`
      : pick?.kind === 'layer'
        ? `Click parts in the 3D view to add them to layer ${pick.index + 1}, or click again to remove. Choose “Done” when finished.`
        : pick?.kind === 'highlight'
          ? `Click parts in the 3D view to highlight them at tour step ${pick.index + 1}. Choose “Done” when finished.`
          : null;

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await ceeAdmin(`/asset-versions/${versionId}/manifest`, { method: 'PUT', json: build() });
      await onSaved(`Saved the parts, layers and tour for version ${versionNumber}.`);
    } catch (e) {
      const issues = e instanceof CeeAdminError ? ((e.details.issues as { message: string; path?: string }[] | undefined) ?? []).map((i) => (i.path ? `${i.path}: ${i.message}` : i.message)) : [];
      setError({ message: e instanceof CeeAdminError ? e.message : String(e), issues });
    } finally {
      setSaving(false);
    }
  };

  const layerName = (k: string) => layers.find((l) => l.key === k)?.label.trim() || k;
  const pickButton = (t: Exclude<PickTarget, null>, idle: string) => {
    const on = pick?.kind === t.kind && pick.index === t.index;
    return (
      <button type="button" className={`text-xs ${on ? 'font-semibold text-primary' : 'text-primary hover:underline'}`} aria-pressed={on} disabled={!viewReady} onClick={() => startPick(t)}>
        {on ? 'Done' : idle}
      </button>
    );
  };

  if (!base) {
    return <p className="rounded-lg bg-warning-light p-3 text-sm">Describe this version first (title, text description and 2D fallback). Then add its parts, layers and tour.</p>;
  }

  return (
    <div className="rounded-lg border border-dashed border-border p-4 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">Parts, layers and tour for version {versionNumber}</h3>
          <p className="text-sm text-muted-foreground">
            Names, explanations and captions are what students read: write them with the subject expert. They are fixed once this version is sent for review.
          </p>
        </div>
        <button type="button" className={buttonSecondary} onClick={onClose}>
          Close
        </button>
      </div>

      <div ref={previewRef} className="space-y-2">
        {shown && (
          <VisualPlayerShell
            key={shown.n}
            visual={{ assetVersionId: versionId, manifest: shown.manifest, modelUrl: preview.url, fallbackUrl: preview.fallbackUrl ?? undefined }}
            editor={hooks}
          />
        )}
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <button type="button" className={buttonSecondary} onClick={refresh} disabled={!canRefresh}>
            Show my changes in the preview
          </button>
          {!viewReady && <span className="text-muted-foreground">Picking parts and views needs the 3D preview; it isn’t showing on this device.</span>}
          {lastPick && <span className="text-muted-foreground">Last clicked: {lastPick}</span>}
        </div>
        {pickHint && (
          <p role="status" className="rounded-lg border border-primary px-3 py-2 text-sm">
            {pickHint}
          </p>
        )}
      </div>

      {/* Starting view */}
      <section className="space-y-2" aria-labelledby={`sv-${versionId}`}>
        <h4 id={`sv-${versionId}`} className="text-sm font-semibold">
          Starting view
        </h4>
        <p className="text-sm text-muted-foreground">
          {initialCamera ? `Set (camera at ${fmt(initialCamera.position)}, looking at ${fmt(initialCamera.target)}).` : 'Not set: the model opens framed to fit.'}
        </p>
        <div className="flex gap-2">
          <button type="button" className={buttonSecondary} disabled={!viewReady} onClick={() => setInitialCamera(currentView())}>
            Use the current view
          </button>
          {initialCamera && (
            <button type="button" className={buttonSecondary} onClick={() => setInitialCamera(null)}>
              Clear
            </button>
          )}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Parts */}
        <section className="space-y-3" aria-labelledby={`parts-${versionId}`}>
          <h4 id={`parts-${versionId}`} className="text-sm font-semibold">
            Parts students can choose ({parts.length})
          </h4>
          {parts.map((p, i) => (
            <fieldset key={p.id} className="rounded-lg border border-border p-3 space-y-2">
              <legend className="px-1 text-xs font-medium">Part {i + 1}</legend>
              <label className="block space-y-1">
                <span className="text-xs">Name students see</span>
                <input className={inputClass} maxLength={120} value={p.label} onChange={(e) => setParts(parts.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              </label>
              <label className="block space-y-1">
                <span className="text-xs">Part of the model</span>
                <select
                  className={inputClass}
                  value={p.targetNode}
                  onChange={(e) => setParts(parts.map((x, j) => (j === i ? { ...x, targetNode: e.target.value, position: e.target.value ? null : x.position } : x)))}
                >
                  <option value="">{p.position ? `A point at ${fmt(p.position)}` : 'Choose, or click it in the 3D view'}</option>
                  {nodes.nodeNames.map((n) => (
                    <option key={n} value={n} disabled={!usable.has(n)}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              {pickButton({ kind: 'part', index: i }, 'Click it in the 3D view')}
              <label className="block space-y-1">
                <span className="text-xs">Explanation (optional, shown when chosen)</span>
                <textarea className={inputClass} rows={2} maxLength={2000} value={p.explanation} onChange={(e) => setParts(parts.map((x, j) => (j === i ? { ...x, explanation: e.target.value } : x)))} />
              </label>
              <button type="button" className="text-xs text-error-strong hover:underline" onClick={() => (setParts(parts.filter((_, j) => j !== i)), setPick(null))}>
                Remove part {i + 1}
              </button>
            </fieldset>
          ))}
          <button
            type="button"
            className={buttonSecondary}
            disabled={parts.length >= 200}
            onClick={() => setParts([...parts, { id: nextKey('part', parts.map((p) => p.id)), label: '', targetNode: '', position: null, explanation: '' }])}
          >
            Add a part
          </button>
        </section>

        {/* Layers */}
        <section className="space-y-3" aria-labelledby={`layers-${versionId}`}>
          <h4 id={`layers-${versionId}`} className="text-sm font-semibold">
            Layers students can switch ({layers.length})
          </h4>
          {layers.map((l, i) => (
            <fieldset key={l.key} className="rounded-lg border border-border p-3 space-y-2">
              <legend className="px-1 text-xs font-medium">Layer {i + 1}</legend>
              <label className="block space-y-1">
                <span className="text-xs">Name students see</span>
                <input className={inputClass} maxLength={120} value={l.label} onChange={(e) => setLayers(layers.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              </label>
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={l.visibleByDefault} onChange={(e) => setLayers(layers.map((x, j) => (j === i ? { ...x, visibleByDefault: e.target.checked } : x)))} />
                On when the visual opens
              </label>
              <PartChecklist nodes={nodes} label="Parts in this layer" chosen={l.nodeNames} onChange={(next) => setLayers(layers.map((x, j) => (j === i ? { ...x, nodeNames: next } : x)))} />
              {pickButton({ kind: 'layer', index: i }, 'Add parts by clicking them')}
              <div>
                <button
                  type="button"
                  className="text-xs text-error-strong hover:underline"
                  onClick={() => {
                    setLayers(layers.filter((_, j) => j !== i));
                    setTour((t) => t && { ...t, steps: t.steps.map((s) => ({ ...s, visibleLayers: s.visibleLayers?.filter((k) => k !== l.key) ?? null })) });
                    setPick(null);
                  }}
                >
                  Remove layer {i + 1}
                </button>
              </div>
            </fieldset>
          ))}
          <button
            type="button"
            className={buttonSecondary}
            disabled={layers.length >= 64}
            onClick={() => setLayers([...layers, { key: nextKey('layer', layers.map((l) => l.key)), label: '', nodeNames: [], visibleByDefault: true }])}
          >
            Add a layer
          </button>
        </section>
      </div>

      {/* Guided tour */}
      <section className="space-y-3" aria-labelledby={`tour-${versionId}`}>
        <h4 id={`tour-${versionId}`} className="text-sm font-semibold">
          Guided tour
        </h4>
        {!tour ? (
          <button type="button" className={buttonSecondary} onClick={() => setTour({ key: 'tour', title: '', steps: [] })}>
            Add a guided tour
          </button>
        ) : (
          <>
            <label className="block max-w-xl space-y-1">
              <span className="text-xs">Tour title</span>
              <input className={inputClass} maxLength={200} value={tour.title} onChange={(e) => setTour({ ...tour, title: e.target.value })} />
            </label>
            <ol className="space-y-3">
              {tour.steps.map((s, i) => {
                const setStep = (next: Partial<StepDraft>) => setTour({ ...tour, steps: tour.steps.map((x, j) => (j === i ? { ...x, ...next } : x)) });
                return (
                  <li key={i} className="rounded-lg border border-border p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-medium">Step {i + 1}</span>
                      <span className="flex gap-2 text-xs">
                        <button
                          type="button"
                          className="text-primary hover:underline disabled:opacity-40"
                          disabled={i === 0}
                          onClick={() => setTour({ ...tour, steps: tour.steps.map((x, j) => (j === i - 1 ? tour.steps[i] : j === i ? tour.steps[i - 1] : x)) })}
                        >
                          Move up
                        </button>
                        <button type="button" className="text-error-strong hover:underline" onClick={() => (setTour({ ...tour, steps: tour.steps.filter((_, j) => j !== i) }), setPick(null))}>
                          Remove step {i + 1}
                        </button>
                      </span>
                    </div>
                    <label className="block space-y-1">
                      <span className="text-xs">Caption students read</span>
                      <textarea className={inputClass} rows={2} maxLength={500} value={s.caption} onChange={(e) => setStep({ caption: e.target.value })} />
                    </label>
                    <div className="grid gap-3 md:grid-cols-3">
                      <label className="block space-y-1">
                        <span className="text-xs">Seconds before the next step (when playing)</span>
                        <input className={inputClass} type="number" min={1} max={600} value={s.seconds} onChange={(e) => setStep({ seconds: Number(e.target.value) })} />
                      </label>
                      <div className="space-y-1">
                        <span className="block text-xs">View</span>
                        <p className="text-xs text-muted-foreground">{s.camera ? `Set (camera at ${fmt(s.camera.position)})` : 'Not set: keeps the student’s view'}</p>
                        <div className="flex gap-2">
                          <button type="button" className="text-xs text-primary hover:underline disabled:opacity-40" disabled={!viewReady} onClick={() => setStep({ camera: currentView() })}>
                            Use the current view
                          </button>
                          {s.camera && (
                            <button type="button" className="text-xs text-primary hover:underline" onClick={() => setStep({ camera: null })}>
                              Clear
                            </button>
                          )}
                        </div>
                      </div>
                      <fieldset className="space-y-1">
                        <legend className="text-xs">Layers shown</legend>
                        <label className="flex items-center gap-2 text-xs">
                          <input type="checkbox" checked={s.visibleLayers === null} onChange={(e) => setStep({ visibleLayers: e.target.checked ? null : layers.filter((l) => l.visibleByDefault).map((l) => l.key) })} />
                          The layers that are on when the visual opens
                        </label>
                        {s.visibleLayers !== null &&
                          layers.map((l) => (
                            <label key={l.key} className="flex items-center gap-2 text-xs">
                              <input
                                type="checkbox"
                                checked={s.visibleLayers!.includes(l.key)}
                                onChange={(e) => setStep({ visibleLayers: e.target.checked ? [...s.visibleLayers!, l.key] : s.visibleLayers!.filter((k) => k !== l.key) })}
                              />
                              {layerName(l.key)}
                            </label>
                          ))}
                      </fieldset>
                    </div>
                    <PartChecklist nodes={nodes} label="Parts highlighted at this step" chosen={s.highlight} onChange={(next) => setStep({ highlight: next })} />
                    {pickButton({ kind: 'highlight', index: i }, 'Highlight parts by clicking them')}
                  </li>
                );
              })}
            </ol>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={buttonSecondary}
                disabled={tour.steps.length >= 100}
                onClick={() => setTour({ ...tour, steps: [...tour.steps, { caption: '', seconds: 5, camera: null, visibleLayers: null, highlight: [] }] })}
              >
                Add a step
              </button>
              <button type="button" className={buttonSecondary} onClick={() => (setTour(null), setPick(null))}>
                Remove the tour
              </button>
            </div>
          </>
        )}
      </section>

      {problems.length > 0 && (
        <div className="rounded-lg bg-warning-light p-3 text-sm">
          <p className="font-medium">Before saving:</p>
          <ul className="mt-1 list-disc pl-5">
            {problems.slice(0, 12).map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-lg border border-error bg-error-light p-3 text-sm">
          <p>{error.message}</p>
          {error.issues.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {error.issues.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="flex gap-2">
        <button type="button" className={buttonPrimary} disabled={saving || problems.length > 0} onClick={save}>
          {saving ? 'Saving…' : 'Save parts, layers and tour'}
        </button>
        <button type="button" className={buttonSecondary} onClick={onClose}>
          Close without saving
        </button>
      </div>
    </div>
  );
}
