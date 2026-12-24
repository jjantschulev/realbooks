import { problemsIn, type Chart } from "../src/music/chart.ts";
import { LYRICS_LIMIT } from "../src/music/lyrics.ts";
import { problemsInVariation, rewriteChords, type Changes, type SharedVariation, type Variation } from "../src/music/variation.ts";
import type { Env } from "./index.ts";
import { done, readJson, refuse, reply } from "./reply.ts";
import type { MemberHandler } from "./session.ts";

const LARGEST = 64 * 1024;
const NO_CHART = "This song has no clean chart yet";

type Row = { id: string; name: string; chords: string; author: string; author_name: string; picture: string | null };

const chartOf = async ({ DB }: Env, song: string) => {
  const data = await DB.prepare("SELECT data FROM charts WHERE song = ?").bind(song).first<string>("data");
  return data === null ? undefined : (JSON.parse(data) as Chart);
};

export const listCharts: MemberHandler = async ({ env: { DB } }) => {
  const { results } = await DB.prepare("SELECT song, data ->> '$.composer' AS composer FROM charts ORDER BY song").all<{ song: string; composer: string }>();
  return reply({ songs: Object.fromEntries(results.map(({ song, composer }) => [song, composer])) });
};

export const getChart: MemberHandler = async ({ env, params: [song], user }) => {
  const [chart, lyrics, { results }] = await Promise.all([
    chartOf(env, song),
    env.DB.prepare("SELECT text FROM lyrics WHERE song = ?").bind(song).first<string>("text"),
    env.DB.prepare(
      `SELECT variations.id, variations.name, chords, author, users.name AS author_name, picture
       FROM variations JOIN users ON users.email = author WHERE song = ? ORDER BY variations.created_at, variations.id`,
    ).bind(song).all<Row>(),
  ]);
  if (!chart) return refuse(404, NO_CHART);
  const variations = results.map(({ id, name, chords, author, author_name, picture }): SharedVariation => ({ id, name, chords: JSON.parse(chords), author: { name: author_name, picture }, mine: author === user.email }));
  return reply({ chart, lyrics: lyrics ?? "", variations });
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

export const putChords: MemberHandler = async ({ env, params: [song], request }) => {
  const [changes, chart] = await Promise.all([readJson<Changes>(request, LARGEST), chartOf(env, song)]);
  if (!chart) return refuse(404, NO_CHART);
  if (!changes || !Object.entries(changes).every(([bar, chords]) => chart.bars[Number(bar)] && Array.isArray(chords))) return refuse(400, "The chords must be grouped by bar");
  const fixed = rewriteChords(chart, changes);
  const problems = problemsIn(fixed);
  if (problems.length) return refuse(400, problems.join("; "));
  await env.DB.prepare("UPDATE charts SET data = ?, updated_at = CURRENT_TIMESTAMP WHERE song = ?").bind(JSON.stringify(fixed), song).run();
  return done();
};

export const putLyrics: MemberHandler = async ({ env, params: [song], request }) => {
  const [text, chart] = await Promise.all([request.text(), chartOf(env, song)]);
  if (!chart) return refuse(404, NO_CHART);
  if (text.length > LYRICS_LIMIT) return refuse(413, "These lyrics are too long");
  await env.DB.prepare("INSERT INTO lyrics (song, text) VALUES (?1, ?2) ON CONFLICT (song) DO UPDATE SET text = ?2, updated_at = CURRENT_TIMESTAMP").bind(song, text).run();
  return done();
};
