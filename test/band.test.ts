import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { chorus, countIn, ending, splice, type Passage } from "../src/band/arrange.ts";
import { chorusOf } from "../src/band/form.ts";
import { GROOVES, type Groove } from "../src/band/grooves.ts";
import type { Bar, Chart } from "../src/music/chart.ts";
import { pitchClass } from "../src/music/pitch.ts";

const changes = (time: string, text: string): Chart => ({
  song: time, title: "X", composer: "Y", source: { book: "real-book-1", page: 1 }, key: "C", time, feel: "Swing", tempo: 120,
  bars: text.split("|").map((bar): Bar => ({ chords: bar.trim().split(" ").map((symbol, at, all) => ({ beat: 1 + Math.floor((at * Number(time.split("/")[0])) / all.length), symbol })) })),
});
const TUNE = "Cmaj7 | A7b9 | Dm7 G7 | Em7b5 A7 | Dm7 | Db7 | Cmaj7/E Ebdim7 | N.C.";
const local = existsSync("data/charts") ? readdirSync("data/charts").map((file): Chart => JSON.parse(readFileSync(`data/charts/${file}`, "utf8"))) : [];
const charts = [...["4/4", "3/4", "2/2", "2/4", "5/4", "6/4", "6/8", "12/8"].map((time) => changes(time, TUNE)), ...local];

const play = (chart: Chart, groove: Groove, seed: number, choruses = 2): Passage[] => [
  countIn(chart),
  ...Array.from({ length: choruses }, (_, at) => chorus(chart, { groove, tempo: 140, adventure: 0.6 }, seed, { number: at + 1, last: at + 1 === choruses })),
  ending(chart),
];

for (const groove of GROOVES) {
  test(`${groove.name} plays every chart inside the form and the range of a bass`, () => {
    for (const chart of charts) {
      for (const passage of play(chart, groove, 7)) {
        for (const { at, midi, ticks, gain } of passage.bass) {
          assert.ok(midi >= 28 && midi <= 55, `${chart.song}: bass note ${midi}`);
          assert.ok(at >= 0 && at < passage.ticks && ticks > 0, `${chart.song}: bass note at ${at} of ${passage.ticks}`);
          assert.ok(gain > 0 && gain <= 1.1, `${chart.song}: gain ${gain}`);
        }
        for (const { at, voice, gain } of passage.drums) assert.ok(at > -1 && at < passage.ticks && gain > 0 && gain < 1.3, `${chart.song}: ${voice} at ${at} with ${gain}`);
      }
    }
  });
}

test("the bass states the root when a chord changes", () => {
  for (const chart of charts) {
    const [, chorus] = play(chart, GROOVES[0], 3);
    const stretches = chorusOf(chart, { last: false }).cells.flatMap(({ harmony }) => harmony).filter(({ chord }) => chord);
    const fresh = stretches.filter(({ chord }, at) => stretches[at - 1]?.chord !== chord);
    const roots = fresh.filter(({ at, chord }) => chorus.bass.some((note) => note.at === at && note.midi % 12 === pitchClass(chord!.bass ?? chord!.root)));
    assert.ok(roots.length >= fresh.length * 0.85, `${chart.song}: ${roots.length} of ${fresh.length}`);
  }
});

test("the same seed plays the same music, and another seed does not", () => {
  const chart = charts[0];
  assert.deepEqual(play(chart, GROOVES[0], 1), play(chart, GROOVES[0], 1));
  assert.notDeepEqual(play(chart, GROOVES[0], 1)[1].bass, play(chart, GROOVES[0], 2)[1].bass);
});

test("a chorus varies: no two bass bars repeat more than a player would", () => {
  const vamp = changes("4/4", Array.from({ length: 32 }, () => "Dm7").join("|"));
  const [, { bass }] = play(vamp, GROOVES[0], 5);
  const bars = Array.from({ length: 32 }, (_, bar) => bass.filter(({ at }) => Math.floor(at / 192) === bar).map(({ midi }) => midi).join(" "));
  assert.ok(new Set(bars).size >= 14, `${new Set(bars).size} different bars`);
});

test("the drums fill at the end of the form and land on the next chorus", () => {
  const chart = changes("4/4", Array.from({ length: 16 }, () => "Dm7 G7").join("|"));
  const [, , second] = play(chart, GROOVES[0], 9, 3);
  assert.ok(second.drums.some(({ voice, at }) => voice === "crash" && at < 2));
});

test("the band ends on one long low note", () => {
  const { bass, drums } = ending(charts[0]);
  assert.equal(bass.length, 0);
  assert.ok(ending(charts.at(-1)!).bass[0].midi < 40);
  assert.ok(drums.some(({ voice }) => voice === "crash"));
});

test("a change of groove keeps what already played and replaces the rest", () => {
  const [, swing] = play(charts[0], GROOVES[0], 1);
  const [, bossa] = play(charts[0], GROOVES[3], 1);
  const mixed = splice(swing, bossa, 384);
  assert.deepEqual(mixed.bass.filter(({ at }) => at < 384), swing.bass.filter(({ at }) => at < 384));
  assert.deepEqual(mixed.bass.filter(({ at }) => at >= 384), bossa.bass.filter(({ at }) => at >= 384));
});
