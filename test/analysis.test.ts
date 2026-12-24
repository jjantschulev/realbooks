import assert from "node:assert/strict";
import { test } from "node:test";
import { analyse } from "../src/music/analyse.ts";
import type { Bar, Chart } from "../src/music/chart.ts";
import { parseChord } from "../src/music/chord.ts";
import { MAJOR_KEYS } from "../src/music/key.ts";
import { parsePitch } from "../src/music/pitch.ts";
import { toneOf } from "../src/music/tones.ts";
import { transposeChart } from "../src/music/transpose.ts";

const changes = (key: string, text: string): Chart => ({
  song: "x", title: "X", composer: "Y", source: { book: "real-book-1", page: 1 }, key, time: "4/4", feel: "Swing", tempo: 120,
  bars: text.split("|").map((bar): Bar => ({ chords: bar.trim().split(" ").map((symbol, at, all) => ({ beat: 1 + (at * 4) / all.length, symbol })) })),
});
const labels = (chart: Chart) => [...analyse(chart).chords.values()].map(({ label }) => label).join(" ");

test("numerals name the usual jazz moves", () => {
  assert.equal(labels(changes("C", "Dm7 | G7 | Cmaj7 | Cmaj7")), "II-7 V7 Imaj7 Imaj7");
  assert.equal(labels(changes("C", "Cmaj7 | Dm7 | Db7 | Cmaj7")), "Imaj7 II-7 subV7 Imaj7");
  assert.equal(labels(changes("C", "Cmaj7 | A7 | Dm7 | G7 | C6")), "Imaj7 V7/II II-7 V7 I6");
  assert.equal(labels(changes("Eb", "Dm7b5 | G7b9 | Cm7 | Cm7")), "IIø7 V7 I-7 I-7");
  assert.equal(labels(changes("C", "Cmaj7 | Fm7 | Bb7 | Cmaj7")), "Imaj7 IV-7 ♭VII7 Imaj7");
  assert.equal(labels(changes("C", "D7 | Db7 | Cmaj7")), "V7/V subV7 Imaj7");
  assert.equal(labels(changes("F", "F7 | Bb7 | F7 | Cm7 F7 | Bb7 | Bdim7 | F7 | D7 | Gm7 | C7 | F7")), "I7 IV7 I7 II-7/IV I7 IV7 ♯IVo7 I7 V7/II II-7 V7 I7");
});

test("a dominant that leads into the first chord does not make a blues", () => {
  const minor = analyse(changes("Eb", "G7 | Cm7 | Fm7 | Bb7 | Ebmaj7 | C7b9 | Fm7 | Bb7 | Ebmaj7 | G7"));
  assert.equal(minor.chords.get("0:0")!.label, "V7");
  assert.deepEqual(minor.chords.get("4:0")!.tonality, { tonic: "Eb", minor: false });
  assert.deepEqual(analyse(changes("F", "F7 | Bb7 | F7 | C7 | F7")).chords.get("0:0")!.tonality, { tonic: "F", minor: false });
});

test("links join a II-V and show where a dominant resolves", () => {
  assert.deepEqual(analyse(changes("C", "Dm7 | G7 | Cmaj7")).links, [{ from: "0:0", to: "1:0", kind: "pair" }, { from: "1:0", to: "2:0", kind: "resolve" }]);
});

test("the analysis is the same in every key", () => {
  const chart = changes("Ab", "Fm7 | Bbm7 | Eb7 | Abmaj7 | Dbmaj7 | G7 | Cmaj7 | Cmaj7");
  for (const key of MAJOR_KEYS) assert.equal(labels(transposeChart(chart, key)), labels(chart), key);
});

test("notes are chord tones, tensions or passing notes", () => {
  const tone = (pitch: string, symbol: string) => toneOf(parsePitch(pitch), parseChord(symbol)!);
  assert.equal(tone("E4", "Cmaj7"), "chord");
  assert.equal(tone("D4", "Cmaj7"), "tension");
  assert.equal(tone("F4", "Cmaj7"), "outside");
  assert.equal(tone("Db4", "C7"), "tension");
  assert.equal(tone("Bb3", "C/Bb"), "chord");
});
