import type { Harmony as Written } from "../band/form.ts";
import { pitchClass } from "../music/pitch.ts";

export type Harmony = { root: number; quality: number };

const [MAJOR, DOMINANT, MINOR, HALF_DIMINISHED, DIMINISHED, SUSPENDED, NONE] = [0, 1, 2, 3, 4, 5, 6];

export const SILENT: Harmony = { root: 12, quality: NONE };

export function heardAs({ chord }: Written): Harmony {
  const root = pitchClass(chord.bass ?? chord.root);
  const above = new Set(chord.core.map((step) => (pitchClass(chord.root) + step - root + 12) % 12));
  const hasSeventh = above.has(10);
  if (above.has(4)) return { root, quality: hasSeventh ? DOMINANT : MAJOR };
  if (!above.has(3)) return { root, quality: SUSPENDED };
  if (above.has(7) || !above.has(6)) return { root, quality: MINOR };
  return { root, quality: hasSeventh ? HALF_DIMINISHED : DIMINISHED };
}
