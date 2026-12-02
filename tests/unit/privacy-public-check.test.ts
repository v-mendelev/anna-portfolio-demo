// public-check: synthetic fixtures (fake contacts and links by design).
/**
 * The generic privacy check that guards every public tree (demo sources and
 * built site). Fixtures are synthetic.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkMedia, checkText, checkTree } from '../../scripts/privacy/public-check';

const rules = (text: string) => checkText(text, 'f').map((f) => f.rule);
const dirs: string[] = [];

function tree(files: Record<string, string | Buffer>): string {
  const root = mkdtempSync(join(tmpdir(), 'public-check-'));
  dirs.push(root);
  for (const [rel, data] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), data);
  }
  return root;
}

afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('public privacy check', () => {
  it('allows reserved example contacts', () => {
    expect(rules('mailto:hello@example.com tel:+70000000000 https://example.com/profile/')).toEqual(
      [],
    );
    expect(rules('a@b.test, x@demo.example, 1+bot@users.noreply.github.com')).toEqual([]);
  });

  it('flags real-looking e-mails, phone links and mobile numbers', () => {
    expect(rules('write to someone@mail.example-provider.ru')).toEqual(['email']);
    expect(rules('<a href="tel:+79005550123">')).toContain('phone');
    expect(rules('звоните 8 (900) 555-01-23')).toEqual(['phone']);
    expect(rules('+7 900 555 01 23')).toEqual(['phone']);
  });

  it('flags private profile and file-share links', () => {
    for (const link of [
      'https://disk.yandex.ru/d/AbCdEf123',
      'https://yadi.sk/d/xyz',
      'https://t.me/some_person',
      'https://youdo.com/u123456',
      'https://vk.com/someone',
    ]) {
      expect(rules(link), link).toEqual(['link']);
    }
    // Plain words and package names are not links.
    expect(rules('import "@astrojs/check"; pnpm@12.21.0; t.media')).toEqual([]);
  });

  it('flags source maps', () => {
    expect(rules('//# sourceMappingURL=app.js.map')).toEqual(['source-map']);
    const root = tree({ 'dist/a.js': 'x', 'dist/a.js.map': '{}' });
    expect(checkTree(root).map((f) => f.rule)).toEqual(['source-map']);
  });

  it('flags media metadata and non-ASCII media names', () => {
    expect(checkMedia(Buffer.from('....Exif\0\0MM....'), 'p.jpg').map((f) => f.rule)).toEqual([
      'metadata',
    ]);
    expect(checkMedia(Buffer.from('ftypisom....©xyz+55.7', 'latin1'), 'v.mp4')).toHaveLength(1);
    expect(checkMedia(Buffer.from('RIFF....WEBPVP8 '), 'p.webp')).toEqual([]);
    const root = tree({ 'public/media/Видео 1.mp4': Buffer.from('ftyp') });
    expect(checkTree(root).map((f) => f.rule)).toEqual(['file-name']);
  });

  it('skips test files marked as synthetic fixtures, and only those', () => {
    const marker = '// public-check: synthetic fixtures\n';
    const root = tree({
      'a.test.ts': `${marker}tel:+79005550123`,
      'b.ts': `${marker}tel:+79005550123`,
    });
    expect([...new Set(checkTree(root).map((f) => f.file))]).toEqual(['b.ts']);
  });

  it('never prints the matched value itself', () => {
    const [finding] = checkText('tel:+79005550123', 'f');
    expect(JSON.stringify(finding)).not.toContain('9005550123');
  });
});
