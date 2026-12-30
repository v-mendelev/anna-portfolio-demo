import { describe, expect, it } from 'vitest';
import { mp4HasSound, verifyMedia, type MediaFetch } from './verify-media';

const enc = (s: string) => new TextEncoder().encode(s);
const SILENT = enc('ftyp....moov....hdlr\0\0\0\0\0\0\0\0vide....');
const SOUND = enc('ftyp....moov....hdlr\0\0\0\0\0\0\0\0vide....hdlr\0\0\0\0\0\0\0\0soun');

function site(files: Record<string, { status?: number; body?: Uint8Array | string }>): {
  fetch: MediaFetch;
  ranges: string[];
} {
  const ranges: string[] = [];
  const fetch: MediaFetch = async (url, init) => {
    if (init?.headers?.Range) ranges.push(url);
    const path = new URL(url).pathname.replace(/^\/site\//, '');
    const f = files[path];
    const body = f?.body ?? '';
    const bytes = typeof body === 'string' ? enc(body) : body;
    return {
      status: f ? (f.status ?? 200) : 404,
      arrayBuffer: async () => bytes.slice().buffer,
      text: async () => (typeof body === 'string' ? body : ''),
    };
  };
  return { fetch, ranges };
}

const base = {
  baseUrl: 'https://example.test/site/',
  forbiddenKeys: ['work/old'],
  publishedFiles: ['work/ok/video.mp4', 'work/ok/poster.webp'],
};

describe('mp4HasSound', () => {
  it('finds a sound handler and ignores video-only files', () => {
    expect(mp4HasSound(SOUND)).toBe(true);
    expect(mp4HasSound(SILENT)).toBe(false);
  });
});

describe('verifyMedia (post-deploy)', () => {
  it('passes when forbidden media is gone and published videos are silent', async () => {
    const { fetch, ranges } = site({
      '': { body: '<video src="media/work/ok/video.mp4">' },
      'media/work/ok/video.mp4': { status: 206, body: SILENT },
      'media/work/ok/poster.webp': { body: 'RIFF' },
    });
    const r = await verifyMedia({ ...base, fetch });
    expect(r).toEqual({ ok: true, problems: [], checked: 4 });
    expect(ranges).toEqual(['https://example.test/site/media/work/ok/video.mp4']);
  });

  it('fails when a removed file is still served or referenced (old build not replaced)', async () => {
    const { fetch } = site({
      '': { body: '<img src="media/work/old/poster.webp">' },
      'media/work/old/video.mp4': { body: SOUND },
      'media/work/ok/video.mp4': { body: SILENT },
      'media/work/ok/poster.webp': { body: 'RIFF' },
    });
    const r = await verifyMedia({ ...base, fetch });
    expect(r.ok).toBe(false);
    expect(r.problems).toEqual([
      'page still references media/work/old/',
      'media/work/old/video.mp4 answered 200, expected 404',
    ]);
  });

  it('accepts sound in the allowed file only, and misses it when it is gone', async () => {
    const files = (body: Uint8Array) => ({
      '': { body: '<html></html>' },
      'media/work/ok/video.mp4': { body },
      'media/work/ok/poster.webp': { body: 'img' },
    });
    const run = (body: Uint8Array, soundAllowed: string[]) =>
      verifyMedia({ ...base, soundAllowed, fetch: site(files(body)).fetch });
    expect((await run(SOUND, ['work/ok/video.mp4'])).problems).toEqual([]);
    expect((await run(SOUND, ['work/other/video.mp4'])).problems).toHaveLength(1);
    expect((await run(SILENT, ['work/ok/video.mp4'])).problems).toEqual([
      'media/work/ok/video.mp4 lost its sound track',
    ]);
  });

  it('fails when a published video still carries sound, or a file is missing', async () => {
    const { fetch } = site({
      '': { body: '' },
      'media/work/ok/video.mp4': { body: SOUND },
    });
    const r = await verifyMedia({ ...base, fetch });
    expect(r.problems).toEqual([
      'media/work/ok/video.mp4 still has a sound track',
      'media/work/ok/poster.webp answered 404',
    ]);
  });
});
