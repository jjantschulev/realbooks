import { readJson, refuse, reply } from "./reply.ts";
import type { MemberHandler } from "./session.ts";

type Change = { name: string; value: string; at: number };

const LARGEST = 512 * 1024;
const NAME = /^[a-z]{1,20}\/[A-Za-z0-9-]{1,120}$/;
const VALUE_LIMIT = 32 * 1024;

function isChange(change: unknown): change is Change {
  const { name, value, at } = (change ?? {}) as Partial<Change>;
  if (typeof name !== "string" || !NAME.test(name) || typeof value !== "string" || value.length > VALUE_LIMIT || !Number.isInteger(at) || at! < 0) return false;
  try {
    return JSON.parse(value) !== undefined;
  } catch {
    return false;
  }
}

export const sync: MemberHandler = async ({ env: { DB }, request, user: { email } }) => {
  const body = await readJson<{ since: number; changes: unknown[] }>(request, LARGEST);
  if (!body || !Number.isInteger(body.since) || !Array.isArray(body.changes) || !body.changes.every(isChange)) return refuse(400, "The changes are not valid");
  const [, { results }] = await DB.batch<Change & { revision: number }>([
    DB.prepare(
      `INSERT INTO saved (email, name, value, changed_at, revision)
       SELECT ?1, value ->> 'name', value ->> 'value', MIN(value ->> 'at', ?3), (SELECT COALESCE(MAX(revision), 0) + 1 FROM saved WHERE email = ?1)
       FROM json_each(?2) WHERE true
       ON CONFLICT (email, name) DO UPDATE SET value = excluded.value, changed_at = excluded.changed_at, revision = excluded.revision
       WHERE excluded.changed_at >= saved.changed_at`,
    ).bind(email, JSON.stringify(body.changes), Date.now()),
    DB.prepare("SELECT name, value, changed_at AS at, revision FROM saved WHERE email = ? AND revision > ? ORDER BY revision").bind(email, body.since),
  ]);
  return reply({
    revision: results.at(-1)?.revision ?? body.since,
    changes: results.map(({ name, value, at }) => ({ name, value, at })),
  });
};
