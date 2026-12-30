/**
 * Generic portfolio content contracts (reusable across projects).
 *
 * Honesty rule: anything that is not real client material MUST be flagged
 * with `placeholder: true` so the site renders a visible label for it.
 * Never ship invented clients, achievements or reviews as if they were real.
 *
 * Media fields (`poster`, `video`, `posterAvif`) are storage keys relative to
 * the media root, e.g. "work/fashion/video.mp4"; components resolve them with
 * `media()` from src/lib/media.ts (public/media/ or a CDN).
 */

/** A still image or a video with an optional poster. Absent fields = not provided yet. */
export interface Media {
  /** Still image or video poster (WebP), as a media key. */
  poster?: string;
  /** Same still in AVIF, offered first where the browser supports it. */
  posterAvif?: string;
  /** Video (MP4/H.264 + AAC for the widest support), as a media key. */
  video?: string;
  /**
   * The video file has a sound track, cleared for this site. Must match the
   * file itself; without it the player shows no sound controls.
   */
  sound?: boolean;
}

/** How a video is framed: phone-first vertical or classic horizontal. */
export type Orientation = 'vertical' | 'horizontal';

export interface Service {
  id: string;
  title: string;
  /**
   * Title with soft hyphens (­) for very large display sizes, where a long
   * Russian word would not fit a phone screen. Browsers hyphenate Russian
   * inconsistently, so break points are authored, not automatic.
   */
  displayTitle?: string;
  summary: string;
  /** Short concrete deliverables, plain language. */
  includes: readonly string[];
}

export interface ProjectCategory {
  id: string;
  label: string;
}

/** Colour story used to paint a placeholder frame until real footage exists. */
export interface FrameTone {
  from: string;
  to: string;
  /** Horizon height in % of the frame (default 58). Varies placeholder compositions. */
  horizon?: number;
  /** Light source position in % (defaults 72 / 30). */
  sunX?: number;
  sunY?: number;
}

export interface Project extends Media {
  id: string;
  title: string;
  category: string;
  /** One or two sentences about the project, once it is real. */
  description?: string;
  /** Where it was filmed, if relevant. */
  place?: string;
  /**
   * What the site owner did on the project (role or service ids). Empty when not yet
   * confirmed: the card then says so instead of guessing.
   */
  roles: readonly string[];
  /** Colours for the painted placeholder frame (placeholders only). */
  tone?: FrameTone;
  /** Video framing; default horizontal. */
  orientation?: Orientation;
  /** CSS aspect ratio when it differs from 9:16 / 16:9, e.g. "16 / 10". */
  ratio?: string;
  /** Running time as shown to visitors, e.g. "1:33". */
  duration?: string;
  /**
   * Real work whose details (title, client, roles) the owner has not confirmed
   * yet. Rendered with a visible note; never shown as a documented case.
   */
  unconfirmed?: boolean;
  placeholder: boolean;
  /**
   * Withheld from the site until a rights question is resolved (internal
   * reason, never rendered). A held project is not rendered and has no media
   * keys, so none of its files are in the build.
   */
  held?: string;
  /** Source attribution requested by the rights holder (their name, optional link). */
  source?: SourceCredit;
  /**
   * Work that is watched where it was published, not here: the card shows a still,
   * who did what and how it was received, and links to the publication.
   */
  publication?: Publication;
}

export interface Publication {
  /** Name of the platform, e.g. "Instagram". */
  platform: string;
  /** Canonical address of the publication, without tracking parameters. */
  href: string;
  /** Who filmed and owns the footage, and what the site owner did. */
  credits: readonly string[];
  /** Public counters, exactly as seen on `observed`. A counter nobody can see is left out. */
  likes?: number;
  comments?: number;
  /** Day the counters were read (ISO, YYYY-MM-DD). */
  observed: string;
}

/** "Источник: <label>", optionally linked (only a URL given by the rights holder). */
export interface SourceCredit {
  label: string;
  href?: string;
}

/** A role on a project that is not one of the offered services (e.g. filming). */
export interface ProjectRole {
  id: string;
  label: string;
}

/** A client's review, reproduced word for word from its original. */
export interface Testimonial {
  id: string;
  /** Exact wording of the review (line breaks as in the original). */
  quote: string;
  /** Name exactly as published with the review, e.g. "Алена К.". */
  author: string;
  company?: string;
  /** Who the author is, as confirmed, e.g. "Основательница танцевальной студии". */
  role?: string;
  /** Date of the review (ISO, YYYY-MM-DD), only when confirmed. */
  date?: string;
  /** What the review is about, e.g. the task title it was left for. */
  context?: string;
  /** Overall rating out of 5 as published with the review. */
  rating?: number;
  placeholder: boolean;
  /**
   * The author agreed to publication on this site. Only `granted` reviews are
   * rendered.
   */
  permission: 'granted' | 'pending';
}

export interface ContactChannel {
  id: string;
  label: string;
  /** Real href (mailto:, tel:, https://t.me/...). Absent until provided. */
  href?: string;
  /** What the visitor sees, e.g. "@username" or the e-mail address. */
  value?: string;
  placeholder: boolean;
}

export interface PortfolioContent {
  person: {
    name: string;
    /** The name in the genitive case («сайт кого?»): accessible labels. Defaults to `name`. */
    nameGenitive?: string;
    role: string;
    location?: string;
    placeholderBio: boolean;
    /** Biography, one string per paragraph. */
    bio: readonly string[];
    /** Portrait (media key, WebP). Absent until provided. */
    portrait?: string;
    /** Same portrait in AVIF. */
    portraitAvif?: string;
    /** Alt text for the portrait. */
    portraitAlt?: string;
  };
  hero: {
    /** One plain sentence: who the owner is and what they do. */
    lead: string;
    /** Optional second line (e.g. a new direction). */
    next?: string;
    /** Still frame next to the name. Absent until provided. */
    still?: Media;
  };
  showreel: Media & {
    /** Withheld until replaced/cleared (internal reason, never rendered). */
    held?: string;
    title: string;
    description: string;
    durationLabel?: string;
    placeholder: boolean;
  };
  services: readonly Service[];
  categories: readonly ProjectCategory[];
  /** Role labels beyond the service titles (e.g. "Съёмка"). */
  roles?: readonly ProjectRole[];
  projects: readonly Project[];
  /** Real reviews only, reproduced from their original. */
  testimonials?: readonly Testimonial[];
  contacts: readonly ContactChannel[];
  /**
   * An external folder with more work, kept up to date by the owner without
   * site changes (shown right after the portfolio, opens in a new tab).
   */
  moreWork?: ExternalLink;
}

export interface ExternalLink {
  label: string;
  /** Absolute https URL. */
  href: string;
}

export const ALL_CATEGORIES = 'all';

/** Pure filter used by the interactive portfolio grids. */
export function filterProjects<T extends Pick<Project, 'category'>>(
  projects: readonly T[],
  category: string,
): T[] {
  if (category === ALL_CATEGORIES) return [...projects];
  return projects.filter((p) => p.category === category);
}

/** Categories that actually have at least one project, in declared order. */
export function usedCategories(
  categories: readonly ProjectCategory[],
  projects: readonly Pick<Project, 'category'>[],
): ProjectCategory[] {
  const used = new Set(projects.map((p) => p.category));
  return categories.filter((c) => used.has(c.id));
}

/**
 * What a media slot can show right now: a playable video, a still image, or
 * a labelled placeholder. Components branch on this so a slot never renders
 * a player without a file.
 */
export function mediaState(media: Media | undefined): 'video' | 'image' | 'placeholder' {
  if (media?.video) return 'video';
  if (media?.poster) return 'image';
  return 'placeholder';
}

/** CSS aspect ratio of a project's frame. */
export function frameRatio(p: Pick<Project, 'orientation' | 'ratio'>): string {
  if (p.ratio) return p.ratio;
  return p.orientation === 'vertical' ? '9 / 16' : '16 / 9';
}

/** "m:ss" running time from seconds (rounded to the nearest second). */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Projects shown on the site: everything not withheld for rights reasons. */
export function publishedProjects<T extends Pick<Project, 'held'>>(projects: readonly T[]): T[] {
  return projects.filter((p) => !p.held);
}

/** Reviews whose authors agreed to publication. */
export function publishableTestimonials<T extends Pick<Testimonial, 'permission'>>(
  testimonials: readonly T[] | undefined,
): T[] {
  return (testimonials ?? []).filter((t) => t.permission === 'granted');
}

/** Visible attribution line, e.g. "Источник: Студия". */
export function sourceLine(source: SourceCredit | undefined): string | undefined {
  const label = source?.label.trim();
  return label ? `Источник: ${label}` : undefined;
}

/** "61", "комментарий" → "61 комментарий"; thousands get a no-break space. */
export function countLabel(n: number, forms: readonly [string, string, string]): string {
  const [one, few, many] = forms;
  const d = n % 10;
  const dd = n % 100;
  const word = d === 1 && dd !== 11 ? one : d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many;
  return `${String(n).replace(/\B(?=(\d{3})+$)/g, '\u00a0')} ${word}`;
}

/** Visible lines of a publication's public counters; unknown ones are not shown. */
export function engagement(p: Pick<Publication, 'likes' | 'comments'>): string[] {
  return [
    ...(p.likes === undefined
      ? []
      : [countLabel(p.likes, ['отметка «Нравится»', 'отметки «Нравится»', 'отметок «Нравится»'])]),
    ...(p.comments === undefined
      ? []
      : [countLabel(p.comments, ['комментарий', 'комментария', 'комментариев'])]),
  ];
}

const MONTHS = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
];
/** "2026-06-09" → "9 июня 2026" (no locale data needed at build time). */
export function longDate(iso: string): string {
  const [year, month, day] = iso.split('-').map(Number);
  return `${day ?? ''} ${MONTHS[(month ?? 1) - 1] ?? ''} ${year ?? ''}`;
}

/** Contact channels that can actually be used (real link present). */
export function usableContacts<T extends Pick<ContactChannel, 'href'>>(
  contacts: readonly T[],
): T[] {
  return contacts.filter((c) => Boolean(c.href));
}

/**
 * True for a link the site may render as an external link: absolute https,
 * no credentials, a host with a dot. Anything else is not rendered.
 */
export function isSafeExternalLink(link: ExternalLink | undefined): link is ExternalLink {
  if (!link?.label.trim()) return false;
  try {
    const url = new URL(link.href);
    return (
      url.protocol === 'https:' && !url.username && !url.password && url.hostname.includes('.')
    );
  } catch {
    return false;
  }
}

/** Human-readable label for placeholder content. */
export const PLACEHOLDER_LABEL = 'Заглушка';
