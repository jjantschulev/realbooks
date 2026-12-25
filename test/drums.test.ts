import assert from "node:assert/strict";
import { test } from "node:test";
import { OPEN, perform, type Carry } from "../src/band/arrange.ts";
import type { DrumHit } from "../src/band/drums.ts";
import { chorusOf } from "../src/band/form.ts";
import { GROOVES, kitFor } from "../src/band/grooves.ts";
import { KITS, type Kit } from "../src/band/kits.ts";
import type { Voice } from "../src/band/phrases.ts";
import { CHARACTERS, tastesOf, type Touch } from "../src/band/taste.ts";
import { passAt, stage } from "../src/music/arrangement.ts";
import type { Chart } from "../src/music/chart.ts";
import { playOrder } from "../src/music/timeline.ts";
import { plays } from "../src/sound/drummer.ts";
import { PACKS } from "../src/sound/packs.ts";
import { changes, CYCLE, MINOR, RHYTHM, WALTZ } from "./tunes.ts";

const character = (name: string) => CHARACTERS.find((each) => each.name === name)!.touches.drums;
const at = (x: number, y: number, held: Touch["held"] = {}): Touch => ({ x, y, held });
type Bar = { index: number; hits: (DrumHit & { beat: number })[] };
type Setting = { chart?: Chart; groove?: string; kit?: Kit; tempo?: number; seed?: number; choruses?: number };

function drummed(drums: Touch, { chart = RHYTHM, groove = "swing", kit, tempo = 160, seed = 1, choruses = 8 }: Setting = {}): { bars: Bar[]; fills: string[][] } {
  const style = GROOVES.find(({ id }) => id === groove)!;
  const tastes = tastesOf({ bass: at(0.45, 0.45), drums });
  const { cells } = chorusOf(chart, playOrder(chart));
  const staged = stage(chart, [{ play: "solo", times: 0 }]);
  const passOf = (time: number) => passAt(staged, { block: 0, time });
  let carry: Carry = OPEN;
  const fills: string[][] = [];
  const bars = Array.from({ length: choruses }, (_, number) => {
    const made = perform(chart, { groove: style, kit: kit ?? kitFor(style, ""), tempo, tastes }, seed, { pass: passOf(number + 1), next: passOf(number + 2), carry });
    carry = made.carry;
    fills.push(carry.drums.fills);
    return cells.map((cell): Bar => ({
      index: number * cells.length + cell.index,
      hits: made.passage.drums.map((hit) => ({ ...hit, beat: (hit.at - cell.at) / cell.unit })).filter(({ beat }) => beat >= -0.1 && beat < cell.beats - 0.1),
    }));
  }).flat();
  return { bars, fills };
}

const SEEDS = [1, 2, 3, 4, 5];
const many = (drums: Touch, setting: Setting = {}) => SEEDS.flatMap((seed) => drummed(drums, { ...setting, seed }).bars);
const TALK: Voice[] = ["snare", "ghost", "cross", "high", "floor", "slap"];
const said = ({ hits }: Bar) => hits.filter(({ voice, gain }) => TALK.includes(voice) || (voice === "kick" && gain > 0.2));
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const density = (bars: Bar[]) => average(bars.map((bar) => said(bar).length));
const emptiness = (bars: Bar[]) => average(bars.map((bar) => Number(!said(bar).length)));
const loudness = (bars: Bar[]) => average(bars.flatMap(({ hits }) => hits.map(({ gain }) => gain)));
const crashes = (bars: Bar[]) => (32 * bars.flatMap(({ hits }) => hits.filter(({ voice }) => voice === "crash")).length) / bars.length;
const rises = (values: number[]) => values.every((value, step) => !step || value > values[step - 1]);

test("the characters go from a drummer who only keeps time to one who burns", () => {
  const [steady, classic, playful, burning] = ["Steady", "Classic", "Playful", "Burning"].map((name) => many(character(name)));
  assert.ok(rises([steady, classic, playful, burning].map(density)), "more comping");
  assert.ok(density(steady) < 1 && density(burning) > 2.5);
  assert.ok(emptiness(steady) > 0.55 && emptiness(classic) > 0.3 && emptiness(burning) > 0.1, "each character leaves space");
  assert.ok(crashes(steady) < 1 && crashes(burning) > 1.5 && crashes(burning) < 6);
});

test("every control changes what you hear", () => {
  const steps = [0, 0.5, 1];
  assert.ok(rises(steps.map((x) => density(many(at(x, 0.45))))), "out");
  assert.ok(rises(steps.map((y) => loudness(many(at(0.35, y))))), "energy");
  assert.ok(rises(steps.map((comping) => density(many(at(0.35, 0.45, { comping, fills: 0 }))))), "comping");
  assert.ok(rises(steps.map((fills) => density(many(at(0.35, 0.45, { comping: 0, fills }))))), "fills");
  const kicked = (kick: number) => average(many(at(0.35, 0.45, { kick })).flatMap(({ hits }) => hits.filter(({ voice, gain }) => voice === "kick" && gain > 0.18).map(({ gain }) => gain)));
  assert.ok(rises(steps.map(kicked)), "kick");
  const moved = (ride: number) => new Set(many(at(0.35, 0.45, { ride, comping: 0, fills: 0 })).map(({ hits }) => hits.filter(({ voice }) => voice === "ride").map(({ beat }) => Math.round(beat * 4)).join(" "))).size;
  assert.ok(moved(0) < moved(1), "ride");
});

test("no fill comes back while the last four are still in the ear", () => {
  for (const seed of SEEDS) {
    const { fills } = drummed(character("Burning"), { seed, choruses: 12 });
    fills.forEach((recent) => assert.equal(new Set(recent).size, recent.length));
  }
});

const HANDS: Voice[] = ["ride", "bell", "crash", "hat", "open", "snare", "ghost", "cross", "high", "floor", "tap", "slap"];
const LEFT: Voice[] = ["snare", "ghost", "cross", "high", "floor"];
const together = (hits: Bar["hits"], hit: Bar["hits"][number]) => hits.filter((other) => Math.abs(other.beat - hit.beat) < 0.05);

for (const { id, name } of GROOVES) {
  test(`${name}: two hands and two feet can play it on each kit`, () => {
    for (const kit of KITS) {
      for (const touch of ["Steady", "Burning"].map(character)) {
        const tempo = id === "ballad" || id === "bolero" ? 70 : 170;
        for (const { hits } of [CYCLE, WALTZ].flatMap((chart) => drummed(touch, { chart, groove: id, kit, tempo, choruses: 4 }).bars)) {
          for (const hit of hits) {
            const now = together(hits, hit);
            assert.ok(now.filter(({ voice }) => HANDS.includes(voice)).length <= 2, `${kit.name}: ${now.map(({ voice }) => voice)}`);
            assert.ok(kit.hands === "brushes" || now.filter(({ voice }) => LEFT.includes(voice)).length < 2 || !now.some(({ voice }) => ["ride", "bell", "hat"].includes(voice)), `${kit.name}: one left hand`);
            assert.ok(!(now.some(({ voice }) => voice === "chick") && now.some(({ voice }) => voice === "hat" || voice === "open")), `${kit.name}: one hi-hat`);
            assert.ok(plays(PACKS[kit.id], hit.voice), `${kit.name} has a sound for ${hit.voice}`);
          }
        }
      }
    }
  });
}

test("the clave never turns inside a chorus", () => {
  const uneven = changes("4/4", Array.from({ length: 13 }, (_, bar) => (bar % 2 ? "G7" : "Dm7")).join(" | "));
  uneven.bars[5].section = "B";
  const sides = SEEDS.flatMap((seed) => {
    const { bars } = drummed(at(0.1, 0.4, { fills: 0 }), { chart: uneven, groove: "latin", seed, choruses: 1 });
    return bars.flatMap(({ index, hits }) => {
      const played = hits.filter(({ voice }) => voice === "hat" || voice === "ride" || voice === "bell").map(({ beat }) => Math.round(beat * 2) / 2).join(" ");
      return played === "0 1 2 2.5 3.5" ? [index % 2 === 0] : played === "0 1 1.5 2.5 3.5" ? [index % 2 === 1] : [];
    });
  });
  assert.ok(sides.length > 20);
  assert.ok(sides.every(Boolean));
});

test("brushes keep the sweep going in a ballad", () => {
  for (const { hits, index } of many(character("Mellow"), { groove: "ballad", chart: MINOR, tempo: 64, choruses: 3 })) assert.ok(hits.some(({ voice }) => voice === "sweep" || voice === "swish" || voice === "tap"), `bar ${index}`);
});

test("the swing gets straighter when the tempo rises", () => {
  const skip = (tempo: number) => average(many(character("Steady"), { tempo, choruses: 2 }).flatMap(({ hits }) => hits.filter(({ voice, beat }) => voice === "ride" && beat % 1 > 0.4 && beat % 1 < 0.8).map(({ beat }) => beat % 1)));
  const [slow, medium, fast] = [120, 200, 280].map(skip);
  assert.ok(slow > medium && medium > fast);
  assert.ok(Math.abs(slow - 0.685) < 0.03 && Math.abs(fast - 0.57) < 0.03);
});
