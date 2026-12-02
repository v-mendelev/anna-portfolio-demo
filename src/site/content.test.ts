import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { usableContacts } from '../lib/portfolio';
import { SECTIONS, categoryLabel, content, roleTitle, serviceTitle } from './content';

/** The public demo: invented content in the shape of the real site. */
describe('demo content', () => {
  const keys = [
    content.showreel.video,
    content.showreel.poster,
    content.person.portrait,
    content.person.portraitAvif,
    ...content.projects.flatMap((p) => [p.video, p.poster]),
  ].filter((k): k is string => Boolean(k));

  it('uses unique ids and known categories and roles', () => {
    for (const list of [content.services, content.projects, content.contacts]) {
      const ids = list.map((item) => item.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
    const roleIds = [
      ...content.services.map((s) => s.id),
      ...(content.roles ?? []).map((r) => r.id),
    ];
    for (const p of content.projects) {
      expect(content.categories.map((c) => c.id)).toContain(p.category);
      for (const role of p.roles) expect(roleIds).toContain(role);
    }
    expect(SECTIONS).toHaveLength(6);
  });

  it('uses only reserved example contacts', () => {
    for (const c of usableContacts(content.contacts)) {
      expect(c.href, c.id).toMatch(
        /^(https:\/\/example\.com\/|mailto:[a-z.]+@example\.com$|tel:\+70000000000$)/,
      );
    }
  });

  it('marks every review as an invented example', () => {
    for (const t of content.testimonials ?? []) expect(t.author, t.id).toMatch(/\(пример\)$/);
  });

  it('every media key is a small generated file in public/media', () => {
    for (const key of keys) {
      expect(key).toMatch(/^[a-z0-9-]+(\/[a-z0-9-]+)*\.(mp4|webp|avif)$/);
      const file = `public/media/${key}`;
      expect(existsSync(file), file).toBe(true);
      expect(statSync(file).size, file).toBeLessThan(400_000);
    }
  });

  it('mixes vertical and horizontal work and resolves labels', () => {
    expect(new Set(content.projects.map((p) => p.orientation))).toEqual(
      new Set(['vertical', 'horizontal']),
    );
    expect(serviceTitle('voice')).toBe('Озвучка');
    expect(categoryLabel('events')).toBe('Мероприятия');
    expect(roleTitle('filming')).toBe('Съёмка');
  });
});
