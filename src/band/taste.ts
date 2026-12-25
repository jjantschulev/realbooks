export const PADS = { bass: ["outside", "busy"], drums: ["chatter", "drive"] } as const;
export const DETAILS = { bass: ["smooth", "lean"], drums: ["offbeat", "variety", "kick", "lean"] } as const;

export type Part = keyof typeof PADS;
export const PARTS: Part[] = ["bass", "drums"];
export type Detail<P extends Part = Part> = (typeof DETAILS)[P][number];
export type Touch = { x: number; y: number; held: Partial<Record<Detail, number>> };

type Taste<P extends Part> = Record<(typeof PADS)[P][number], number> & Partial<Record<Exclude<Detail<P>, "lean">, number>> & { lean: number };
export type Tastes = { [P in Part]: Taste<P> };

const EVEN = 0.5;
export const tastesOf = ({ bass, drums }: Record<Part, Touch>): Tastes => ({
  bass: { lean: EVEN, ...bass.held, outside: bass.x, busy: bass.y },
  drums: { lean: EVEN, ...drums.held, chatter: drums.x, drive: drums.y },
});
const padOf = (across: number, up: number) => (across === EVEN && up === EVEN ? [] : [across, up]);
export function wishesOf({ bass, drums }: Tastes): (number | undefined)[] {
  const [outside, busy] = padOf(bass.outside, bass.busy);
  const [chatter, drive] = padOf(drums.chatter, drums.drive);
  return [busy, bass.smooth, outside, undefined, chatter, drive, drums.offbeat, drums.variety, drums.kick];
}

const touch = (x: number, y: number): Touch => ({ x, y, held: {} });
export const CHARACTERS: { name: string; touches: Record<Part, Touch> }[] = [
  { name: "Steady", touches: { bass: touch(0.1, 0.4), drums: touch(0, 0.4) } },
  { name: "Mellow", touches: { bass: touch(0.35, 0.15), drums: touch(0.3, 0.15) } },
  { name: "Classic", touches: { bass: touch(0.5, 0.5), drums: touch(0.5, 0.5) } },
  { name: "Playful", touches: { bass: touch(0.8, 0.5), drums: touch(0.85, 0.5) } },
  { name: "Burning", touches: { bass: touch(0.65, 0.9), drums: touch(0.8, 0.95) } },
];
export const CLASSIC = CHARACTERS[2].touches;
