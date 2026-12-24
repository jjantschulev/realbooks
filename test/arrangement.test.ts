import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { after, barsOf, cropped, evenTimes, moved, opening, passAt, stage, type Pass, type Position, type Staged } from "../src/music/arrangement.ts";
import { isArrangement, ownBars, type Block } from "../src/music/blocks.ts";
import { faultsInOwn, meters, faultsIn, writtenPart, type Bar, type Chart } from "../src/music/chart.ts";
import { READY, readyMade } from "../src/music/readymade.ts";
import { loop, performance, recommended, trades, trading } from "../src/music/recommend.ts";
import { transposeChart } from "../src/music/transpose.ts";
import { changes, CYCLE, RHYTHM, WALTZ } from "./tunes.ts";

const local = existsSync("data/charts") ? readdirSync("data/charts").map((file): Chart => JSON.parse(readFileSync(`data/charts/${file}`, "utf8"))) : [];
const imported = existsSync("data/imported.jsonl") ? readFileSync("data/imported.jsonl", "utf8").split("\n").filter(Boolean).map((line): Chart => JSON.parse(line)) : [];
const every = [RHYTHM, CYCLE, WALTZ, ...local, ...imported];

function passes(staged: Staged, most = 200): Pass[] {
  const all: Pass[] = [];
  for (let at: Position | undefined = opening(staged); at && all.length < most; at = after(staged, at)) all.push(passAt(staged, at));
  return all;
}
const labelled = (sections: Record<number, string>, bars: number, change: Record<number, Partial<Bar>> = {}): Chart => {
  const chart = changes("4/4", Array.from({ length: bars }, () => "C").join(" | "));
  return { ...chart, bars: chart.bars.map((bar, at) => ({ ...bar, ...(sections[at] && { section: sections[at] }), ...change[at] })) };
};
const AABA = labelled({ 0: "A", 8: "A", 16: "B", 24: "A" }, 32);
const namesOf = ({ sections }: Pass) => sections.map(({ name }) => name);

test("every chart plays through every ready structure, with sections that cover its bars", () => {
  for (const chart of every) {
    for (const blocks of [recommended(chart, "swing"), recommended(chart, "pop-rock"), trading(chart), loop()]) {
      assert.ok(isArrangement(blocks), chart.song);
      const staged = stage(chart, blocks);
      for (const { bars, sections, turns, block } of passes(staged, 24)) {
        assert.ok(bars.length || block.play === "ending", `${chart.song}: ${block.play} is empty`);
        assert.ok(bars.every((bar) => staged.chart.bars[bar]), chart.song);
        assert.equal(sections.reduce((sum, each) => sum + each.bars, 0), bars.length, chart.song);
        assert.equal(turns.reduce((sum, each) => sum + each.bars, 0), bars.length, chart.song);
        assert.equal(new Set(sections.map(({ name }) => name)).size, sections.length, `${chart.song}: ${sections.map(({ name }) => name)}`);
      }
    }
  }
});

test("sections that come back get a number, and a block can play some of them", () => {
  const staged = stage(AABA, [{ play: "head" }, { play: "head", over: ["B", "A3"] }]);
  assert.deepEqual(passes(staged).map(namesOf), [["A1", "A2", "B", "A3"], ["B", "A3"]]);
  assert.deepEqual(passAt(staged, { block: 1, time: 1 }).bars, Array.from({ length: 16 }, (_, at) => at + 16));
});

test("a jazz song gets head, solos, head; a long one comes back at the bridge; a pop song plays as written", () => {
  assert.deepEqual(performance({ ...AABA, tempo: 160 }), [{ play: "head" }, { play: "solo", times: 4 }, { play: "head" }, { play: "ending" }]);
  assert.deepEqual(performance({ ...AABA, tempo: 60 }), [{ play: "head" }, { play: "solo" }, { play: "head", over: ["B", "A3"] }, { play: "ending" }]);
  assert.deepEqual(recommended({ ...AABA, tempo: 64 }, "pop-rock"), [{ play: "head" }, { play: "ending" }]);
  assert.deepEqual(recommended({ ...AABA, arrangement: loop() }, "swing"), loop());
});

test("the coda belongs to the ending, and only the last head goes to it", () => {
  const chart = labelled({ 0: "A" }, 12, { 5: { toCoda: true }, 7: { jump: "D.C. al Coda", afterSolos: true } as Partial<Bar>, 8: { coda: true } });
  const all = passes(stage(chart, [{ play: "head", times: 2 }, { play: "ending" }]));
  assert.equal(all.at(-1)!.block.play, "ending");
  assert.deepEqual(all.at(-1)!.bars, [8, 9, 10, 11]);
  assert.ok(!all.slice(0, -1).some(({ bars }) => bars.includes(8)));
  assert.equal(all[1].bars.at(-1), 5);
});

test("a trade gives everyone the same number of turns", () => {
  for (const bars of [8, 12, 13, 16, 20, 32, 36]) for (const by of [["you", "drums"], ["you", "bass", "drums"]] as Block["by"][]) for (const size of [undefined, 2, 4, 8]) {
    const block: Block = { play: "solo", by, every: size };
    const chart = labelled({}, bars);
    const turns = passes(stage(chart, [{ ...block, times: evenTimes(block, bars) }])).flatMap((pass) => pass.turns);
    const counts = by!.map((player) => turns.filter((turn) => turn.by === player).length);
    assert.equal(new Set(counts).size, 1, `${bars} bars, ${size}: ${counts}`);
    turns.forEach((turn, at) => assert.equal(turn.by, by![at % by!.length]));
  }
  assert.deepEqual(trades(labelled({}, 12)), { play: "solo", by: ["you", "drums"], every: 4, times: 2 });
});

test("a pass can stop early and keeps its sections and turns", () => {
  const pass = cropped(passAt(stage(AABA, [{ play: "solo", by: ["you", "drums"], every: 4 }]), { block: 0, time: 1 }), 10);
  assert.deepEqual([pass.bars.length, namesOf(pass), pass.turns.map(({ bars }) => bars)], [10, ["A1", "A2"], [4, 4, 2]]);
});

test("the place in the song follows its block when the list changes", () => {
  const [head, solo, ending]: Block[] = [{ play: "head" }, { play: "solo", times: 3 }, { play: "ending" }];
  const at = { block: 1, time: 2 };
  assert.deepEqual(moved([head, solo, ending], [{ play: "intro" }, head, solo, ending], at), { block: 2, time: 2 });
  assert.deepEqual(moved([head, solo, ending], [solo, head, ending], at), { block: 0, time: 2 });
  assert.deepEqual(moved([head, solo, ending], [head, { play: "solo", times: 5 }, ending], at), at);
  assert.deepEqual(moved([head, solo, ending], [head, { play: "solo" }, ending], at), { block: 1, time: 1 });
  assert.deepEqual(moved([head, solo, ending], [head, ending], { block: 2, time: 1 }), { block: 1, time: 1 });
});

test("ready intros and endings fit every key and meter, and stand around the song", () => {
  for (const time of ["4/4", "3/4", "5/4", "6/8", "2/2"]) for (const key of ["C", "Eb", "F#", "Am", "Bb"].map((name) => name.replace("Am", "A"))) {
    const chart = transposeChart(changes(time, "Cmaj7 | Am7 | Dm7 | G7"), key);
    for (const [play, choices] of Object.entries(READY)) for (const each of Object.values(choices)) {
      const bars = readyMade(chart, each);
      assert.deepEqual(faultsInOwn(chart, bars), []);
      const staged = stage(chart, play === "intro" ? [{ play, over: bars } as Block, { play: "head" }] : [{ play: "head" }, { play, over: bars } as Block]);
      assert.deepEqual(faultsIn(staged.chart), [], `${time} ${key} ${play}`);
      assert.equal(staged.chart.bars.length, bars.length + 4);
      const [first, last] = passes(staged);
      assert.deepEqual([...first.bars, ...last.bars], staged.chart.bars.map((_, at) => at));
      assert.equal(staged.offset, play === "intro" ? bars.length : 0);
      assert.equal(meters(staged.chart).at(-1)!.time, time);
    }
  }
});

test("own bars change key with the song, and start from the bars they replace", () => {
  const bars = readyMade(CYCLE, READY.intro.Turnaround);
  const moved = transposeChart({ ...CYCLE, arrangement: [{ play: "intro", over: bars }, { play: "head" }] }, "D");
  assert.notDeepEqual(ownBars(moved.arrangement![0]), bars);
  assert.deepEqual(ownBars(transposeChart(moved, CYCLE.key).arrangement![0]), bars);
  const last = barsOf(stage(AABA, [{ play: "intro", over: { last: 4 } }, { play: "head" }]), 0);
  assert.equal(last.length, 4);
  assert.ok(last.every((bar) => !("section" in bar)));
});

test("a saved structure is checked before it is used", () => {
  for (const bad of [[], [{ play: "dance" }], [{ play: "solo", times: -1 }], [{ play: "solo", by: [] }], [{ play: "head", over: { last: 0 } }], [{ play: "head", more: 1 }], "head", [{ play: "head", over: [] }]]) assert.ok(!isArrangement(bad), JSON.stringify(bad));
  assert.ok(faultsIn({ ...CYCLE, arrangement: [{ play: "dance" }] as unknown as Block[] }).length);
  assert.deepEqual(faultsIn({ ...CYCLE, arrangement: trading(CYCLE) }), []);
});

test("an unfinished song plays to the end of its last written line", () => {
  const blank = (bars: number, written: number): Chart => ({ ...labelled({}, bars), bars: Array.from({ length: bars }, (_, at): Bar => (at < written ? { chords: [{ beat: 1, symbol: "C" }] } : {})) });
  assert.deepEqual([[32, 5], [32, 31], [32, 0], [6, 5]].map(([bars, written]) => writtenPart(blank(bars, written)).bars.length), [8, 32, 32, 6]);
});
