import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { GROOVES, grooveFor, grooveNamed, kitFor } from "../src/band/grooves.ts";
import { CHARACTERS, tastesOf } from "../src/band/taste.ts";
import { passAt, stage, type Pass } from "../src/music/arrangement.ts";
import { TICKS } from "../src/music/duration.ts";
import type { Block } from "../src/music/blocks.ts";
import type { Chart } from "../src/music/chart.ts";
import { recommended, trading } from "../src/music/recommend.ts";
import type { Passage } from "../src/duo/passage.ts";
import { counted, played, rung, styleOf } from "./performing.ts";
import { changes, CYCLE } from "./tunes.ts";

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

const BLOCKS: Block[] = [{ play: "intro", over: { last: 4 } }, { play: "head" }, { play: "solo", by: ["bass"] }, { play: "solo", by: ["you", "drums"], every: 4 }, { play: "solo", by: ["drums"] }, { play: "head" }, { play: "ending" }];
const inTurn = (pass: Pass, passage: Passage, by: string) => pass.turns.filter((turn) => turn.by === by).map(({ from, bars }) => {
  const last = passage.bars[from + bars - 1];
  return { start: passage.bars[from].at, end: last.at + last.ticks };
});
const inside = <T extends { at: number }>(notes: T[], { start, end }: { start: number; end: number }) => notes.filter(({ at }) => at >= start - 1 && at < end - 1);

["swing", "ballad", "bossa", "latin", "six-eight", "funk", "rock"].forEach((id, number, all) => {
  test(`${id}: solos and trades leave room for the player whose turn it is`, () => {
    for (const chart of mine([CYCLE, ...local.filter((_, at) => at % (4 * all.length) === number)])) for (const blocks of [BLOCKS, trading(chart)]) {
      for (const { pass, passage } of played({ chart, style: styleOf(id, { tastes: touched(3) }), seed: 5, blocks, most: 8 })) {
        assertInside(chart, passage);
        for (const turn of inTurn(pass, passage, "drums")) {
          assert.ok(inside(passage.bass, turn).length <= 1, `${chart.song}: the bass rests`);
          assert.ok(inside(passage.drums, turn).length > 2, `${chart.song}: the drums play`);
        }
        for (const turn of inTurn(pass, passage, "bass")) {
          assert.ok(inside(passage.bass, turn).length > 1, `${chart.song}: a bass solo`);
        }
      }
    }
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

