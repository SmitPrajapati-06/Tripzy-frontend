// Reads emails written by the backend's MAIL_BACKEND=file outbox (e2e/.tmp/mail).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outbox = join(dirname(fileURLToPath(import.meta.url)), '.tmp', 'mail');

function decodeQuotedPrintable(text) {
  return text.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

// RFC 2047 encoded words (non-ASCII subjects such as trip names in quotes).
function decodeHeader(value = '') {
  return value
    .replace(/\?=\s+=\?/g, '?==?')
    .replace(/=\?([^?]+)\?([bqBQ])\?([^?]*)\?=/g, (_, charset, enc, text) => {
      if (enc.toUpperCase() === 'B') return Buffer.from(text, 'base64').toString('utf8');
      const bytes = text.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (__, h) => String.fromCharCode(parseInt(h, 16)));
      return Buffer.from(bytes, 'latin1').toString('utf8');
    });
}

const SUBJECT_RE = /^Subject: (.+(?:\r?\n[ \t].+)*)$/m;
const FOLD_RE = /\r?\n[ \t]/g;

function parse(raw) {
  const to = /^To: (.+)$/m.exec(raw)?.[1]?.trim();
  // Long subjects are folded onto continuation lines that start with whitespace.
  const subject = decodeHeader(SUBJECT_RE.exec(raw)?.[1]?.replace(FOLD_RE, ' ').trim());
  const decoded = decodeQuotedPrintable(raw);
  // base64 parts (non-ASCII content) are decoded too.
  const base64Parts = [...raw.matchAll(/Content-Transfer-Encoding: base64\r?\n\r?\n([A-Za-z0-9+/=\r\n]+)/g)].map((m) =>
    Buffer.from(m[1].replace(/\s/g, ''), 'base64').toString('utf8'),
  );
  return { to, subject, body: [decoded, ...base64Parts].join('\n') };
}

export function readMail() {
  let files = [];
  try {
    files = readdirSync(outbox).filter((f) => f.endsWith('.eml')).sort();
  } catch {
    return [];
  }
  return files.map((f) => parse(readFileSync(join(outbox, f), 'utf8')));
}

/** Wait for the newest email to `to` whose subject contains `subject`; return its link. */
export async function waitForLink({ to, subject, path }, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const match = readMail()
      .reverse()
      .find((m) => m.to === to && m.subject?.toLowerCase().includes(subject.toLowerCase()));
    if (match) {
      const link = new RegExp(`https?://[^\\s"<>]+${path}\\?token=[\\w-]+`).exec(match.body)?.[0];
      if (link) return link;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`No "${subject}" email with ${path} link for ${to}`);
}

export function countMail(to, subject) {
  return readMail().filter((m) => m.to === to && m.subject?.toLowerCase().includes(subject.toLowerCase())).length;
}

/** The newest email to `to` whose subject contains `subject` (decoded), or null. */
export function lastMail(to, subject) {
  return (
    readMail()
      .reverse()
      .find((m) => m.to === to && m.subject?.toLowerCase().includes(subject.toLowerCase())) ?? null
  );
}
