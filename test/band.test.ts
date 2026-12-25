import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { chorusOf } from "../src/band/form.ts";
import { GROOVES, grooveFor, grooveNamed, kitFor } from "../src/band/grooves.ts";
import { CHARACTERS, tastesOf } from "../src/band/taste.ts";
import { tonesOf } from "../src/band/tones.ts";
import { passAt, stage } from "../src/music/arrangement.ts";
import { TICKS } from "../src/music/duration.ts";
import type { Block } from "../src/music/blocks.ts";
import type { Chart } from "../src/music/chart.ts";
import { recommended } from "../src/music/recommend.ts";
import { heardAs } from "../src/duo/harmony.ts";
import type { Passage } from "../src/duo/passage.ts";
import { counted, played, rung, styleOf } from "./performing.ts";
import { changes, CYCLE, RHYTHM } from "./tunes.ts";

const TUNE = "Cmaj7 | A7b9 | Dm7 G7 | Em7b5 A7 | Dm7 | Db7 | Cmaj7/E Ebdim7 | N.C.";
const [shard, shards] = (process.env.SHARD ?? "0/1").split("/").map(Number);
const mine = <T>(list: T[]) => list.filter((_, at) => at % shards === shard);
const TIMES = ["4/4", "3/4", "2/2", "2/4", "5/4", "6/4", "6/8", "12/8"].map((time) => changes(time, TUNE));
const local = existsSync("data/charts") ? readdirSync("data/charts").map((file): Chart => JSON.parse(readFileSync(`data/charts/${file}`, "utf8"))) : [];
const ONCE: Block[] = [{ play: "head" }, { play: "solo" }];
const touched = (at: number) => tastesOf(CHARACTERS[at % CHARACTERS.length].touches);

function assertInside(chart: Chart, { bass, drums, melody, ticks }: Passage) {
  for (const { at, ticks: length, midi } of melody) assert.ok(at >= 0 && at < ticks && length > 0 && midi > 40 && midi < 100, `${chart.song}: melody note ${midi} at ${at} of ${ticks}`);
  for (const { at, midi, ticks: length, gain } of bass) {
    assert.ok(midi >= 28 && midi <= 60, `${chart.song}: bass note ${midi}`);
    assert.ok(at >= 0 && at < ticks && length > 0, `${chart.song}: bass note at ${at} of ${ticks}`);
    assert.ok(gain > 0 && gain <= 1.1, `${chart.song}: gain ${gain}`);
  }
  for (const { at, voice, gain } of drums) assert.ok(at >= 0 && at < ticks && gain > 0 && gain < 1.3, `${chart.song}: ${voice} at ${at} with ${gain}`);
}

GROOVES.forEach(({ id, name }, number) => {
  test(`${name} plays its charts inside the form and the range of a bass`, () => {
    mine([...TIMES, ...local.filter((_, at) => at % GROOVES.length === number)]).forEach((chart, at) => {
      const style = styleOf(id, { tastes: touched(at) });
      const takes = played({ chart, style, seed: 7, blocks: ONCE });
      assert.equal(takes.length, ONCE.length, chart.song);
      for (const passage of [counted(chart, style, ONCE), ...takes.map(({ passage }) => passage), rung(chart, style, takes.at(-1)!)]) assertInside(chart, passage);
      for (const { passage: { bass, bars }, pass } of takes) assert.ok(bass.length > pass.bars.length / 3, `${chart.song}: ${bass.length} notes in ${bars.length} bars`);
    });
  });
});

const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

const EMPTY_IN_REAL_BANDS = 0.016;

test("the band leaves no more bars empty than real bands do", () => {
  const BAR = 4 * TICKS;
  for (const { id } of mine(GROOVES)) {
    const passages = CHARACTERS.flatMap(({ touches }) => played({ chart: CYCLE, style: styleOf(id, { tastes: tastesOf(touches) }), seed: 3, blocks: [{ play: "solo", times: 4 }] }).map(({ passage }) => passage));
    const empty = (sounds: (passage: Passage) => { from: number; until: number }[]) => average(passages.flatMap((passage) => Array.from({ length: passage.ticks / BAR }, (_, bar) => Number(sounds(passage).every(({ from, until }) => until <= bar * BAR + 10 || from >= (bar + 1) * BAR - 10)))));
    const [bass, drums] = [empty(({ bass }) => bass.map(({ at, ticks }) => ({ from: at, until: at + ticks }))), empty(({ drums }) => drums.map(({ at }) => ({ from: at, until: at + 20 })))];
    assert.ok(bass <= EMPTY_IN_REAL_BANDS * 1.5 && drums <= EMPTY_IN_REAL_BANDS, `${id}: ${bass.toFixed(3)} of the bars without bass, ${drums.toFixed(3)} without drums`);
  }
});

const GROUNDED = [{ name: "Steady", least: 0.92 }, { name: "Classic", least: 0.85 }];

for (const { name, least } of GROUNDED)
  test(`${name}: the bass sounds the root on nearly every new chord`, () => {
    const { touches } = CHARACTERS.find((character) => character.name === name)!;
    for (const { id } of mine(GROOVES)) {
      const style = styleOf(id, { tastes: tastesOf(touches) });
      const landings = played({ chart: RHYTHM, style, seed: 5, blocks: [{ play: "head" }, { play: "solo", times: 4 }] }).flatMap(({ pass, passage: { bass } }) => {
        const chords = chorusOf(RHYTHM, pass.bars, style.groove).cells.flatMap(({ harmony }) => harmony);
        const fresh = chords.filter((chord, at) => at === 0 || heardAs(chords[at - 1]).root !== heardAs(chord).root);
        return fresh.map((chord) => {
          const moment = chord.at + TICKS / 4;
          const note = bass.findLast(({ at, ticks }) => at <= moment && at + ticks > moment);
          return Number(note !== undefined && tonesOf(chord)[note.midi % 12] === "root");
        });
      });
      assert.ok(average(landings) >= least, `${id}: ${average(landings).toFixed(2)} of ${landings.length} chords`);
    }
  });

test("the recommended structure of every local chart has bars to play", () => {
  for (const chart of mine(local)) for (const style of ["swing", "pop-rock"]) {
    const staged = stage(chart, recommended(chart, style));
    assert.ok(staged.blocks.some((_, block) => passAt(staged, { block, time: 1 }).bars.length > 0), chart.song);
  }
});

test("each song style has its own groove, and each groove its own kit until you choose one", () => {
  assert.equal(grooveFor("bossa-samba").id, "bossa");
  assert.equal(grooveFor(undefined).id, "swing");
  assert.equal(kitFor(grooveNamed("ballad"), "").id, "brushes");
  assert.equal(kitFor(grooveNamed("ballad"), "sizzle").id, "sizzle");
});

test("the same seed plays the same chorus, and another seed does not", () => {
  const [first, again, other] = [1, 1, 2].map((seed) => played({ chart: CYCLE, style: styleOf("swing"), seed, blocks: [{ play: "solo" }] })[0].passage);
  assert.deepEqual(first, again);
  assert.notDeepEqual(first.bass, other.bass);
  assert.notDeepEqual(first.drums, other.drums);
});

test("the band ends on the last chord, with a low root and a cymbal", () => {
  const home = changes("4/4", "Dm7 | G7 | Cmaj7 | Cmaj7");
  const last = rung(home, styleOf("swing"), played({ chart: home, style: styleOf("swing"), seed: 3, blocks: [{ play: "solo" }] })[0]);
  assert.equal(last.bass.length, 1);
  assert.equal(last.bass[0].midi % 12, 0);
  assert.ok(last.drums.some(({ voice }) => voice === "crash"));
});

