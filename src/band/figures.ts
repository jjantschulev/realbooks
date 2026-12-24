import type { Character } from "./random.ts";

export type Wish = "free" | "root" | "fifth" | "below" | "octave" | "chord" | "seventh" | "next" | "same";
export type Stroke = { beat: number; length: number; wish: Wish; accent: boolean };
export type Figure = Character & { beats: number; hits: string; weight: number };
export type FigureBook = Figure[];

const WISHES: Record<string, Wish> = { ".": "free", R: "root", F: "fifth", f: "below", O: "octave", C: "chord", S: "seventh", N: "next", "=": "same" };

export const strokesOf = (hits: string): Stroke[] =>
  hits.split(" ").map((token) => {
    const [, wish, beat, length, accent] = token.match(/^(.)@([\d.]+):([\d.]+)(!?)$/)!;
    return { wish: WISHES[wish], beat: Number(beat) - 1, length: Number(length), accent: accent === "!" };
  });

const SHORT: FigureBook = [
  { beats: 3, hits: "R@1:1.9 F@3:.9", weight: 4, energy: 0.5 },
  { beats: 3, hits: "R@1:2.8", weight: 3, energy: 0.1 },
  { beats: 3, hits: "R@1:1.4 F@2.5:1.4", weight: 2, energy: 0.6 },
  { beats: 2, hits: "R@1:1.9", weight: 4, energy: 0.2 },
  { beats: 2, hits: "R@1:1.4 F@2.5:.45", weight: 4, energy: 0.6 },
  { beats: 1, hits: "R@1:.92", weight: 1 },
];

export const WALKING: FigureBook = [
  { beats: 4, hits: ".@1:.92 .@2:.92 .@3:.92 .@4:.92", weight: 30, energy: 0.6 },
  { beats: 4, hits: ".@1:1.9 .@3:.92 .@4:.92", weight: 2, energy: 0.3 },
  { beats: 3, hits: ".@1:.92 .@2:.92 .@3:.92", weight: 16, energy: 0.6 },
  { beats: 3, hits: ".@1:1.9 .@3:.92", weight: 4, energy: 0.4 },
  { beats: 3, hits: ".@1:1.4 C@2.5:1.4", weight: 2, out: 0.5, energy: 0.5 },
  { beats: 2, hits: ".@1:.92 .@2:.92", weight: 1 },
  { beats: 1, hits: ".@1:.92", weight: 1 },
];

export const TWO_FEEL: FigureBook = [
  { beats: 4, hits: "R@1:1.9 F@3:1.9", weight: 8, energy: 0.2 },
  { beats: 4, hits: "R@1:1.9 C@3:1.9", weight: 5, energy: 0.2 },
  { beats: 4, hits: "R@1:3.8", weight: 1.5, energy: 0 },
  { beats: 4, hits: "R@1:1.9 C@3:.92 .@4:.92", weight: 6, energy: 0.45 },
  { beats: 4, hits: "R@1:1.9 F@3:1.4 .@4.5:.42", weight: 6, energy: 0.45 },
  { beats: 4, hits: "R@1:1.4 C@2.5:.42 F@3:1.9", weight: 3, energy: 0.5 },
  { beats: 4, hits: "R@1:3.4 .@4.5:.42", weight: 2, out: 0.3, energy: 0.35 },
  { beats: 4, hits: "R@1:1.4 C@2.5:.42 F@3:1.4 .@4.5:.42", weight: 5, out: 0.2, energy: 0.75 },
  { beats: 4, hits: "R@1:1.4 C@2.5:.42 C@3:.92 .@4:.92", weight: 4, out: 0.2, energy: 0.75 },
  { beats: 4, hits: ".@1:.92 .@2:.92 .@3:.92 .@4:.92", weight: 5, out: 0.3, energy: 0.85 },
  { beats: 3, hits: "R@1:2.8", weight: 8, energy: 0.1 },
  { beats: 3, hits: "R@1:1.9 .@3:.92", weight: 5, energy: 0.4 },
  { beats: 3, hits: "R@1:2.4 .@3.5:.42", weight: 2, out: 0.3, energy: 0.4 },
  { beats: 3, hits: "R@1:1.4 F@2.5:1.4", weight: 2, out: 0.4, energy: 0.5 },
  { beats: 2, hits: "R@1:1.9", weight: 5, energy: 0.3 },
  { beats: 2, hits: "R@1:1.4 .@2.5:.42", weight: 3, energy: 0.6 },
  { beats: 1, hits: "R@1:.92", weight: 1 },
];

export const BALLAD: FigureBook = [
  { beats: 4, hits: "R@1:1.9 F@3:1.9", weight: 8, energy: 0.25 },
  { beats: 4, hits: "R@1:1.9 C@3:1.9", weight: 6, energy: 0.25 },
  { beats: 4, hits: "R@1:3.8", weight: 3, energy: 0 },
  { beats: 4, hits: "R@1:1.9 C@3:.92 .@4:.92", weight: 4, energy: 0.5 },
  { beats: 4, hits: "R@1:2.9 .@4:.92", weight: 3, energy: 0.35 },
  { beats: 4, hits: "R@1:1.9 C@3:1.6 .@4.67:.3", weight: 3, energy: 0.5 },
  { beats: 4, hits: "R@1:1.9 O@3:1.9", weight: 2, out: 0.4, energy: 0.4 },
  { beats: 4, hits: "R@1:1.4 C@2.5:.42 C@3:1.4 .@4.5:.42", weight: 3, out: 0.3, energy: 0.8 },
  ...SHORT,
];

export const BOSSA: FigureBook = [
  { beats: 4, hits: "R@1:1.9 F@3:1.9!", weight: 8, energy: 0.1 },
  { beats: 4, hits: "R@1:1.4 F@2.5:.42 F@3:1.4! R@4.5:.42", weight: 10, energy: 0.5 },
  { beats: 4, hits: "R@1:1.9 F@3:1.4! R@4.5:.42", weight: 4, energy: 0.35 },
  { beats: 4, hits: "R@1:1.4 F@2.5:.42 F@3:1.4! .@4.5:.42", weight: 4, out: 0.25, energy: 0.5 },
  { beats: 4, hits: "R@1:1.4 F@2.5:.42 F@3:.92! .@4:.92", weight: 3, out: 0.35, energy: 0.6 },
  { beats: 4, hits: "R@1:1.4 F@2.5:.42 F@3:.92! O@4:.42 .@4.5:.42", weight: 4, out: 0.45, energy: 0.85 },
  { beats: 4, hits: "R@1:1.4 C@2.5:.42 C@3:1.4! .@4.5:.42", weight: 3, out: 0.6, energy: 0.5 },
  ...SHORT,
];

export const SAMBA: FigureBook = [
  { beats: 4, hits: "R@1:.9 f@3:1.4!", weight: 6, energy: 0.15 },
  { beats: 4, hits: "R@1:.8 f@3:1.3! R@4.5:.4", weight: 5, energy: 0.4 },
  { beats: 4, hits: "R@1:.8 R@2.5:.4 f@3:1.3! R@4.5:.4", weight: 8, energy: 0.6 },
  { beats: 4, hits: "R@1:.8 f@2.5:.4 f@3:1.3! .@4.5:.4", weight: 4, out: 0.3, energy: 0.6 },
  { beats: 4, hits: "R@1:.8 O@2:.4 f@2.5:.4 f@3:.9! O@4:.4 .@4.5:.4", weight: 4, out: 0.5, energy: 0.9 },
  ...SHORT,
];

export const TUMBAO: FigureBook = [
  { beats: 4, hits: "F@2.5:1.4 N@4:2.4!", weight: 10, energy: 0.55 },
  { beats: 4, hits: "R@1:1.4 F@2.5:1.4 N@4:.92!", weight: 7, energy: 0.2 },
  { beats: 4, hits: "O@2.5:1.4 N@4:2.4!", weight: 3, out: 0.4, energy: 0.6 },
  { beats: 4, hits: "F@2.5:.92 C@3.5:.42 N@4:2.4!", weight: 4, out: 0.5, energy: 0.8 },
  ...SHORT,
];

export const BOLERO: FigureBook = [
  { beats: 4, hits: "R@1:1.9 F@3:.8 F@4:.8", weight: 7, energy: 0.3 },
  { beats: 4, hits: "R@1:1.9 F@3:.8 O@4:.8", weight: 5, energy: 0.45 },
  { beats: 4, hits: "R@1:1.4 F@2.5:.42 O@3:.8 .@4:.8", weight: 4, out: 0.3, energy: 0.8 },
  { beats: 4, hits: "R@1:1.9 C@3:.8 .@4:.8", weight: 3, out: 0.4, energy: 0.5 },
  ...SHORT,
];

export const SIX_EIGHT: FigureBook = [
  { beats: 4, hits: "R@1:1.2 F@2.33:.6 R@3:1.2 F@4.33:.6", weight: 8, energy: 0.2 },
  { beats: 4, hits: "R@1:.6 F@1.67:.6 O@2.33:.6 R@3:.6 F@3.67:.6 S@4.33:.6", weight: 8, energy: 0.6 },
  { beats: 4, hits: "R@1:.6 F@1.67:.6 O@2.33:.6 S@3:.6 F@3.67:.6 .@4.33:.6", weight: 5, out: 0.4, energy: 0.7 },
  ...SHORT,
];

export const BOOGALOO: FigureBook = [
  { beats: 4, hits: "R@1:1.3 F@2.5:.42 O@4:.8", weight: 6, energy: 0.2 },
  { beats: 4, hits: "R@1:.9 R@2.5:.42 F@4:.42 S@4.5:.42", weight: 8, energy: 0.5 },
  { beats: 4, hits: "R@1:.9 R@2.5:.8 F@3.5:.42 S@4:.42 O@4.5:.42", weight: 6, energy: 0.75 },
  { beats: 4, hits: "R@1:.42 O@1.5:.42 S@2.5:.42 F@3.5:.42 C@4:.42 .@4.5:.42", weight: 4, out: 0.5, energy: 0.85 },
  ...SHORT,
];

export const FUNK: FigureBook = [
  { beats: 4, hits: "R@1:.9 R@2.5:.4 F@3.5:.42", weight: 6, energy: 0.2 },
  { beats: 4, hits: "R@1:.7 R@2.75:.2 F@3:.42 S@3.5:.42", weight: 7, energy: 0.5 },
  { beats: 4, hits: "R@1:.42 R@1.75:.2 R@2.5:.42 S@3.75:.2 O@4:.42", weight: 6, energy: 0.65 },
  { beats: 4, hits: "R@1:.42 O@1.75:.2 S@2.25:.2 F@2.75:.2 R@3.5:.42", weight: 5, out: 0.5, energy: 0.85 },
  ...SHORT,
];

export const ROCK: FigureBook = [
  { beats: 4, hits: "R@1:.46! R@1.5:.46 R@2:.46 R@2.5:.46 R@3:.46! R@3.5:.46 R@4:.46 R@4.5:.46", weight: 7, energy: 0.65 },
  { beats: 4, hits: "R@1:1.4! R@2.5:.46 R@3:1.9", weight: 7, energy: 0.3 },
  { beats: 4, hits: "R@1:1.9 R@3:1.9", weight: 4, energy: 0.1 },
  { beats: 4, hits: "R@1:1.4! R@2.5:.46 R@3:.92 F@4:.46 .@4.5:.42", weight: 5, out: 0.2, energy: 0.5 },
  { beats: 4, hits: "R@1:.46! R@1.5:.46 R@2:.46 R@2.5:.46 R@3:.46! R@3.5:.46 C@4:.46 .@4.5:.42", weight: 5, out: 0.25, energy: 0.75 },
  { beats: 4, hits: "R@1:.92! O@2:.46 S@2.5:.46 F@3:.92 C@4:.46 .@4.5:.42", weight: 3, out: 0.55, energy: 0.65 },
  ...SHORT,
];

export const POP_BALLAD: FigureBook = [
  { beats: 4, hits: "R@1:3.8", weight: 5, energy: 0 },
  { beats: 4, hits: "R@1:2.4 R@3.5:1.3", weight: 5, energy: 0.2 },
  { beats: 4, hits: "R@1:1.4 R@2.5:.46 R@3:1.9", weight: 8, energy: 0.35 },
  { beats: 4, hits: "R@1:1.4 F@2.5:.46 O@3:1.9", weight: 3, out: 0.3, energy: 0.45 },
  { beats: 4, hits: "R@1:1.4 R@2.5:.46 R@3:1.4 .@4.5:.42", weight: 5, out: 0.2, energy: 0.55 },
  { beats: 4, hits: "R@1:1.4 C@2.5:.46 F@3:.92 C@4:.46 .@4.5:.42", weight: 3, out: 0.5, energy: 0.7 },
  ...SHORT,
];

export const SOUL: FigureBook = [
  { beats: 4, hits: "R@1:1.4! R@2.5:.46 F@3:.92 O@4:.8", weight: 6, energy: 0.3 },
  { beats: 4, hits: "R@1:.92! R@2.5:.42 C@3:.42 F@3.5:.42 S@4:.42 .@4.5:.42", weight: 7, out: 0.15, energy: 0.5 },
  { beats: 4, hits: "R@1:.92! C@2:.42 F@2.5:.92 S@3.5:.42 F@4:.42 .@4.5:.42", weight: 5, out: 0.3, energy: 0.6 },
  { beats: 4, hits: "R@1:.7! R@1.75:.2 F@2.5:.42 S@3:.42 O@3.5:.42 F@4:.42 .@4.5:.42", weight: 4, out: 0.5, energy: 0.8 },
  { beats: 4, hits: "R@1:1.9 F@3:1.4 R@4.5:.42", weight: 5, energy: 0.1 },
  ...SHORT,
];

export const SHUFFLE: FigureBook = [
  { beats: 4, hits: "R@1:.92! C@2:.92 F@3:.92 S@4:.92", weight: 8, energy: 0.4 },
  { beats: 4, hits: "R@1:.6! R@1.67:.3 C@2:.6 C@2.67:.3 F@3:.6 F@3.67:.3 C@4:.6 .@4.67:.3", weight: 5, energy: 0.75 },
  { beats: 4, hits: "R@1:.92! R@2:.92 F@3:.92 F@4:.6 .@4.67:.3", weight: 5, energy: 0.3 },
  { beats: 4, hits: "R@1:1.9 F@3:1.9", weight: 4, energy: 0.05 },
  { beats: 4, hits: "R@1:.92! C@2:.92 F@3:.92 .@4:.92", weight: 6, out: 0.3, energy: 0.5 },
  { beats: 4, hits: "R@1:.92! O@2:.6 S@2.67:.3 F@3:.92 C@4:.6 .@4.67:.3", weight: 4, out: 0.5, energy: 0.7 },
  ...SHORT,
];

export const COUNTRY: FigureBook = [
  { beats: 4, hits: "R@1:1.4! F@3:1.4", weight: 12, energy: 0.3 },
  { beats: 4, hits: "R@1:1.4! f@3:1.4", weight: 5, energy: 0.2 },
  { beats: 4, hits: "R@1:1.4! F@3:.92 .@4:.92", weight: 6, out: 0.2, energy: 0.55 },
  { beats: 4, hits: "R@1:.92! C@2:.92 F@3:.92 .@4:.92", weight: 3, out: 0.5, energy: 0.75 },
  ...SHORT,
];

export const REGGAE: FigureBook = [
  { beats: 4, hits: "R@1:.92! R@2.5:.42 C@3:.92 F@4:.8", weight: 6, energy: 0.35 },
  { beats: 4, hits: "R@1:.46! C@1.5:.42 F@2:.92 R@3.5:.42 F@4:.8", weight: 5, out: 0.2, energy: 0.55 },
  { beats: 4, hits: "R@1:1.9! f@3:1.4", weight: 5, energy: 0.1 },
  { beats: 4, hits: "R@1:.42! R@1.5:.42 F@2.5:.42 O@3:.8 F@4:.42 .@4.5:.42", weight: 4, out: 0.45, energy: 0.7 },
  ...SHORT,
];

export const DISCO: FigureBook = [
  { beats: 4, hits: "R@1:.42! O@1.5:.36 R@2:.42 O@2.5:.36 R@3:.42! O@3.5:.36 R@4:.42 O@4.5:.36", weight: 8, energy: 0.65 },
  { beats: 4, hits: "R@1:.92! R@2:.92 R@3:.92 R@4:.92", weight: 5, energy: 0.2 },
  { beats: 4, hits: "R@1:.92! O@2.5:.36 R@3:.46 F@3.5:.42 S@4:.42 .@4.5:.42", weight: 5, out: 0.3, energy: 0.5 },
  { beats: 4, hits: "R@1:.42! O@1.5:.36 S@2:.42 O@2.5:.36 F@3:.42 O@3.5:.36 C@4:.42 .@4.5:.36", weight: 3, out: 0.55, energy: 0.8 },
  ...SHORT,
];

export const TWELVE: FigureBook = [
  { beats: 4, hits: "R@1:1.6! R@2.67:.3 R@3:1.9", weight: 7, energy: 0.35 },
  { beats: 4, hits: "R@1:1.9 F@3:1.9", weight: 6, energy: 0.1 },
  { beats: 4, hits: "R@1:.92! C@2:.92 F@3:.92 C@4:.6 .@4.67:.3", weight: 5, out: 0.2, energy: 0.6 },
  { beats: 4, hits: "R@1:1.6! F@2.67:.3 O@3:.92 F@4:.6 .@4.67:.3", weight: 4, out: 0.4, energy: 0.7 },
  ...SHORT,
];

export const STRAIGHT: FigureBook = [
  { beats: 4, hits: "R@1:3.8", weight: 5, energy: 0.05 },
  { beats: 4, hits: "R@1:2.4 C@3.5:1.4", weight: 5, energy: 0.3 },
  { beats: 4, hits: "R@1:1.4 C@2.5:2.4", weight: 6, energy: 0.35 },
  { beats: 4, hits: "R@1:1.4 F@2.5:1.4 C@4:.92", weight: 7, energy: 0.55 },
  { beats: 4, hits: "R@1:1.4 F@2.5:.92 C@3.5:.92 C@4.5:.42", weight: 5, out: 0.3, energy: 0.85 },
  ...SHORT,
];

export const PEDAL: FigureBook = [
  { beats: 4, hits: "R@1:1.9 R@3:1.9", weight: 6, energy: 0.3 },
  { beats: 4, hits: "R@1:1.4 R@2.5:2.3", weight: 6, energy: 0.4 },
  { beats: 4, hits: "R@1:.9 R@2:.9 R@3:.9 R@4:.9", weight: 5, energy: 0.8 },
  { beats: 3, hits: "R@1:2.8", weight: 5, energy: 0.2 },
  { beats: 3, hits: "R@1:1.4 R@2.5:1.4", weight: 5, energy: 0.6 },
  { beats: 2, hits: "R@1:1.9", weight: 1 },
  { beats: 1, hits: "R@1:.9", weight: 1 },
];
