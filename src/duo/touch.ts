import { VOICES } from "../band/phrases.ts";
import type { Random } from "../band/random.ts";
import type { Table, Weights } from "./weights.ts";

export const SOUNDS = ["kick", "snare", "ghost", "cross", "hat", "open", "chick", "ride", "bell", "crash", "high", "floor"] as const satisfies readonly (typeof VOICES)[number][];
const COUNT = SOUNDS.length;
const SPAN = 8;
const STYLES = ["jazz", "latin", "afrocuban", "funk", "soul", "rock", "hiphop", "pop", "other"];
const DRUMMERS = 10;
const EVEN_AFTER = 3;
const USUAL_TEMPO = 120;

export type Stick = { bits: number; beat: number; slot: number; bar: number; beats: number; slots: number };
export type Playing = { style: string; bpm: number; loose: number; random: Random };

const swerve = (random: Random) => random() + random() + random() - 1.5;

function weigh({ rows, width, data }: Table, x: Float32Array, out: Float32Array) {
  for (let row = 0; row < rows; row++) {
    let sum = 0;
    for (let at = 0; at < width; at++) if (x[at]) sum += data[row * width + at] * x[at];
    out[row] += sum;
  }
  return out;
}

export function createTouch({ table }: Weights) {
  const [into, middle, answer, last] = ["strike", "strike0", "force", "force0"].map(table);

  return function strikes(sticks: Stick[], { style, bpm, loose, random }: Playing): Float32Array[] {
    const forces = sticks.map(() => new Float32Array(COUNT));
    return sticks.map(({ bits, beat, slot, bar, beats, slots }, at) => {
      if (!bits) return forces[at];
      const x = new Float32Array(into.width);
      let from = 0;
      for (let near = -SPAN; near <= SPAN; near++, from += COUNT) {
        const other = sticks[at + near]?.bits ?? 0;
        for (let voice = 0; voice < COUNT; voice++) x[from + voice] = (other >> voice) & 1;
      }
      const mark = (offset: number, size: number) => {
        x[from + offset] = 1;
        from += size;
      };
      mark(slot + (slots === EVEN_AFTER ? 0 : EVEN_AFTER), 7);
      mark(Math.min(beat, 4), 5);
      x[from++] = beat % 2;
      mark(bar % 4, 4);
      x[from++] = Math.log2(bpm / USUAL_TEMPO);
      const length = beats * slots;
      const earlier = forces.slice(Math.max(0, at - length), at);
      for (let voice = 0; voice < COUNT; voice++) {
        const struck = earlier.map((force) => force[voice]).filter(Boolean);
        x[from + voice] = forces[at - length]?.[voice] ?? 0;
        x[from + COUNT + voice] = struck.reduce((sum, force) => sum + force, 0) / Math.max(1, struck.length);
      }
      from += 2 * COUNT;
      mark(Math.max(0, STYLES.indexOf(style)), STYLES.length + DRUMMERS);
      const hidden = weigh(into, x, middle.data.slice()).map((value) => Math.max(0, value));
      const out = weigh(answer, hidden, last.data.slice());
      for (let voice = 0; voice < COUNT; voice++) if ((bits >> voice) & 1) forces[at][voice] = Math.min(1, Math.max(0.05, out[voice] + loose * Math.exp(Math.max(-4, Math.min(1, out[COUNT + voice]))) * swerve(random)));
      return forces[at];
    });
  };
}

export type Strikes = ReturnType<typeof createTouch>;
