import { describe, expect, it } from 'vitest';
import {
  anchorId,
  assertPublishable,
  checkDocumentLinks,
  checkNumbering,
  checkReferences,
  findPlaceholders,
  formatDate,
  publicationProblems,
  type LegalDocument,
} from './document';
import { legalBuildGate, legalDocumentsMustBeFinal } from './gate';
import { defineLegalSite, siteConsentVersion } from './site';

const base = (over: Partial<LegalDocument> = {}): LegalDocument => ({
  slug: 'policy',
  title: 'Политика',
  shortTitle: 'Политика',
  version: '1.0',
  effectiveDate: '2026-12-07',
  status: 'final',
  sections: [
    {
      n: '1',
      title: 'Общие положения',
      clauses: [
        { n: '1.1', blocks: [{ p: 'Текст. См. п. 2.1 и раздел 2.' }] },
        {
          n: '1.2',
          blocks: [{ p: ['Ссылка на ', { doc: 'offer', text: 'оферту' }] }],
          items: [{ n: '1.2.1', blocks: [{ list: ['а', 'б'] }] }],
        },
      ],
    },
    {
      n: '2',
      title: 'Таблица',
      clauses: [
        {
          n: '2.1',
          blocks: [{ table: { head: ['Сервис', 'Цель'], rows: [['Хостинг', 'размещение']] } }],
        },
      ],
    },
  ],
  ...over,
});
const slugs = new Set(['policy', 'offer']);

describe('legal document checks', () => {
  it('a complete final document is publishable', () => {
    expect(publicationProblems(base(), slugs)).toEqual([]);
  });

  it('finds explicit placeholders and template leftovers, and a missing date', () => {
    const doc = base({
      effectiveDate: null,
      preamble: [
        { p: ['Оператор: ', { placeholder: 'ФИО' }] },
        { p: 'ИНН [заполнить], адрес ____, дата «__» 20__, ХХХ, {{name}}' },
      ],
    });
    const problems = findPlaceholders(doc).map((f) => f.problem);
    expect(problems).toContain('placeholder: ФИО');
    expect(problems.filter((p) => p.startsWith('template text'))).toHaveLength(1);
    expect(problems).toContain('effective date not set');
    for (const leftover of ['[x]', '___', '«__»', 'XXX', 'ХХХ', '{{a}}', 'TODO']) {
      expect(findPlaceholders(base({ preamble: [{ p: leftover }] })), leftover).toHaveLength(1);
    }
  });

  it('checks section and clause numbering against document order', () => {
    const doc = base();
    const broken: LegalDocument = { ...doc, sections: [...doc.sections].reverse() };
    expect(checkNumbering(broken).length).toBeGreaterThan(0);
    expect(checkNumbering(doc)).toEqual([]);
  });

  it('accepts a numbering gap only when the document declares it', () => {
    const [first, second] = base().sections;
    if (!first || !second) throw new Error('fixture');
    const skipped = base({
      sections: [
        { ...first, clauses: [...first.clauses, { n: '1.4', blocks: [{ p: 'После пропуска.' }] }] },
        second,
      ],
    });
    expect(checkNumbering(skipped)).toEqual([{ at: '1.4', problem: 'expected clause 1.3' }]);
    expect(checkNumbering({ ...skipped, numberingGaps: ['1.3'] })).toEqual([]);
    // A declared gap does not excuse a different mistake.
    expect(checkNumbering({ ...skipped, numberingGaps: ['2.5'] })).toHaveLength(1);
  });

  it('sample wording keeps its blanks without counting as a placeholder', () => {
    const doc = base({
      preamble: [{ p: ['Пример: ', { sample: '«Подтверждаю Заказ № ___ от ___»' }] }],
    });
    expect(findPlaceholders(doc)).toEqual([]);
    expect(publicationProblems(doc, slugs)).toEqual([]);
    // The same blanks as ordinary text are a template leftover.
    expect(findPlaceholders(base({ preamble: [{ p: 'Заказ № ___' }] }))).toHaveLength(1);
  });

  it('flags "п." and "раздел" references to clauses that do not exist', () => {
    const doc = base({
      preamble: [{ p: 'Согласно пункту 9.1 и разделу 11, а также подпункту 1.2.1 и п. 2.1.' }],
    });
    expect(checkReferences(doc).map((f) => f.problem)).toEqual([
      'reference to missing пункту 9.1',
      'reference to missing разделу 11',
    ]);
  });

  it('flags links to unknown documents and unsafe link schemes', () => {
    const doc = base({
      preamble: [
        { p: [{ doc: 'cookies' }, { href: 'javascript:alert(1)' }, { href: 'http://x.ru' }] },
      ],
    });
    expect(checkDocumentLinks(doc, slugs)).toHaveLength(3);
  });

  it('drafts are never publishable; assertPublishable lists every problem', () => {
    expect(() => assertPublishable([base({ status: 'draft' })])).toThrow(/policy status: draft/);
    expect(() => assertPublishable([base()])).toThrow(/unknown document "offer"/);
    expect(() => assertPublishable([base(), base({ slug: 'offer' })])).not.toThrow();
  });

  it('formats anchors and dates', () => {
    expect(anchorId('clause', '5.3.1')).toBe('p-5-3-1');
    expect(anchorId('section', '7')).toBe('s-7');
    expect(formatDate('2026-12-07')).toBe('07.12.2026');
  });
});

describe('build gate', () => {
  it('public launch never allows drafts, even with the preview override', () => {
    expect(legalDocumentsMustBeFinal({ PUBLIC_SITE_INDEXABLE: 'true' })).toBe(true);
    expect(
      legalDocumentsMustBeFinal({ PUBLIC_SITE_INDEXABLE: 'true', LEGAL_DRAFTS_ALLOWED: 'true' }),
    ).toBe(true);
  });

  it('production host builds need final documents unless it is a declared preview', () => {
    expect(legalDocumentsMustBeFinal({ DEPLOY_TARGET: 'timeweb' })).toBe(true);
    expect(
      legalDocumentsMustBeFinal({ DEPLOY_TARGET: 'timeweb', LEGAL_DRAFTS_ALLOWED: 'true' }),
    ).toBe(false);
    expect(legalDocumentsMustBeFinal({ DEPLOY_TARGET: 'local' })).toBe(false);
    expect(legalDocumentsMustBeFinal({ DEPLOY_TARGET: 'github-pages' })).toBe(false);
    expect(() =>
      legalBuildGate([base({ status: 'draft' })], { DEPLOY_TARGET: 'timeweb' }),
    ).toThrow();
    expect(() =>
      legalBuildGate([base({ status: 'draft' })], { DEPLOY_TARGET: 'local' }),
    ).not.toThrow();
  });
});

describe('legal site wiring', () => {
  const site = defineLegalSite({
    documents: [base(), base({ slug: 'offer' }), base({ slug: 'cookies', version: '2.0' })],
    privacySlug: 'policy',
    cookieSlug: 'cookies',
    analyticsPurposes: 'p1',
    consentMaxAgeMonths: 12,
  });

  it('derives the consent version from the documents and purposes', () => {
    expect(siteConsentVersion(site)).toBe('cookies@2.0+policy@1.0+p1');
    const bumped = { ...site, documents: [base({ version: '1.1' }), ...site.documents.slice(1)] };
    expect(siteConsentVersion(bumped)).not.toBe(siteConsentVersion(site));
  });

  it('refuses duplicate or unknown slugs', () => {
    expect(() => defineLegalSite({ ...site, documents: [base(), base()] })).toThrow(/duplicate/);
    expect(() => defineLegalSite({ ...site, cookieSlug: 'nope' })).toThrow(/unknown/);
    expect(() =>
      defineLegalSite({
        ...site,
        documents: [base({ slug: 'Bad Slug' })],
        privacySlug: 'Bad Slug',
        cookieSlug: 'Bad Slug',
      }),
    ).toThrow(/bad slug/);
  });

  it('requires a whole-month retention period for the cookie choice', () => {
    for (const months of [0, -1, 1.5, 121, Number.NaN]) {
      expect(
        () => defineLegalSite({ ...site, consentMaxAgeMonths: months }),
        String(months),
      ).toThrow(/consentMaxAgeMonths/);
    }
  });
});
