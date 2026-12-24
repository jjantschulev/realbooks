import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { countIn, OPEN, perform, ringing, splice, type Carry, type Passage, type Style } from "../src/band/arrange.ts";
import { GROOVES, grooveFor, kitFor } from "../src/band/grooves.ts";
import { KITS } from "../src/band/kits.ts";
import { drumFiles, soundFiles, voicesIn } from "../src/band/sampler.ts";
import { CHARACTERS, CLASSIC, tastesOf } from "../src/band/taste.ts";
import { after, opening, passAt, stage, type Pass, type Position } from "../src/music/arrangement.ts";
import type { Block } from "../src/music/blocks.ts";
import type { Chart } from "../src/music/chart.ts";
import { recommended, trading } from "../src/music/recommend.ts";
import { changes, CYCLE } from "./tunes.ts";

const TUNE = "Cmaj7 | A7b9 | Dm7 G7 | Em7b5 A7 | Dm7 | Db7 | Cmaj7/E Ebdim7 | N.C.";
const [shard, shards] = (process.env.SHARD ?? "0/1").split("/").map(Number);
const mine = <T>(list: T[]) => list.filter((_, at) => at % shards === shard);
const local = existsSync("data/charts") ? readdirSync("data/charts").map((file): Chart => JSON.parse(readFileSync(`data/charts/${file}`, "utf8"))) : [];
const all = [...["4/4", "3/4", "2/2", "2/4", "5/4", "6/4", "6/8", "12/8"].map((time) => changes(time, TUNE)), ...local];
const charts = mine(all);

const groove = (id: string) => GROOVES.find((each) => each.id === id)!;
const styleOf = (id: string, change: Partial<Style> = {}): Style => ({ groove: groove(id), kit: kitFor(groove(id), ""), tempo: 140, tastes: tastesOf(CLASSIC), ...change });

const TWICE: Block[] = [{ play: "solo", times: 2 }];
const FOREVER: Block[] = [{ play: "solo", times: 0 }];

function play(chart: Chart, style: Style, seed: number, blocks = TWICE): { passages: Passage[]; passes: Pass[] } {
  const staged = stage(chart, blocks);
  const passOf = (at: Position | undefined) => at && passAt(staged, at);
  const passages = [countIn(staged.chart, style, passOf(opening(staged))!)];
  const passes: Pass[] = [];
  let carry: Carry = OPEN;
  for (let at = opening(staged); at && passOf(at)!.bars.length; at = after(staged, at)) {
    const pass = passOf(at)!;
    const made = perform(staged.chart, style, seed, { pass, next: passOf(after(staged, at)), carry });
    passages.push(made.passage);
    passes.push(pass);
    carry = made.carry;
  }
  return { passages: [...passages, ringing(staged.chart, passes.at(-1), style, carry)], passes };
}
const second = (chart: Chart) => {
  const staged = stage(chart, FOREVER);
  return { pass: passAt(staged, { block: 0, time: 2 }), next: passAt(staged, { block: 0, time: 3 }), carry: OPEN };
};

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

const BLOCKS: Block[] = [{ play: "intro", over: { last: 4 } }, { play: "head" }, { play: "solo", by: ["bass"] }, { play: "solo", by: ["you", "drums"], every: 4 }, { play: "solo", by: ["drums"] }, { play: "head" }, { play: "ending" }];
const inTurn = (pass: Pass, passage: Passage, by: string) => pass.turns.filter((turn) => turn.by === by).map(({ from, bars }) => {
  const last = passage.bars[from + bars - 1];
  return { start: passage.bars[from].at, end: last.at + last.ticks };
});
const inside = <T extends { at: number }>(notes: T[], { start, end }: { start: number; end: number }) => notes.filter(({ at }) => at >= start - 1 && at < end - 1);

for (const id of ["swing", "ballad", "bossa", "latin", "six-eight", "funk", "rock"]) {
  test(`${id}: solos and trades leave room for the player whose turn it is`, () => {
    for (const chart of mine(all.slice(0, 60))) for (const blocks of [BLOCKS, trading(chart)]) {
      const { passages, passes } = play(chart, styleOf(id, { tastes: tastesOf(CHARACTERS[3].touches) }), 5, blocks);
      passes.forEach((pass, at) => {
        const passage = passages[at + 1];
        for (const { at: when, ticks, midi } of passage.bass) assert.ok(when >= 0 && when < passage.ticks && ticks > 0 && midi >= 28 && midi <= 60, `${chart.song}: ${midi} at ${when}`);
        for (const turn of inTurn(pass, passage, "drums")) {
          assert.ok(inside(passage.bass, turn).length <= 1, `${chart.song}: the bass rests`);
          assert.ok(inside(passage.drums, turn).length > 2, `${chart.song}: the drums play`);
        }
        for (const turn of inTurn(pass, passage, "bass")) {
          const line = inside(passage.bass, turn);
          assert.ok(line.length > 1 && line.every(({ midi }) => midi >= 36), `${chart.song}: a melodic bass solo`);
        }
      });
    }
  });
}

test("the head is calmer than the solos, and the solos build", () => {
  const blocks: Block[] = [{ play: "head" }, { play: "solo", times: 4 }, { play: "head" }, { play: "ending" }];
  const sum = [0, 0, 0, 0, 0, 0];
  const hits = [0, 0, 0, 0, 0, 0];
  for (let seed = 1; seed <= 12; seed++) play(CYCLE, styleOf("swing"), seed, blocks).passages.slice(1, 7).forEach(({ bass, drums }, at) => {
    sum[at] += bass.length;
    hits[at] += drums.length;
  });
  assert.ok(sum[0] < sum[1] * 0.75 && sum[5] < sum[4] * 0.75, `bass notes ${sum}`);
  assert.ok(hits[0] < hits[4] && hits[1] < hits[4], `drum hits ${hits}`);
});

test("the recommended structure of every local chart plays to its end", () => {
  for (const chart of mine(local)) for (const style of ["swing", "pop-rock"]) {
    const { passes, passages } = play(chart, styleOf("swing"), 2, recommended(chart, style));
    assert.ok(passes.length > 0 && passages.at(-1)!.bass.length <= 1, chart.song);
  }
});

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
    const { passage } = perform(CYCLE, swing, seed, second(CYCLE));
    const from = passage.bars[6].at;
    const played = passage.bass.filter(({ at }) => at < from - 3);
    const [before, latest] = played.slice(-2).map(({ midi }) => midi);
    const goal = passage.bass.find(({ at }) => Math.abs(at - from) < 3)!.midi;
    const wild = { ...swing, tastes: tastesOf(CHARACTERS[4].touches) };
    const fresh = perform(CYCLE, wild, seed, second(CYCLE), { from, bass: { pitches: [before, latest], goal } });
    const mixed = splice(passage, fresh.passage, from - 3);
    assert.deepEqual(mixed.bass.slice(0, played.length), played);
    const next = mixed.bass[played.length].midi;
    assert.ok(Math.abs(next - latest) <= 12 && Math.abs(next - latest) !== 11, `seed ${seed}: ${latest} to ${next}`);
  }
});
