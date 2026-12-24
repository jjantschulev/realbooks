import { NO_CHORD, parseChord } from "../music/chord.ts";
import { nameOf } from "../music/pitch.ts";
import { textShape, type Shape } from "./shapes.ts";
import { measureText } from "./metrics.ts";

export const CHORD_SIZE = 2.8;
const RAISE = 0.8;
const SMALL = 0.74;

const pretty = (text: string) => text.replace(/b/g, "♭").replace(/#/g, "♯");
const suffix = (body: string) =>
  pretty(
    body
      .replace("mMaj7", "-(maj7)")
      .replace(/^m(?!aj)/, "-")
      .replace("dim", "o")
      .replace("aug", "+")
      .replace("69", "6/9")
      .replace(/add(\d+)/, "(add$1)"),
  );

export type Parens = { open: boolean; close: boolean };
type Piece = { text: string; size: number; rise: number };

function piecesOf(symbol: string, { open, close }: Parens): Piece[] {
  const chord = symbol === NO_CHORD ? null : parseChord(symbol);
  const large = (text: string): Piece => ({ text, size: CHORD_SIZE, rise: 0 });
  const inner = chord
    ? [
        large(pretty(nameOf(chord.root))),
        { text: suffix(chord.body), size: CHORD_SIZE * SMALL, rise: RAISE },
        ...(chord.bass ? [large(`/${pretty(nameOf(chord.bass))}`)] : []),
      ]
    : [{ text: NO_CHORD, size: CHORD_SIZE * 0.85, rise: 0 }];
  return [...(open ? [large("(")] : []), ...inner, ...(close ? [large(")")] : [])].filter(({ text }) => text);
}

export const chordWidth = (symbol: string, parens: Parens) => piecesOf(symbol, parens).reduce((sum, { text, size }) => sum + measureText(text, size).advance, 0);

export function chordShapes(symbol: string, parens: Parens, x: number, baseline: number, tone?: string): Shape[] {
  let at = x;
  return piecesOf(symbol, parens).map(({ text, size, rise }) => {
    const shape = textShape("chord", text, at, baseline - rise, size, tone);
    at += measureText(text, size).advance;
    return shape;
  });
}

export const chordLabel = (symbol: string) => piecesOf(symbol, { open: false, close: false }).map(({ text }) => text).join("");
