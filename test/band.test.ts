import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { GROOVES, grooveFor, grooveNamed, kitFor } from "../src/band/grooves.ts";
import { KITS } from "../src/band/kits.ts";
import type { Voice } from "../src/band/phrases.ts";
import { CHARACTERS, tastesOf } from "../src/band/taste.ts";
import { passAt, stage } from "../src/music/arrangement.ts";
import { TICKS } from "../src/music/duration.ts";
import type { Block } from "../src/music/blocks.ts";
import type { Chart } from "../src/music/chart.ts";
import { recommended } from "../src/music/recommend.ts";
import type { Passage } from "../src/duo/passage.ts";
import { plays } from "../src/sound/drummer.ts";
import { PACKS } from "../src/sound/packs.ts";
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

GROOVES.forEach(({ id, name }) => {
  test(`${name} plays its charts inside the form and the range of a bass`, () => {
    mine(TIMES).forEach((chart, at) => {
      const style = styleOf(id, { tastes: touched(at) });
      const takes = played({ chart, style, seed: 7, blocks: ONCE });
      assert.equal(takes.length, ONCE.length, chart.song);
      for (const passage of [counted(chart, style, ONCE), ...takes.map(({ passage }) => passage), rung(chart, style, takes.at(-1)!)]) assertInside(chart, passage);
      for (const { passage: { bass, bars }, pass } of takes) assert.ok(bass.length > pass.bars.length / 3, `${chart.song}: ${bass.length} notes in ${bars.length} bars`);
    });
  });
});

const HANDS: Voice[] = ["ride", "bell", "crash", "hat", "open", "snare", "ghost", "cross", "high", "floor", "tap", "slap"];
const AT_ONCE = TICKS / 12;

for (const { id, name } of mine(GROOVES))
  test(`${name}: two hands and two feet can play it on each kit`, () => {
    for (const [number, kit] of KITS.entries())
      for (const { passage: { drums } } of played({ chart: CYCLE, style: styleOf(id, { kit, tastes: touched(number) }), seed: 2, blocks: ONCE }))
        for (const hit of drums) {
          const now = drums.filter(({ at }) => Math.abs(at - hit.at) < AT_ONCE).map(({ voice }) => voice);
          assert.ok(now.filter((voice) => HANDS.includes(voice)).length <= 2, `${kit.name}: ${now}`);
          assert.ok(!(now.includes("chick") && (now.includes("hat") || now.includes("open"))), `${kit.name}: one hi-hat`);
          assert.ok(plays(PACKS[kit.id], hit.voice), `${kit.name} has a sound for ${hit.voice}`);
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

