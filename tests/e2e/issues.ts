/** A request the browser reported as failed. */
export interface FailedRequest {
  url: string;
  /** The browser's own words, e.g. "net::ERR_ABORTED". */
  reason: string;
  /** The document of the page itself, not something the page loads. */
  mainDocument: boolean;
}

/**
 * What Chromium, WebKit (two wordings) and Firefox say when the page itself drops a
 * request. Compared as a whole: "net::ERR_CONNECTION_ABORTED" is a network failure.
 */
const CANCELLED = [
  'net::ERR_ABORTED',
  'Load request cancelled',
  'cancelled',
  'NS_BINDING_ABORTED',
] as const;

/**
 * A redirect page leaves while it is still loading, so the browser may report the
 * page's own document as cancelled. True for exactly that: the one address, its main
 * document, and a cancellation rather than a real failure.
 */
export function isOwnCancellation(failed: FailedRequest, leaving: string | null): boolean {
  if (leaving === null || !failed.mainDocument) return false;
  const address = (url: string): string => url.split('#')[0] ?? '';
  return (
    address(failed.url) === address(leaving) &&
    (CANCELLED as readonly string[]).includes(failed.reason)
  );
}
