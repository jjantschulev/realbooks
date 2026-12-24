import assert from "node:assert/strict";
import { test } from "node:test";
import type { Chart } from "../src/music/chart.ts";
import { setLyrics } from "../src/music/lyrics.ts";
import { syllabify } from "../src/music/syllables.ts";

const chart: Chart = {
  song: "example", title: "Example", composer: "Nobody", source: { book: "real-book-1", page: 1 },
  key: "C", time: "4/4", feel: "Medium Swing", tempo: 120,
  bars: [
    { section: "A", repeat: "start", chords: [{ beat: 1, symbol: "C" }], notes: [{ pitch: "C4", duration: "q" }, { pitch: "D4", duration: "q" }, { pitch: "E4", duration: "h", tie: true }] },
    { repeat: "end", chords: [{ beat: 1, symbol: "G7" }], notes: [{ pitch: "E4", duration: "h" }, { rest: true, duration: "h" }] },
    { section: "B", barline: "final", chords: [{ beat: 1, symbol: "C" }], notes: [{ pitch: "C5", duration: "h" }, { pitch: "G4", duration: "h" }] },
  ],
} as Chart;

const words = (text: string, verse = 0) => [...setLyrics(chart, text).lyrics].filter(([, verses]) => verses[verse]).map(([key, verses]) => `${key} ${verses[verse]!.text}`);

test("one syllable stands under each note, and a tied note keeps its word", () => {
  assert.deepEqual(words("Lit-tle star\nShine a-way\nGood night"), ["0:0 Lit", "0:1 tle", "0:2 star", "2:0 Good", "2:1 night"]);
});

test("a repeated section takes the next line as its second verse", () => {
  assert.deepEqual(words("Lit-tle star\nShine a-way\nGood night", 1), ["0:0 Shine", "0:1 a", "0:2 way"]);
});

test("a hold leaves its note without a word", () => {
  assert.deepEqual(words("Star_ light\nShine a-way\nGood night"), ["0:0 Star", "0:2 light", "2:0 Good", "2:1 night"]);
});

test("lines without notes are reported", () => {
  assert.deepEqual(setLyrics(chart, "Lit-tle star\nShine a-way\nGood night\nOne more line with no notes left").leftOut, ["One more line with no notes left"]);
});

test("words split into syllables and keep their capitals", () => {
  assert.equal(syllabify("Singing Something wonderful, through hours"), "Sing-ing Some-thing won-der-ful, through hours");
});
