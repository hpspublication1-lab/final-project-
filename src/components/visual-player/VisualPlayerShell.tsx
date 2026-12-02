'use client';

/**
 * The visual player. Owns the player state machine and everything a student
 * can do with a visual: pick parts, switch layers, step through the guided
 * tour, switch between 3D and the 2D diagram. Every one of those is also
 * reachable by keyboard and screen reader, and every objective can be reached
 * without WebGL (the fallback is never a dead end).
 *
 * It reports what happened through `onEvent`; it never decides completion.
 */
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  initialPlayerState,
  playerReducer,
  shows3D,
  showsFallback,
  type FallbackReason,
} from '@/lib/cee-visual/playerMachine';
import type { PlayerEventType, ResolvedVisual } from '@/lib/cee-visual/schemas';
import type { CameraPose, EditorHooks, Model3DRendererProps } from './Model3DRenderer';
import type { CycleCommand } from './three/CycleAnimator';
import { FLOW_COLOURS } from './three/Flows';

const Model3DRenderer = dynamic<Model3DRendererProps>(() => import('./Model3DRenderer'), {
  ssr: false,
});

export interface PlayerEventDraft {
  type: PlayerEventType;
  payload: Record<string, unknown>;
  assetVersionId?: string;
}

export interface VisualPlayerShellProps {
  visual: ResolvedVisual;
  onEvent?(event: PlayerEventDraft): void;
  /** Set when the server has confirmed the lesson is complete. */
  serverCompleted?: boolean;
  /** Lab only: behave as if the device had no WebGL. */
  forceNoWebGL?: boolean;
  onDebugReady?(api: { loseContext(): void }): void;
  /** Visual editor only (admin): current-view and click-to-pick hooks for the 3D view. */
  editor?: EditorHooks;
  /** "Find the part" practice: while a prompt is set, part names and the tour are hidden and clicks go to onPick. */
  practice?: PracticeHooks;
  /** Tells the page whether the 3D view is showing (practice needs it). */
  onViewChange?(in3D: boolean): void;
  /** Jump to a step of the guided tour (e.g. "Review this scene" after a question). Change `nonce` to repeat. */
  goTo?: { sequenceKey: string; stepIndex: number; nonce: number } | null;
}

export interface PracticeHooks {
  prompt: string | null;
  /** After an answer: the part that was asked for, highlighted and labelled. */
  reveal: string | null;
  onPick(hotspotId: string | null): void;
}

const LOAD_TIMEOUT_MS = 30_000;
const RECOVERY_TIMEOUT_MS = 8_000;
const MIN_STEP_MS = 3_000;

function detectWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ||
      canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext(); // free the probe context
    return true;
  } catch {
    return false;
  }
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return reduced;
}

const FALLBACK_COPY: Record<FallbackReason, string> = {
  NO_WEBGL:
    'This device can’t show 3D, so you’re seeing the 2D diagram. Everything in the lesson works here too.',
  LOAD_FAILED:
    'The 3D model didn’t load, so you’re seeing the 2D diagram. Everything in the lesson works here too.',
  CONTEXT_LOST:
    'The 3D view stopped working on this device, so you’re seeing the 2D diagram. Everything in the lesson works here too.',
  USER_CHOICE: 'You’re viewing the 2D diagram.',
};

export default function VisualPlayerShell({
  visual,
  onEvent,
  serverCompleted,
  forceNoWebGL,
  onDebugReady,
  editor,
  practice,
  onViewChange,
  goTo,
}: VisualPlayerShellProps) {
  const { manifest } = visual;
  const [state, dispatch] = useReducer(playerReducer, initialPlayerState);
  const reducedMotion = useReducedMotion();
  const [progress, setProgress] = useState<number | null>(null);
  const [rendererKey, setRendererKey] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const emit = useCallback(
    (type: PlayerEventType, payload: Record<string, unknown> = {}) =>
      onEvent?.({ type, payload, assetVersionId: visual.assetVersionId }),
    [onEvent, visual.assetVersionId]
  );

  // ── Open ────────────────────────────────────────────────────────────────
  const mode = manifest.kind === 'MODEL_3D' ? '3d' : 'diagram';
  const supported = manifest.kind === 'MODEL_3D' || manifest.kind === 'DIAGRAM_2D';
  const hasFallback = manifest.kind === 'MODEL_3D' && Boolean(visual.fallbackUrl);

  useEffect(() => {
    if (!supported) return;
    const webgl = !forceNoWebGL && detectWebGL();
    dispatch({ type: 'OPEN', webgl, mode, hasFallback });
    // OPEN is ignored after the first time, so re-running is harmless.
  }, [supported, forceNoWebGL, mode, hasFallback]);

  // ── Events for state changes ────────────────────────────────────────────
  const reported = useRef<{ ready?: string; fallback?: string; error?: string }>({});
  useEffect(() => {
    if (state.name === 'READY' && reported.current.ready !== 'live') {
      reported.current.ready = 'live';
      emit('PLAYER_READY', { mode: state.mode === '3d' ? '3d' : 'diagram' });
    }
    if (
      state.name === 'FALLBACK' &&
      state.fallbackReason &&
      reported.current.fallback !== state.fallbackReason
    ) {
      reported.current.fallback = state.fallbackReason;
      emit('FALLBACK_SHOWN', { reason: state.fallbackReason });
      emit('PLAYER_READY', { mode: 'fallback' });
    }
    if (state.name === 'ERROR' && state.errorCode && reported.current.error !== state.errorCode) {
      reported.current.error = state.errorCode;
      emit('PLAYER_ERROR', {
        code: state.errorCode.replace(/[^A-Z_]/g, '_').slice(0, 64) || 'UNKNOWN',
      });
    }
  }, [state.name, state.mode, state.fallbackReason, state.errorCode, emit]);

  // A load error moves on to the fallback straight away.
  useEffect(() => {
    if (state.name === 'ERROR' && state.hasFallback)
      dispatch({ type: 'SHOW_FALLBACK', reason: 'LOAD_FAILED' });
  }, [state.name, state.hasFallback]);

  // Timeouts for loading and recovering.
  useEffect(() => {
    if (state.name === 'LOADING') {
      const t = window.setTimeout(
        () => dispatch({ type: 'LOAD_FAILED', code: 'TIMEOUT' }),
        LOAD_TIMEOUT_MS
      );
      return () => window.clearTimeout(t);
    }
    if (state.name === 'RECOVERING' || state.name === 'CONTEXT_LOST') {
      const t = window.setTimeout(
        () => dispatch({ type: 'RECOVERY_TIMEOUT' }),
        RECOVERY_TIMEOUT_MS
      );
      return () => window.clearTimeout(t);
    }
  }, [state.name]);

  // After the context comes back, remount the renderer on a fresh canvas.
  useEffect(() => {
    if (state.name === 'RECOVERING') setRendererKey((k) => k + 1);
  }, [state.name]);

  useEffect(() => {
    if (serverCompleted) dispatch({ type: 'SERVER_COMPLETED' });
  }, [serverCompleted, state.name]);

  // Interacting → ready after a pause.
  const idleTimer = useRef<number | undefined>(undefined);
  const onInteract = useCallback(() => {
    dispatch({ type: 'INPUT' });
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => dispatch({ type: 'IDLE' }), 1500);
  }, []);
  useEffect(() => () => window.clearTimeout(idleTimer.current), []);

  // ── Layers ──────────────────────────────────────────────────────────────
  const layers = useMemo(() => manifest.model?.layers ?? [], [manifest.model]);
  const defaultLayers = useMemo(
    () => new Set(layers.filter((l) => l.visibleByDefault).map((l) => l.key)),
    [layers]
  );
  const [visibleLayers, setVisibleLayers] = useState<ReadonlySet<string>>(defaultLayers);
  const [ghostLayers, setGhostLayers] = useState<ReadonlySet<string>>(new Set());
  const toggleGhost = (key: string) =>
    setGhostLayers((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const toggleLayer = (key: string) => {
    setVisibleLayers((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // ── Parts ───────────────────────────────────────────────────────────────
  const selected = manifest.hotspots.find((h) => h.id === selectedId) ?? null;
  // Long part lists are grouped under their layer's name; short ones stay one list.
  const partGroups = useMemo(() => {
    const hs = manifest.hotspots;
    if (hs.length <= 12 || layers.length < 2)
      return [{ key: 'all', label: null as string | null, items: hs }];
    const seen = new Set<string>();
    const groups = layers.map((l) => {
      const items = hs.filter(
        (h) => !seen.has(h.id) && h.targetNode !== undefined && l.nodeNames.includes(h.targetNode)
      );
      items.forEach((h) => seen.add(h.id));
      return { key: l.key, label: l.label as string | null, items };
    });
    const rest = hs.filter((h) => !seen.has(h.id));
    if (rest.length) groups.push({ key: 'other', label: 'Other parts', items: rest });
    return groups.filter((g) => g.items.length > 0);
  }, [manifest.hotspots, layers]);
  // Grouped lists: short groups start open; a group opens when one of its parts is chosen (on the model too).
  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(() => new Set(partGroups.filter((g) => g.items.length <= 5).map((g) => g.key)));
  useEffect(() => {
    const g = partGroups.find((x) => x.items.some((h) => h.id === selectedId));
    if (g && !openGroups.has(g.key)) setOpenGroups((prev) => new Set(prev).add(g.key));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, partGroups]);
  const select = useCallback(
    (id: string) => {
      setSelectedId((prev) => (prev === id ? null : id));
      if (id !== selectedId) emit('STRUCTURE_SELECTED', { hotspotId: id });
    },
    [emit, selectedId]
  );

  // ── View: isolate, cross-section, flows, cycle, labels ──────────────────
  const [isolate, setIsolate] = useState(false);
  const sections = useMemo(() => manifest.model?.sections ?? [], [manifest.model]);
  const [sectionKey, setSectionKey] = useState<string | null>(null);
  const section = sections.find((x) => x.key === sectionKey) ?? null;
  const sectionPlane = useMemo(
    () => (section ? { point: section.point, normal: section.normal } : null),
    [section]
  );
  const allFlows = useMemo(() => manifest.model?.flows ?? [], [manifest.model]);
  const [flowKeys, setFlowKeys] = useState<ReadonlySet<string>>(new Set());
  const shownFlows = useMemo(
    () => allFlows.filter((f) => flowKeys.has(f.key)),
    [allFlows, flowKeys]
  );
  const cycle = manifest.model?.cycle ?? null;
  const [cycleCmd, setCycleCmd] = useState<CycleCommand>({
    phaseKey: null,
    playing: false,
    speed: 0.25,
    nonce: 0,
  });
  const [shownPhase, setShownPhase] = useState<string | null>(null);
  const phase = cycle?.phases.find((p) => p.key === shownPhase) ?? null;
  const startCycle = (phaseKey: string, play: boolean) => {
    setCycleCmd((c) => ({ ...c, phaseKey, playing: play && !reducedMotion, nonce: c.nonce + 1 }));
    setShownPhase(phaseKey);
  };
  const stopCycle = () => {
    setCycleCmd((c) => ({ ...c, phaseKey: null, playing: false }));
    setShownPhase(null);
  };
  const [labelsOn, setLabelsOn] = useState(false);
  const [cameraRequest, setCameraRequest] = useState<CameraPose | null>(null);

  // ── Guided tour ─────────────────────────────────────────────────────────
  const sequence = manifest.sequences[0] ?? null;
  const [stepIndex, setStepIndex] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [cameraNonce, setCameraNonce] = useState(0);
  const seenSteps = useRef(new Set<number>());
  const completedSeq = useRef(false);
  const step = sequence && stepIndex !== null ? sequence.steps[stepIndex] : null;

  const goToStep = useCallback(
    (i: number) => {
      if (!sequence) return;
      const idx = Math.max(0, Math.min(sequence.steps.length - 1, i));
      const st = sequence.steps[idx];
      setStepIndex(idx);
      setVisibleLayers(st.visibleLayers ? new Set(st.visibleLayers) : defaultLayers);
      setGhostLayers(new Set(st.ghostLayers ?? []));
      setSectionKey(st.section ?? null);
      setFlowKeys(new Set(st.flows ?? []));
      setIsolate(false);
      if (st.cycle && cycle) startCycle(st.cycle.phase ?? cycle.phases[0].key, st.cycle.play);
      else stopCycle();
      const sectionCamera = st.section
        ? sections.find((x) => x.key === st.section)?.camera
        : undefined;
      setCameraRequest(st.camera ?? sectionCamera ?? manifest.model?.initialCamera ?? null);
      setCameraNonce((n) => n + 1);
      if (!seenSteps.current.has(idx)) {
        seenSteps.current.add(idx);
        emit('SEQUENCE_STEP', { sequenceKey: sequence.key, stepIndex: idx });
      }
      if (!completedSeq.current && seenSteps.current.size === sequence.steps.length) {
        completedSeq.current = true;
        emit('SEQUENCE_COMPLETED', { sequenceKey: sequence.key });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sequence, defaultLayers, emit, cycle, sections, manifest.model]
  );

  useEffect(() => {
    if (!playing || !sequence || stepIndex === null) return;
    if (stepIndex >= sequence.steps.length - 1) {
      setPlaying(false);
      return;
    }
    const gap = Math.max(
      MIN_STEP_MS,
      sequence.steps[stepIndex + 1].atMs - sequence.steps[stepIndex].atMs
    );
    const t = window.setTimeout(() => goToStep(stepIndex + 1), gap);
    return () => window.clearTimeout(t);
  }, [playing, stepIndex, sequence, goToStep]);

  useEffect(() => {
    if (reducedMotion) {
      setPlaying(false);
      setCycleCmd((c) => ({ ...c, playing: false }));
    }
  }, [reducedMotion]);

  useEffect(() => {
    if (goTo && sequence && goTo.sequenceKey === sequence.key) goToStep(goTo.stepIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goTo?.nonce]);

  const highlight = useMemo(() => step?.highlight ?? [], [step]);
  const cameraPose: CameraPose | null = cameraRequest ?? manifest.model?.initialCamera ?? null;

  const chooseSection = (key: string | null) => {
    setSectionKey(key);
    const cam = key ? sections.find((x) => x.key === key)?.camera : undefined;
    if (cam) {
      setCameraRequest(cam);
      setCameraNonce((n) => n + 1);
    }
  };
  const resetView = () => {
    setStepIndex(null);
    setPlaying(false);
    setVisibleLayers(defaultLayers);
    setGhostLayers(new Set());
    setSectionKey(null);
    setFlowKeys(new Set());
    stopCycle();
    setIsolate(false);
    setLabelsOn(false);
    setSelectedId(null);
    setCameraRequest(manifest.model?.initialCamera ?? null);
    setCameraNonce((n) => n + 1);
  };

  // Esc clears the selected part.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSelectedId(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ── Render ──────────────────────────────────────────────────────────────
  const in3D = shows3D(state);
  useEffect(() => onViewChange?.(in3D), [in3D, onViewChange]);
  const practising = Boolean(practice?.prompt);
  useEffect(() => {
    if (!practising) return;
    // Labels, the tour and a chosen part would give the answer away.
    setStepIndex(null);
    setPlaying(false);
    setSelectedId(null);
    setIsolate(false);
    setLabelsOn(false);
  }, [practising]);
  const shownLabels = useMemo(() => {
    if (practising) return [];
    if (labelsOn) return manifest.hotspots.map((h) => h.id);
    return step?.labels ?? [];
  }, [practising, labelsOn, manifest.hotspots, step]);
  useEffect(() => {
    if (!selectedId) setIsolate(false);
  }, [selectedId]);
  const shownSelectedId = practising ? (practice?.reveal ?? null) : selectedId;
  const inFallback = showsFallback(state);
  const imageUrl =
    manifest.kind === 'DIAGRAM_2D'
      ? state.name === 'ERROR'
        ? undefined
        : visual.diagramUrl
      : inFallback
        ? visual.fallbackUrl
        : undefined;
  const loading = state.name === 'LOADING' || state.name === 'RECOVERING';

  if (!supported) {
    return (
      <section className="rounded-xl border border-border bg-card p-5" aria-label="Visual">
        <p className="font-semibold text-foreground">
          This kind of visual can’t be shown here yet.
        </p>
        <p className="mt-2 text-sm text-muted-foreground">{manifest.accessibility.description}</p>
      </section>
    );
  }

  return (
    <section
      aria-label={`Visual: ${manifest.title}`}
      data-player-state={state.name}
      data-player-fallback={state.fallbackReason ?? undefined}
      className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]"
    >
      <div className="min-w-0">
        {visual.fixtureNotice && (
          <p className="mb-2 rounded-lg border border-warning bg-warning-light px-3 py-2 text-sm font-medium text-foreground">
            {visual.fixtureNotice}
          </p>
        )}

        <div
          className={`relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-border lg:aspect-auto lg:h-[36rem] ${in3D ? '' : 'bg-muted'}`}
          style={
            in3D
              ? {
                  background:
                    'radial-gradient(ellipse at 50% 38%, #2b3449 0%, #161c2b 58%, #0e121c 100%)',
                }
              : undefined
          }
          onPointerDown={in3D ? onInteract : undefined}
        >
          {in3D && visual.modelUrl && (
            <div
              role="img"
              aria-label={manifest.accessibility.description}
              className="absolute inset-0 touch-none"
            >
              <Model3DRenderer
                key={rendererKey}
                url={visual.modelUrl}
                manifest={manifest}
                visibleLayers={visibleLayers}
                highlight={highlight}
                selectedHotspotId={shownSelectedId}
                camera={cameraPose}
                cameraNonce={cameraNonce}
                reducedMotion={reducedMotion}
                onLoaded={() => {
                  // Each is ignored unless it applies, so sending both is safe and avoids a stale state read.
                  dispatch({ type: 'LOADED' });
                  dispatch({ type: 'RECOVERED' });
                }}
                onProgress={setProgress}
                onError={(code) => dispatch({ type: 'LOAD_FAILED', code })}
                onSelectHotspot={practising ? () => {} : select}
                onModelClick={practising ? practice?.onPick : undefined}
                onContextLost={() => dispatch({ type: 'CONTEXT_LOST' })}
                onContextRestored={() => dispatch({ type: 'CONTEXT_RESTORED' })}
                onInteract={onInteract}
                onDebugReady={onDebugReady}
                editor={editor}
                ghostLayers={ghostLayers}
                isolateNode={isolate && !practising ? (selected?.targetNode ?? null) : null}
                section={sectionPlane}
                flows={shownFlows}
                cycleCommand={cycle ? cycleCmd : undefined}
                onCyclePhase={setShownPhase}
                labels={shownLabels}
              />
            </div>
          )}

          {imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived URL; next/image would proxy and cache it
            <img
              src={imageUrl}
              alt={manifest.accessibility.description}
              className="absolute inset-0 h-full w-full object-contain"
              onLoad={() => manifest.kind === 'DIAGRAM_2D' && dispatch({ type: 'LOADED' })}
              onError={() =>
                manifest.kind === 'DIAGRAM_2D'
                  ? dispatch({ type: 'LOAD_FAILED', code: 'IMAGE_FAILED' })
                  : emit('PLAYER_ERROR', { code: 'FALLBACK_LOAD_FAILED' })
              }
            />
          )}

          {loading && (
            <div
              className="absolute inset-0 grid place-items-center bg-muted"
              role="status"
              aria-live="polite"
            >
              <p className="text-sm font-medium text-muted-foreground">
                {state.name === 'RECOVERING'
                  ? 'Restoring the 3D view…'
                  : progress !== null
                    ? `Loading the 3D model… ${Math.round(progress * 100)}%`
                    : 'Loading the 3D model…'}
              </p>
            </div>
          )}

          {state.name === 'CONTEXT_LOST' && (
            <div
              className="absolute inset-0 grid place-items-center bg-muted"
              role="status"
              aria-live="polite"
            >
              <p className="text-sm font-medium text-muted-foreground">
                The 3D view paused. Restoring it…
              </p>
            </div>
          )}

          {state.name === 'ERROR' && !state.hasFallback && (
            <div
              className="absolute inset-0 grid place-items-center bg-muted p-6 text-center"
              role="alert"
            >
              <div>
                <p className="font-semibold text-foreground">The visual couldn’t be shown.</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {manifest.accessibility.description}
                </p>
              </div>
            </div>
          )}

          {practising && in3D && (
            <p
              className="absolute inset-x-3 top-3 rounded-lg bg-[rgba(9,13,26,0.88)] px-3 py-2 text-sm font-medium text-white"
              aria-hidden="true"
            >
              Find: {practice?.prompt}
            </p>
          )}

          {step && (
            <p
              className="absolute inset-x-3 bottom-3 rounded-lg bg-[rgba(9,13,26,0.82)] px-3 py-2 text-sm text-white"
              aria-hidden="true"
            >
              {step.title ? `${(stepIndex ?? 0) + 1}. ${step.title}` : step.caption}
            </p>
          )}
          {in3D && phase && !practising && (
            <div className="absolute right-3 top-3 max-w-[60%] rounded-lg bg-[rgba(9,13,26,0.82)] px-3 py-1.5 text-xs text-white" aria-hidden="true">
              <p className="font-semibold">{phase.label}</p>
              <p className="mt-0.5 text-white/85">{phase.open.length ? `Open: ${phase.open.join(', ')}` : 'All valves closed'}</p>
            </div>
          )}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-muted-foreground" role="status" aria-live="polite">
            {state.name === 'FALLBACK' && state.fallbackReason
              ? FALLBACK_COPY[state.fallbackReason]
              : in3D
                ? 'Drag to rotate. Scroll or pinch to zoom.'
                : ''}
          </p>
          {manifest.kind === 'MODEL_3D' &&
            hasFallback &&
            (in3D ||
              (state.name === 'FALLBACK' &&
                state.fallbackReason === 'USER_CHOICE' &&
                state.webgl)) && (
              <button
                type="button"
                className="rounded-lg border border-border px-3 py-1.5 font-medium text-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                onClick={() =>
                  dispatch(
                    in3D ? { type: 'SHOW_FALLBACK', reason: 'USER_CHOICE' } : { type: 'TRY_3D' }
                  )
                }
              >
                {in3D ? 'Show 2D diagram' : 'Show 3D model'}
              </button>
            )}
        </div>
      </div>

      {/* On wide screens the controls scroll beside the model instead of stretching the page. */}
      <aside className="flex flex-col gap-4 lg:max-h-[39rem] lg:overflow-y-auto lg:overscroll-contain lg:pr-1">
        {sequence && (
          <section
            aria-labelledby="vp-tour"
            className="rounded-xl border border-border bg-card p-4"
          >
            <h3 id="vp-tour" className="text-sm font-semibold text-foreground">
              {sequence.title}
            </h3>
            {practising ? (
              <p className="mt-1 text-sm text-muted-foreground">
                The guided tour is paused while you practise.
              </p>
            ) : (
              <>
                <p className="mt-1 text-xs text-muted-foreground">
                  {stepIndex === null
                    ? `${sequence.steps.length} steps`
                    : `Step ${stepIndex + 1} of ${sequence.steps.length}`}
                </p>
                {step?.title && (
                  <p className="mt-2 text-sm font-semibold text-foreground">{step.title}</p>
                )}
                <p aria-live="polite" className="mt-1 min-h-[2.5rem] text-sm text-foreground">
                  {step ? step.caption : 'Start the tour to see each step.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {stepIndex === null ? (
                    <button
                      type="button"
                      onClick={() => goToStep(0)}
                      className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary-dark disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      Start tour
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={stepIndex === 0}
                        onClick={() => goToStep(stepIndex - 1)}
                        className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={stepIndex >= sequence.steps.length - 1}
                        onClick={() => goToStep(stepIndex + 1)}
                        className="rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary-dark disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        Next
                      </button>
                      {!reducedMotion && in3D && (
                        <button
                          type="button"
                          aria-pressed={playing}
                          onClick={() => setPlaying((p) => !p)}
                          disabled={stepIndex >= sequence.steps.length - 1 && !playing}
                          className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          {playing ? 'Pause' : 'Play'}
                        </button>
                      )}
                    </>
                  )}
                </div>
                {sequence.steps.length > 3 && (
                  <ol className="mt-3 space-y-1 border-t border-border pt-3" aria-label="Steps">
                    {sequence.steps.map((st, i) => (
                      <li key={i}>
                        <button
                          type="button"
                          aria-current={stepIndex === i ? 'step' : undefined}
                          onClick={() => goToStep(i)}
                          className={`w-full rounded-md px-2 py-1 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                            stepIndex === i
                              ? 'bg-primary text-primary-foreground'
                              : 'text-foreground hover:bg-muted'
                          }`}
                        >
                          {i + 1}. {st.title ?? st.caption.slice(0, 60)}
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
          </section>
        )}

        {manifest.kind === 'MODEL_3D' && (
          <section
            aria-labelledby="vp-view"
            className="rounded-xl border border-border bg-card p-4"
          >
            <h3 id="vp-view" className="text-sm font-semibold text-foreground">
              View
            </h3>
            {in3D ? (
              <div className="mt-2 space-y-3 text-sm">
                {manifest.hotspots.length > 0 && (
                  <label className="flex cursor-pointer items-center gap-2 text-foreground">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[var(--primary)]"
                      checked={labelsOn}
                      disabled={practising}
                      onChange={(e) => setLabelsOn(e.target.checked)}
                    />
                    Show labels on the model
                  </label>
                )}
                {sections.length > 0 && (
                  <fieldset>
                    <legend className="text-xs font-medium text-muted-foreground">
                      Cut through the model
                    </legend>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {[
                        { key: null as string | null, label: 'No cut' },
                        ...sections.map((x) => ({ key: x.key as string | null, label: x.label })),
                      ].map((o) => (
                        <button
                          key={o.key ?? 'none'}
                          type="button"
                          aria-pressed={sectionKey === o.key}
                          onClick={() => chooseSection(o.key)}
                          className={`rounded-full border px-3 py-1 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${sectionKey === o.key ? 'border-primary bg-primary text-primary-foreground' : 'border-border text-foreground hover:bg-muted'}`}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )}
                <button
                  type="button"
                  onClick={resetView}
                  className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  Reset view
                </button>
              </div>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                Labels, cuts and animation work in the 3D view.
              </p>
            )}
          </section>
        )}

        {cycle && (
          <section
            aria-labelledby="vp-cycle"
            className="rounded-xl border border-border bg-card p-4"
          >
            <h3 id="vp-cycle" className="text-sm font-semibold text-foreground">
              {cycle.title}
            </h3>
            {cycleCmd.phaseKey === null ? (
              <button
                type="button"
                onClick={() => startCycle(cycle.phases[0].key, true)}
                className="mt-2 rounded-lg bg-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground hover:bg-primary-dark disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {reducedMotion ? 'Show the phases' : 'Play the cycle'}
              </button>
            ) : (
              <>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {!reducedMotion && in3D && (
                    <button
                      type="button"
                      aria-pressed={cycleCmd.playing}
                      onClick={() =>
                        setCycleCmd((c) => ({
                          ...c,
                          playing: !c.playing,
                          phaseKey: shownPhase ?? c.phaseKey,
                          nonce: c.nonce + 1,
                        }))
                      }
                      className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      {cycleCmd.playing ? 'Pause' : 'Play'}
                    </button>
                  )}
                  {!reducedMotion && in3D && (
                    <label className="flex items-center gap-1.5 text-sm text-foreground">
                      Speed
                      <select
                        className="rounded-md border border-border bg-background px-2 py-1 text-sm"
                        value={cycleCmd.speed}
                        onChange={(e) =>
                          setCycleCmd((c) => ({ ...c, speed: Number(e.target.value) }))
                        }
                      >
                        <option value={0.1}>Very slow</option>
                        <option value={0.25}>Slow</option>
                        <option value={1}>Real time</option>
                      </select>
                    </label>
                  )}
                  <button
                    type="button"
                    onClick={stopCycle}
                    className="rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                  >
                    Stop
                  </button>
                </div>
                <ol className="mt-3 space-y-1" aria-label="Phases">
                  {cycle.phases.map((ph) => (
                    <li key={ph.key}>
                      <button
                        type="button"
                        aria-current={shownPhase === ph.key ? 'step' : undefined}
                        onClick={() => startCycle(ph.key, false)}
                        className={`w-full rounded-md px-2 py-1 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                          shownPhase === ph.key
                            ? 'bg-primary text-primary-foreground'
                            : 'text-foreground hover:bg-muted'
                        }`}
                      >
                        {ph.label}
                      </button>
                    </li>
                  ))}
                </ol>
                <p
                  aria-live={cycleCmd.playing ? 'off' : 'polite'}
                  className="mt-2 min-h-[2.5rem] text-sm text-foreground"
                >
                  {phase?.caption ?? ''}
                </p>
                <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#16C784]" aria-hidden="true" />{' '}
                    Green: valve open
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full border border-border bg-[#EADFC8]" aria-hidden="true" />{' '}
                    Pale: valve closed
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  The movement is schematic: it shows which valves are open and which chambers
                  contract, not real tissue motion.
                </p>
              </>
            )}
          </section>
        )}

        {allFlows.length > 0 && (
          <section
            aria-labelledby="vp-flow"
            className="rounded-xl border border-border bg-card p-4"
          >
            <h3 id="vp-flow" className="text-sm font-semibold text-foreground">
              Blood flow
            </h3>
            {in3D ? (
              <ul className="mt-2 space-y-1.5">
                {allFlows.map((f) => (
                  <li key={f.key}>
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[var(--primary)]"
                        checked={flowKeys.has(f.key)}
                        onChange={() => {
                          const on = !flowKeys.has(f.key);
                          setFlowKeys((prev) => {
                            const next = new Set(prev);
                            if (on) next.add(f.key);
                            else next.delete(f.key);
                            return next;
                          });
                          // The path runs inside these layers: make them see-through so it shows.
                          if (on && f.seeThrough?.length) setGhostLayers((prev) => new Set([...prev, ...f.seeThrough!]));
                        }}
                      />
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ background: FLOW_COLOURS[f.kind] }}
                        aria-hidden="true"
                      />
                      {f.label}
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                Blood flow is drawn in the 3D view.
              </p>
            )}
            {in3D && reducedMotion && flowKeys.size > 0 && (
              <p className="mt-2 text-xs text-muted-foreground">
                Arrows show the direction; motion is reduced.
              </p>
            )}
          </section>
        )}

        {layers.length > 0 && (
          <section
            aria-labelledby="vp-layers"
            className="rounded-xl border border-border bg-card p-4"
          >
            <h3 id="vp-layers" className="text-sm font-semibold text-foreground">
              Layers
            </h3>
            {in3D ? (
              <ul className="mt-2 space-y-1.5">
                {layers.map((l) => (
                  <li key={l.key} className="flex items-center justify-between gap-2">
                    <label className="flex cursor-pointer items-center gap-2 text-sm text-foreground">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[var(--primary)]"
                        checked={visibleLayers.has(l.key)}
                        onChange={() => toggleLayer(l.key)}
                      />
                      {l.label}
                    </label>
                    <button
                      type="button"
                      aria-pressed={ghostLayers.has(l.key)}
                      aria-label={`See through ${l.label}`}
                      disabled={!visibleLayers.has(l.key)}
                      onClick={() => toggleGhost(l.key)}
                      className={`shrink-0 rounded-md border px-2 py-0.5 text-xs focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-40 ${
                        ghostLayers.has(l.key)
                          ? 'border-primary bg-primary text-primary-foreground'
                          : 'border-border text-foreground hover:bg-muted'
                      }`}
                    >
                      See-through
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-muted-foreground">
                Layers can be switched in the 3D view. The diagram shows every part.
              </p>
            )}
          </section>
        )}

        {manifest.hotspots.length > 0 && (
          <section
            aria-labelledby="vp-parts"
            className="rounded-xl border border-border bg-card p-4"
          >
            <h3 id="vp-parts" className="text-sm font-semibold text-foreground">
              Parts
            </h3>
            {practising ? (
              <p className="mt-2 text-sm text-muted-foreground">
                Part names are hidden while you practise.
              </p>
            ) : (
              <>
                <div aria-live="polite" className="mt-2 min-h-[2.5rem] text-sm">
                  {selected ? (
                    <div>
                      <p>
                        <span className="font-semibold text-foreground">{selected.label}. </span>
                        <span className="text-muted-foreground">{selected.explanation ?? ''}</span>
                      </p>
                      {in3D && selected.targetNode && (
                        <button
                          type="button"
                          aria-pressed={isolate}
                          onClick={() => setIsolate((v) => !v)}
                          className="mt-2 rounded-lg border border-border px-3 py-1.5 text-sm font-medium text-foreground hover:bg-muted disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                        >
                          {isolate ? 'Show everything' : 'Show only this part'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <p className="text-muted-foreground">Choose a part to learn about it.</p>
                  )}
                </div>
                {partGroups.map((g) =>
                  g.label === null ? (
                    <ul key={g.key} className="mt-2 flex flex-wrap gap-2">
                      {g.items.map((h) => (
                        <li key={h.id}>
                          <button
                            type="button"
                            aria-pressed={selectedId === h.id}
                            onClick={() => select(h.id)}
                            className={`rounded-full border px-3 py-1 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                              selectedId === h.id
                                ? 'border-primary bg-primary text-primary-foreground'
                                : 'border-border text-foreground hover:bg-muted'
                            }`}
                          >
                            {h.label}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    // Long lists: one collapsible group per layer; short groups start open.
                    <details
                      key={g.key}
                      className="mt-2 border-t border-border pt-2"
                      open={openGroups.has(g.key)}
                      onToggle={(e) => {
                        const isOpen = (e.currentTarget as HTMLDetailsElement).open;
                        setOpenGroups((prev) => {
                          if (prev.has(g.key) === isOpen) return prev;
                          const next = new Set(prev);
                          if (isOpen) next.add(g.key);
                          else next.delete(g.key);
                          return next;
                        });
                      }}
                    >
                      <summary className="cursor-pointer text-xs font-medium text-muted-foreground">
                        {g.label} ({g.items.length})
                      </summary>
                      <ul className="mt-1 space-y-0.5" aria-label={g.label}>
                        {g.items.map((h) => (
                          <li key={h.id}>
                            <button
                              type="button"
                              aria-pressed={selectedId === h.id}
                              onClick={() => select(h.id)}
                              className={`w-full rounded-md px-2 py-1 text-left text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary ${
                                selectedId === h.id ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-muted'
                              }`}
                            >
                              {h.label}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )
                )}
              </>
            )}
          </section>
        )}

        <details className="rounded-xl border border-border bg-card p-4 text-sm">
          <summary className="cursor-pointer font-semibold text-foreground">
            Text description
          </summary>
          <p className="mt-2 text-muted-foreground">{manifest.accessibility.description}</p>
        </details>
      </aside>
    </section>
  );
}
