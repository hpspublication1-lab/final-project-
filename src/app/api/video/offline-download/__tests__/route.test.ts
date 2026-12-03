import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import crypto from 'crypto';

// A paid student with a working video, so the request reaches the signing step.
const updateUserById = vi.fn(async () => ({}));
vi.mock('@/lib/supabase/route-auth', () => ({
  getSessionUser: async () => ({ id: 'student-1', email: 's@example.com', user_metadata: { offline_devices: [] } }),
}));
vi.mock('@/lib/auth/accessControl', () => ({
  evaluateAccessContext: () => ({ role: 'student', courses: { cee_medical: { canAccessFullCourse: true } } }),
}));
vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => ({
    auth: { admin: { updateUserById } },
    from: (table: string) => {
      const row =
        table === 'video_lectures'
          ? { id: 'v1', title: 'Optics', video_url: 'https://lib.b-cdn.net/abc/play.mp4', is_active: true, is_premium: true }
          : table === 'user_profiles'
            ? { id: 'student-1', full_name: 'Test Student' }
            : null;
      const chain: any = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data: row }),
        then: (resolve: any) => resolve({ data: [] }),
      };
      return chain;
    },
  }),
}));

import { POST } from '../route';

const request = () =>
  POST(
    new Request('http://localhost/api/video/offline-download', {
      method: 'POST',
      body: JSON.stringify({ videoId: 'v1', deviceId: 'phone-1' }),
    }) as any,
  );

describe('POST /api/video/offline-download signing key (audit S15)', () => {
  const saved = process.env.BUNNY_TOKEN_KEY;
  beforeEach(() => updateUserById.mockClear());
  afterEach(() => {
    if (saved === undefined) delete process.env.BUNNY_TOKEN_KEY;
    else process.env.BUNNY_TOKEN_KEY = saved;
  });

  it('refuses with 503 when BUNNY_TOKEN_KEY is not set, and uses no device slot', async () => {
    delete process.env.BUNNY_TOKEN_KEY;
    const res = await request();
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe('OFFLINE_DOWNLOAD_UNAVAILABLE');
    expect(updateUserById).not.toHaveBeenCalled();
  });

  it('never signs with the old fixed fallback secret', async () => {
    process.env.BUNNY_TOKEN_KEY = 'real-key-for-test';
    const body = await (await request()).json();
    const url = new URL(body.data.downloadUrl);
    const expires = url.searchParams.get('expires');
    const sign = (key: string) =>
      crypto.createHash('sha256').update(key + '/abc/' + expires).digest('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    expect(url.searchParams.get('token')).toBe(sign('real-key-for-test'));
    expect(url.searchParams.get('token')).not.toBe(sign('samyak-lms-offline-signing-secret'));
    expect(body.data.drmPolicy.watermark.subText).toContain('Samyak CEE');
  });
});
