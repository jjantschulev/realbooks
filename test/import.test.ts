import assert from "node:assert/strict";
import { test } from "node:test";
import { isBlues } from "../scripts/import/choose.ts";
import { readIreal } from "../scripts/import/ireal.ts";
import { likeness, printOf } from "../scripts/import/likeness.ts";
import { readMusicXml } from "../scripts/import/musicxml.ts";
import { isPractice, keyOfTitle, nameIn } from "../scripts/import/titles.ts";
import { transposeChart } from "../src/music/transpose.ts";
import { BLUES, changes, CYCLE, RHYTHM } from "./tunes.ts";

const swapped = (at: number) => at < 5 || (at >= 10 && at < 24);
const scramble = (text: string) => text.replace(/.{50}(?=..)/g, (block) => [...block].map((char, at) => (swapped(at) || swapped(49 - at) ? block[49 - at] : char)).join(""));
const link = (music: string) => `<a href="irealb://${encodeURIComponent(`Made Up=Person Example==Medium Swing=C==1r34LbKcu7${scramble(music)}==132=3===Test List`)}">Test List</a>`;

test("an iReal link becomes a chart with sections, repeats, endings and chords on their beats", () => {
  const [tune] = readIreal(link("*A{T44C^7   |A-7 D7 |N1D-7   |G7   }          |N2D-7 G7 |C6   Z"));
  assert.deepEqual([tune.title, tune.key, tune.time, tune.tempo], ["Made Up", "C", "4/4", 132]);
  assert.deepEqual(tune.bars.map(({ chords = [] }) => chords.map(({ beat, symbol }) => `${beat}:${symbol}`).join(" ")), ["1:Cmaj7", "1:Am7 3:D7", "1:Dm7", "1:G7", "1:Dm7 3:G7", "1:C6"]);
  assert.deepEqual(tune.bars.map(({ ending, repeat }) => [ending, repeat].filter(Boolean).join()), ["start", "", "1", "1,end", "2", "2"]);
  assert.equal(tune.bars[0].section, "A");
});

test("a MusicXML lead sheet keeps its notes, rests, ties and chords", () => {
  const note = (step: string, octave: number, duration: number, type: string, more = "") => `<note><pitch><step>${step}</step><octave>${octave}</octave></pitch><duration>${duration}</duration>${more}<voice>1</voice><type>${type}</type></note>`;
  const harmony = (step: string, kind: string) => `<harmony><root><root-step>${step}</root-step></root><kind>${kind}</kind></harmony>`;
  const bars = [
    `<attributes><divisions>2</divisions><key><fifths>0</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time></attributes>${harmony("D", "minor-seventh")}${note("F", 4, 4, "half")}${note("E", 4, 2, "quarter")}<note><rest/><duration>2</duration><voice>1</voice><type>quarter</type></note>`,
    `${harmony("G", "dominant")}${note("B", 4, 8, "whole", '<tie type="start"/>')}`,
    `${note("B", 4, 8, "whole", '<tie type="stop"/>')}`,
    `${harmony("C", "major-seventh")}${note("C", 5, 8, "whole")}`,
  ];
  const xml = `<?xml version="1.0"?><score-partwise><work><work-title>Made Up</work-title></work><part-list><score-part id="P1"><part-name>Melody</part-name></score-part></part-list><part id="P1">${bars.map((bar, at) => `<measure number="${at + 1}">${bar}</measure>`).join("")}</part></score-partwise>`;
  const tune = readMusicXml(Buffer.from(xml))!;
  assert.deepEqual(tune.bars.map(({ chords = [] }) => chords.map(({ symbol }) => symbol).join()), ["Dm7", "G7", "", "Cmaj7"]);
  assert.deepEqual(tune.bars[0].notes, [{ pitch: "F4", duration: "h" }, { pitch: "E4", duration: "q" }, { rest: true, duration: "q" }]);
  assert.deepEqual(tune.bars[1].notes, [{ pitch: "B4", duration: "w", tie: true }]);
});

test("titles lose page numbers, keys and arrangers, and spellings meet", () => {
  assert.deepEqual(["Made Up (Bossa)", "Made Up in Bb", "Made Up pg. 2", "Made Up; BIAB by Somebody", "Made Up a.b@example.com", "Song, The"].map((raw) => nameIn(raw).title), ["Made Up", "Made Up", "Made Up", "Made Up", "Made Up", "The Song"]);
  assert.equal(keyOfTitle("Singin' In The Rain"), keyOfTitle("Singing in the rain"));
  assert.equal(keyOfTitle("Night & Day!"), keyOfTitle("night and day"));
  assert.ok(isPractice({ title: "ii V I in 12 keys", composer: "", feel: "Swing" }) && !isPractice({ title: "Room 608", composer: "Horace Silver", feel: "Up Tempo Swing" }));
});

test("the same changes are alike in any key, and other changes are not", () => {
  assert.ok(likeness(printOf(CYCLE.bars), printOf(transposeChart(CYCLE, "Eb").bars)) > 0.95);
  assert.ok(likeness(printOf(CYCLE.bars), printOf(RHYTHM.bars)) < 0.6);
});

test("a blues goes to the fourth, home and the turn", () => {
  assert.ok(isBlues(BLUES.bars));
  assert.ok(!isBlues(changes("4/4", "C | Em | Am | C7 | F | Fm | C | A7 | F | Fm | C | G7").bars.map((bar, at) => (at === 6 ? { chords: [{ beat: 1, symbol: "Am" }] } : bar))));
});
