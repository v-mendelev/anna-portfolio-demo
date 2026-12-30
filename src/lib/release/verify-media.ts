/**
 * Post-deploy media verification (generic; the lists come from the caller):
 * - every forbidden media URL (removed or withheld) answers 404 and is not
 *   referenced by the page;
 * - every published media file answers 200;
 * - a published MP4 has a sound track exactly when the caller allows it (its `moov` box — at the start of
 *   the file thanks to +faststart — holds a `hdlr` of type `soun` or not).
 * Uses only HTTP requests; never writes anything.
 */

export interface MediaResponse {
  status: number;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}

export type MediaFetch = (
  url: string,
  init?: { headers?: Record<string, string> },
) => Promise<MediaResponse>;

export interface MediaCheckInput {
  /** Site root with a trailing slash, e.g. https://example.ru/ */
  baseUrl: string;
  /** Media keys that must be gone, e.g. "work/conference". */
  forbiddenKeys: readonly string[];
  /** Published media files relative to /media/, e.g. "work/x/video.mp4". */
  publishedFiles: readonly string[];
  /** Published files with approved sound; every other video must be silent. */
  soundAllowed?: readonly string[];
  fetch: MediaFetch;
}

export interface MediaCheckResult {
  ok: boolean;
  problems: string[];
  checked: number;
}

const FORBIDDEN_FILES = ['video.mp4', 'poster.webp'];
/** Enough for the moov box of a faststart MP4 of this size. */
const HEAD_BYTES = 512 * 1024;

/** True when MP4 bytes contain a sound handler (`hdlr` … `soun`). */
export function mp4HasSound(bytes: Uint8Array): boolean {
  const s = Buffer.from(bytes).toString('latin1');
  for (let i = s.indexOf('hdlr'); i !== -1; i = s.indexOf('hdlr', i + 4)) {
    if (s.slice(i + 12, i + 16) === 'soun') return true;
  }
  return false;
}

export async function verifyMedia(input: MediaCheckInput): Promise<MediaCheckResult> {
  const base = new URL(input.baseUrl);
  const url = (path: string) => new URL(path, base).href;
  const problems: string[] = [];
  let checked = 0;

  const page = await input.fetch(url(''));
  const html = page.status === 200 ? await page.text() : '';
  if (page.status !== 200) problems.push(`home page answered ${page.status}`);

  for (const key of input.forbiddenKeys) {
    if (html.includes(`media/${key}/`)) problems.push(`page still references media/${key}/`);
    for (const file of FORBIDDEN_FILES) {
      checked += 1;
      const res = await input.fetch(url(`media/${key}/${file}`));
      if (res.status !== 404)
        problems.push(`media/${key}/${file} answered ${res.status}, expected 404`);
    }
  }

  for (const file of input.publishedFiles) {
    checked += 1;
    const isVideo = file.endsWith('.mp4');
    const res = await input.fetch(
      url(`media/${file}`),
      isVideo ? { headers: { Range: `bytes=0-${HEAD_BYTES - 1}` } } : undefined,
    );
    if (res.status !== 200 && res.status !== 206) {
      problems.push(`media/${file} answered ${res.status}`);
      continue;
    }
    if (!isVideo) continue;
    const sound = mp4HasSound(new Uint8Array(await res.arrayBuffer()));
    const allowed = input.soundAllowed?.includes(file) ?? false;
    if (sound && !allowed) problems.push(`media/${file} still has a sound track`);
    if (!sound && allowed) problems.push(`media/${file} lost its sound track`);
  }
  return { ok: problems.length === 0, problems, checked };
}
