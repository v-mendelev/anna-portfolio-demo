// TEST-ONLY preload (node --import): replaces globalThis.fetch in the child
// process that runs scripts/build-info.ts, so the real script can be tested
// against canned Timeweb API answers without network access. Production code
// has no URL override and never loads this file.
//
// MOCK_TIMEWEB_REPLY  JSON { status, body, type } returned for every request
// MOCK_TIMEWEB_CALLS  file the requests are appended to (one JSON per line)
import { appendFileSync } from 'node:fs';

const reply = JSON.parse(process.env.MOCK_TIMEWEB_REPLY ?? '{"status":599}');
const callsFile = process.env.MOCK_TIMEWEB_CALLS;

globalThis.fetch = async (url, init = {}) => {
  if (callsFile) {
    appendFileSync(
      callsFile,
      `${JSON.stringify({ url: String(url), redirect: init.redirect, auth: init.headers?.Authorization ?? null })}\n`,
    );
  }
  const status = reply.status ?? 200;
  return {
    ok: status >= 200 && status < 300,
    status,
    url: String(url),
    redirected: false,
    headers: {
      get: (name) => (name === 'content-type' ? (reply.type ?? 'application/json') : null),
    },
    json: async () => reply.body,
  };
};
