import { swingAt } from "./clock.ts";
import { BALLAD, BOLERO, BOOGALOO, BOSSA, FUNK, SAMBA, SIX_EIGHT, STRAIGHT, TUMBAO, TWO_FEEL, WALKING, type FigureBook } from "./figures.ts";
import type { Cell } from "./form.ts";
import { KITS, type Hands, type Kit } from "./kits.ts";
import type { BookId } from "./phrases.ts";

export type Feel = { figures: FigureBook; held?: boolean; walks?: boolean; drums: Record<Hands, BookId> };
export type FeltCell = Cell & { feel: Feel };
export type Groove = { id: string; name: string; kit: string; swings?: boolean; pulse: (bpm: number) => number; styles: string[]; landings: "cymbals" | "soft" | "latin"; feel: Feel; lift?: Feel & { from: number } };

const both = (book: BookId): Record<Hands, BookId> => ({ sticks: book, brushes: book });
const brushed = (book: BookId): Record<Hands, BookId> => ({ sticks: book, brushes: "brushes" });
const TWO: Feel = { figures: TWO_FEEL, drums: brushed("two-feel") };
const FOUR: Feel = { figures: WALKING, walks: true, drums: brushed("swing") };

const swinging = { swings: true, pulse: swingAt };
const even = { pulse: () => 0.5 };

export const GROOVES: Groove[] = [
  { id: "swing", name: "Swing", kit: "jazz", ...swinging, styles: ["swing", "fast-swing", "jazz-waltz"], landings: "cymbals", feel: TWO, lift: { ...FOUR, from: 0.3 } },
  { id: "two-feel", name: "Two Feel", kit: "jazz", ...swinging, styles: [], landings: "cymbals", feel: TWO },
  { id: "ballad", name: "Ballad", kit: "brushes", ...swinging, styles: ["ballad"], landings: "soft", feel: { figures: BALLAD, drums: brushed("ballad") }, lift: { ...FOUR, from: 0.8 } },
  { id: "bossa", name: "Bossa", kit: "jazz", ...even, styles: ["bossa-samba"], landings: "soft", feel: { figures: BOSSA, held: true, drums: both("bossa") } },
  { id: "samba", name: "Samba", kit: "jazz", ...even, styles: [], landings: "cymbals", feel: { figures: SAMBA, held: true, drums: both("samba") } },
  { id: "latin", name: "Latin", kit: "jazz", ...even, styles: ["afro-cuban"], landings: "latin", feel: { figures: TUMBAO, held: true, drums: both("afro-cuban") } },
  { id: "bolero", name: "Bolero", kit: "jazz", ...even, styles: [], landings: "soft", feel: { figures: BOLERO, held: true, drums: both("bolero") } },
  { id: "six-eight", name: "Afro 6/8", kit: "jazz", pulse: () => 2 / 3, styles: [], landings: "latin", feel: { figures: SIX_EIGHT, held: true, drums: both("six-eight") } },
  { id: "boogaloo", name: "Boogaloo", kit: "seventies", pulse: () => 0.53, styles: [], landings: "cymbals", feel: { figures: BOOGALOO, held: true, drums: both("boogaloo") } },
  { id: "funk", name: "Funk", kit: "seventies", ...even, styles: ["funk-soul"], landings: "cymbals", feel: { figures: FUNK, held: true, drums: both("funk") } },
  { id: "even", name: "Straight 8ths", kit: "jazz", ...even, styles: ["straight-8ths"], landings: "soft", feel: { figures: STRAIGHT, drums: both("straight") } },
];

export const grooveFor = (style: string | undefined) => GROOVES.find(({ styles }) => style !== undefined && styles.includes(style)) ?? GROOVES[0];

export const kitFor = (groove: Groove, chosen: string): Kit => [chosen, groove.kit].flatMap((id) => KITS.filter((kit) => kit.id === id))[0];
