import { bassPart, LOWEST, HIGHEST, OPENING, type Approach, type BassNote, type BassTaste } from "../src/band/bass.ts";
import { swingAt } from "../src/band/clock.ts";
import { tonesOf } from "../src/band/ear.ts";
import { chorusOf, type Harmony } from "../src/band/form.ts";
import { GROOVES, type Feel } from "../src/band/grooves.ts";
import { dice } from "../src/band/random.ts";
import type { Chart } from "../src/music/chart.ts";
import { playOrder } from "../src/music/timeline.ts";

export type Setting = { feel?: Feel; taste: BassTaste; tempo?: number; choruses?: number };
type Heard = BassNote & { harmony: Harmony; next?: Harmony; arrives: boolean; beat: number; bar: number };

export function played(chart: Chart, seed: number, { feel = GROOVES[0].lift!, taste, tempo = 160, choruses = 4 }: Setting): Heard[] {
  const { cells: plain, ticks, bpm } = chorusOf(chart, playOrder(chart));
  const cells = plain.map((cell) => ({ ...cell, feel, arc: 0.5, by: "you" as const }));
  let approach: Approach = OPENING;
  const harmonies = cells.flatMap(({ harmony }) => harmony);
  return Array.from({ length: choruses }, (_, chorus) => {
    const speed = bpm(tempo);
    const { notes, goal } = bassPart(cells, cells[0].harmony[0], approach, { taste, swing: swingAt(speed), bpm: speed, dice: (...keys) => dice(seed, chorus, ...keys) });
    approach = { pitches: [notes.at(-2)!.midi, notes.at(-1)!.midi], goal };
    return notes.map((note): Heard => {
      const at = harmonies.findLastIndex((each) => each.at <= note.at + 0.01);
      const cell = cells.findLast((each) => each.at <= note.at + 0.01)!;
      const harmony = harmonies[Math.max(0, at)];
      const beat = (note.at - cell.at) / cell.unit;
      const fresh = harmonies[at - 1]?.symbol !== harmony.symbol;
      return { ...note, at: note.at + chorus * ticks, harmony, next: harmonies[at + 1], arrives: fresh && Math.abs(harmony.at - note.at) < 1, beat, bar: chorus * cells.length + cell.index };
    });
  }).flat();
}

const share = (part: number, whole: number) => (whole ? part / whole : 0);

export function statistics(lines: Heard[][]) {
  const count = { moves: 0, displaced: 0, outside: 0, lost: 0, arrivals: 0, roots: 0, wide: 0, straightOn: 0, twoLeaps: 0, triples: 0, steps: 0, beyondFifth: 0, same: 0, trills: 0, strongOutside: 0, strong: 0, held3: 0, held3Outside: 0, intoBar: 0, stepIntoBar: 0, runs: 0, off: 0, beats: 0, range: 0, joined: 0, weak: 0, weakOutside: 0 };
  let spans = 0;
  let windows = 0;
  for (const line of lines) {
    const main = line.filter(({ beat }) => Math.abs(beat - Math.round(beat)) < 0.01);
    count.off += line.length - main.length;
    count.beats += main.length;
    let direction = 0;
    line.forEach((note, at) => {
      const next = line[at + 1];
      if (note.midi < LOWEST || note.midi > HIGHEST) count.range++;
      if (!next) return;
      const size = Math.abs(next.midi - note.midi);
      if (size === 11 || size > 12) count.displaced++;
      if (size === 0 && note.at + note.ticks > next.at - 1) count.joined++;
    });
    main.forEach((note, at) => {
      const [next, after] = [main[at + 1], main[at + 2]];
      const tone = tonesOf(note.harmony)[note.midi % 12];
      if (note.arrives) (count.arrivals++, (count.roots += Number(tone === "root")));
      if (Math.round(note.beat) === 0) (count.strong++, (count.strongOutside += Number(tone === "outside")));
      if (Math.round(note.beat) === 2 && !note.arrives) (count.held3++, (count.held3Outside += Number(tone === "outside")));
      if (Math.round(note.beat) % 2 === 1) (count.weak++, (count.weakOutside += Number(tone === "outside")));
      if (!next) return;
      const move = next.midi - note.midi;
      const size = Math.abs(move);
      count.moves++;
      if (size === 1 || size === 2) count.steps++;
      if (size > 7) count.beyondFifth++;
      if (!size) count.same++;
      if (Math.round(next.beat) === 0) (count.intoBar++, (count.stepIntoBar += Number(size === 1 || size === 2)));
      if (Math.sign(move) !== direction) (count.runs++, (direction = Math.sign(move)));
      const toRoot = next.arrives && tonesOf(next.harmony)[next.midi % 12] === "root" && (move === 5 || move === -7);
      if (tone === "outside") (count.outside++, (count.lost += Number(size !== 1 && !toRoot && !(after && (size === 2 || size === 3) && Math.min(note.midi, next.midi) < after.midi && after.midi < Math.max(note.midi, next.midi)))));
      if (!after) return;
      const second = after.midi - next.midi;
      count.triples++;
      if (size >= 8) (count.wide++, (count.straightOn += Number(move * second > 0)));
      if (size > 4 && Math.abs(second) > 4 && move * second > 0) count.twoLeaps++;
      const fourth = main[at + 3];
      if (fourth && note.midi === after.midi && next.midi === fourth.midi && size) count.trills++;
    });
    const bars = Math.max(...main.map(({ bar }) => bar)) + 1;
    for (let from = 0; from + 8 <= bars; from += 8) {
      const pitches = main.filter(({ bar }) => bar >= from && bar < from + 8).map(({ midi }) => midi);
      spans += Math.max(...pitches) - Math.min(...pitches);
      windows++;
    }
  }
  return {
    outOfRange: count.range, displaced: count.displaced, joined: count.joined, chromaticLost: share(count.lost, count.outside),
    rootOnChange: share(count.roots, count.arrivals), wideNoReturn: share(count.straightOn, count.wide), twoLeaps: share(count.twoLeaps, count.triples),
    steps: share(count.steps, count.moves), beyondFifth: share(count.beyondFifth, count.moves), run: share(count.moves, count.runs), same: share(count.same, count.moves), trills: share(count.trills, count.triples),
    outsideOn1: share(count.strongOutside, count.strong), outsideOn3: share(count.held3Outside, count.held3), outsideWeak: share(count.weakOutside, count.weak), stepIntoBar: share(count.stepIntoBar, count.intoBar),
    offBeats: share(count.off, count.beats), span: share(spans, windows),
  };
}
