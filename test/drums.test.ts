import assert from "node:assert/strict";
import { test } from "node:test";
import { chorusOf } from "../src/band/form.ts";
import { GROOVES } from "../src/band/grooves.ts";
import { KITS, type Kit } from "../src/band/kits.ts";
import type { DrumHit } from "../src/band/notes.ts";
import type { Voice } from "../src/band/phrases.ts";
import { CHARACTERS, tastesOf, type Touch } from "../src/band/taste.ts";
import type { Chart } from "../src/music/chart.ts";
import { plays } from "../src/sound/drummer.ts";
import { PACKS } from "../src/sound/packs.ts";
import { played, styleOf } from "./performing.ts";
import { CYCLE, MINOR, RHYTHM, WALTZ } from "./tunes.ts";

const character = (name: string) => CHARACTERS.find((each) => each.name === name)!.touches.drums;
const at = (x: number, y: number, held: Touch["held"] = {}): Touch => ({ x, y, held });
type Bar = { index: number; hits: (DrumHit & { beat: number })[] };
type Setting = { chart?: Chart; groove?: string; kit?: Kit; tempo?: number; seed?: number; choruses?: number };

function drummed(drums: Touch, { chart = RHYTHM, groove = "swing", kit, tempo = 160, seed = 1, choruses = 4 }: Setting = {}): Bar[] {
  const plain = styleOf(groove);
  const style = { ...plain, kit: kit ?? plain.kit, tempo, tastes: tastesOf({ bass: at(0.5, 0.5), drums }) };
  return played({ chart, style, seed, blocks: [{ play: "solo", times: choruses }] }).flatMap(({ pass, passage }, number) => {
    const { cells } = chorusOf(chart, pass.bars, style.groove);
    return cells.map((cell): Bar => ({
      index: number * cells.length + cell.index,
      hits: passage.drums.map((hit) => ({ ...hit, beat: (hit.at - cell.at) / cell.unit })).filter(({ beat }) => beat >= -0.1 && beat < cell.beats - 0.1),
    }));
  });
}

const SEEDS = [1, 2, 3, 4, 5, 6];
const many = (drums: Touch, setting: Setting = {}) => SEEDS.flatMap((seed) => drummed(drums, { ...setting, seed }));
const TALK: Voice[] = ["snare", "ghost", "cross", "high", "floor", "slap"];
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const countOf = (bars: Bar[], voices: Voice[]) => average(bars.map(({ hits }) => hits.filter(({ voice }) => voices.includes(voice)).length));
const loudness = (bars: Bar[]) => average(bars.flatMap(({ hits }) => hits.map(({ gain }) => gain)));
const show = (values: number[]) => values.map((value) => value.toFixed(2)).join(" ");

const CYMBALS: Voice[] = ["ride", "bell", "hat", "open", "crash"];
const kinds = (bars: Bar[]) => new Set(bars.map(({ hits }) => hits.map(({ voice, beat }) => `${voice}${Math.round(beat * 4)}`).sort().join())).size / bars.length;
const offBeats = (bars: Bar[]) => average(bars.map(({ hits }) => hits.filter(({ voice, beat }) => [...TALK, "kick"].includes(voice) && Math.abs(beat - Math.round(beat)) > 0.1).length));

test("the characters go from a drummer who only keeps time to one who burns", () => {
  const [steady, burning] = ["Steady", "Burning"].map((name) => many(character(name)));
  assert.ok(countOf(steady, TALK) * 1.3 < countOf(burning, TALK), `comping ${show([steady, burning].map((bars) => countOf(bars, TALK)))}`);
  assert.ok(loudness(steady) < loudness(burning));
});

const CONTROLS: { name: string; set: (value: number) => Touch; of: (bars: Bar[]) => number }[] = [
  { name: "conversation", set: (x) => at(x, 0.5), of: (bars) => countOf(bars, TALK) },
  { name: "drive", set: (y) => at(0.5, y), of: (bars) => countOf(bars, CYMBALS) * loudness(bars) },
  { name: "off-beat", set: (offbeat) => at(0.5, 0.5, { offbeat }), of: offBeats },
  { name: "variety", set: (variety) => at(0.5, 0.5, { variety }), of: kinds },
  { name: "kick", set: (kick) => at(0.5, 0.5, { kick }), of: (bars) => countOf(bars, ["kick"]) },
];
for (const { name, set, of } of CONTROLS)
  test(`${name}: the drummer follows the control`, () => {
    const [low, high] = [0, 1].map((value) => of(many(set(value))));
    assert.ok(high > low * 1.05, show([low, high]));
  });

test("the drummer fills at the end of a phrase, not in the middle", () => {
  const bars = many(character("Classic"), { chart: CYCLE, choruses: 4 });
  const busy = (place: number) => average(bars.filter(({ index }) => index % 8 === place).map(({ hits }) => hits.filter(({ voice }) => [...TALK, "kick"].includes(voice)).length));
  assert.ok(busy(7) > average([1, 2, 4, 5].map(busy)) * 1.1, show([0, 1, 2, 3, 4, 5, 6, 7].map(busy)));
});

const HANDS: Voice[] = ["ride", "bell", "crash", "hat", "open", "snare", "ghost", "cross", "high", "floor", "tap", "slap"];
const together = (hits: Bar["hits"], hit: Bar["hits"][number]) => hits.filter((other) => Math.abs(other.beat - hit.beat) < 0.09);

for (const { id, name } of GROOVES) {
  test(`${name}: two hands and two feet can play it on each kit`, () => {
    for (const [number, kit] of KITS.entries()) {
      const tempo = id === "ballad" || id === "bolero" ? 70 : 170;
      for (const { hits } of [CYCLE, WALTZ].flatMap((chart) => drummed(character(number % 2 ? "Steady" : "Burning"), { chart, groove: id, kit, tempo, choruses: 2 }))) {
        for (const hit of hits) {
          const now = together(hits, hit);
          assert.ok(now.filter(({ voice }) => HANDS.includes(voice)).length <= 2, `${kit.name}: ${now.map(({ voice }) => voice)}`);
          assert.ok(!(now.some(({ voice }) => voice === "chick") && now.some(({ voice }) => voice === "hat" || voice === "open")), `${kit.name}: one hi-hat`);
          assert.ok(plays(PACKS[kit.id], hit.voice), `${kit.name} has a sound for ${hit.voice}`);
        }
      }
    }
  });
}

test("swing has the ride cymbal on the beat and the hi-hat on 2 and 4", () => {
  const bars = many(character("Classic"));
  const on = (beat: number, voices: Voice[]) => average(bars.map(({ hits }) => Number(hits.some((hit) => voices.includes(hit.voice) && Math.abs(hit.beat - beat) < 0.12))));
  const time = [0, 1, 2, 3].map((beat) => on(beat, ["ride", "bell", "hat", "crash"]));
  assert.ok(average(time) > 0.6, `cymbals ${show(time)}`);
  const feet = [0, 1, 2, 3].map((beat) => on(beat, ["chick", "hat"]));
  assert.ok(feet[1] + feet[3] > 2 * (feet[0] + feet[2]), `hi-hat ${show(feet)}`);
});

test("brushes keep the sweep going in a ballad", () => {
  for (const { hits, index } of SEEDS.flatMap((seed) => drummed(character("Mellow"), { groove: "ballad", chart: MINOR, tempo: 64, seed, choruses: 2 }))) assert.ok(hits.some(({ voice }) => voice === "sweep" || voice === "swish"), `bar ${index}`);
});

test("the swing gets straighter when the tempo rises", () => {
  const skip = (tempo: number) => average(many(character("Steady"), { tempo, choruses: 2 }).flatMap(({ hits }) => hits.filter(({ voice, beat }) => voice === "ride" && beat % 1 > 0.4 && beat % 1 < 0.8).map(({ beat }) => beat % 1)));
  const [slow, medium, fast] = [120, 200, 280].map(skip);
  assert.ok(slow > medium && medium > fast);
  assert.ok(Math.abs(slow - 0.685) < 0.03 && Math.abs(fast - 0.57) < 0.03);
});
