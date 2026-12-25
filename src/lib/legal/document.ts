/**
 * Legal documents as structured data: numbered sections and clauses,
 * paragraphs, lists and tables, with explicit links between documents.
 *
 * Generic: the texts live in src/site/legal/. The checks here keep a
 * production release honest — no unresolved placeholder, numbering that
 * matches the source, every "п. X.Y" reference pointing at an existing
 * clause, every cross-document link pointing at a published document.
 */

/** Inline content of a paragraph, list item or table cell. */
export type Inline =
  | string
  /** Bold run (headings inside clauses, defined terms). */
  | { strong: string }
  /** External link (https:, mailto:, tel:). */
  | { href: string; text?: string }
  /**
   * Link to another legal document of the site by slug. `absolute`: show the
   * canonical production URL as the link text (documents cite each other by
   * address).
   */
  | { doc: string; text?: string; absolute?: boolean }
  /**
   * A value not confirmed yet (by the client or the lawyer). Rendered as a
   * visible placeholder; a document containing one is never publishable.
   */
  | { placeholder: string }
  /**
   * Sample wording the document itself quotes for the reader to fill in (for
   * example a confirmation template «Заказ № ___ от ___»). Shown as written;
   * its blanks are intentional and are not placeholders.
   */
  | { sample: string };

export type Text = string | readonly Inline[];

export type Block =
  | { p: Text }
  | { list: readonly Text[]; ordered?: boolean }
  | {
      table: {
        caption?: string;
        head: readonly string[];
        rows: readonly (readonly Text[])[];
      };
    };

export interface Clause {
  /** Number exactly as in the source, e.g. "5.3" or "5.3.1". */
  n: string;
  blocks: readonly Block[];
  /** Nested sub-clauses ("5.3.1" under "5.3"). */
  items?: readonly Clause[];
}

export interface Section {
  /** Section number as in the source ("1", "2", …). */
  n: string;
  title: string;
  /** Unnumbered text right under the heading. */
  intro?: readonly Block[];
  clauses: readonly Clause[];
}

export interface LegalDocument {
  /** URL segment: the page is /<slug>/. */
  slug: string;
  title: string;
  /** Short name for the footer and links. */
  shortTitle: string;
  /** Version identifier shown on the page, e.g. "1.0". */
  version: string;
  /** Effective date, YYYY-MM-DD (or null while not decided). */
  effectiveDate: string | null;
  /**
   * What the date is called in the source ("Дата утверждения"); default
   * "Вступает в силу".
   */
  dateLabel?: string;
  /**
   * draft: not confirmed by the lawyer/client — shown with a visible notice,
   * never deployable to production (see assertPublishable).
   */
  status: 'draft' | 'final';
  /** Unnumbered text before section 1 (place, date, parties). */
  preamble?: readonly Block[];
  /**
   * Clause numbers the source skips (e.g. "5.4" when it goes from 5.3 to
   * 5.5). The numbering is kept exactly as the source has it; declaring the
   * gap makes it a known editorial point instead of a transcription error.
   */
  numberingGaps?: readonly string[];
  sections: readonly Section[];
}

export interface Finding {
  /** Where: "preamble", "5.3", "section 7 title", … */
  at: string;
  problem: string;
}

/* ------------------------------------------------------------ traversal */

interface Visit {
  at: string;
  inline: Inline;
}

function textInlines(text: Text): readonly Inline[] {
  return typeof text === 'string' ? [text] : text;
}

function blockInlines(block: Block): Inline[] {
  if ('p' in block) return [...textInlines(block.p)];
  if ('list' in block) return block.list.flatMap((t) => [...textInlines(t)]);
  const { caption, head, rows } = block.table;
  return [
    ...(caption ? [caption] : []),
    ...head,
    ...rows.flatMap((row) => row.flatMap((cell) => [...textInlines(cell)])),
  ];
}

function* clauseVisits(clause: Clause): Generator<Visit> {
  for (const b of clause.blocks)
    for (const inline of blockInlines(b)) yield { at: clause.n, inline };
  for (const sub of clause.items ?? []) yield* clauseVisits(sub);
}

/** Every inline node of the document with its location. */
export function* visitInlines(doc: LegalDocument): Generator<Visit> {
  yield { at: 'title', inline: doc.title };
  for (const b of doc.preamble ?? [])
    for (const inline of blockInlines(b)) yield { at: 'preamble', inline };
  for (const s of doc.sections) {
    yield { at: `section ${s.n} title`, inline: s.title };
    for (const b of s.intro ?? [])
      for (const inline of blockInlines(b)) yield { at: `section ${s.n}`, inline };
    for (const c of s.clauses) yield* clauseVisits(c);
  }
}

/** Plain text of an inline node (what a reader sees). */
export function inlineText(inline: Inline): string {
  if (typeof inline === 'string') return inline;
  if ('strong' in inline) return inline.strong;
  if ('placeholder' in inline) return inline.placeholder;
  if ('sample' in inline) return inline.sample;
  return inline.text ?? ('href' in inline ? inline.href : inline.doc);
}

/** Clause numbers in document order (sections not included). */
export function clauseNumbers(doc: LegalDocument): string[] {
  const out: string[] = [];
  const walk = (c: Clause): void => {
    out.push(c.n);
    for (const sub of c.items ?? []) walk(sub);
  };
  for (const s of doc.sections) for (const c of s.clauses) walk(c);
  return out;
}

/* ------------------------------------------------------------ checks */

/**
 * Template leftovers in plain text: [заполнить], ____, ХХХ/XXX, «__»,
 * __.__.20__, {{…}}, TODO. Typographic brackets in real text are rare in
 * these documents; any hit must be resolved or explicitly rewritten.
 */
const TEXT_PLACEHOLDER = /\[[^\]]*\]|_{3,}|[XХ]{3,}|«\s*_*\s*»|\{\{|\bTODO\b|\bTBD\b/u;

/** Unresolved values: explicit placeholder nodes and template leftovers in text. */
export function findPlaceholders(doc: LegalDocument): Finding[] {
  const out: Finding[] = [];
  for (const { at, inline } of visitInlines(doc)) {
    if (typeof inline === 'object' && 'placeholder' in inline) {
      out.push({ at, problem: `placeholder: ${inline.placeholder}` });
      continue;
    }
    if (typeof inline === 'object' && 'sample' in inline) continue; // intentional blanks
    const text = inlineText(inline);
    const m = TEXT_PLACEHOLDER.exec(text);
    if (m) out.push({ at, problem: `template text: ${m[0]}` });
  }
  if (!doc.effectiveDate) out.push({ at: 'header', problem: 'effective date not set' });
  return out;
}

/**
 * Sections 1..n in order; clauses "<section>.k" in order; sub-clauses
 * "<clause>.k". Numbers declared in `numberingGaps` are skipped.
 */
export function checkNumbering(doc: LegalDocument): Finding[] {
  const out: Finding[] = [];
  const gaps = new Set(doc.numberingGaps ?? []);
  doc.sections.forEach((s, i) => {
    if (s.n !== String(i + 1))
      out.push({ at: `section ${s.n}`, problem: `expected section ${i + 1}` });
    const walk = (items: readonly Clause[], parent: string): void => {
      let k = 0;
      for (const c of items) {
        k += 1;
        while (gaps.has(`${parent}.${k}`)) k += 1;
        const expected = `${parent}.${k}`;
        if (c.n !== expected) out.push({ at: c.n, problem: `expected clause ${expected}` });
        walk(c.items ?? [], c.n);
      }
    };
    walk(s.clauses, s.n);
  });
  return out;
}

/**
 * "п. 5.3", "пункт 9.1", "пунктами 3.2", "раздел 6", "разделом 11" inside the
 * same document must point at an existing clause or section.
 */
const REFERENCE =
  /(?:\bп\.|\bпп\.|пункт[а-яё]*|подпункт[а-яё]*|раздел[а-яё]*)\s*(\d+(?:\.\d+)*)/giu;

export function checkReferences(doc: LegalDocument): Finding[] {
  const clauses = new Set(clauseNumbers(doc));
  const sections = new Set(doc.sections.map((s) => s.n));
  const out: Finding[] = [];
  for (const { at, inline } of visitInlines(doc)) {
    if (typeof inline === 'object' && 'doc' in inline) continue; // other document
    for (const m of inlineText(inline).matchAll(REFERENCE)) {
      const target = (m[1] ?? '').replace(/\.$/, '');
      const ok = target.includes('.') ? clauses.has(target) : sections.has(target);
      if (!ok) out.push({ at, problem: `reference to missing ${m[0].trim()}` });
    }
  }
  return out;
}

/** Links to other documents must name a known slug. */
export function checkDocumentLinks(doc: LegalDocument, slugs: ReadonlySet<string>): Finding[] {
  const out: Finding[] = [];
  for (const { at, inline } of visitInlines(doc)) {
    if (typeof inline === 'object' && 'doc' in inline && !slugs.has(inline.doc)) {
      out.push({ at, problem: `link to unknown document "${inline.doc}"` });
    }
    if (
      typeof inline === 'object' &&
      'href' in inline &&
      !/^(https:|mailto:|tel:)/.test(inline.href)
    ) {
      out.push({ at, problem: `link must be https:, mailto: or tel: (${inline.href})` });
    }
  }
  return out;
}

/** Everything that blocks publishing one document in production. */
export function publicationProblems(doc: LegalDocument, slugs: ReadonlySet<string>): Finding[] {
  return [
    ...(doc.status === 'final' ? [] : [{ at: 'status', problem: 'draft, not confirmed' }]),
    ...findPlaceholders(doc),
    ...checkNumbering(doc),
    ...checkReferences(doc),
    ...checkDocumentLinks(doc, slugs),
  ];
}

/** Throws with a readable list when any document is not publishable. */
export function assertPublishable(docs: readonly LegalDocument[]): void {
  const slugs = new Set(docs.map((d) => d.slug));
  const lines = docs.flatMap((d) =>
    publicationProblems(d, slugs).map((f) => `  ${d.slug} ${f.at}: ${f.problem}`),
  );
  if (lines.length > 0) {
    throw new Error(`Legal documents are not ready for production:\n${lines.join('\n')}`);
  }
}

/** Anchor id of a clause or section on the page ("p-5-3", "s-5"). */
export function anchorId(kind: 'clause' | 'section', n: string): string {
  return `${kind === 'clause' ? 'p' : 's'}-${n.replace(/\./g, '-')}`;
}

/** "2026-12-07" → "07.12.2026". */
export function formatDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : iso;
}
