import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { parseCsv } from "../../src/csv.ts";
import { readSalami } from "./billboard.ts";
import { readClips, type Clip } from "./hooktheory.ts";
import { readIreal } from "./ireal.ts";
import { readJams } from "./jams.ts";
import { readLeadsheet } from "./leadsheet.ts";
import { readMusicXml } from "./musicxml.ts";
import type { Tune } from "./tune.ts";

const [sources, target] = process.argv.slice(2);
if (!sources || !target) throw new Error("Use: node scripts/import/collect.ts <folder with the downloads> <target folder>");

const CHOCO = join(sources, "pop/choco/x/smashub-choco-f7dd3ee/partitions");
const IMPRO = join(sources, "ireal/reference/Impro-Visor/leadsheets");

const text = (path: string) => readFileSync(path, "utf8");
const folders = (path: string) => readdirSync(path, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? [join(path, entry.name)] : []));
const files = (path: string) => readdirSync(path).map((name) => join(path, name));
const table = (path: string) => {
  const [head, ...rows] = parseCsv(text(path));
  return rows.map((row) => Object.fromEntries(head.map((name, at) => [name, row[at] ?? ""])));
};
const named = (tunes: Tune[], source: string, shelf?: string) => tunes.map((tune) => ({ ...tune, source, ...(shelf && { list: shelf }) }));

const jams = (part: string, facts: (row: Record<string, string>) => { title: string; composer: string }) => () =>
  table(join(CHOCO, part, "choco/meta.csv")).map((row) => () => {
    const tune = readJams(text(join(CHOCO, part, "choco/jams", basename(row.jams_path))), { source: part, ...facts(row) });
    return tune ? [tune] : [];
  });

const titleAndArtist = (name: string) => {
  const [title, ...rest] = name.trim().split(" - ");
  return { title, composer: rest.join(" - ") };
};

const COLLECTIONS: Record<string, () => (() => Tune[])[]> = {
  "ireal-official": () => [() => named(readIreal(text(join(sources, "ireal/source/main-playlists.html"))), "ireal-official")],
  "ireal-community": () => folders(join(CHOCO, "ireal-pro/raw/forum")).flatMap((folder) => files(folder).map((file) => () => named(readIreal(text(file)), "ireal-community", basename(folder)))),
  "imaginary-book": () => ["imaginary-book", "changes"].flatMap((folder) => files(join(IMPRO, folder)).filter((file) => file.endsWith(".ls")).map((file) => () => {
    const tune = readLeadsheet(text(file), basename(file, ".ls"));
    return tune ? [tune] : [];
  })),
  billboard: () => folders(join(CHOCO, "billboard/raw/original")).map((folder) => () => {
    const tune = readSalami(text(join(folder, "salami_chords.txt")));
    return tune ? [tune] : [];
  }),
  wikifonia: () => files(join(CHOCO, "wikifonia/raw")).map((file) => () => {
    const tune = readMusicXml(readFileSync(file));
    return tune ? [tune] : [];
  }),
  biab: jams("biab-internet-corpus", (row) => titleAndArtist(row.score_title)),
  "real-book": jams("real-book", (row) => ({ title: row.file_title.trim(), composer: row.file_artists.trim() })),
  hooktheory: () => {
    const clips = Object.values(JSON.parse(gunzipSync(readFileSync(join(sources, "pop/sheetsage/Hooktheory.json.gz"))).toString()) as Record<string, Clip>);
    const songs = Map.groupBy(clips, ({ hooktheory }) => `${hooktheory.artist}/${hooktheory.song}`);
    return [...songs.values()].map((group) => () => {
      const { artist, song } = group[0].hooktheory;
      const tune = readClips(group, song.replaceAll("-", " "), artist.replaceAll("-", " "));
      return tune ? [tune] : [];
    });
  },
};

mkdirSync(target, { recursive: true });
const wanted = process.argv.slice(4);
for (const [name, open] of Object.entries(COLLECTIONS)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const reasons = new Map<string, number>();
  const jobs = open();
  const tunes = jobs.flatMap((read) => {
    try {
      return read();
    } catch (error) {
      const reason = (error as Error).message.slice(0, 80);
      reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
      return [];
    }
  });
  writeFileSync(join(target, `${name}.jsonl`), tunes.map((tune) => `${JSON.stringify(tune)}\n`).join(""));
  const failed = [...reasons.values()].reduce((sum, count) => sum + count, 0);
  console.log(`${name}: ${tunes.length} songs from ${jobs.length} files, ${failed} not readable`, [...reasons].sort((one, other) => other[1] - one[1]).slice(0, 8));
}
