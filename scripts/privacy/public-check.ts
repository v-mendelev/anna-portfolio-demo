/**
 * Generic privacy check for a PUBLIC tree (the demo's sources or its built
 * site). It knows no real names — it only allows what a demo may contain:
 *
 * - e-mail addresses only on reserved example domains (RFC 2606/6761);
 * - phone links only to the zero number tel:+70000000000, and no Russian
 *   mobile numbers in text;
 * - no links to personal profiles or private file shares (Yandex Disk,
 *   Telegram, YouDo, VK, Instagram) — the demo links to example.com only;
 * - no source maps (no *.map files, no sourceMappingURL);
 * - media without identifying metadata (EXIF/XMP/GPS, QuickTime user data,
 *   PNG text chunks) and with plain ASCII file names.
 *
 * The production repository additionally runs scripts/privacy/deny-scan.ts
 * (a private deny-list of the real data) before anything is published.
 *
 * A test file whose first 600 characters contain the marker
 * `public-check: synthetic fixtures` holds deliberate fake values: its text
 * rules are skipped (the private deny-list scan still reads it).
 *
 * Usage: node scripts/privacy/public-check.ts <dir> [<dir> …]   (exit 1 on findings)
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';

const say = (message: string): boolean => process.stdout.write(`${message}\n`);

export interface Finding {
  file: string;
  rule: string;
  detail: string;
}

const SKIP_DIRS = new Set(['.git', 'node_modules', '.astro', 'playwright-report', 'test-results']);
const TEXT = new Set([
  '.astro',
  '.css',
  '.html',
  '.js',
  '.json',
  '.jsonl',
  '.md',
  '.mjs',
  '.cjs',
  '.svg',
  '.ts',
  '.tsx',
  '.txt',
  '.xml',
  '.yaml',
  '.yml',
  '.webmanifest',
  '',
]);
const MEDIA = new Set([
  '.mp4',
  '.mov',
  '.webm',
  '.webp',
  '.avif',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.ico',
]);

const EMAIL = /[a-z0-9._%+-]+@([a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,})/gi;
const ALLOWED_EMAIL_DOMAIN = /(^|\.)(example\.(com|org|net)|example|test|invalid|localhost)$/i;
/** Allowed in tooling metadata only (commit trailers in docs, lock files). */
const ALLOWED_EMAIL =
  /^(noreply@anthropic\.com|[0-9]+\+[a-z0-9-]+(\[bot\])?@users\.noreply\.github\.com)$/i;
const TEL_LINK = /tel:\+?[0-9()\s-]{6,}/gi;
const RU_MOBILE =
  /(?:\+7|(?<![0-9])8)[\s(-]*9[0-9]{2}[\s)-]*[0-9]{3}[\s-]*[0-9]{2}[\s-]*[0-9]{2}(?![0-9])/g;
const PRIVATE_LINK =
  /(disk\.yandex\.[a-z]+|yadi\.sk|(?:^|[^a-z])t\.me\/[a-z0-9_]|telegram\.me\/|youdo\.com\/u[0-9]|vk\.com\/[a-z0-9_.]|instagram\.com\/[a-z0-9_.])/i;
const SOURCE_MAP = /sourceMappingURL\s*=/;
/** Metadata markers: EXIF/XMP/GPS, PNG text chunks, QuickTime user-data tags. */
const METADATA_MARKERS = [
  'Exif\0',
  'eXIf',
  'EXIF',
  'XMP ',
  '<x:xmpmeta',
  'tEXt',
  'iTXt',
  'zTXt',
  'GPS',
  '©nam',
  '©ART',
  '©day',
  '©xyz',
  '©cmt',
  'com.apple.quicktime',
];
const SAFE_MEDIA_NAME = /^[a-z0-9][a-z0-9._/-]*$/;
const FIXTURE_MARKER = 'public-check: synthetic fixtures';
const TEST_FILE = /\.(test|spec)\.ts$/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (!SKIP_DIRS.has(name)) walk(full, out);
    } else out.push(full);
  }
  return out;
}

/** Findings in one text (path is only used for the report). */
export function checkText(text: string, file: string): Finding[] {
  const findings: Finding[] = [];
  for (const m of text.matchAll(EMAIL)) {
    const [address = '', domain = ''] = m;
    if (!ALLOWED_EMAIL_DOMAIN.test(domain) && !ALLOWED_EMAIL.test(address))
      findings.push({ file, rule: 'email', detail: `e-mail outside example domains (${domain})` });
  }
  for (const m of text.matchAll(TEL_LINK)) {
    if (m[0].replace(/[^0-9+]/g, '') !== '+70000000000')
      findings.push({ file, rule: 'phone', detail: 'tel: link to a real-looking number' });
  }
  if (RU_MOBILE.test(text)) findings.push({ file, rule: 'phone', detail: 'mobile number in text' });
  RU_MOBILE.lastIndex = 0;
  const link = PRIVATE_LINK.exec(text);
  if (link)
    findings.push({ file, rule: 'link', detail: `private profile/share link (${link[1]})` });
  if (SOURCE_MAP.test(text))
    findings.push({ file, rule: 'source-map', detail: 'sourceMappingURL' });
  return findings;
}

/** Findings in one media file's bytes. */
export function checkMedia(bytes: Buffer, file: string): Finding[] {
  const latin = bytes.toString('latin1');
  const findings: Finding[] = [];
  for (const marker of METADATA_MARKERS) {
    const needle = Buffer.from(marker, marker.startsWith('©') ? 'latin1' : 'utf8').toString(
      'latin1',
    );
    if (latin.includes(needle)) findings.push({ file, rule: 'metadata', detail: marker.trim() });
  }
  return findings;
}

/** Every finding under `root`. Paths in the report are relative to it. */
export function checkTree(root: string): Finding[] {
  const findings: Finding[] = [];
  for (const full of walk(root)) {
    const file = relative(root, full).split(sep).join('/');
    const ext = extname(file).toLowerCase();
    if (ext === '.map') {
      findings.push({ file, rule: 'source-map', detail: 'source map file' });
      continue;
    }
    if (MEDIA.has(ext)) {
      if (!SAFE_MEDIA_NAME.test(file))
        findings.push({ file, rule: 'file-name', detail: 'media file name is not plain ASCII' });
      findings.push(...checkMedia(readFileSync(full), file));
      continue;
    }
    if (TEXT.has(ext) && statSync(full).size < 5_000_000) {
      const text = readFileSync(full, 'utf8');
      if (TEST_FILE.test(file) && text.slice(0, 600).includes(FIXTURE_MARKER)) continue;
      findings.push(...checkText(text, file));
    }
  }
  return findings;
}

function main(dirs: string[]): number {
  if (dirs.length === 0)
    throw new Error('Usage: node scripts/privacy/public-check.ts <dir> [<dir> …]');
  let total = 0;
  for (const dir of dirs) {
    const findings = checkTree(dir);
    total += findings.length;
    for (const f of findings) console.error(`::error file=${f.file}::[${f.rule}] ${f.detail}`);
    say(`public-check ${dir}: ${findings.length} finding(s)`);
  }
  return total === 0 ? 0 : 1;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/privacy/public-check.ts')) {
  process.exitCode = main(process.argv.slice(2));
}
