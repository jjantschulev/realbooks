import type { BassTaste } from "./bass.ts";
import type { DrumTaste } from "./drums.ts";
import { clamp } from "./random.ts";

export type Part = "bass" | "drums";
export const PARTS: Part[] = ["bass", "drums"];

export const DETAILS = {
  bass: ["pedal", "chromatic", "leaps", "register", "lean"],
  drums: ["fills", "comping", "kick", "ride", "lean"],
} as const;
export type Detail<P extends Part = Part> = (typeof DETAILS)[P][number];

export type Touch = { x: number; y: number; held: Partial<Record<Detail, number>> };

const FOLLOW: { [P in Part]: Record<Detail<P>, (x: number, y: number) => number> } = {
  bass: {
    pedal: (_, y) => 0.35 * (1 - y),
    chromatic: (x) => 0.15 + 0.7 * x,
    leaps: (x, y) => 0.2 + 0.3 * x + 0.2 * y,
    register: (x) => 0.25 + 0.4 * x,
    lean: () => 0.5,
  },
  drums: {
    fills: (x, y) => 0.15 + 0.4 * x + 0.3 * y,
    comping: (x) => 0.1 + 0.8 * x,
    kick: (x, y) => 0.1 + 0.6 * y + 0.2 * x,
    ride: (x) => 0.8 * x * x,
    lean: () => 0.5,
  },
};

export const followed = <P extends Part>(part: P, { x, y, held }: Touch): Record<Detail<P>, number> =>
  Object.fromEntries(Object.entries(FOLLOW[part] as Record<string, (x: number, y: number) => number>).map(([detail, of]) => [detail, held[detail as Detail] ?? clamp(of(x, y))])) as Record<Detail<P>, number>;

export type Tastes = { bass: BassTaste & { lean: number }; drums: DrumTaste & { lean: number } };
export const tastesOf = (touches: Record<Part, Touch>): Tastes => ({
  bass: { melodic: touches.bass.x, busy: touches.bass.y, ...followed("bass", touches.bass) },
  drums: { out: touches.drums.x, energy: touches.drums.y, ...followed("drums", touches.drums) },
});

const touch = (x: number, y: number): Touch => ({ x, y, held: {} });
export const CHARACTERS: { name: string; touches: Record<Part, Touch> }[] = [
  { name: "Steady", touches: { bass: touch(0.1, 0.45), drums: touch(0.05, 0.35) } },
  { name: "Mellow", touches: { bass: touch(0.4, 0.15), drums: touch(0.25, 0.15) } },
  { name: "Classic", touches: { bass: touch(0.45, 0.45), drums: touch(0.35, 0.45) } },
  { name: "Playful", touches: { bass: touch(0.8, 0.4), drums: touch(0.8, 0.4) } },
  { name: "Burning", touches: { bass: touch(0.75, 0.9), drums: touch(0.7, 0.95) } },
];
export const CLASSIC = CHARACTERS[2].touches;
