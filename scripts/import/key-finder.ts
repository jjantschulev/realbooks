import { barTicks, type Bar } from "../../src/music/chart.ts";
import { parseChord, type Family } from "../../src/music/chord.ts";
import { tickOfBeat } from "../../src/music/duration.ts";
import { MAJOR_KEYS } from "../../src/music/key.ts";
import { parsePitch, pitchClass } from "../../src/music/pitch.ts";

type Sounding = { root: number; tones: number[]; family: Family; share: number };
type Weights = [family: Family, degree: number, weight: number][];

const SCALE = [0, 2, 4, 5, 7, 9, 11];
const FIT = 5.7;
const HELD: Weights = [["major", 0, 5.5], ["minor", 9, 4.1], ["minor", 2, 4], ["dominant", 0, 2.1], ["major", 5, 1.9], ["dominant", 7, 1.5], ["dominant", 5, 1.2], ["half-diminished", 11, 0.7], ["minor", 0, -0.7]];
const OPENS: Weights = [["major", 0, 2.3], ["minor", 9, 1.6], ["dominant", 0, 1.8]];
const CLOSES: Weights = [["major", 0, 1.7], ["minor", 9, 1.3], ["dominant", 0, 0.7], ["dominant", 7, 0.5]];
const RESOLVES: Weights = [["major", 0, 4.7], ["minor", 9, 1.1], ["dominant", 0, -0.6]];

function soundingIn(bars: Bar[], time: string): Sounding[] {
  let meter = time;
  const found = bars.flatMap((bar) => {
    meter = bar.time ?? meter;
    const chords = bar.chords ?? [];
    return chords.flatMap(({ beat, symbol }, at) => {
      const chord = parseChord(symbol);
      const end = chords[at + 1] ? tickOfBeat(chords[at + 1].beat) : barTicks(meter);
      const root = chord && pitchClass(chord.root);
      return chord ? [{ root: root!, tones: chord.core.map((tone) => (tone + root!) % 12), family: chord.family, share: (end - tickOfBeat(beat)) / barTicks(meter) }] : [];
    });
  });
  const total = found.reduce((sum, { share }) => sum + share, 0);
  return found.map((each) => ({ ...each, share: each.share / total }));
}

export function keyOf(bars: Bar[], time: string): string {
  const chords = soundingIn(bars, time);
  const resolved = chords.filter((chord, at) => at > 0 && chords[at - 1].family === "dominant" && (chords[at - 1].root - chord.root + 12) % 12 === 7);
  const scores = MAJOR_KEYS.map((name) => {
    const tonic = pitchClass(parsePitch(name));
    const degree = (tone: number) => (tone - tonic + 12) % 12;
    const weigh = (weights: Weights, chord?: Sounding) => weights.find(([family, step]) => chord?.family === family && degree(chord.root) === step)?.[2] ?? 0;
    const fit = ({ tones }: Sounding) => (FIT * tones.filter((tone) => SCALE.includes(degree(tone))).length) / tones.length;
    const held = chords.reduce((sum, chord) => sum + chord.share * (fit(chord) + weigh(HELD, chord)), 0);
    const cadences = resolved.reduce((sum, chord) => sum + weigh(RESOLVES, chord), 0) / (chords.length || 1);
    return { name, score: held + cadences + weigh(OPENS, chords[0]) + weigh(CLOSES, chords.at(-1)) };
  });
  return scores.reduce((best, each) => (each.score > best.score ? each : best)).name;
}
