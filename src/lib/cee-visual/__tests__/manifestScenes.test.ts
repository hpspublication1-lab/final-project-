/** Flows, cross-sections, cycles and the step options that use them. Geometric placeholders only. */
import { describe, expect, it } from 'vitest';
import { VisualAssetManifest } from '../schemas';
import { checkManifest } from '../validators/manifest';
import type { GlbReport } from '../validators/glb';
import { manifest3d } from './fixtures';

const withScenes = () => {
  const m = manifest3d() as VisualAssetManifest & {
    model: NonNullable<VisualAssetManifest['model']>;
  };
  m.model.flows = [
    {
      key: 'loop',
      label: 'Loop',
      kind: 'other',
      paths: [
        [
          [0, 0, 0],
          [1, 1, 1],
          [2, 0, 0],
        ],
      ],
      seeThrough: ['outer'],
    },
  ];
  m.model.sections = [{ key: 'half', label: 'Half', point: [0, 0, 0], normal: [0, 1, 0] }];
  m.model.cycle = {
    key: 'pulse',
    title: 'Pulse',
    valves: ['fixture-cone'],
    phases: [
      {
        key: 'shut',
        label: 'Shut',
        durationMs: 300,
        caption: 'Closed.',
        open: [],
        contract: ['fixture-cube'],
      },
      {
        key: 'open',
        label: 'Open',
        durationMs: 300,
        caption: 'Open.',
        open: ['fixture-cone'],
        contract: [],
      },
    ],
  };
  m.sequences[0].steps.push({
    atMs: 3000,
    title: 'Everything',
    caption: 'Cut, see-through, flow, cycle and labels.',
    section: 'half',
    ghostLayers: ['outer'],
    flows: ['loop'],
    cycle: { phase: 'open', play: true },
    labels: ['cube'],
  });
  return m;
};

const issues = (m: unknown) => {
  const r = VisualAssetManifest.safeParse(m);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('manifest scenes: flows, sections, cycle, step options', () => {
  it('accepts a manifest that uses them all', () => {
    expect(issues(withScenes())).toEqual([]);
  });

  it('rejects a step that names a missing section, flow, phase, see-through layer or label', () => {
    for (const patch of [
      { section: 'nope' },
      { flows: ['nope'] },
      { cycle: { phase: 'nope', play: false } },
      { ghostLayers: ['nope'] },
      { labels: ['nope'] },
    ]) {
      const m = withScenes();
      Object.assign(m.sequences[0].steps[3], patch);
      expect(issues(m).join()).toMatch(/does not exist/);
    }
  });

  it('rejects a cycle step when the model has no cycle', () => {
    const m = withScenes();
    delete m.model.cycle;
    expect(issues(m).join()).toMatch(/does not exist/);
  });

  it('rejects a phase that opens something not listed as a valve, and repeated phase keys', () => {
    const m = withScenes();
    m.model.cycle!.phases[1].open = ['fixture-cube'];
    expect(issues(m).join()).toMatch(/not listed as a valve/);
    const m2 = withScenes();
    m2.model.cycle!.phases[1].key = 'shut';
    expect(issues(m2).join()).toMatch(/phase keys must be unique/);
  });

  it('rejects a zero section normal, a one-point flow and a flow that names an unknown layer', () => {
    const m = withScenes();
    m.model.sections![0].normal = [0, 0, 0];
    expect(issues(m).join()).toMatch(/normal must not be zero/);
    const m2 = withScenes();
    m2.model.flows![0].paths = [[[0, 0, 0]]];
    expect(issues(m2).length).toBeGreaterThan(0);
    const m3 = withScenes();
    m3.model.flows![0].seeThrough = ['nope'];
    expect(issues(m3).join()).toMatch(/flow names a layer/);
  });

  it('checks cycle valves and contracting parts against the model file', () => {
    const report = {
      nodeNames: ['fixture-cube', 'fixture-sphere'],
      duplicateNodeNames: [],
    } as unknown as GlbReport;
    const errs = checkManifest(withScenes(), report).errors.map((e) => e.message);
    expect(errs.some((e) => /Cycle "pulse" valve names "fixture-cone"/.test(e))).toBe(true);
  });
});
