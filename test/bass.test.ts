import assert from "node:assert/strict";
import { test } from "node:test";
import { tonesOf } from "../src/band/ear.ts";
import { chorusOf } from "../src/band/form.ts";
import { GROOVES } from "../src/band/grooves.ts";
import { tastesOf } from "../src/band/taste.ts";
import { playOrder } from "../src/music/timeline.ts";
import { played, statistics } from "./bass-report.ts";
import { BLUES, changes, CYCLE, MINOR, RHYTHM, WALTZ } from "./tunes.ts";

const tasteAt = (x: number, y: number) => ({ ...tastesOf({ bass: { x, y, held: { pedal: 0 } }, drums: { x: 0, y: 0, held: {} } }).bass });
const SEEDS = [1, 2, 3, 4, 5, 6];
const linesAt = (x: number, y: number) => [BLUES, RHYTHM, MINOR, CYCLE].flatMap((chart) => SEEDS.map((seed) => played(chart, seed, { taste: tasteAt(x, y) })));
const within = (name: string, value: number, low: number, high: number) => assert.ok(value >= low && value <= high, `${name} is ${value.toFixed(3)}, not ${low} to ${high}`);

const CLASSIC = [0.45, 0.6];
for (const [x, y] of [CLASSIC, [0, 0.5], [1, 0.5], [0, 1], [1, 1]]) {
  const slack = x === CLASSIC[0] ? 1 : 1.7;
  test(`a walking line at ${x}, ${y} moves like a player's hand`, () => {
    const line = statistics(linesAt(x, y));
    assert.equal(line.displaced, 0, "a leading note resolves in its own octave");
    assert.equal(line.chromaticLost, 0, "a chromatic note resolves");
    assert.equal(line.joined, 0, "equal notes are struck again");
    assert.equal(line.outOfRange, 0);
    within("root on a new chord", line.rootOnChange, 0.5, 0.95);
    within("steps", line.steps, 0.45, 0.72);
    within("moves wider than a fifth", line.beyondFifth, 0, 0.1);
    within("two leaps one way", line.twoLeaps, 0, 0.04);
    within("notes in one direction", line.run, 2, 3.2);
    within("equal notes", line.same, 0, 0.05);
    within("trills", line.trills, 0, 0.01 * slack);
    within("span of 8 bars", line.span, 14, 27);
    within("outside notes on beat 1", line.outsideOn1, 0, 0.03 * slack);
    within("steps into the bar", line.stepIntoBar, 0.6, 1);
  });
}

test("a more melodic bass plays fewer roots, and a busier one more off-beats", () => {
  const [plain, melodic, calm, busy] = [linesAt(0, 0.6), linesAt(1, 0.6), linesAt(0.45, 0.3), linesAt(0.45, 1)].map(statistics);
  assert.ok(plain.rootOnChange > melodic.rootOnChange + 0.1);
  assert.ok(busy.offBeats > calm.offBeats * 1.5);
});

test("a tumbao anticipates the root of the next chord", () => {
  const feel = GROOVES.find(({ id }) => id === "latin")!.feel;
  for (const seed of SEEDS) {
    const line = played(MINOR, seed, { feel, taste: tasteAt(0, 0.5), choruses: 2 });
    const early = line.filter(({ beat, next, harmony }) => beat === 3 && next && next.symbol !== harmony.symbol);
    assert.ok(early.length > 4);
    early.forEach(({ midi, next }) => assert.equal(tonesOf(next!)[midi % 12], "root"));
  }
});

test("pedal notes hold the dominant before the next phrase", () => {
  const taste = { ...tasteAt(0.45, 0.6), pedal: 1 };
  const cells = chorusOf(CYCLE, playOrder(CYCLE)).cells;
  const held = SEEDS.flatMap((seed) => played(CYCLE, seed, { taste, choruses: 6 })).filter(({ bar }) => cells[bar % cells.length].place === 7);
  assert.ok(held.filter(({ midi }) => midi % 12 === 7).length > held.length * 0.4);
});

test("a waltz has three beats and lands on each bar", () => {
  const line = played(WALTZ, 2, { taste: tasteAt(0.45, 0.6) });
  const bars = new Set(line.filter(({ beat }) => beat === 0).map(({ bar }) => bar));
  assert.equal(bars.size, Math.max(...line.map(({ bar }) => bar)) + 1);
  assert.ok(line.every(({ beat }) => beat < 3));
});

test("the same seed plays the same line, and another seed does not", () => {
  const pitches = (seed: number) => played(changes("4/4", "Dm7 | G7 | Cmaj7 | Cmaj7"), seed, { taste: tasteAt(0.45, 0.6) }).map(({ midi }) => midi);
  assert.deepEqual(pitches(1), pitches(1));
  assert.notDeepEqual(pitches(1), pitches(2));
});
