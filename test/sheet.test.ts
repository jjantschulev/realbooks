import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { stage } from "../src/music/arrangement.ts";
import type { Block } from "../src/music/blocks.ts";
import { hasAlternates, problemsIn, type Chart, type Event } from "../src/music/chart.ts";
import { setLyrics } from "../src/music/lyrics.ts";
import { MAJOR_KEYS } from "../src/music/key.ts";
import { READY, readyMade } from "../src/music/readymade.ts";
import { transposeChart } from "../src/music/transpose.ts";
import { annotate } from "../src/sheet/annotate.ts";
import { engrave, narrowest, read, readChords } from "../src/sheet/engrave.ts";
import { crowded, overlaps } from "./overlaps.ts";
import { WALTZ } from "./tunes.ts";

const run = (text: string): Event[] => text.split(" ").map((token) => {
  const [what, duration, flags = ""] = token.split(":");
  return what === "r" ? { rest: true, duration } : { pitch: what, duration, ...(flags.includes("t") && { tie: true as const }), ...(flags.includes("o") && { optional: true as const }) };
});

export const STRESS: Chart = {
  song: "stress", title: "A Very Long Title That Must Still Fit On One Line", composer: "Somebody With A Long Name, Another Person", source: { book: "real-book-1", page: 1 }, key: "Db", time: "4/4", feel: "Medium-Up Swing", tempo: 200,
  bars: [
    { pickup: true, notes: run("C#5:8 D5:8 Eb5:8") },
    { section: "A", repeat: "start", segno: true, chords: [{ beat: 1, symbol: "Ebm7b5" }, { beat: 2, symbol: "Ab7b9#11" }, { beat: 3, symbol: "Dbmaj7#11" }, { beat: 4, symbol: "Bbm7/Ab" }], alternates: [{ beat: 2, symbol: "Ebm7b5/Gb" }, { beat: 3, symbol: "Ab7b9#11" }, { beat: 4, symbol: "Dbmaj7#11" }], notes: run("E5:16 F5:16 Fb5:16 Gb5:16 G5:16 Ab5:16 A5:16 Bb5:16 B5:16 A5:16 G5:16 F5:16 E5:16 D5:16 C5:16 B4:16") },
    { chords: [{ beat: 1, symbol: "Gb7" }, { beat: 4.5, symbol: "Gbmaj7#5" }], alternates: [{ beat: 1, symbol: "C7sus4" }, { beat: 2.5, symbol: "F#m7b5" }], notes: run("F#4:8t G4:8t A4:8t Bb4:qt B4:8t C6:8. A3:16 G3:8 F6:8") },
    { ending: 1, chords: [{ beat: 1, symbol: "C7sus4", optional: true }, { beat: 3, symbol: "F7b9", optional: true }], notes: run("D5:qt Eb5:qt E5:qt G4:h:t") },
    { ending: 1, repeat: "end", toCoda: true, notes: run("G4:h r:q G#4:q:o") },
    { ending: 2, chords: [{ beat: 1, symbol: "Fm7" }], notes: [{ pitch: "Ab5", duration: "h.", marks: ["fermata"] }, { pitch: "B4", duration: "q", grace: ["A#4"], marks: ["accent"] }] },
    { key: "E", time: "3/4", barline: "double", chords: [{ beat: 1, symbol: "B7" }], notes: [{ pitch: "D#5", duration: "q", marks: ["staccato"] }, { pitch: "C4", duration: "q", marks: ["staccato"] }, { rest: true, duration: "8" }, { pitch: "E4", duration: "8", marks: ["tenuto"] }] },
    { key: "Db", time: "4/4", jump: "D.S. al Coda", afterSolos: true, text: "Solo on form", chords: [{ beat: 1, symbol: "Db69" }] },
    { coda: true, barline: "final", chords: [{ beat: 1, symbol: "Db" }], notes: run("Db4:w") },
  ],
};

const CROWDED: Chart = {
  ...STRESS, song: "crowded",
  bars: [
    { section: "A", chords: [{ beat: 1, symbol: "Db6" }], notes: run("r:8 Ab3:8 Db4:8 Bb4:8 Ab4:8 F4:8 Eb4:16t F4:16t Eb4:16t Db4:8") },
    { chords: [{ beat: 1, symbol: "Ab7" }], notes: run("E4:8 F4:8 E4:8 Eb4:8 B4:8 A4:8 Ab4:8 G4:8") },
    { repeat: "start", time: "4/4", notes: run("A4:h. Db4:8 Ab4:8"), chords: [{ beat: 1, symbol: "Db6" }] },
    { repeat: "end", notes: run("D5:w") },
    { barline: "final", text: "Vamp and fade after solos", notes: run("r:w") },
  ],
};

const WORDS = Array.from({ length: 40 }, () => "Through some-bod-y's strength I won-der why a\nmoon-light breathes and a-round us").join("\n");

const local = existsSync("data/charts") ? readdirSync("data/charts") : [];
const [shard, shards] = (process.env.SHARD ?? "0/1").split("/").map(Number);
const framed = (chart: Chart, name: string): Chart => {
  const blocks: Block[] = [{ play: "intro", over: readyMade(chart, READY.intro.Turnaround) }, { play: "head" }, { play: "ending", over: readyMade(chart, READY.ending["Half Step"]) }];
  return { ...stage(chart, blocks).chart, song: name };
};
const charts: Chart[] = [STRESS, CROWDED, framed(STRESS, "stress with an intro and an ending"), framed(WALTZ, "waltz with an intro and an ending"), ...local.map((file) => JSON.parse(readFileSync(`data/charts/${file}`, "utf8")))].filter((_, at) => at % shards === shard);
const WIDTHS = [58, 78, 100, 135];

for (const chart of charts) {
  test(`${chart.song} is valid and prints without overlaps in every key and width`, () => {
    assert.deepEqual(problemsIn(chart), []);
    const { lyrics } = setLyrics(chart, WORDS);
    for (const key of MAJOR_KEYS) {
      const moved = transposeChart(chart, key);
      const all = annotate(moved);
      const readings = {
        plain: read(moved),
        ...(hasAlternates(chart) && { alternates: read(moved, { alternates: all.alternates }) }),
        lyrics: read(moved, { lyrics }),
        everything: read(moved, { ...all, lyrics }),
        "chords only": readChords(moved),
        "chords only, everything": readChords(moved, all),
      };
      for (const [layers, reading] of Object.entries(readings)) {
        for (const width of WIDTHS.map((each) => Math.max(each, narrowest(reading)))) {
          const where = `in ${key} at width ${width}, ${layers}`;
          const page = engrave(reading, { width });
          assert.deepEqual(overlaps(page), [], where);
          assert.deepEqual(crowded(page), [], where);
          const right = Math.max(...page.shapes.map(({ box }) => box.right));
          assert.ok(right <= width + 0.3, `${where}: ink ends at ${right.toFixed(1)}`);
        }
      }
    }
  });
}
