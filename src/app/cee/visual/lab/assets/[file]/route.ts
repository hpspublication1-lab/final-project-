import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { labEnabled } from '../../labEnabled';

export const dynamic = 'force-dynamic';

/**
 * Serves the pilot heart model to the preview-only lab. The files live in
 * content/ (not public/) so production never serves them before the rights review.
 */
const FILES: Record<string, string> = {
  'heart-bp3d4.glb': 'model/gltf-binary',
  'heart-bp3d4-front.png': 'image/png',
};

export async function GET(_req: Request, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  const type = FILES[file];
  if (!labEnabled() || !type) return new Response('Not found', { status: 404 });
  const bytes = await readFile(
    path.join(process.cwd(), 'content', 'cee-visual-pilot', 'heart', file)
  );
  return new Response(new Uint8Array(bytes), {
    headers: {
      'Content-Type': type,
      'Cache-Control': 'private, max-age=300',
      'X-Robots-Tag': 'noindex',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
