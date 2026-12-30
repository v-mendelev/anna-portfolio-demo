// public-check: synthetic fixtures (fake contacts by design).
import { describe, expect, it } from 'vitest';
import {
  ALL_CATEGORIES,
  countLabel,
  engagement,
  filterProjects,
  formatDuration,
  frameRatio,
  longDate,
  publishableTestimonials,
  publishedProjects,
  sourceLine,
  isSafeExternalLink,
  mediaState,
  usableContacts,
  usedCategories,
} from './portfolio';

const projects = [
  { id: 'a', category: 'travel' },
  { id: 'b', category: 'brand' },
  { id: 'c', category: 'travel' },
];

describe('filterProjects', () => {
  it('returns a copy of everything for "all"', () => {
    const result = filterProjects(projects, ALL_CATEGORIES);
    expect(result.map((p) => p.id)).toEqual(['a', 'b', 'c']);
    expect(result).not.toBe(projects);
  });

  it('keeps only the requested category, preserving order', () => {
    expect(filterProjects(projects, 'travel').map((p) => p.id)).toEqual(['a', 'c']);
  });

  it('returns an empty list for an unknown category', () => {
    expect(filterProjects(projects, 'nope')).toEqual([]);
  });
});

describe('usedCategories', () => {
  it('drops categories without projects and keeps declared order', () => {
    const categories = [
      { id: 'brand', label: 'Бренды' },
      { id: 'voice', label: 'Озвучка' },
      { id: 'travel', label: 'Путешествия' },
    ];
    expect(usedCategories(categories, projects).map((c) => c.id)).toEqual(['brand', 'travel']);
  });
});

describe('mediaState', () => {
  it('prefers a video, then a still, then a placeholder', () => {
    expect(mediaState({ video: '/v.mp4', poster: '/p.jpg' })).toBe('video');
    expect(mediaState({ poster: '/p.jpg' })).toBe('image');
    expect(mediaState({})).toBe('placeholder');
    expect(mediaState(undefined)).toBe('placeholder');
  });

  it('treats empty strings as not provided', () => {
    expect(mediaState({ video: '', poster: '' })).toBe('placeholder');
  });
});

describe('usableContacts', () => {
  it('keeps only channels with a real link, in order', () => {
    const contacts = [
      { id: 'telegram', href: 'https://t.me/example' },
      { id: 'email' },
      { id: 'phone', href: '' },
      { id: 'youdo', href: 'https://youdo.com/' },
    ];
    expect(usableContacts(contacts).map((c) => c.id)).toEqual(['telegram', 'youdo']);
  });
});

describe('frameRatio', () => {
  it('frames vertical video 9:16 and everything else 16:9', () => {
    expect(frameRatio({ orientation: 'vertical' })).toBe('9 / 16');
    expect(frameRatio({ orientation: 'horizontal' })).toBe('16 / 9');
    expect(frameRatio({})).toBe('16 / 9');
  });

  it('keeps an explicit ratio (e.g. a 16:10 source) so nothing is cropped', () => {
    expect(frameRatio({ orientation: 'horizontal', ratio: '16 / 10' })).toBe('16 / 10');
  });
});

describe('formatDuration', () => {
  it('formats m:ss, rounding to whole seconds', () => {
    expect(formatDuration(93.07)).toBe('1:33');
    expect(formatDuration(25.56)).toBe('0:26');
    expect(formatDuration(146.08)).toBe('2:26');
    expect(formatDuration(59.6)).toBe('1:00');
  });

  it('never goes negative', () => {
    expect(formatDuration(-3)).toBe('0:00');
  });
});

describe('rights filters', () => {
  it('publishedProjects drops held projects, keeps order', () => {
    const list = [{ id: 'a' }, { id: 'b', held: 'minors' }, { id: 'c', held: '' }];
    expect(publishedProjects(list).map((p) => p.id)).toEqual(['a', 'c']);
  });

  it('publishableTestimonials keeps only granted reviews', () => {
    const list = [
      { id: 'a', permission: 'granted' as const },
      { id: 'b', permission: 'pending' as const },
    ];
    expect(publishableTestimonials(list).map((t) => t.id)).toEqual(['a']);
    expect(publishableTestimonials(undefined)).toEqual([]);
  });

  it('sourceLine formats the attribution and ignores empty labels', () => {
    expect(sourceLine({ label: 'Студия' })).toBe('Источник: Студия');
    expect(sourceLine({ label: '  ' })).toBeUndefined();
    expect(sourceLine(undefined)).toBeUndefined();
  });
});

describe('publication counters', () => {
  it('declines nouns and groups thousands', () => {
    const forms = ['комментарий', 'комментария', 'комментариев'] as const;
    const said = [0, 1, 2, 5, 11, 12, 21, 61, 112, 1000, 1234567].map((n) => countLabel(n, forms));
    expect(said).toEqual([
      '0 комментариев',
      '1 комментарий',
      '2 комментария',
      '5 комментариев',
      '11 комментариев',
      '12 комментариев',
      '21 комментарий',
      '61 комментарий',
      '112 комментариев',
      '1\u00a0000 комментариев',
      '1\u00a0234\u00a0567 комментариев',
    ]);
  });

  it('shows only counters that were seen: a missing one is left out, never zero', () => {
    expect(engagement({ likes: 2974, comments: 16 })).toEqual([
      '2\u00a0974 отметки «Нравится»',
      '16 комментариев',
    ]);
    expect(engagement({ likes: 4630 })).toEqual(['4\u00a0630 отметок «Нравится»']);
    expect(engagement({})).toEqual([]);
    expect(engagement({ comments: 0 })).toEqual(['0 комментариев']);
  });

  it('writes the observation date in words', () => {
    expect(longDate('2026-12-30')).toBe('30 декабря 2026');
  });
});

describe('isSafeExternalLink', () => {
  it('accepts an absolute https link with a label', () => {
    expect(
      isSafeExternalLink({ label: 'Ещё работы', href: 'https://example.com/folder/%D0%98' }),
    ).toBe(true);
  });

  it.each([
    ['http://example.com/', 'plain http'],
    ['javascript:alert(1)', 'script URL'],
    ['/relative/path/', 'relative path'],
    ['https://user:pass@example.com/', 'credentials'],
    ['https://localhost/', 'no dot in host'],
    ['not a url', 'garbage'],
  ])('rejects %s (%s)', (href) => {
    expect(isSafeExternalLink({ label: 'x', href })).toBe(false);
  });

  it('rejects a missing link or an empty label', () => {
    expect(isSafeExternalLink(undefined)).toBe(false);
    expect(isSafeExternalLink({ label: '  ', href: 'https://example.com/' })).toBe(false);
  });
});
