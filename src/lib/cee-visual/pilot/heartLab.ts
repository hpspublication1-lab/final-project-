/**
 * Human Heart pilot model for the preview-only player lab.
 *
 * Geometry: BodyParts3D 4.0 (CC BY 4.0), heart structures selected and repackaged
 * by scripts/cee/pilot/build_heart_glb.py, which also writes heart.manifest.json.
 * Part names are the dataset's own. No teaching text is written here: that must
 * come from an author and pass expert review. Not for production until the rights
 * review in content/cee-visual-pilot/heart/ATTRIBUTION.md is signed off.
 */
import { fixtureLesson } from '../devFixture';
import { VisualAssetManifest, type LessonContent, type ResolvedVisual } from '../schemas';
import rawManifest from './heart.manifest.json';

export const HEART_ASSET_VERSION_ID = '6b0e3f1c-5a2d-4e8f-9c71-2d4a8b6e0f01';
export const HEART_MODEL_FILE = 'heart-bp3d4.glb';
export const HEART_FALLBACK_FILE = 'heart-bp3d4-front.png';

export const heartManifest: VisualAssetManifest = VisualAssetManifest.parse(rawManifest);

export const HEART_NOTICE =
  'Preview: BodyParts3D 4.0 model awaiting rights review. Part names come from the dataset; teaching text has not been written yet.';

export const heartVisual: ResolvedVisual = {
  assetVersionId: HEART_ASSET_VERSION_ID,
  manifest: heartManifest,
  modelUrl: `/cee/visual/lab/assets/${HEART_MODEL_FILE}`,
  fallbackUrl: `/cee/visual/lab/assets/${HEART_FALLBACK_FILE}`,
  fixtureNotice: HEART_NOTICE,
};

/** The lab lesson: how to use the player (no subject content), completed by the tour. */
export const heartLabLesson: LessonContent = {
  ...fixtureLesson,
  summary:
    'A preview of the Human Heart pilot model. Part names come from the BodyParts3D 4.0 dataset. The lesson text has not been written yet and will need expert review.',
  sections: [
    {
      key: 'how-to-use',
      heading: 'Using the player',
      body: 'Drag to rotate, pinch or scroll to zoom, and right-drag or two-finger drag to pan. Every part can also be chosen from the Parts list, so a keyboard or screen reader works too.',
      required: true,
    },
    {
      key: 'layers',
      heading: 'Layers',
      body: 'Switch layers off to look inside or behind other parts. Switch off Heart wall to see the parts inside it.',
      required: true,
    },
  ],
};

/** Exact attribution wording required by the licensor (dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html). */
export const HEART_ATTRIBUTION = {
  credit:
    'BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International',
  licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
  sourceUrl: 'https://dbarchive.biosciencedbc.jp/en/bodyparts3d/',
  changes:
    'Adapted: heart structures selected from BodyParts3D 4.0 as simplified by the human-atlas project, recentred, rescaled, coloured and repackaged as one model.',
} as const;

const label = (id: string) => heartManifest.hotspots.find((h) => h.id === id)?.label ?? id;

/** Lab-only practice, checked on the page. Prompts use dataset names only. */
export const HEART_LAB_PRACTICE = [
  'cavity-of-left-ventricle',
  'pulmonary-trunk',
  'aortic-valve',
  'superior-vena-cava',
  'trunk-of-right-coronary-artery',
].map((answer) => ({
  id: `lab-${answer}`,
  prompt: label(answer),
  answer,
  explanation:
    'Lab preview: the explanation for this question will be written by an author and checked by an expert.',
}));
