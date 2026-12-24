import assert from "node:assert/strict";
import { test } from "node:test";
import { countIn, OPEN, perform } from "../src/band/arrange.ts";
import { GROOVES, kitFor } from "../src/band/grooves.ts";
import { KITS } from "../src/band/kits.ts";
import { tastesOf, CLASSIC } from "../src/band/taste.ts";
import { passAt, stage } from "../src/music/arrangement.ts";
import { faultsIn, isNote, JUMPS, lengthOf, meters, problemsIn, slipsIn, writtenPart, type Chart } from "../src/music/chart.ts";
import { addBars, canEnd, copyMusic, pasteMusic, removeBars, setEnding, setJump, setPickup, setRepeat, setSection, setSign, setSigns } from "../src/music/edit/form.ts";
import { chordPlaces, eraseChord, naturalChord, rootsIn, writeChord } from "../src/music/edit/chords.ts";
import { eraseNote, holdOn, noteBefore, repitch, resize, soundsIn, toggleTie, writeNote } from "../src/music/edit/notes.ts";
import type { Place } from "../src/music/edit/place.ts";
import { lettered, pitchFor, respelled, stepped, tonesAround } from "../src/music/edit/spelling.ts";
import { chordStops, noteStops, stopAfter, stopAt, stopBefore } from "../src/music/edit/steps.ts";
import { melodyPart } from "../src/band/melody.ts";
import { createdId, FORMS, isCreatedId, newSong, withDetails, type FormId } from "../src/music/edit/song.ts";
import { tidy } from "../src/music/edit/tidy.ts";
import { MAJOR_KEYS } from "../src/music/key.ts";
import { annotate } from "../src/sheet/annotate.ts";
import { engrave, narrowest, read, readChords, readDraft, readSketch } from "../src/sheet/engrave.ts";
import { overlaps } from "./overlaps.ts";
import { TUNES } from "./tunes.ts";

const DETAILS = { title: "Blue Rain", composer: "Somebody", key: "Eb", time: "4/4", feel: "Swing", tempo: 140 };
const blank = (form: FormId = "blank", time = "4/4") => newSong("blue-rain-123456", { ...DETAILS, time }, form);
const shown = (chart: Chart, bar: number) => (chart.bars[bar].notes ?? []).map((event) => `${isNote(event) ? event.pitch : "r"}:${event.duration}${isNote(event) && event.tie ? "~" : ""}`).join(" ");
const wrong = (chart: Chart) => [...faultsIn(chart), ...slipsIn(chart)];

function type(chart: Chart, start: Place, line: string) {
  let next = start;
  for (const token of line.split(" ")) {
    const [pitch, duration] = token.split(":");
    ({ chart, next } = writeNote(chart, next, pitch === "r" ? undefined : { pitch }, duration)!);
  }
  return { chart, next };
}

test("typed notes fill the bar and move on", () => {
  const { chart, next } = type(blank(), { bar: 0, tick: 0 }, "C5:q D5:8 E5:8 F5:h G5:q");
  assert.equal(shown(chart, 0), "C5:q D5:8 E5:8 F5:h");
  assert.equal(shown(chart, 1), "G5:q r:q r:h");
  assert.deepEqual(next, { bar: 1, tick: 240 });
  assert.equal(chart.bars[2].notes, undefined);
});

test("a note over the barline is tied", () => {
  const { chart, next } = type(blank(), { bar: 0, tick: 720 }, "C5:h.");
  assert.equal(shown(chart, 0), "r:h r:q C5:q~");
  assert.equal(shown(chart, 1), "C5:h r:h");
  assert.deepEqual(next, { bar: 1, tick: 480 });
});

test("typing past the end adds a bar and keeps the final barline last", () => {
  const { chart } = type(blank(), { bar: 4, tick: 0 }, "C5:w");
  assert.equal(chart.bars.length, 5);
  assert.deepEqual(chart.bars.map(({ barline }) => barline), [undefined, undefined, undefined, undefined, "final"]);
});

test("a new note cuts the notes under it", () => {
  const { chart } = type(blank(), { bar: 0, tick: 0 }, "C5:h E5:h");
  assert.equal(shown(writeNote(chart, { bar: 0, tick: 240 }, { pitch: "D5" }, "h")!.chart, 0), "C5:q D5:h r:q");
});

test("five sixteenths share one beat, print a 5 and play evenly", () => {
  const { chart, next } = type(blank(), { bar: 0, tick: 720 }, "C5:16q D5:16 E5:16 G5:16 B5:16");
  assert.equal(shown(chart, 0), "r:h r:q C5:16q D5:16q E5:16q G5:16q B5:16q");
  assert.deepEqual(next, { bar: 1, tick: 0 });
  assert.deepEqual(wrong(chart), []);
  const [{ tuplets, items }] = read(chart).measures;
  assert.deepEqual(tuplets.map((group) => group.map(({ length }) => length.tuplet)), [[5, 5, 5, 5, 5]]);
  assert.deepEqual(new Set(items.slice(2).map(({ beam }) => beam)), new Set([tuplets[0]]));
  assert.deepEqual(melodyPart(chart, [{ bar: 0, at: 0 }], 2 / 3).map(({ at }) => at), [720, 768, 816, 864, 912]);
  assert.equal(shown(resize(chart, { bar: 0, tick: 768 }, "8")!, 0), "r:h r:q C5:16q D5:8q G5:16q B5:16q");
  assert.deepEqual(wrong({ ...chart, bars: [{ notes: [...chart.bars[0].notes!.slice(0, 5), { rest: true, duration: "16t" }, { rest: true, duration: "16t" }] }, ...chart.bars.slice(1)] }).length > 0, true);
});

test("a triplet opens a full group and fills it", () => {
  const first = type(blank(), { bar: 0, tick: 0 }, "C5:8t");
  assert.equal(shown(first.chart, 0), "C5:8t r:8t r:8t r:q r:h");
  const all = type(first.chart, first.next, "D5:8 E5:8 F5:q");
  assert.equal(shown(all.chart, 0), "C5:8t D5:8t E5:8t F5:q r:h");
  const quarters = type(blank(), { bar: 0, tick: 480 }, "C5:qt D5:qt E5:qt");
  assert.equal(shown(quarters.chart, 0), "r:h C5:qt D5:qt E5:qt");
  assert.equal(shown(writeNote(all.chart, { bar: 0, tick: 0 }, { pitch: "G5" }, "8")!.chart, 0), "G5:8 r:8 F5:q r:h");
});

test("a selected note changes its pitch with its tied notes, its length and its tie", () => {
  const { chart } = type(blank(), { bar: 0, tick: 720 }, "C5:h D5:q");
  const higher = repitch(chart, { bar: 1, tick: 0 }, "E5");
  assert.equal(shown(higher, 0), "r:h r:q E5:q~");
  assert.equal(shown(higher, 1), "E5:q D5:q r:h");
  assert.equal(shown(resize(chart, { bar: 1, tick: 240 }, "8")!, 1), "C5:q D5:8 r:8 r:h");
  assert.equal(shown(toggleTie(chart, { bar: 0, tick: 720 }), 0), "r:h r:q C5:q");
  assert.equal(shown(toggleTie(chart, { bar: 1, tick: 0 }), 1), "C5:q D5:q r:h");
});

test("holding on writes the same pitch with a tie", () => {
  const { chart, next } = type(blank(), { bar: 0, tick: 0 }, "C5:q");
  assert.equal(shown(holdOn(chart, next, "8")!.chart, 0), "C5:q~ C5:8 r:8 r:h");
  assert.equal(holdOn(chart, { bar: 0, tick: 480 }, "8"), undefined);
});

test("erasing leaves a rest, and the last note leaves an empty bar", () => {
  const { chart } = type(blank(), { bar: 0, tick: 0 }, "C5:q D5:q");
  const one = eraseNote(chart, { bar: 0, tick: 0 });
  assert.equal(shown(one, 0), "r:q D5:q r:h");
  assert.equal(eraseNote(one, { bar: 0, tick: 240 }).bars[0].notes, undefined);
  const triplet = type(blank(), { bar: 0, tick: 0 }, "C5:8t D5:8t E5:8t F5:q").chart;
  const two = eraseNote(triplet, { bar: 0, tick: 80 });
  assert.equal(shown(two, 0), "C5:8t r:8t E5:8t F5:q r:h");
  assert.equal(shown(eraseNote(eraseNote(two, { bar: 0, tick: 0 }), { bar: 0, tick: 160 }), 0), "r:q F5:q r:h");
});

test("chords are typed by length and replace what they cover", () => {
  let { chart, next } = writeChord(blank(), { bar: 0, tick: 0 }, "Ebmaj7", 480);
  ({ chart, next } = writeChord(chart, next, "Cm7", 480));
  assert.deepEqual(next, { bar: 1, tick: 0 });
  assert.deepEqual(chart.bars[0].chords, [{ beat: 1, symbol: "Ebmaj7" }, { beat: 3, symbol: "Cm7" }]);
  assert.deepEqual(writeChord(chart, { bar: 0, tick: 0 }, "Fm7", 960).chart.bars[0].chords, [{ beat: 1, symbol: "Fm7" }]);
  assert.equal(eraseChord(eraseChord(chart, { bar: 0, tick: 0 }), { bar: 0, tick: 480 }).bars[0].chords, undefined);
});

test("roots are spelled in the key and get the chord of their degree", () => {
  assert.deepEqual(rootsIn("E"), ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "Bb", "B"]);
  assert.deepEqual(["Eb", "F", "G", "Ab", "Bb", "C", "D", "E"].map((root) => naturalChord("Eb", root)), ["Ebmaj7", "Fm7", "Gm7", "Abmaj7", "Bb7", "Cm7", "Dm7b5", "E7"]);
});

test("a repeat with two endings plays both", () => {
  const { chart } = writeChord(blank("blues"), { bar: 0, tick: 0 }, "Eb7", 960);
  const repeated = setRepeat(chart, { from: 0, to: 7 }, true);
  assert.deepEqual([repeated.bars[0].repeat, repeated.bars[7].repeat], ["start", "end"]);
  const first = setEnding(chart, { from: 6, to: 7 }, 1);
  assert.deepEqual([first.bars[0].repeat, first.bars[6].ending, first.bars[7].repeat], ["start", 1, "end"]);
  assert.ok(canEnd(first, { from: 8, to: 9 }, 2));
  assert.ok(!canEnd(chart, { from: 8, to: 9 }, 2));
  const both = setEnding(first, { from: 8, to: 9 }, 2);
  assert.deepEqual(both.bars.map(({ ending }) => ending ?? 0), [0, 0, 0, 0, 0, 0, 1, 1, 2, 2, 0, 0]);
  assert.deepEqual(setEnding(both, { from: 6, to: 7 }, undefined).bars.map(({ ending, repeat }) => ending ?? repeat ?? 0), Array(12).fill(0));
});

test("signs that lead nowhere go away", () => {
  const signed = setJump(setSign(setSign(blank("aaba"), 24, "coda", true), 8, "segno", true), 23, "D.S. al Coda");
  assert.equal(setSign(signed, 20, "toCoda", true).bars[20].toCoda, true);
  assert.equal(setSign(signed, 8, "segno", false).bars[23].jump, undefined);
  assert.equal(removeBars(setSign(signed, 20, "toCoda", true), { from: 24, to: 31 }).bars[20].toCoda, undefined);
});

test("bars are copied, added and removed with their signs", () => {
  const { chart } = type(writeChord(blank("aaba"), { bar: 0, tick: 0 }, "Eb6", 960).chart, { bar: 0, tick: 0 }, "G4:w Bb4:w");
  const pasted = pasteMusic(chart, 8, copyMusic(chart, { from: 0, to: 7 }));
  assert.equal(shown(pasted, 9), "Bb4:w");
  assert.equal(pasted.bars[8].section, "A");
  assert.equal(pasteMusic(chart, 30, copyMusic(chart, { from: 0, to: 3 })).bars.length, 34);
  const added = addBars(chart, 7, 2);
  assert.deepEqual([added.bars[7].barline, added.bars[9].barline, added.bars[10].section], [undefined, "double", "A"]);
  const removed = removeBars(setRepeat(chart, { from: 0, to: 7 }, true), { from: 0, to: 0 });
  assert.deepEqual([removed.bars[0].section, removed.bars[0].repeat, removed.bars[6].repeat, removed.bars.length], ["A", "start", "end", 31]);
});

test("a new time signature refits the bars in the range only", () => {
  const { chart } = type(blank("blues"), { bar: 2, tick: 0 }, "C5:h D5:h E5:w");
  const waltz = setSigns(chart, { from: 2, to: 3 }, { time: "3/4" });
  assert.deepEqual([waltz.bars[2].time, waltz.bars[3].time, waltz.bars[4].time, waltz.time], ["3/4", undefined, "4/4", "4/4"]);
  assert.equal(shown(waltz, 2), "C5:h D5:q");
  assert.equal(setSigns(chart, { from: 0, to: 11 }, { time: "3/4" }).time, "3/4");
  const back = setSigns(waltz, { from: 2, to: 3 }, { time: "4/4" });
  assert.deepEqual([back.bars[2].time, shown(back, 2)], [undefined, "C5:h D5:q r:q"]);
});

test("a pickup keeps its last notes when its length changes", () => {
  const { chart } = type(setPickup(blank(), 360), { bar: 0, tick: 0 }, "C5:8 D5:8 E5:8");
  assert.equal(shown(setPickup(chart, 240), 0), "D5:8 E5:8");
  assert.equal(lengthOf(setPickup(chart, 480).bars[0].notes!), 480);
  assert.equal(setPickup(chart, 0).bars.length, 4);
});

const at = (bar: number, tick = 0): Place => ({ bar, tick });
const withChords = (...symbols: string[]) => symbols.reduce((chart, symbol, bar) => writeChord(chart, at(bar), symbol, 960).chart, blank());

test("a piano key gets the name that fits the key and the chord", () => {
  const chart = withChords("Ebmaj7", "D7", "Abm7", "F#dim7");
  assert.equal(pitchFor(chart, at(0), 63), "Eb4");
  assert.equal(pitchFor(chart, at(0), 66), "Gb4");
  assert.equal(pitchFor(chart, at(1), 66), "F#4");
  assert.equal(pitchFor(chart, at(2), 59), "Cb4");
  assert.equal(pitchFor(chart, at(3), 66), "F#4");
  assert.equal(pitchFor(blank(), at(0), 72), "C5");
  assert.deepEqual([...tonesAround(chart, at(1))].sort((a, b) => a - b), [0, 2, 6, 9]);
  assert.equal(tonesAround(blank(), at(0)).size, 0);
});

test("a note takes its other name, a step on the staff and the nearest letter", () => {
  assert.equal(respelled("F#4"), "Gb4");
  assert.equal(respelled("Cb5"), "B4");
  assert.equal(respelled("D4"), undefined);
  assert.equal(stepped(blank(), at(0), "D5", 1), "Eb5");
  assert.equal(stepped(blank(), at(0), "C4", -1), "Bb3");
  assert.equal(lettered(blank(), at(0), "B", "C5"), "Bb4");
  assert.equal(lettered(blank(), at(0), "E", "C5"), "Eb5");
});

test("the arrows stop at every chord, note and empty beat", () => {
  const { chart } = type(withChords("Fm7"), at(0), "C5:q. D5:8 E5:h");
  assert.deepEqual(stopAfter(chart, noteStops, at(0)), at(0, 360));
  assert.deepEqual(stopAfter(chart, noteStops, at(0, 480)), at(1));
  assert.deepEqual(stopAfter(chart, noteStops, at(1)), at(1, 240));
  assert.deepEqual(stopBefore(chart, noteStops, at(1)), at(0, 480));
  assert.deepEqual(stopBefore(chart, noteStops, at(0)), at(0));
  assert.deepEqual(stopAfter(chart, chordStops(480), at(3, 480)), at(4));
  assert.deepEqual(stopBefore(chart, chordStops(960), at(4)), at(3));
  assert.deepEqual(stopAt(chart, chordStops(480), at(2, 650)), at(2, 480));
});

test("the melody plays with the swing of the band and holds its ties", () => {
  const { chart } = type(blank(), at(0), "C5:8 D5:8 E5:8t F5:8t G5:8t A5:h Bb5:w");
  const held = toggleTie(repitch(chart, at(0, 480), "Bb5"), at(0, 480));
  const played = melodyPart(held, [{ bar: 0, at: 0 }, { bar: 1, at: 960 }], 2 / 3);
  assert.deepEqual(played.map((note) => note.at), [0, 160, 240, 320, 400, 480]);
  assert.equal(played.at(-1)!.ticks, 1440);
  const pickup = type(setPickup(blank(), 120), at(0), "D5:8").chart;
  const groove = GROOVES[0];
  const lead = countIn(pickup, { groove, kit: kitFor(groove, KITS[0].id), tempo: 140, tastes: tastesOf(CLASSIC) }, passAt(stage(pickup, [{ play: "head" }]), { block: 0, time: 1 }));
  assert.equal(lead.melody.length, 1);
  assert.ok(lead.melody[0].at > lead.ticks - 240 && lead.melody[0].at < lead.ticks);
});

test("new details change the start of the song and keep later signs", () => {
  const chart = setSigns(withChords("Fm7", "Bb7"), { from: 2, to: 3 }, { key: "C" });
  const next = withDetails(chart, { ...DETAILS, title: "Red Rain", key: "F", time: "3/4" });
  assert.deepEqual([next.title, next.key, next.time], ["Red Rain", "F", "3/4"]);
  assert.deepEqual(meters(next).map(({ key }) => key), ["F", "F", "C", "C"]);
  assert.deepEqual(wrong(next), []);
});

test("bars after the last written one print empty, and the band plays to the end of the line", () => {
  const chart = withChords("Fm7", "Bb7");
  assert.equal(writtenPart(chart).bars.length, 4);
  assert.equal(writtenPart(blank()).bars.length, 4);
  assert.deepEqual(read(chart).measures.map(({ items }) => items.length), [4, 4, 0, 0]);
  assert.deepEqual(readSketch(chart).measures.map(({ chords }) => chords.length), [1, 1, 0, 0]);
});

test("the id of a new song cannot be the id of a book song", () => {
  assert.ok(isCreatedId(createdId("blue-rain")));
  assert.ok(isCreatedId(createdId("")));
  assert.deepEqual(TUNES.filter(({ song }) => isCreatedId(song)), []);
});

test("every existing chart is tidy", () => TUNES.forEach((chart) => {
  assert.deepEqual(tidy(chart), chart, chart.song);
  assert.deepEqual(problemsIn(chart), []);
}));

function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

const LENGTHS = ["w", "h.", "h", "q.", "q", "8.", "8", "16", "ht", "qt", "8t", "16t", "8q", "16q"];
const PITCHES = ["G3", "C4", "Eb4", "F#4", "G4", "Bb4", "C5", "D5", "F5", "Ab5", "C6"];

function play(chart: Chart, seed: number) {
  const groove = GROOVES[seed % GROOVES.length];
  const style = { groove, kit: kitFor(groove, KITS[0].id), tempo: chart.tempo, tastes: tastesOf(CLASSIC) };
  const staged = stage(chart, [{ play: "head", times: 2 }, { play: "ending" }]);
  const passOf = (time: number) => passAt(staged, { block: 0, time });
  countIn(chart, style, passOf(1));
  return perform(chart, style, seed, { pass: passOf(1 + (seed % 2)), next: seed % 2 ? undefined : passOf(2), carry: OPEN }).passage;
}
function edited(chart: Chart, random: () => number): Chart {
  const pick = <T>(options: readonly T[]) => options[Math.floor(random() * options.length)];
  const below = (count: number) => Math.floor(random() * count);
  const bar = below(chart.bars.length);
  const range = { from: bar, to: Math.min(chart.bars.length - 1, bar + below(8)) };
  const sounds = soundsIn(chart.bars[bar].notes ?? []);
  const place = { bar, tick: sounds.length ? pick(sounds).from : below(meters(chart)[bar].ticks / 120) * 120 };
  const music = random() < 0.65;
  const edits: (() => Chart | undefined)[] = music
    ? [
        () => writeNote(chart, place, { pitch: pick(PITCHES) }, pick(LENGTHS))?.chart,
        () => writeNote(chart, { bar: chart.bars.length, tick: 0 }, { pitch: pick(PITCHES) }, pick(LENGTHS))?.chart,
        () => writeNote(chart, place, undefined, pick(LENGTHS))?.chart,
        () => holdOn(chart, place, pick(LENGTHS))?.chart,
        () => resize(chart, place, pick(LENGTHS)),
        () => repitch(chart, noteBefore(chart, place) ?? place, pick(PITCHES)),
        () => toggleTie(chart, place),
        () => eraseNote(chart, place),
        () => writeChord(chart, { bar, tick: below(meters(chart)[bar].ticks / 120) * 120 }, pick(["C7", "Fm7b5", "Bbmaj7#11", "N.C."]), pick([960, 480, 240, 120])).chart,
        () => (chordPlaces(chart).length ? eraseChord(chart, pick(chordPlaces(chart))) : chart),
      ]
    : [
        () => setSection(chart, bar, pick([undefined, "A", "B", "Intro"])),
        () => setRepeat(chart, range, random() < 0.7),
        () => ([1, 2] as const).filter((ending) => canEnd(chart, range, ending)).map((ending) => setEnding(chart, range, ending))[0],
        () => setEnding(chart, range, undefined),
        () => setSign(chart, bar, pick(["segno", "coda", "fine"] as const), random() < 0.7),
        () => (chart.bars.some(({ coda }, at) => coda && at > bar) ? setSign(chart, bar, "toCoda", true) : chart),
        () => setJump(chart, bar, pick([undefined, ...JUMPS])),
        () => setSigns(chart, range, { time: pick(["4/4", "3/4", "5/4", "6/8", "2/2"]) }),
        () => setSigns(chart, range, { key: pick(MAJOR_KEYS) }),
        () => setPickup(chart, below(7) * 120),
        () => pasteMusic(chart, bar, copyMusic(chart, range)),
        () => addBars(chart, bar, 1 + below(4)),
        () => removeBars(chart, range),
      ];
  return pick(edits)() ?? chart;
}

const RUNS = Number(process.env.RUNS ?? 12);
const [SHARD, SHARDS] = (process.env.SHARD ?? "0/1").split("/").map(Number);
const START: [string, Chart][] = [...(Object.keys(FORMS) as FormId[]).map((form): [string, Chart] => [form, blank(form)]), ["waltz", blank("aaba", "3/4")], ["six", blank("blues", "6/8")], ...TUNES.slice(0, 12).map((chart): [string, Chart] => [chart.song, chart])];

for (const [at, [name, start]] of START.entries())
  if (at % SHARDS === SHARD) test(`random edits of ${name} always leave a chart that prints and plays`, () => {
    for (let seed = at * 100; seed < at * 100 + RUNS; seed++) {
      const random = seeded(seed);
      let chart = start;
      for (let step = 0; step < 60; step++) {
        const before = chart;
        chart = edited(chart, random);
        const problems = wrong(chart);
        assert.deepEqual(problems, [], `seed ${seed}, step ${step}: ${problems.length ? JSON.stringify(before.bars) : ""}`);
        if (chart.bars.length > 90) chart = start;
      }
      assert.deepEqual(tidy(chart), chart);
      assert.doesNotThrow(() => play(writtenPart(chart), seed), `seed ${seed}: ${JSON.stringify(chart.bars)}`);
      for (const reading of [read(chart, annotate(chart)), readChords(chart), readDraft(chart), readSketch(chart)]) {
        const page = engrave(reading, { width: Math.max(110, narrowest(reading)) });
        assert.ok(page.shapes.every(({ box }) => Object.values(box).every(Number.isFinite)), `seed ${seed}`);
        assert.deepEqual(overlaps(page), [], `seed ${seed}`);
      }
    }
  });
