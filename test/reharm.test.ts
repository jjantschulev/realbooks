import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { problemsIn, type Bar, type Chart } from "../src/music/chart.ts";
import { MAJOR_KEYS } from "../src/music/key.ts";
import { ideasFor, replaceChord } from "../src/music/reharm.ts";
import { spansOf } from "../src/music/timeline.ts";
import { intervalTo, transposeChart } from "../src/music/transpose.ts";
import { applyChanges, chordsIn, problemsInVariation, toOriginalKey, toReadingKey, type Changes } from "../src/music/variation.ts";

const changes = (key: string, text: string): Chart => ({
  song: "x", title: "X", composer: "Y", source: { book: "real-book-1", page: 1 }, key, time: "4/4", feel: "Swing", tempo: 120,
  bars: text.split("|").map((bar): Bar => (bar.trim() ? { chords: bar.trim().split(" ").map((symbol, at, all) => ({ beat: 1 + (at * 4) / all.length, symbol })) } : {})),
});
const symbols = (chart: Chart) => spansOf(chart).map((spans) => spans.map(({ symbol }) => symbol).join(" ")).join(" | ");
const idea = (chart: Chart, bar: number, name: string) => ideasFor(chart, bar, 0).find((each) => each.name === name)?.chords.map(({ symbol, beat }) => `${symbol}@${beat}`).join(" ");

test("ideas name the usual jazz substitutions", () => {
  const chart = changes("C", "Dm7 | G7 | Cmaj7 | Cmaj7");
  assert.equal(idea(chart, 1, "Tritone substitute"), "Db7@1");
  assert.equal(idea(chart, 1, "Tritone II–V"), "Abm7@1 Db7@3");
  assert.equal(idea(chart, 1, "Backdoor"), "Fm7@1 Bb7@3");
  assert.equal(idea(chart, 1, "Add the II"), "Dm7@1 G7@3");
  assert.equal(idea(chart, 2, "Relative minor"), "Am7@1");
  assert.equal(idea(changes("C", "Cmaj7 | Dm7"), 0, "Passing diminished"), "Cmaj7@1 C#dim7@3");
  assert.equal(idea(changes("C", "Cmaj7 | Am7"), 0, "II–V into the next chord"), "Bm7b5@1 E7b9@3");
});

test("an idea that fights a long melody note is marked and comes last", () => {
  const chart = changes("C", "G7 | Cmaj7");
  chart.bars[0].notes = [{ pitch: "D5", duration: "w" }];
  const ideas = ideasFor(chart, 0, 0);
  assert.equal(ideas.find(({ name }) => name === "Backdoor")?.fits, true);
  assert.equal(ideas.at(-1)?.fits, false);
});

test("a change stays inside its bar", () => {
  const chart = changes("C", "Cmaj7 | | Dm7 | G7");
  assert.equal(symbols(applyChanges(chart, { 0: [{ beat: 1, symbol: "Am7" }] })), "Am7 | Cmaj7 | Dm7 | G7");
  assert.equal(symbols(applyChanges(chart, { 2: replaceChord(chordsIn(chart, 2), 0, [{ beat: 1, symbol: "Dm7b5" }, { beat: 3, symbol: "Ab7" }]) })), "Cmaj7 | Cmaj7 | Dm7b5 Ab7 | G7");
});

test("changes made in another key come home", () => {
  const made = { 0: [{ beat: 1, symbol: "Eb7" }, { beat: 3, symbol: "F#m7b5" }] };
  assert.deepEqual(toOriginalKey(made, intervalTo("F", "C")), { 0: [{ beat: 1, symbol: "Bb7" }, { beat: 3, symbol: "C#m7b5" }] });
});

test("wrong variations are refused", () => {
  const chart = changes("C", "Cmaj7 | Dm7");
  assert.deepEqual(problemsInVariation(chart, { name: "Mine", chords: { 0: [{ beat: 1, symbol: "Am7" }] } }), []);
  const refused: Changes[] = [{ 9: [{ beat: 1, symbol: "Am7" }] }, { 0: [] }, { 0: [{ beat: 2, symbol: "Am7" }] }, { 0: [{ beat: 1, symbol: "H7" }] }, { 0: [{ beat: 1, symbol: "C" }, { beat: 5, symbol: "D" }] }];
  for (const chords of refused) {
    assert.equal(problemsInVariation(chart, { name: "Mine", chords }).length, 1, JSON.stringify(chords));
  }
  assert.equal(problemsInVariation(chart, { name: " ", chords: {} }).length, 1);
});

const local = existsSync("data/charts") ? readdirSync("data/charts").map((file): Chart => JSON.parse(readFileSync(`data/charts/${file}`, "utf8"))) : [];

test("every idea for every chord of every chart makes a valid chart in every key", () => {
  local.forEach((original, number) => {
    const chart = transposeChart(original, MAJOR_KEYS[number % 12]);
    spansOf(chart).forEach((spans, bar) => spans.forEach((_, index) => {
      for (const { name, chords } of ideasFor(chart, bar, index)) {
        const changed = { [bar]: replaceChord(chordsIn(chart, bar), index, chords) };
        const problems = [...problemsIn(applyChanges(chart, changed)), ...(chart.bars[bar].pickup ? [] : problemsInVariation(chart, { name, chords: changed }))];
        assert.deepEqual(problems, [], `${chart.song} bar ${bar}: ${name} ${JSON.stringify(chords)}`);
      }
    }));
  });
});

test("a chord comes back as it was written, whatever the original key", () => {
  for (const [shown, home, symbol] of [["C", "Eb", "Abm9"], ["C", "Eb", "Abmaj7"], ["C", "Db", "Dbmaj7"], ["F", "Ab", "Dbm7"], ["D", "F", "Bbm7/Ab"], ["Bb", "G", "F#dim7"], ["G", "Eb", "Ab7"]]) {
    const stored = toOriginalKey({ 0: [{ beat: 1, symbol }] }, intervalTo(shown, home));
    assert.deepEqual(problemsInVariation(changes(home, home), { name: "Mine", chords: stored }), []);
    assert.equal(toReadingKey(stored, intervalTo(home, shown))[0][0].symbol, symbol, `${symbol} in ${shown}, stored in ${home}`);
  }
});
