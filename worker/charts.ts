import { LYRICS_LIMIT } from "../src/music/lyrics.ts";
import type { Chart } from "../src/music/chart.ts";
import { problemsInVariation, type Variation } from "../src/music/variation.ts";
import type { Env, Handler } from "./index.ts";

const LARGEST = 64 * 1024;

const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

const chartOf = async ({ DB }: Env, song: string) => {
  const data = await DB.prepare("SELECT data FROM charts WHERE song = ?").bind(song).first<string>("data");
  return data === null ? undefined : (JSON.parse(data) as Chart);
};

export const listCharts: Handler = async ({ DB }) => {
  const { results } = await DB.prepare("SELECT song FROM charts ORDER BY song").all<{ song: string }>();
  return reply({ songs: results.map(({ song }) => song) });
};

export const getChart: Handler = async (env, [song]) => {
  const [chart, lyrics, { results }] = await Promise.all([
    chartOf(env, song),
    env.DB.prepare("SELECT text FROM lyrics WHERE song = ?").bind(song).first<string>("text"),
    env.DB.prepare("SELECT id, name, chords FROM variations WHERE song = ? ORDER BY created_at, id").bind(song).all<{ id: string; name: string; chords: string }>(),
  ]);
  if (!chart) return reply({ error: "This song has no clean chart yet" }, 404);
  return reply({ chart, lyrics: lyrics ?? "", variations: results.map(({ id, name, chords }): Variation => ({ id, name, chords: JSON.parse(chords) })) });
};

export const putVariation: Handler = async (env, [song, id], request) => {
  const [text, chart] = await Promise.all([request.text(), chartOf(env, song)]);
  if (!chart) return reply({ error: "This song has no clean chart yet" }, 404);
  if (text.length > LARGEST) return reply({ error: "This variation is too large" }, 413);
  const variation = read(text);
  const problems = variation ? problemsInVariation(chart, variation) : ["the body must be a JSON object"];
  if (!variation || problems.length) return reply({ error: problems.join("; ") }, 400);
  const { meta } = await env.DB.prepare(
    `INSERT INTO variations (id, song, name, chords) VALUES (?1, ?2, ?3, ?4)
     ON CONFLICT (id) DO UPDATE SET name = ?3, chords = ?4, updated_at = CURRENT_TIMESTAMP WHERE song = ?2`,
  ).bind(id, song, variation.name.trim(), JSON.stringify(variation.chords)).run();
  return meta.changes ? new Response(null, { status: 204 }) : reply({ error: "This variation belongs to another song" }, 409);
};

export const deleteVariation: Handler = async ({ DB }, [song, id]) => {
  await DB.prepare("DELETE FROM variations WHERE id = ? AND song = ?").bind(id, song).run();
  return new Response(null, { status: 204 });
};

export const putLyrics: Handler = async (env, [song], request) => {
  const [text, chart] = await Promise.all([request.text(), chartOf(env, song)]);
  if (!chart) return reply({ error: "This song has no clean chart yet" }, 404);
  if (text.length > LYRICS_LIMIT) return reply({ error: "These lyrics are too long" }, 413);
  await env.DB.prepare("INSERT INTO lyrics (song, text) VALUES (?1, ?2) ON CONFLICT (song) DO UPDATE SET text = ?2, updated_at = CURRENT_TIMESTAMP").bind(song, text).run();
  return new Response(null, { status: 204 });
};

function read(text: string): Omit<Variation, "id"> | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null ? (value as Omit<Variation, "id">) : undefined;
  } catch {
    return undefined;
  }
}
