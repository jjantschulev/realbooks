import assert from "node:assert/strict";
import { test } from "node:test";
import { problemsIn, type Bar, type Chart } from "../src/music/chart.ts";
import { parseChord, transposeSymbol } from "../src/music/chord.ts";
import { tupletGroups } from "../src/music/duration.ts";
import { relativeMinor, signature } from "../src/music/key.ts";
import { formatPitch, midiOf, parsePitch } from "../src/music/pitch.ts";
import { playOrder, spansOf } from "../src/music/timeline.ts";
import { intervalTo, transposeChart } from "../src/music/transpose.ts";

const whole = (bar: Partial<Bar> = {}): Bar => ({ chords: [{ beat: 1, symbol: "C" }], notes: [{ pitch: "C5", duration: "w" }], ...bar });
const chartOf = (bars: Bar[], extra: Partial<Chart> = {}): Chart => ({
  song: "x", title: "X", composer: "Y", source: { book: "real-book-1", page: 1 }, key: "C", time: "4/4", feel: "Swing", tempo: 120, bars, ...extra,
});

test("pitches", () => {
  assert.equal(midiOf(parsePitch("C4")), 60);
  assert.equal(midiOf(parsePitch("Cb5")), 71);
  assert.equal(formatPitch(parsePitch("F#4")), "F#4");
});

test("keys", () => {
  assert.deepEqual(signature("Eb"), [0, 0, -1, 0, 0, -1, -1]);
  assert.deepEqual(["C", "Eb", "G", "Db", "B"].map(relativeMinor), ["A", "C", "E", "Bb", "G#"]);
});

test("chord symbols", () => {
  const tones = (symbol: string) => [parseChord(symbol)!.core, parseChord(symbol)!.written];
  assert.deepEqual(tones("C7sus4"), [[0, 5, 7, 10], []]);
  assert.deepEqual(tones("F#m7b5"), [[0, 3, 6, 10], []]);
  assert.deepEqual(tones("Ab7b9#11"), [[0, 4, 7, 10], [1, 6]]);
  assert.deepEqual(tones("Csus4"), [[0, 5, 7], []]);
  assert.deepEqual(tones("C7#5#9"), [[0, 4, 8, 10], [3]]);
  assert.deepEqual(tones("Cmaj7#11"), [[0, 4, 7, 11], [6]]);
  assert.deepEqual(tones("Cm7add11"), [[0, 3, 7, 10], [5]]);
  assert.equal(parseChord("N.C."), null);
  assert.throws(() => parseChord("C7foo"));
  assert.throws(() => parseChord("H7"));
});

test("transposing chords keeps sensible spellings", () => {
  const up = intervalTo("C", "Db");
  assert.equal(transposeSymbol("B7/D#", up), "C7/E");
  assert.equal(transposeSymbol("Bbm7b5", up), "Bm7b5");
  assert.equal(transposeSymbol("Em7", intervalTo("G", "F")), "Dm7");
});

test("transposing a chart moves by the short way and keeps accidentals", () => {
  const chart = chartOf([whole({ notes: [{ pitch: "F#4", duration: "w" }] })], { key: "G" });
  const moved = transposeChart(chart, "F");
  assert.deepEqual(moved.bars[0].notes, [{ pitch: "E4", duration: "w" }]);
  assert.equal(transposeChart(moved, "G").bars[0].notes![0].duration, "w");
  assert.deepEqual(transposeChart(transposeChart(chart, "Eb"), "G"), chart);
});

test("triplets and quintuplets group by beat", () => {
  const groups = (...tokens: string[]) => tupletGroups(tokens).map(({ count, members }) => [count, ...members]);
  assert.deepEqual(groups("q", "8t", "8t", "8t", "qt", "qt", "qt", "qt", "8t"), [[3, 1, 2, 3], [3, 4, 5, 6], [3, 7, 8]]);
  assert.deepEqual(groups("16q", "16q", "8q", "16q", "16t", "16t", "16t", "8q", "8q"), [[5, 0, 1, 2, 3], [3, 4, 5, 6], [5, 7, 8]]);
});

test("validation names the bar and the problem", () => {
  assert.deepEqual(problemsIn(chartOf([whole()])), []);
  assert.match(problemsIn(chartOf([whole({ notes: [{ pitch: "C5", duration: "h." }] })]))[0], /bar 0: holds 3 quarter notes/);
  assert.match(problemsIn(chartOf([whole({ notes: [{ pitch: "C5", duration: "w", tie: true }] }), whole({ notes: [{ pitch: "D5", duration: "w" }] })]))[0], /tie/);
  assert.match(problemsIn(chartOf([whole({ chords: [{ beat: 5, symbol: "C" }] })]))[0], /outside the bar/);
});

test("chords carry over into empty bars", () => {
  const spans = spansOf(chartOf([whole({ chords: [{ beat: 1, symbol: "C" }, { beat: 3, symbol: "F7" }] }), whole({ chords: undefined })]));
  assert.deepEqual(spans.map((bar) => bar.map(({ symbol, ticks, continued }) => [symbol, ticks, continued])), [[["C", 480, false], ["F7", 480, false]], [["F7", 960, true]]]);
});

test("play order: endings, whole-form repeats, D.C. and codas", () => {
  const aaba = chartOf([
    { pickup: true, notes: [{ pitch: "C5", duration: "q" }] },
    whole({ section: "A", repeat: "start" }), whole(), whole({ ending: 1, repeat: "end" }), whole({ ending: 2 }), whole({ section: "B" }), whole({ section: "A" }),
  ]);
  assert.deepEqual(playOrder(aaba), [1, 2, 3, 1, 2, 4, 5, 6]);
  assert.deepEqual(playOrder(chartOf([whole({ repeat: "start" }), whole({ repeat: "end" })])), [0, 1]);
  const dcAlFine = chartOf([whole({ repeat: "start" }), whole({ ending: 1, repeat: "end" }), whole({ ending: 2, fine: true }), whole({ jump: "D.C. al Fine" })]);
  assert.deepEqual(playOrder(dcAlFine), [0, 1, 0, 2, 3, 0, 2]);
  const toSecond = chartOf([whole({ repeat: "start" }), whole({ ending: 1, repeat: "end" }), whole({ ending: 2 }), whole({ jump: "D.C. al 2nd ending" })]);
  assert.deepEqual(playOrder(toSecond), [0, 1, 0, 2, 3, 0, 2]);
  const coda = chartOf([whole({ section: "Intro" }), whole({ section: "A", segno: true }), whole({ toCoda: true }), whole({ jump: "D.S. al Coda", afterSolos: true }), whole({ coda: true })]);
  assert.deepEqual(playOrder(coda, { first: true }), [0, 1, 2, 3]);
  assert.deepEqual(playOrder(coda), [1, 2, 3]);
  assert.deepEqual(playOrder(coda, { last: true }), [1, 2, 3, 1, 2, 4]);
  const fine = chartOf([whole(), whole({ fine: true }), whole()]);
  assert.deepEqual(playOrder(fine), [0, 1, 2]);
  assert.deepEqual(playOrder(fine, { last: true }), [0, 1]);
});
