import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { rowsOf } from "../../src/csv.ts";
import { hasNotes, problemsIn, type Chart } from "../../src/music/chart.ts";
import { withOrderedEndings } from "./endings.ts";
import { withDirections } from "./directions.ts";
import { readFame } from "./rank.ts";
import { keyOfTitle } from "./titles.ts";
import type { Imported } from "./merge.ts";

const [merged, rankFolder] = process.argv.slice(2);
if (!merged || !rankFolder) throw new Error("Use: node scripts/import/publish.ts <merged.jsonl> <folder with rank sources>");

const JAZZ = 10;
const lines = (file: string) => readFileSync(file, "utf8").split("\n").filter(Boolean);
const quote = (field: string) => (/[",\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field);

const fame = readFame(rankFolder);
const imported = lines(merged).map((line) => JSON.parse(line) as Imported);
const bySlug = new Map(imported.map((song) => [song.slug, song]));
const pages = new Set(rowsOf(readFileSync("data/master-index.csv", "utf8")).map(([slug]) => slug));
const library = rowsOf(readFileSync("data/songs.csv", "utf8")).filter(([slug]) => pages.has(slug));

const chartOf = ({ slug, title, credit, sources, key, time, feel, tempo, bars }: Imported): Chart => ({ song: slug, title, composer: credit, source: { book: sources[0] }, key, time, feel, tempo, bars: withOrderedEndings(withDirections(bars)) });

type Row = { slug: string; title: string; also: string[]; by: string; style: string; blues: string; chart: "melody" | "chords" | ""; standing: number; before: number };

const transcribed = (slug: string) => {
  const file = join("data/charts", `${slug}.json`);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Chart) : undefined;
};
const kindOf = (chart: Pick<Chart, "bars">) => (hasNotes(chart as Chart) ? "melody" : "chords");
const standingOf = (names: string[], song: Imported | undefined, isPrinted: boolean, chart: Row["chart"]) =>
  JAZZ * fame.standard(names) + fame.popular({ copies: 0, jazz: false, ...song?.popularity, names, isPrinted, hasMelody: chart === "melody" });

const charts: Chart[] = [];
const rows: Row[] = library.map((row, at) => {
  const [slug, title, also] = row;
  const [style, blues] = row.length > 6 ? row.slice(4, 6) : row.slice(3, 5);
  const [own, song] = [transcribed(slug), bySlug.get(slug)];
  if (!own && song) charts.push(chartOf(song));
  const chart = own ?? song;
  const kind = chart ? kindOf(chart) : "";
  const names = [title, ...also.split("|").filter(Boolean)];
  return { slug, title, also: names.slice(1), by: own?.composer ?? song?.credit ?? "", style, blues, chart: kind, standing: standingOf(names, song, true, kind), before: at };
});
const starts = (title: string) => title.split(" ").slice(0, -1).map((_, at, words) => keyOfTitle(words.slice(0, at + 1).join(" ")));
const shortened = new Set(library.flatMap(([, title]) => starts(title)));
for (const song of imported) {
  if (song.known) continue;
  charts.push(chartOf(song));
  const { slug, title, also, credit, style, blues, popularity } = song;
  const kind = kindOf(song);
  const isStandard = !shortened.has(keyOfTitle(title)) && (popularity.jazz || (!popularity.peak && !title.endsWith(")")));
  rows.push({ slug, title, also, by: credit, style, blues: blues ? "1" : "0", chart: kind, standing: standingOf(isStandard ? [title, ...also] : [], song, false, kind), before: Infinity });
}

const problems = charts.flatMap((chart) => problemsIn(chart).map((problem) => `${chart.song}: ${problem}`));
if (problems.length) throw new Error(problems.slice(0, 20).join("\n"));

rows.sort((one, other) => other.standing - one.standing || one.title.localeCompare(other.title));
const titles = new Set(rows.map(({ title }) => keyOfTitle(title)));
const names = new Set(titles);
const own = (name: string) => !names.has(keyOfTitle(name)) && names.add(keyOfTitle(name));
const body = rows.map(({ slug, title, also, by, style, blues, chart }, at) => [slug, title, also.filter(own).join("|"), by, style, blues, String(at + 1), chart].map(quote).join(","));
writeFileSync("data/songs.csv", `song,title,also,by,style,blues,rank,chart\n${body.join("\n")}\n`);
writeFileSync("data/imported.jsonl", charts.map((chart) => `${JSON.stringify(chart)}\n`).join(""));
console.log(`${rows.length} songs, ${titles.size} titles, ${charts.length} imported charts, ${rows.filter(({ chart }) => chart === "melody").length} with a melody`);
