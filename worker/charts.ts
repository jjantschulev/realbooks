import type { CreatedSong, SentSong, SongFile } from "../src/api.ts";
import { faultsIn, problemsIn, type Chart } from "../src/music/chart.ts";
import { isCreatedId } from "../src/music/edit/song.ts";
import { LYRICS_LIMIT } from "../src/music/lyrics.ts";
import { carryChanges, problemsInVariation, type SharedVariation, type Variation } from "../src/music/variation.ts";
import type { Env } from "./index.ts";
import { done, readJson, refuse, reply } from "./reply.ts";
import { digest, type MemberHandler, type User } from "./session.ts";

const LARGEST = 64 * 1024;
const LARGEST_SONG = 256 * 1024;
const NO_CHART = "This song has no clean chart yet";

type Stored = { data: string; created_by: string | null };
type Named<Prefix extends string> = Record<`${Prefix}_name` | `${Prefix}_picture`, string | null>;
type VariationRow = { id: string; name: string; chords: string; author: string } & Named<"author">;
type CreatedRow = { song: string; title: string; composer: string; style: string; created_by: string } & Named<"author">;

const person = (name: string | null, picture: string | null) => (name === null ? null : { name, picture });
const mayEdit = ({ email, role }: User, { created_by }: Stored) => role === "admin" || created_by === email;
const storedSong = ({ DB }: Env, song: string) => DB.prepare("SELECT data, created_by FROM charts WHERE song = ?").bind(song).first<Stored>();
const chartOf = async (env: Env, song: string) => {
  const stored = await storedSong(env, song);
  return stored ? (JSON.parse(stored.data) as Chart) : undefined;
};

export const listCharts: MemberHandler = async ({ env: { DB }, user }) => {
  const [books, created] = await DB.batch([
    DB.prepare("SELECT song, data ->> '$.composer' AS composer FROM charts WHERE created_by IS NULL ORDER BY song"),
    DB.prepare(
      `SELECT song, data ->> '$.title' AS title, data ->> '$.composer' AS composer, data ->> '$.feel' AS style, created_by, name AS author_name, picture AS author_picture
       FROM charts JOIN users ON email = created_by ORDER BY charts.created_at DESC, song`,
    ),
  ]);
  return reply({
    songs: Object.fromEntries((books.results as { song: string; composer: string }[]).map(({ song, composer }) => [song, composer])),
    created: (created.results as CreatedRow[]).map(({ song, title, composer, style, created_by, author_name, author_picture }): CreatedSong => ({ song, title, composer, style, author: person(author_name, author_picture)!, mine: created_by === user.email })),
  });
};

export const getChart: MemberHandler = async ({ env: { DB }, params: [song], user }) => {
  const [charts, lyrics, variations] = await DB.batch([
    DB.prepare(
      `SELECT data, created_by, author.name AS author_name, author.picture AS author_picture, editor.name AS editor_name, editor.picture AS editor_picture
       FROM charts LEFT JOIN users AS author ON author.email = created_by LEFT JOIN users AS editor ON editor.email = edited_by WHERE song = ?`,
    ).bind(song),
    DB.prepare("SELECT text FROM lyrics WHERE song = ?").bind(song),
    DB.prepare(
      `SELECT variations.id, variations.name, chords, author, users.name AS author_name, picture AS author_picture
       FROM variations JOIN users ON users.email = author WHERE song = ? ORDER BY variations.created_at, variations.id`,
    ).bind(song),
  ]);
  const stored = charts.results[0] as (Stored & Named<"author"> & Named<"editor">) | undefined;
  if (!stored) return refuse(404, NO_CHART);
  return reply({
    chart: JSON.parse(stored.data),
    version: await digest(stored.data),
    author: person(stored.author_name, stored.author_picture),
    editor: person(stored.editor_name, stored.editor_picture),
    editable: mayEdit(user, stored),
    lyrics: (lyrics.results[0] as { text: string } | undefined)?.text ?? "",
    variations: (variations.results as VariationRow[]).map(({ id, name, chords, author, author_name, author_picture }): SharedVariation => ({ id, name, chords: JSON.parse(chords), author: person(author_name, author_picture)!, mine: author === user.email })),
  } satisfies SongFile);
};

const asSent = async (request: Request, song: string) => {
  const sent = await readJson<SentSong>(request, LARGEST_SONG);
  return sent && typeof sent.chart === "object" && sent.chart?.song === song ? sent : undefined;
};

export const putSong: MemberHandler = async ({ env, params: [song], request, user }) => {
  const [sent, stored] = await Promise.all([asSent(request, song), storedSong(env, song)]);
  if (!sent) return refuse(400, "The song is not readable or too large");
  const { chart } = sent;
  const isBook = stored ? stored.created_by === null : !isCreatedId(song);
  if (isBook && !stored) return refuse(404, NO_CHART);
  if (stored && !mayEdit(user, stored)) return refuse(403, "This song belongs to someone else");
  const problems = isBook ? problemsIn(chart) : [...faultsIn(chart), ...(chart.source ? ["a created song has no source"] : [])];
  if (problems.length) return refuse(400, problems.slice(0, 5).join("; "));

  const data = JSON.stringify(chart);
  const version = await digest(data);
  const current = stored ? await digest(stored.data) : null;
  if (version === current) return reply({ version });
  if (sent.version !== current) return conflict(current);
  const { DB } = env;
  const changed = stored
    ? await replaceSong(DB, stored.data, data, song, user.email)
    : (await DB.prepare("INSERT INTO charts (song, data, created_by, edited_by, created_at) VALUES (?1, ?2, ?3, ?3, CURRENT_TIMESTAMP) ON CONFLICT DO NOTHING").bind(song, data, user.email).run()).meta.changes > 0;
  return changed ? reply({ version }) : conflict(await storedSong(env, song).then((now) => (now ? digest(now.data) : null)));
};

const conflict = (version: string | null) => reply({ error: "This song changed on another device", version }, 409);

async function replaceSong(DB: D1Database, before: string, data: string, song: string, email: string) {
  const { results } = await DB.prepare("SELECT id, chords FROM variations WHERE song = ?").bind(song).all<{ id: string; chords: string }>();
  const [old, now] = [JSON.parse(before), JSON.parse(data)] as Chart[];
  const carried = results.map(({ id, chords }) => ({ id, chords, next: JSON.stringify(carryChanges(JSON.parse(chords), old, now)) })).filter(({ chords, next }) => chords !== next);
  const [{ meta }] = await DB.batch([
    DB.prepare("UPDATE charts SET data = ?1, edited_by = ?2, updated_at = CURRENT_TIMESTAMP WHERE song = ?3 AND data = ?4").bind(data, email, song, before),
    ...carried.map(({ id, chords, next }) => DB.prepare("UPDATE variations SET chords = ?1 WHERE id = ?2 AND chords = ?3 AND EXISTS (SELECT 1 FROM charts WHERE song = ?4 AND data = ?5)").bind(next, id, chords, song, data)),
  ]);
  return meta.changes > 0;
}

export const deleteSong: MemberHandler = async ({ env, params: [song], user }) => {
  const stored = await storedSong(env, song);
  if (!stored) return done();
  if (stored.created_by === null) return refuse(403, "A song from the books stays");
  if (!mayEdit(user, stored)) return refuse(403, "This song belongs to someone else");
  await env.DB.batch(["variations", "lyrics", "charts"].map((table) => env.DB.prepare(`DELETE FROM ${table} WHERE song = ?`).bind(song)));
  return done();
};

export const putVariation: MemberHandler = async ({ env, params: [song, id], request, user }) => {
  const [variation, chart] = await Promise.all([readJson<Omit<Variation, "id">>(request, LARGEST), chartOf(env, song)]);
  if (!chart) return refuse(404, NO_CHART);
  const problems = variation ? problemsInVariation(chart, variation) : ["the variation is not readable or too large"];
  if (!variation || problems.length) return refuse(400, problems.join("; "));
  const { meta } = await env.DB.prepare(
    `INSERT INTO variations (id, song, author, name, chords) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT (id) DO UPDATE SET name = ?4, chords = ?5, updated_at = CURRENT_TIMESTAMP WHERE song = ?2 AND author = ?3`,
  ).bind(id, song, user.email, variation.name.trim(), JSON.stringify(variation.chords)).run();
  return meta.changes ? done() : refuse(403, "This variation belongs to someone else");
};

export const deleteVariation: MemberHandler = async ({ env: { DB }, params: [song, id], user }) => {
  await DB.prepare("DELETE FROM variations WHERE id = ? AND song = ? AND author = ?").bind(id, song, user.email).run();
  return done();
};

export const putLyrics: MemberHandler = async ({ env, params: [song], request, user }) => {
  const [text, stored] = await Promise.all([request.text(), storedSong(env, song)]);
  if (!stored) return refuse(404, NO_CHART);
  if (!mayEdit(user, stored)) return refuse(403, "This account cannot change these lyrics");
  if (text.length > LYRICS_LIMIT) return refuse(413, "These lyrics are too long");
  await env.DB.batch([
    env.DB.prepare("INSERT INTO lyrics (song, text) VALUES (?1, ?2) ON CONFLICT (song) DO UPDATE SET text = ?2, updated_at = CURRENT_TIMESTAMP").bind(song, text),
    env.DB.prepare("UPDATE charts SET edited_by = ? WHERE song = ?").bind(user.email, song),
  ]);
  return done();
};
