import { pitchClass } from "../music/pitch.ts";
import type { Harmony } from "./form.ts";

export type Tone = "root" | "third" | "fifth" | "seventh" | "scale" | "outside";

export function tonesOf({ chord, fits }: Harmony): Tone[] {
  const root = pitchClass(chord.root);
  const lowest = pitchClass(chord.bass ?? chord.root);
  return fits.map((fit, pc) => {
    if (pc === lowest) return "root";
    if (fit !== "chord") return fit;
    const above = (pc - root + 12) % 12;
    return above === 0 || (above >= 6 && above <= 8) ? "fifth" : above >= 9 ? "seventh" : "third";
  });
}
