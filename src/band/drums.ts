import type { Cell } from "./form.ts";
import { pick, spice, type Random } from "./random.ts";

export const VOICES = [
  "ride", "bell", "crash", "chick", "hat", "open", "kick", "snare", "ghost", "cross", "high", "floor",
  "tap", "slap", "sweep", "swish", "brushride", "brushcrash", "brushhat",
] as const;
export type Voice = (typeof VOICES)[number];
export type DrumHit = { at: number; voice: Voice; gain: number };

type Phrase = { hits: string; weight: number; out?: number };
type Layer = { every: string[] } | { oneOf: Phrase[] };
export type DrumBook = { four: Layer[]; three?: Layer[]; fills: Phrase[]; landing: string; fillChance: number };

const always = (...every: string[]): Layer => ({ every });
const oneOf = (...phrases: Phrase[]): Layer => ({ oneOf: phrases });

export const SWING: DrumBook = {
  four: [
    oneOf(
      { hits: "ride@1:.72 ride@2:.95 ride@2.5:.5 ride@3:.72 ride@4:.95 ride@4.5:.5", weight: 7 },
      { hits: "ride@1:.72 ride@2:.95 ride@3:.72 ride@4:.95 ride@4.5:.5", weight: 2.5 },
      { hits: "ride@1:.72 ride@2:.95 ride@2.5:.5 ride@3:.72 ride@4:.95", weight: 2.5 },
      { hits: "ride@1:.72 ride@2:.95 ride@3:.72 ride@4:.95", weight: 1.5 },
      { hits: "ride@1:.72 ride@1.5:.5 ride@2:.95 ride@3:.72 ride@4:.95 ride@4.5:.5", weight: 1.5, out: 0.3 },
      { hits: "ride@1:.72 ride@2:.95 ride@2.5:.5 ride@3.5:.7 ride@4:.95 ride@4.5:.5", weight: 1, out: 0.5 },
    ),
    always("chick@2:.8 chick@4:.8", "chick@2:.8 chick@4:.8"),
    always("kick@1:.16 kick@2:.12 kick@3:.16 kick@4:.12"),
    oneOf(
      { hits: "", weight: 6 },
      { hits: "ghost@4.5:.6", weight: 3 },
      { hits: "ghost@2.5:.6", weight: 3 },
      { hits: "snare@2.5:.32", weight: 1.5 },
      { hits: "snare@4.5:.34", weight: 2 },
      { hits: "ghost@1.5:.6 ghost@3:.5", weight: 1.5, out: 0.1 },
      { hits: "snare@1:.3 snare@2.5:.34", weight: 1.2, out: 0.15 },
      { hits: "kick@4.5:.42", weight: 1.5, out: 0.1 },
      { hits: "snare@2.5:.34 kick@4.5:.42", weight: 1.2, out: 0.25 },
      { hits: "snare@2.5:.36 snare@3.5:.34 kick@4.5:.45", weight: 0.9, out: 0.45 },
      { hits: "ghost@2.67:.6 ghost@3:.6 ghost@3.33:.6 snare@4:.34", weight: 0.8, out: 0.5 },
    ),
  ],
  three: [
    oneOf(
      { hits: "ride@1:.78 ride@2:.85 ride@2.5:.5 ride@3:.8", weight: 6 },
      { hits: "ride@1:.78 ride@2:.85 ride@3:.8 ride@3.5:.5", weight: 3 },
      { hits: "ride@1:.78 ride@2:.85 ride@3:.8", weight: 2 },
      { hits: "ride@1:.78 ride@2.5:.75 ride@3:.8 ride@3.5:.5", weight: 1, out: 0.4 },
    ),
    always("chick@2:.8", "chick@2:.75 chick@3:.6"),
    always("kick@1:.24"),
    oneOf(
      { hits: "", weight: 5 },
      { hits: "ghost@3:.6", weight: 2.5 },
      { hits: "ghost@2.5:.6", weight: 2.5 },
      { hits: "snare@2.5:.32", weight: 1.5 },
      { hits: "ghost@3.5:.6", weight: 1.5 },
      { hits: "kick@2.5:.36", weight: 1, out: 0.25 },
      { hits: "snare@2:.3 snare@3.5:.34", weight: 1, out: 0.3 },
    ),
  ],
  fills: [
    { hits: "snare@3:.34 snare@3.5:.3 snare@4:.42 snare@4.5:.36", weight: 3 },
    { hits: "snare@3:.36 snare@3.33:.3 snare@3.67:.32 high@4:.5 floor@4.5:.5", weight: 3 },
    { hits: "high@3:.5 high@3.5:.44 floor@4:.55 kick@4.5:.5", weight: 2.5 },
    { hits: "snare@2.5:.36 snare@3:.3 high@3.5:.5 snare@4:.38 kick@4.5:.5", weight: 2 },
    { hits: "snare@4:.42 kick@4.5:.5", weight: 3 },
    { hits: "snare@2:.3 snare@2.33:.28 snare@2.67:.32 high@3:.5 high@3.33:.42 high@3.67:.46 floor@4:.55 floor@4.33:.46 floor@4.67:.5", weight: 1.2, out: 0.35 },
    { hits: "snare@1.5:.36 snare@2.5:.38 snare@3.5:.4 kick@4:.45 snare@4.5:.42", weight: 1, out: 0.5 },
  ],
  landing: "crash@1:.6 kick@1:.5",
  fillChance: 0.8,
};

export const BRUSHES: DrumBook = {
  four: [
    always("sweep@1:.8 sweep@2:.7 sweep@3:.8 sweep@4:.7"),
    always("chick@2:.55 chick@4:.55"),
    oneOf(
      { hits: "tap@2:.42 tap@4:.42", weight: 5 },
      { hits: "tap@2:.42 tap@2.5:.26 tap@4:.42", weight: 3 },
      { hits: "tap@2:.42 tap@4:.42 tap@4.5:.26", weight: 3 },
      { hits: "tap@2:.42 tap@2.5:.26 tap@4:.42 tap@4.5:.26", weight: 2 },
      { hits: "tap@1.67:.24 tap@2:.42 tap@4:.42 tap@4.67:.26", weight: 1, out: 0.25 },
    ),
    oneOf({ hits: "", weight: 4 }, { hits: "kick@1:.24", weight: 3 }, { hits: "kick@1:.24 kick@3:.18", weight: 1.5 }, { hits: "kick@4.5:.24", weight: 0.8, out: 0.3 }),
  ],
  three: [
    always("sweep@1:.8 sweep@2:.65 sweep@3:.65"),
    always("chick@2:.5"),
    oneOf({ hits: "tap@2:.4 tap@3:.34", weight: 4 }, { hits: "tap@2:.4 tap@2.5:.26 tap@3:.36", weight: 3 }, { hits: "tap@2:.38", weight: 2 }),
    oneOf({ hits: "", weight: 2 }, { hits: "kick@1:.24", weight: 3 }),
  ],
  fills: [
    { hits: "tap@3:.36 tap@3.33:.32 tap@3.67:.36 slap@4:.36", weight: 3 },
    { hits: "tap@3:.36 tap@3.5:.32 tap@4:.4 tap@4.5:.34", weight: 3 },
    { hits: "slap@4:.36 tap@4.5:.3", weight: 2 },
    { hits: "tap@3.5:.34 swish@4:.8 kick@4.5:.26", weight: 1.5 },
  ],
  landing: "brushride@1:.6 kick@1:.3",
  fillChance: 0.55,
};

export const BOSSA_DRUMS: DrumBook = {
  four: [
    always("hat@1:.6 hat@1.5:.42 hat@2:.55 hat@2.5:.42 hat@3:.6 hat@3.5:.42 hat@4:.55 hat@4.5:.42"),
    always("kick@1:.42 kick@2.5:.28 kick@3:.42 kick@4.5:.28"),
    always("cross@1:.6 cross@2.5:.55 cross@4:.6", "cross@2:.6 cross@3.5:.55"),
    oneOf({ hits: "", weight: 6 }, { hits: "open@4.5:.34", weight: 0.8, out: 0.2 }, { hits: "ghost@3:.4", weight: 1 }),
  ],
  fills: [
    { hits: "cross@3:.55 cross@3.5:.5 cross@4:.6", weight: 3 },
    { hits: "high@3:.42 high@3.5:.38 floor@4:.45 floor@4.5:.42", weight: 2 },
    { hits: "snare@3.5:.32 snare@4:.36 snare@4.5:.34", weight: 2 },
    { hits: "open@4:.4", weight: 1.5 },
  ],
  landing: "crash@1:.38 kick@1:.4",
  fillChance: 0.6,
};

export const LATIN: DrumBook = {
  four: [
    always(
      "bell@1:.6 bell@2:.55 bell@2.5:.4 bell@3.5:.45 bell@4:.55 bell@4.5:.4",
      "bell@1:.6 bell@1.5:.4 bell@2.5:.45 bell@3:.55 bell@3.5:.4 bell@4.5:.45",
    ),
    always("chick@2:.6 chick@4:.6"),
    always("kick@2.5:.42 kick@4:.42"),
    always("cross@2:.5 high@4:.4 high@4.5:.42", "cross@2:.5 floor@4:.36"),
  ],
  fills: [
    { hits: "high@3:.5 high@3.5:.45 floor@4:.52 floor@4.5:.48", weight: 3 },
    { hits: "snare@2.5:.36 snare@3:.34 high@3.5:.48 floor@4:.52 kick@4.5:.45", weight: 3 },
    { hits: "snare@3:.36 snare@3.25:.3 snare@3.5:.34 snare@3.75:.3 high@4:.5 floor@4.5:.5", weight: 2 },
  ],
  landing: "crash@1:.55 kick@1:.5",
  fillChance: 0.85,
};

export const FUNK: DrumBook = {
  four: [
    always("hat@1:.7 hat@1.5:.48 hat@2:.65 hat@2.5:.48 hat@3:.7 hat@3.5:.48 hat@4:.65 hat@4.5:.48"),
    always("snare@2:.62 snare@4:.62"),
    oneOf(
      { hits: "kick@1:.6 kick@2.5:.5 kick@3.5:.5", weight: 4 },
      { hits: "kick@1:.6 kick@1.5:.45 kick@3:.55", weight: 3 },
      { hits: "kick@1:.6 kick@2.5:.5 kick@3:.5 kick@4.5:.45", weight: 3 },
      { hits: "kick@1:.6 kick@2.75:.45 kick@3.5:.5", weight: 1.5, out: 0.3 },
    ),
    oneOf({ hits: "", weight: 4 }, { hits: "ghost@2.75:.6 ghost@3.25:.6", weight: 2 }, { hits: "ghost@1.75:.6 ghost@4.75:.6", weight: 2, out: 0.1 }, { hits: "open@4.5:.4", weight: 1 }),
  ],
  fills: [
    { hits: "snare@3:.45 snare@3.5:.45 snare@4:.55 snare@4.5:.5", weight: 3 },
    { hits: "snare@3:.5 snare@3.25:.36 snare@3.5:.42 snare@3.75:.36 high@4:.55 high@4.25:.46 floor@4.5:.55 floor@4.75:.48", weight: 2.5 },
    { hits: "high@3.5:.5 floor@4:.55 kick@4.5:.55", weight: 2 },
  ],
  landing: "crash@1:.6 kick@1:.6",
  fillChance: 0.8,
};

export const EVEN: DrumBook = {
  four: [
    oneOf(
      { hits: "ride@1:.75 ride@1.5:.5 ride@2:.7 ride@2.5:.5 ride@3:.75 ride@3.5:.5 ride@4:.7 ride@4.5:.5", weight: 4 },
      { hits: "ride@1:.75 ride@2:.7 ride@2.5:.5 ride@3:.75 ride@3.5:.5 ride@4:.7", weight: 3 },
      { hits: "ride@1:.75 ride@1.5:.5 ride@2.5:.65 ride@3:.6 ride@4:.7 ride@4.5:.5", weight: 2, out: 0.2 },
    ),
    always("chick@2:.6 chick@4:.6"),
    oneOf({ hits: "kick@1:.36", weight: 3 }, { hits: "kick@1:.36 kick@2.5:.3", weight: 3 }, { hits: "kick@1:.36 kick@3.5:.32", weight: 2 }),
    oneOf({ hits: "cross@4:.42", weight: 3 }, { hits: "cross@3:.42", weight: 3 }, { hits: "ghost@2.5:.6 cross@4:.42", weight: 2 }, { hits: "", weight: 2 }, { hits: "snare@3.5:.32", weight: 1, out: 0.3 }),
  ],
  fills: [
    { hits: "high@3:.44 high@3.5:.4 floor@4:.5 floor@4.5:.44", weight: 3 },
    { hits: "snare@3:.34 snare@3.5:.32 high@4:.46 floor@4.5:.48", weight: 3 },
    { hits: "snare@3.5:.34 kick@4:.42 snare@4.5:.38", weight: 2 },
  ],
  landing: "crash@1:.5 kick@1:.4",
  fillChance: 0.7,
};

const read = (hits: string) =>
  hits.split(" ").filter(Boolean).map((token) => {
    const [voice, at, gain] = token.split(/[@:]/);
    return { voice: voice as Voice, beat: Number(at) - 1, gain: Number(gain) };
  });

export type DrumOptions = { book: DrumBook; adventure: number; swing: number; random: Random };

export function drumPart(cells: Cell[], afterFill: boolean, { book, adventure, swing, random }: DrumOptions): DrumHit[] {
  const hits: DrumHit[] = [];
  let landing = afterFill;
  for (const cell of cells) {
    const { at, beats, unit, place, phraseEnd, formEnd } = cell;
    const layers = beats === 3 && book.three ? book.three : book.four;
    const choose = (phrases: Phrase[]) => pick(phrases, (phrase) => spice(phrase, adventure), random).hits;
    const play = (phrase: string, offset = 0) =>
      read(phrase).map((hit) => ({ ...hit, beat: hit.beat - offset })).filter(({ beat }) => beat >= 0 && beat < beats);
    const isFill = phraseEnd && beats > 1 && random() < (formEnd ? 1 : book.fillChance);
    const groove = layers.flatMap((layer) => play("every" in layer ? layer.every[place % layer.every.length] : choose(layer.oneOf)));
    const fill = isFill ? play(choose(book.fills), 4 - beats) : [];
    const opening = Math.min(...fill.map(({ beat }) => beat));
    const kept = groove.filter(({ voice, beat }) => beat < opening || voice === "ride" || voice === "chick" || voice === "sweep");
    const arrival = landing ? play(book.landing) : [];
    for (const { voice, beat, gain } of [...arrival, ...kept, ...fill]) {
      const whole = Math.floor(beat);
      const placed = beat - whole === 0.5 ? whole + swing : beat;
      hits.push({ voice, at: at + placed * unit + (random() - 0.5) * 0.5, gain: gain * (0.92 + random() * 0.16) });
    }
    landing = isFill;
  }
  return hits.sort((a, b) => a.at - b.at);
}

export const voicesOf = ({ four, three = [], fills, landing }: DrumBook): Voice[] => {
  const layers = [...four, ...three].flatMap((layer) => ("every" in layer ? layer.every : layer.oneOf.map(({ hits }) => hits)));
  return [...new Set([...layers, ...fills.map(({ hits }) => hits), landing].flatMap((hits) => read(hits).map(({ voice }) => voice)))];
};
