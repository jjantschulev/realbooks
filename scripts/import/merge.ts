import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { BOOKS } from "../../src/books.ts";
import { rowsOf } from "../../src/csv.ts";
import { problemsIn, type Bar, type Chart } from "../../src/music/chart.ts";
import { normalize, slugify } from "../../src/search.ts";
import { isSameSong } from "./known.ts";
import { bestOf, chartOf, isBlues, most } from "./choose.ts";
import { absorb, closest, entryFrom, isJazzList, isSameName, sameWriters, songsIn, wordsOf, type Cluster, type Entry, type Listed } from "./clusters.ts";
import { bandName, performerOf, readHits, type Hit } from "./hits.ts";
import { printOf } from "./likeness.ts";
import { joinPages } from "./pages.ts";
import { bandOf, facing, isKnown, meets, peopleIn, wholeNames } from "./people.ts";
import { readScans } from "./scans.ts";
import { heard, soundOf } from "./sound.ts";
import { isFirst, isLatin, isNumber, isPractice, keyOfTitle, nameIn, numbered } from "./titles.ts";

const [folder, scanTexts, hitsFile] = process.argv.slice(2);
if (!folder || !scanTexts || !hitsFile) throw new Error("Use: node scripts/import/merge.ts <folder with tunes> <folder with scan texts> <hits.json>");

const SHORTEST = 8;
const LONGEST = 250;
const LONGEST_NAME = 80;

const counts: Record<string, number> = {};
const count = (name: string) => void (counts[name] = (counts[name] ?? 0) + 1);
const json = (file: string) => JSON.parse(readFileSync(file, "utf8"));

const hits = readHits(json(hitsFile));
const readTunes = (file: string) => readFileSync(join(folder, "tunes", file), "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line) as Listed);
const sources = readdirSync(join(folder, "tunes"));
const charted = readTunes("hooktheory.jsonl").flatMap((tune) => {
  const hit = hits.by(tune.composer, tune.title);
  return hit ? [{ ...tune, title: hit.title.replace(/\s*\(.*?\)\s*/g, " ").trim(), composer: performerOf(hit) }] : [];
});
const tunes = joinPages([...sources.filter((file) => file !== "hooktheory.jsonl").flatMap(readTunes), ...charted], count);

function named(raw: string) {
  const name = nameIn(raw.replace(/(?<=\D{4})[- ][1-9]$/, (number) => (isFirst(raw) || number[0] === "-" ? "" : number)));
  const words = name.title.split(/[\s-]+/);
  for (let from = Math.max(1, words.length - 4); from < words.length; from++) {
    const ending = words.slice(from).join(" ");
    const isDashed = name.title.endsWith(`-${ending}`);
    if ((words.length - from > 1 || isDashed) && !/^(?:the|a|an)$/i.test(ending) && (isDashed ? hits.performers.has(bandName(ending)) : hits.names.has(normalize(ending)) && hits.performers.has(bandName(ending))) && words.slice(0, from).join("").length > 3) return { ...name, title: name.title.slice(0, -ending.length).replace(/[\s-]+$/, ""), artist: ending };
  }
  return name;
}

const known = new Set(tunes.map(({ title }) => keyOfTitle(nameIn(title).title)));
const entries = tunes.flatMap((tune): Entry[] => {
  const skip = (reason: string) => (count(reason), []);
  if (tune.bars.length < SHORTEST || tune.bars.length > LONGEST) return skip("too short or too long");
  if (isPractice(tune)) return skip("practice material");
  const isSignedNumber = isNumber(tune.title) && /[a-z]{3}/i.test(tune.composer);
  if (!isLatin(tune.title) && !isSignedNumber) return skip("title in another alphabet");
  if (problemsIn(chartOf(tune)).length) return skip("a fault in the chart");
  const name = named(tune.title);
  const base = numbered(name.title);
  const title = base && (isFirst(name.title) || known.has(keyOfTitle(base))) ? base : name.title;
  if ((!/[a-z]{2}/.test(keyOfTitle(title)) && !isSignedNumber) || title.length > LONGEST_NAME) return skip("no usable title");
  const entry = entryFrom(tune, { ...name, title });
  return entry.print.size < 2 ? skip("one or two chords only") : [entry];
});
const songs = songsIn(entries, count);

const POPULAR = new Set(["pop-rock-blues", "bluegrass-country", "holiday-film-worship-classical-world", "billboard", "hooktheory"]);
const shelfOf = ({ list, source }: Entry) => (source.startsWith("ireal") ? (list ?? "") : source);
const isPopular = ({ entries }: Cluster) => !entries.some(isJazzList) && entries.filter((entry) => POPULAR.has(shelfOf(entry)) || /pop|country/i.test(entry.list ?? "")).length >= entries.length / 2;

const trust = ({ source }: Entry) => ({ "ireal-official": 6, "imaginary-book": 2 })[source] ?? 1;
const firstNames = new Map<string, number>();
for (const name of hits.performers) {
  const [first, second] = name.split(" ");
  if (second) firstNames.set(first, (firstNames.get(first) ?? 0) + 1);
}
const face = facing(new Set([...hits.performers, ...tunes.filter(({ source }) => source === "ireal-official").map(({ composer }) => normalize(composer))]), firstNames);
const credible = (name: string) => isKnown(name) && isLatin(name) && name.length < 70 && /\p{L}{2}/u.test(name) && !/@|bpm|www|http|\d{3}|[()[\]]|transcri|arranged/i.test(name);
const tidy = (name: string) => hits.spelled(face(name.replace(/\(.*?\)|\[.*?\]/g, " ").replace(/\s+/g, " ").replace(/^[\s,;&/-]+|[\s,;&/-]+$/g, "")));

function creditOf(cluster: Cluster, hit?: Hit): string {
  const popular = isPopular(cluster);
  const own = popular && hits.own(cluster);
  if (own) return performerOf(own);
  const band = !cluster.entries.some(isJazzList) && bandOf(cluster.entries.flatMap(({ composer, artist = "" }) => [composer, artist]));
  if (band) return band;
  if (popular && hit) return performerOf(hit);
  return most(cluster.entries.flatMap((entry): [string, number][] => [[tidy(entry.composer), trust(entry)], ...(entry.artist ? [[tidy(entry.artist), 0.5] as [string, number]] : [])]).filter(([name]) => credible(name))) ?? "";
}

const titleOf = ({ entries }: Cluster) => most(entries.map((entry): [string, number] => [entry.name, trust(entry) * (/[A-Z]{3}|^[^A-Z]*$/.test(entry.name) ? 0.4 : 1)]))!;
const inRange = (tempo: number) => tempo >= 40 && tempo <= 320;
const middle = (values: number[]) => values.sort((one, other) => one - other)[values.length >> 1];

export type Imported = {
  slug: string; title: string; also: string[]; credit: string; style: string; blues: boolean; feel: string; tempo: number; key: string; time: string; bars: Bar[];
  sources: string[]; agreement: number; known?: "chart" | "scan";
  popularity: { copies: number; jazz: boolean; peak?: number; weeks?: number };
};

function songOf(cluster: Cluster): Omit<Imported, "slug"> {
  const hit = hits.own(cluster) ?? (isPopular(cluster) ? hits.only(cluster) : undefined);
  const { tune, agreement, sources, copies } = bestOf(cluster);
  const title = hit && isPopular(cluster) ? hit.title : titleOf(cluster);
  const also = new Map(cluster.entries.flatMap(({ name, others }) => [name, ...others]).filter((other) => cluster.keys.has(keyOfTitle(other)) && keyOfTitle(other) !== keyOfTitle(title)).map((other) => [keyOfTitle(other), other]));
  const tempo = middle(cluster.entries.map(({ tempo }) => tempo).filter(inRange));
  const isModern = !cluster.entries.some(isJazzList) && ((hit && hit.year >= 1958) || (meets(cluster.people, hits.voices) && !meets(cluster.people, jazzNames)));
  const sound = soundOf(cluster.entries.map((entry) => {
    const vote = heard(entry.feel, isModern && !/pop|country/.test(shelfOf(entry)) ? "billboard" : shelfOf(entry));
    return { ...vote, weight: vote.weight * trust(entry) };
  }), tune.time, tempo);
  return {
    title,
    also: [...also.values()].slice(0, 4), credit: creditOf(cluster, hit), style: sound.style, feel: sound.feel, blues: isBlues(tune.bars),
    tempo: tempo ?? sound.tempo, key: tune.key, time: tune.time, bars: tune.bars, sources, agreement,
    popularity: { copies, jazz: cluster.entries.some(isJazzList), ...(hit && { peak: hit.peak, weeks: hit.weeks }) },
  };
}

const imported: Imported[] = [];
const used = new Set<Cluster>();
const claimed = new Set<string>();
const review: object[] = [];

const scanOf = readScans(scanTexts);
const pages = Map.groupBy(rowsOf(readFileSync("data/master-index.csv", "utf8")), ([song]) => song);
const transcribed = new Map(readdirSync("data/charts").map((file) => [basename(file, ".json"), json(join("data/charts", file)) as Chart]));
const library = rowsOf(readFileSync("data/songs.csv", "utf8")).filter(([slug]) => pages.has(slug));
const jazzNames = new Set([...entries.filter(isJazzList).flatMap(({ people }) => [...people]), ...[...transcribed.values()].flatMap(({ composer }) => [...peopleIn(composer)])]);
const longNames = [...jazzNames].filter((name) => name.length > 6);

type Verdict = { cluster: Cluster; writer: boolean; chords: number; isSure: boolean; isOther: boolean };

function judgeChart(chart: Chart) {
  const ours = { people: peopleIn(chart.composer), whole: new Set(wholeNames(chart.composer)) };
  const print = printOf(chart.bars);
  return (cluster: Cluster): Verdict => {
    const [writer, chords] = [sameWriters(ours, cluster), closest(cluster, print)];
    return { cluster, writer, chords, isSure: writer || chords >= 0.35, isOther: !writer && chords < 0.35 };
  };
}

function judgeScan(slug: string, isNear: boolean) {
  const scan = scanOf(pages.get(slug)!.map(([, book, page]) => ({ source: BOOKS.find(({ id }) => id === book)!.source, page: Number(page) })));
  const printed = longNames.filter(scan.says);
  const isDistinct = slug.includes("-") || slug.length > 7;
  return (cluster: Cluster): Verdict => {
    const writer = [...cluster.people].some(scan.names);
    const chords = Math.max(...cluster.entries.slice(0, 12).map(({ bars }) => scan.chords(bars)));
    const isOther = !writer && printed.length > 0 && cluster.people.size > 0;
    const isListed = cluster.entries.some(isJazzList);
    const isJazz = isListed || (!isPopular(cluster) && [...cluster.people].some((name) => jazzNames.has(name)));
    return { cluster, writer, chords, isOther, isSure: writer || chords >= 0.85 || (!isNear && !isOther && isJazz && (chords >= 0.4 || (isDistinct && isListed))) };
  };
}

for (const [slug, title, also] of library) {
  const chart = transcribed.get(slug);
  const names = [title, ...also.split("|").filter(Boolean)].flatMap((name) => [name, nameIn(name).title, ...nameIn(name).others]);
  const keys = [...new Set(names.map(keyOfTitle))].filter((key) => key.length > 1);
  keys.forEach((key) => claimed.add(key));
  const isFree = (cluster: Cluster) => !used.has(cluster);
  const exact = [...new Set(keys.flatMap(songs.at))].filter(isFree);
  const found = exact.length ? exact : [...new Set(keys.flatMap(songs.near))].filter(isFree);
  const verdicts = found.map(chart ? judgeChart(chart) : judgeScan(slug, !exact.length)).map((verdict) => {
    const isKnown = isSameSong(title, [creditOf(verdict.cluster, hits.own(verdict.cluster)), ...verdict.cluster.entries.map(({ composer }) => composer)]);
    return isKnown ? { ...verdict, writer: true, isSure: true, isOther: false } : verdict;
  });
  const sure = verdicts.filter(({ isSure }) => isSure).sort((one, other) => Number(other.writer) - Number(one.writer) || other.cluster.entries.length - one.cluster.entries.length);
  if (!sure.length) {
    count(!exact.length ? "library: not found" : verdicts.every(({ isOther }) => isOther) ? "library: another song with this title" : "library: not sure");
    if (exact.length) verdicts.forEach(({ cluster, chords, isOther }) => {
      if (!isOther) used.add(cluster);
      review.push({ slug, title, chords: Number(chords.toFixed(2)), isOther, copies: cluster.entries.length, composers: [...new Set(cluster.entries.map(({ composer }) => composer))].slice(0, 4) });
    });
    continue;
  }
  const [{ cluster }, ...rest] = sure;
  used.add(cluster);
  for (const other of rest) if (other.writer || other.chords >= 0.85) absorb(cluster, other.cluster), used.add(other.cluster);
  count(chart ? "library: transcribed, also in the import" : "library: scan gets a chart");
  imported.push({ ...songOf(cluster), slug, title, also: [], known: chart ? "chart" : "scan" });
}

const printed = library.map(([, title]) => wordsOf(title));
const taken = new Set(library.map(([slug]) => slug));
const isTrusted = ({ entries, whole }: Cluster) => new Set(entries.map(({ text }) => text)).size > 1 || entries.some(({ source }) => source !== "ireal-community") || whole.size > 0;
const free = songs.all().filter((cluster) => !used.has(cluster));

for (const [key, group] of Map.groupBy(free, (cluster) => keyOfTitle(titleOf(cluster)))) {
  const ranked = group.toSorted((one, other) => Number(Boolean(hits.own(other))) - Number(Boolean(hits.own(one))) || other.entries.length - one.entries.length);
  const credits = new Set<string>();
  ranked.forEach((cluster, at) => {
    if (!isTrusted(cluster)) return count("one copy without an author");
    const song = songOf(cluster);
    if (!song.credit && printed.some((words) => words.size > 1 && isSameName(words, wordsOf(song.title)))) return count("an unsigned copy of a printed song");
    const isTaken = at > 0 || claimed.has(key);
    if (isTaken && (!song.credit || (cluster.entries.length < 2 && !song.popularity.peak && !song.popularity.jazz))) return count("another song with a known title, one copy");
    if (keyOfTitle(song.credit) === key || (!song.popularity.peak && !song.popularity.jazz && hits.performers.has(bandName(song.title)))) return count("no usable title");
    const voice = bandName(song.credit.match(/\(([^)]*)\)$/)?.[1] ?? song.credit);
    if (credits.has(voice)) return count("same title and author twice");
    credits.add(voice);
    const title = isTaken ? `${song.title} (${song.credit.replace(/ \(.*\)$/, "")})` : song.title;
    const slug = slugify(title);
    if (taken.has(slug)) return count("same title and author twice");
    taken.add(slug);
    count("new song");
    imported.push({ ...song, title, slug });
  });
}

writeFileSync(join(folder, "merged.jsonl"), imported.map((song) => `${JSON.stringify(song)}\n`).join(""));
writeFileSync(join(folder, "review.json"), JSON.stringify(review, null, 1));
console.log(counts);
