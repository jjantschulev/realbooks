import { BOSSA, GROOVE, TUMBAO, TWO_FEEL, WALKING, type BassBook } from "./bass.ts";
import { BOSSA_DRUMS, BRUSHES, EVEN, FUNK, LATIN, SWING, type DrumBook } from "./drums.ts";

export type Groove = { id: string; name: string; bass: BassBook; drums: DrumBook; swing: (tempo: number) => number; styles: string[] };

const swung = (tempo: number) => Math.min(0.67, Math.max(0.54, 0.67 - (tempo - 130) * 0.0009));
const straight = () => 0.5;

export const GROOVES: Groove[] = [
  { id: "swing", name: "Swing", bass: WALKING, drums: SWING, swing: swung, styles: ["swing", "fast-swing", "jazz-waltz"] },
  { id: "two-feel", name: "Two Feel", bass: TWO_FEEL, drums: SWING, swing: swung, styles: [] },
  { id: "ballad", name: "Ballad", bass: TWO_FEEL, drums: BRUSHES, swing: swung, styles: ["ballad"] },
  { id: "bossa", name: "Bossa", bass: BOSSA, drums: BOSSA_DRUMS, swing: straight, styles: ["bossa-samba"] },
  { id: "latin", name: "Latin", bass: TUMBAO, drums: LATIN, swing: straight, styles: ["afro-cuban"] },
  { id: "funk", name: "Funk", bass: GROOVE, drums: FUNK, swing: straight, styles: ["funk-soul"] },
  { id: "even", name: "Straight 8ths", bass: BOSSA, drums: EVEN, swing: straight, styles: ["straight-8ths"] },
];

export const grooveFor = (style: string | undefined) => GROOVES.find(({ styles }) => style !== undefined && styles.includes(style)) ?? GROOVES[0];
