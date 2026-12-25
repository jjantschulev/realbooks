import assert from "node:assert/strict";
import { test } from "node:test";
import { chorusOf, type Harmony } from "../src/band/form.ts";
import type { BassNote } from "../src/band/notes.ts";
import { tastesOf, type Touch } from "../src/band/taste.ts";
import { tonesOf, type Tone } from "../src/band/tones.ts";
import type { Block } from "../src/music/blocks.ts";
import type { Chart } from "../src/music/chart.ts";
import { TICKS } from "../src/music/duration.ts";
import { played, styleOf } from "./performing.ts";
import { BLUES, changes, CYCLE, MINOR, RHYTHM, WALTZ } from "./tunes.ts";

type Heard = BassNote & { tone: Tone; arrives: boolean; beat: number; bar: number };
type Setting = Partial<Touch> & { chart?: Chart; groove?: string; seed?: number; tempo?: number; choruses?: number };

const REAL = { root: 0.73, repeats: 0.043, runs: 0.251, leaps: 0.304, notes: 1.08 };
const STEP = 2;
const FOURTH = 5;
const SEEDS = [1, 2, 3, 4];

function heard({ chart = CYCLE, groove = "swing", x = 0.5, y = 0.5, held = {}, seed = 1, tempo = 160, choruses = 3 }: Setting): Heard[] {
  const blocks: Block[] = [{ play: "solo", times: choruses }];
  const style = styleOf(groove, { tempo, tastes: tastesOf({ bass: { x, y, held }, drums: { x: 0.5, y: 0.5, held: {} } }) });
  return played({ chart, style, seed, blocks }).flatMap(({ pass, passage }, chorus) => {
    const { cells } = chorusOf(chart, pass.bars, style.groove);
    const chords = cells.flatMap(({ harmony }) => harmony);
    const chordAt = (at: number): Harmony => chords.findLast((chord) => chord.at <= at + 1) ?? chords[0];
    return passage.bass.map((note): Heard => {
      const cell = cells.findLast(({ at }) => at <= note.at + 1)!;
      const chord = chordAt(note.at);
      return { ...note, at: note.at + chorus * passage.ticks, tone: tonesOf(chord)[note.midi % 12], arrives: Math.abs(chord.at - note.at) < 1, beat: (note.at - cell.at) / cell.unit, bar: chorus * cells.length + cell.index };
    });
  });
}

const known = new Map<string, Heard[][]>();
function linesAt(setting: Setting): Heard[][] {
  const key = JSON.stringify(setting);
  if (!known.has(key)) known.set(key, [BLUES, RHYTHM, MINOR, CYCLE].flatMap((chart) => SEEDS.map((seed) => heard({ chart, seed, ...setting }))));
  return known.get(key)!;
}
const share = <T>(all: T[], isSuch: (each: T) => boolean) => all.filter(isSuch).length / all.length;
const within = (name: string, value: number, low: number, high: number) => assert.ok(value >= low && value <= high, `${name} is ${value.toFixed(3)}, not ${low.toFixed(3)} to ${high.toFixed(3)}`);

const onBeats = (line: Heard[]) => line.filter(({ beat }) => Math.abs(beat - Math.round(beat)) < 0.05);
const movesOf = (lines: Heard[][]) => lines.flatMap((line) => line.slice(1).map((to, at) => ({ from: line[at], to, by: to.midi - line[at].midi })));
const isStep = (by: number) => by !== 0 && Math.abs(by) <= STEP;

test("a walking line moves the way real players move", () => {
  const lines = linesAt({});
  const notes = lines.flat();
  const walks = movesOf(lines.map(onBeats));
  const pairs = lines.map(onBeats).flatMap((line) => line.slice(2).map((note, at) => [line[at + 1].midi - line[at].midi, note.midi - line[at + 1].midi]));
  const leading = movesOf(lines).filter(({ to, by }) => to.arrives && [1, 11].includes(((by % 12) + 12) % 12));
  assert.ok(notes.every(({ midi }) => midi >= 28 && midi <= 60));
  within("notes on each beat", notes.length / (lines.length * 3 * 4 * ((12 + 16 * 3) / 4)), REAL.notes * 0.8, REAL.notes * 1.25);
  within("root on a new chord", share(notes.filter(({ arrives }) => arrives), ({ tone }) => tone === "root"), REAL.root - 0.15, REAL.root + 0.15);
  within("repeated notes", share(walks, ({ by }) => by === 0), 0, REAL.repeats * 2);
  within("two steps in one direction", share(pairs, ([a, b]) => isStep(a) && isStep(b) && a > 0 === b > 0), REAL.runs * 0.6, REAL.runs * 1.5);
  within("wide leaps", share(walks, ({ by }) => Math.abs(by) >= FOURTH), REAL.leaps * 0.6, REAL.leaps * 1.4);
  assert.ok(leading.length > 100 && leading.every(({ by }) => Math.abs(by) === 1), "each leading note lands in its own octave");
});

const AVERAGE = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const CONTROLS: { name: string; set: (value: number) => Setting; of: (lines: Heard[][]) => number }[] = [
  { name: "busy", set: (y) => ({ y }), of: (lines) => lines.flat().length },
  { name: "outside", set: (x) => ({ x }), of: (lines) => share(lines.flat(), ({ tone }) => tone === "outside") },
  { name: "smooth", set: (smooth) => ({ held: { smooth } }), of: (lines) => share(movesOf(lines), ({ by }) => isStep(by)) },
];
for (const { name, set, of } of CONTROLS)
  test(`${name}: the bass follows the control`, () => {
    const [low, high] = [0, 1].map((value) => of(linesAt(set(value))));
    assert.ok(high > low * 1.08, `${low.toFixed(3)} to ${high.toFixed(3)}`);
  });

test("a waltz has three beats and a note in nearly every bar", () => {
  const line = SEEDS.flatMap((seed) => heard({ chart: WALTZ, seed }).map((note) => ({ ...note, bar: note.bar + seed * 1000 })));
  assert.ok(new Set(line.map(({ bar }) => bar)).size > 0.95 * SEEDS.length * 3 * 8);
  assert.ok(line.every(({ beat }) => beat < 3));
});

test("the bass stays out of the way of the melody", () => {
  const sung = { ...changes("4/4", "Cmaj7 | Cmaj7 | Dm7 | G7"), bars: ["F5", "C5", "Eb5", "C5"].map((pitch, at) => ({ chords: [{ beat: 1, symbol: ["Cmaj7", "Cmaj7", "Dm7", "G7"][at] }], notes: [{ pitch, duration: "w" }] })) } as Chart;
  const under = [...SEEDS, 5, 6, 7, 8].flatMap((seed) => played({ chart: sung, style: styleOf("swing"), seed, blocks: [{ play: "head", times: 4 }] }).flatMap(({ passage }) => passage.bass.map(({ at, midi }) => ({ midi, isRoot: midi % 12 === [0, 0, 2, 7][Math.floor((at + 1) / (4 * TICKS))], note: passage.melody.findLast((each) => each.at <= at + 1 && each.at + each.ticks > at + 1) }))));
  within("notes a semitone under the melody", share(under, ({ midi, note, isRoot }) => note !== undefined && !isRoot && (note.midi - midi) % 12 === 1), 0, 0.1);
});
