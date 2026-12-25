import { swingAt } from "./clock.ts";
import type { Soloist } from "../music/blocks.ts";
import type { Cell } from "./form.ts";
import { KITS, type Kit } from "./kits.ts";

export type FeltCell = Cell & { arc: number; by: Soloist };
export type Landing = "crash" | "ride";
export type Groove = { id: string; name: string; kit: string; slots: 3 | 4; swings?: boolean; sweeps?: boolean; compound?: boolean; pulse: (bpm: number) => number; styles: string[]; hits: string; landing: Landing };

const swinging = { slots: 3, swings: true, sweeps: true, pulse: swingAt } as const;
const straight = (pulse = 0.5) => ({ slots: 4, pulse: () => pulse }) as const;
const inTriplets = { slots: 3, compound: true, pulse: () => 2 / 3 } as const;

export const GROOVES: Groove[] = [
  { id: "swing", name: "Swing", kit: "jazz", ...swinging, styles: ["swing", "fast-swing", "jazz-waltz"], hits: "jazz", landing: "crash" },
  { id: "two-feel", name: "Two Feel", kit: "jazz", ...swinging, styles: [], hits: "jazz", landing: "crash" },
  { id: "ballad", name: "Ballad", kit: "brushes", ...swinging, styles: ["ballad"], hits: "jazz", landing: "ride" },
  { id: "bossa", name: "Bossa", kit: "jazz", ...straight(), styles: ["bossa-samba"], hits: "latin", landing: "ride" },
  { id: "samba", name: "Samba", kit: "jazz", ...straight(), styles: [], hits: "latin", landing: "crash" },
  { id: "latin", name: "Latin", kit: "jazz", ...straight(), styles: ["afro-cuban"], hits: "latin", landing: "crash" },
  { id: "bolero", name: "Bolero", kit: "jazz", ...straight(), styles: [], hits: "latin", landing: "ride" },
  { id: "six-eight", name: "Afro 6/8", kit: "jazz", ...inTriplets, styles: [], hits: "afrocuban", landing: "crash" },
  { id: "boogaloo", name: "Boogaloo", kit: "seventies", ...straight(0.53), styles: [], hits: "funk", landing: "crash" },
  { id: "funk", name: "Funk", kit: "seventies", ...straight(), styles: ["funk-soul"], hits: "funk", landing: "crash" },
  { id: "even", name: "Straight 8ths", kit: "jazz", ...straight(), styles: ["straight-8ths"], hits: "jazz", landing: "ride" },
  { id: "rock", name: "Rock", kit: "seventies", ...straight(), styles: ["pop-rock"], hits: "rock", landing: "crash" },
  { id: "pop-ballad", name: "Pop Ballad", kit: "seventies", ...straight(), styles: [], hits: "rock", landing: "ride" },
  { id: "soul", name: "Soul", kit: "seventies", ...straight(0.52), styles: [], hits: "soul", landing: "crash" },
  { id: "shuffle", name: "Shuffle", kit: "seventies", slots: 3, pulse: () => 2 / 3, styles: [], hits: "jazz", landing: "crash" },
  { id: "country", name: "Country", kit: "seventies", ...straight(0.53), styles: [], hits: "rock", landing: "crash" },
  { id: "reggae", name: "Reggae", kit: "seventies", ...straight(0.58), styles: [], hits: "latin", landing: "crash" },
  { id: "disco", name: "Disco", kit: "seventies", ...straight(), styles: [], hits: "pop", landing: "crash" },
  { id: "twelve", name: "Slow 12/8", kit: "seventies", ...inTriplets, styles: [], hits: "soul", landing: "crash" },
];

export const grooveNamed = (id: string) => GROOVES.find((groove) => groove.id === id)!;
export const grooveFor = (style: string | undefined, feel?: string) => GROOVES.find(({ name }) => name === feel) ?? GROOVES.find(({ styles }) => style !== undefined && styles.includes(style)) ?? GROOVES[0];

export const kitFor = (groove: Groove, chosen: string): Kit => [chosen, groove.kit].flatMap((id) => KITS.filter((kit) => kit.id === id))[0];
