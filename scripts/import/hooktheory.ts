import { lands, looseTies, type Bar, type Chart, type ChordEvent, type Event, type Note } from "../../src/music/chart.ts";
import { NO_CHORD } from "../../src/music/chord.ts";
import { MAJOR_KEYS, signature } from "../../src/music/key.ts";
import { nameOf, parsePitch, pitchClass } from "../../src/music/pitch.ts";
import { TICKS } from "../../src/music/duration.ts";
import { chordFrom } from "./degrees.ts";
import { inRange, notate } from "./notation.ts";
import type { Tune } from "./tune.ts";
import { inBars, trimmed, written } from "./written.ts";

type Harmony = { onset: number; offset: number; root_pitch_class: number; root_position_intervals: number[]; inversion: number };
type Sung = { onset: number; offset: number; octave: number; pitch_class: number };
export type Clip = {
  hooktheory: { id: string; artist: string; song: string };
  annotations: { harmony: Harmony[] | null; melody?: Sung[] | null; num_beats: number; meters: { beats_per_bar: number; beat_unit: number }[]; keys: { tonic_pitch_class: number; scale_degree_intervals: number[] }[] };
};

const NAMES = ["C", "C#", "Db", "D", "D#", "Eb", "E", "F", "F#", "Gb", "G", "G#", "Ab", "A", "A#", "Bb", "B", "Cb"];
const DEGREES: Record<number, string> = { 1: "b9", 2: "2", 3: "b3", 4: "3", 5: "4", 6: "b5", 7: "5", 8: "#5", 9: "6", 10: "b7", 11: "7", 13: "b9", 14: "9", 15: "#9", 16: "3", 17: "11", 18: "#11", 19: "5", 20: "b13", 21: "13", 22: "b7" };

function spell(tone: number, key: string): string {
  const altered = signature(key);
  const options = NAMES.filter((name) => pitchClass(parsePitch(name)) === tone);
  const natural = options.find((name) => altered[parsePitch(name).step] === parsePitch(name).alter);
  return natural ?? options.find((name) => name.length === 1) ?? options.find((name) => name.endsWith(altered.some((alter) => alter > 0) ? "#" : "b"))!;
}

function keyOf({ keys }: Clip["annotations"]): string {
  const [{ tonic_pitch_class: tonic, scale_degree_intervals: steps }] = keys;
  const mode = [2, 2, 1, 2, 2, 2, 1];
  const turn = Array.from({ length: 7 }, (_, at) => at).find((at) => steps.every((step, index) => step === mode[(at + index) % 7])) ?? (steps[1] === 1 ? 5 : 0);
  const parent = (tonic - mode.slice(0, turn).reduce((sum, step) => sum + step, 0) + 24) % 12;
  return MAJOR_KEYS.find((name) => pitchClass(parsePitch(name)) === parent)!;
}

function symbolOf({ root_pitch_class: root, root_position_intervals: gaps, inversion }: Harmony, key: string): string {
  const tones = gaps.map((_, at) => gaps.slice(0, at + 1).reduce((sum, gap) => sum + gap, 0));
  const degrees = tones.flatMap((tone) => DEGREES[tone] ?? []);
  const bass = inversion && tones[inversion - 1] !== undefined ? spell((root + tones[inversion - 1]) % 12, key) : undefined;
  return chordFrom(spell(root, key), degrees, key, bass);
}

const timeOf = ({ meters: [meter] }: Clip["annotations"]) => `${meter.beats_per_bar}/${meter.beat_unit}`;

function barsOf({ annotations }: Clip, key: string): Bar[] {
  const { beats_per_bar: width, beat_unit: unit } = annotations.meters[0];
  const events = (annotations.harmony ?? []).map((harmony): { bar: number; event: ChordEvent } => {
    const at = Math.round(harmony.onset * 2) / 2;
    return { bar: Math.floor(at / width), event: { beat: 1 + (at % width) * (4 / unit), symbol: symbolOf(harmony, key) } };
  });
  const length = Math.ceil(annotations.num_beats / width - 0.01);
  const melody = melodyOf(annotations, key, length);
  return trimmed(inBars(events, length).map((bar, at) => ({ ...bar, ...(melody && { notes: melody[at] }) })));
}

const GRID = [60, 80];

function snapped(time: number, beat: number): number {
  const exact = time * beat;
  const near = GRID.map((step) => Math.round(exact / step) * step).find((tick) => Math.abs(tick - exact) < 4);
  if (near === undefined) throw new Error("a rhythm off the grid");
  return near;
}

function melodyOf({ melody, meters: [{ beats_per_bar: width, beat_unit: unit }] }: Clip["annotations"], key: string, length: number): Event[][] | undefined {
  if (!melody?.length) return undefined;
  const beat = (TICKS * 4) / unit;
  try {
    const sung = melody.map(({ onset, offset, octave, pitch_class: tone }) => {
      const name = spell(tone, key);
      const turn = name === "Cb" ? 1 : name === "B#" ? -1 : 0;
      return { start: snapped(onset, beat), end: snapped(offset, beat), pitch: `${name}${5 + octave + turn}` };
    });
    return notate(sung.filter(({ start }) => start < length * width * beat), length, width * beat);
  } catch {
    return undefined;
  }
}

const LETTERS = "ABCDEFGH";

export function readClips(clips: Clip[], title: string, composer: string): Tune | undefined {
  const usable = clips.filter(({ annotations }) => annotations.harmony?.length && annotations.keys.length === 1 && annotations.meters.length === 1);
  if (!usable.length) return undefined;
  const longest = usable.reduce((best, clip) => (clip.annotations.num_beats > best.annotations.num_beats ? clip : best));
  const [key, time] = [keyOf(longest.annotations), timeOf(longest.annotations)];
  const parts: Bar[][] = [];
  for (const clip of usable.filter(({ annotations }) => keyOf(annotations) === key && timeOf(annotations) === time)) {
    const bars = barsOf(clip, key);
    const text = JSON.stringify(bars).slice(1, -1);
    if (bars.length < 4 || parts.some((part) => JSON.stringify(part).includes(text))) continue;
    parts.push(bars);
  }
  const isSung = parts.every((part) => part.every(({ notes }) => notes));
  const notes = isSung ? inRange(parts.flat().map((bar) => bar.notes)) : [];
  const bars: Bar[] = parts.flatMap((part, index) => part.map(({ notes: _, ...bar }, at) => ({ ...bar, ...(at === 0 && { section: LETTERS[index] }), ...(at === part.length - 1 && { barline: "double" as const }) }))).map((bar, at) => ({ ...bar, ...(lands([bar], 0) && bar.chords?.[0]?.beat !== 1 && { chords: [{ beat: 1, symbol: NO_CHORD }, ...(bar.chords ?? [])] }), ...(isSung && { notes: notes[at] }) }));
  for (const { bar, index } of looseTies({ bars } as Chart)) delete (bars[bar].notes![index] as Note).tie;
  return bars.length ? written({ source: "hooktheory", title, composer, feel: "", tempo: 0, time, key }, () => bars, (each) => each) : undefined;
}
