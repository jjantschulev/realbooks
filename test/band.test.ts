import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { chorus, countIn, ending, OPEN, splice, type Carry, type Passage, type Style } from "../src/band/arrange.ts";
import { GROOVES, grooveFor, kitFor } from "../src/band/grooves.ts";
import { KITS } from "../src/band/kits.ts";
import { drumFiles, soundFiles, voicesIn } from "../src/band/sampler.ts";
import { CHARACTERS, CLASSIC, tastesOf } from "../src/band/taste.ts";
import type { Chart } from "../src/music/chart.ts";
import { changes, CYCLE } from "./tunes.ts";

const TUNE = "Cmaj7 | A7b9 | Dm7 G7 | Em7b5 A7 | Dm7 | Db7 | Cmaj7/E Ebdim7 | N.C.";
const local = existsSync("data/charts") ? readdirSync("data/charts").map((file): Chart => JSON.parse(readFileSync(`data/charts/${file}`, "utf8"))) : [];
const charts = [...["4/4", "3/4", "2/2", "2/4", "5/4", "6/4", "6/8", "12/8"].map((time) => changes(time, TUNE)), ...local];

const groove = (id: string) => GROOVES.find((each) => each.id === id)!;
const styleOf = (id: string, change: Partial<Style> = {}): Style => ({ groove: groove(id), kit: kitFor(groove(id), ""), tempo: 140, tastes: tastesOf(CLASSIC), ...change });

function play(chart: Chart, style: Style, seed: number, choruses = 2): { passages: Passage[]; carry: Carry } {
  const passages = [countIn(chart, style)];
  let carry = OPEN;
  for (let number = 1; number <= choruses; number++) {
    const made = chorus(chart, style, seed, { number, last: number === choruses, carry });
    passages.push(made.passage);
    carry = made.carry;
  }
  return { passages: [...passages, ending(chart, style, carry)], carry };
}

for (const { id, name } of GROOVES) {
  test(`${name} plays every chart inside the form and the range of a bass`, () => {
    charts.forEach((chart, at) => {
      const style = styleOf(id, { tastes: tastesOf(CHARACTERS[at % CHARACTERS.length].touches) });
      for (const { bass, drums, melody, ticks } of play(chart, style, 7).passages) {
        for (const { at, ticks: length, midi } of melody) assert.ok(at >= 0 && at < ticks && length > 0 && midi > 40 && midi < 100, `${chart.song}: melody note ${midi} at ${at} of ${ticks}`);
        for (const { at, midi, ticks: length, gain } of bass) {
          assert.ok(midi >= 28 && midi <= 55, `${chart.song}: bass note ${midi}`);
          assert.ok(at >= 0 && at < ticks && length > 0, `${chart.song}: bass note at ${at} of ${ticks}`);
          assert.ok(gain > 0 && gain <= 1.1, `${chart.song}: gain ${gain}`);
        }
        for (const { at, voice, gain } of drums) assert.ok(at >= 0 && at < ticks && gain > 0 && gain < 1.3, `${chart.song}: ${voice} at ${at} with ${gain}`);
      }
    });
  });
}

test("each song style has its own groove, and each groove its own kit until you choose one", () => {
  assert.equal(grooveFor("bossa-samba").id, "bossa");
  assert.equal(grooveFor(undefined).id, "swing");
  assert.equal(kitFor(groove("ballad"), "").id, "brushes");
  assert.equal(kitFor(groove("ballad"), "sizzle").id, "sizzle");
});

test("every voice of every kit has a recording", () => {
  for (const kit of KITS) {
    for (const voice of voicesIn(kit)) assert.ok(drumFiles(kit, voice).length, `${kit.name}: ${voice}`);
    for (const file of soundFiles(kit, "acoustic")) assert.ok(existsSync(`public/sounds/${file}.mp3`), file);
  }
});

test("the same seed plays the same chorus, and another seed does not", () => {
  const [first, again, other] = [1, 1, 2].map((seed) => play(CYCLE, styleOf("swing"), seed).passages);
  assert.deepEqual(first, again);
  assert.notDeepEqual(first[1].bass, other[1].bass);
  assert.notDeepEqual(first[1].drums, other[1].drums);
});

test("the band ends on the last chord, with a low root and a cymbal", () => {
  const home = changes("4/4", "Dm7 | G7 | Cmaj7 | Cmaj7");
  const last = play(home, styleOf("swing"), 3).passages.at(-1)!;
  assert.equal(last.bass.length, 1);
  assert.equal(last.bass[0].midi % 12, 0);
  assert.ok(last.drums.some(({ voice }) => voice === "crash"));
});

test("a change in the middle keeps what already played, and the bass goes on from the hand's place", () => {
  const swing = styleOf("swing");
  for (let seed = 1; seed < 30; seed++) {
    const { passage } = chorus(CYCLE, swing, seed, { number: 2, last: false, carry: OPEN });
    const from = passage.bars[6].at;
    const played = passage.bass.filter(({ at }) => at < from - 3);
    const [before, latest] = played.slice(-2).map(({ midi }) => midi);
    const goal = passage.bass.find(({ at }) => Math.abs(at - from) < 3)!.midi;
    const wild = { ...swing, tastes: tastesOf(CHARACTERS[4].touches) };
    const fresh = chorus(CYCLE, wild, seed, { number: 2, last: false, carry: OPEN }, { from, bass: { pitches: [before, latest], goal } });
    const mixed = splice(passage, fresh.passage, from - 3);
    assert.deepEqual(mixed.bass.slice(0, played.length), played);
    const next = mixed.bass[played.length].midi;
    assert.ok(Math.abs(next - latest) <= 12 && Math.abs(next - latest) !== 11, `seed ${seed}: ${latest} to ${next}`);
  }
});
