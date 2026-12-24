import { NO_CHORD, parseChord } from "../music/chord.ts";
import { nameOf } from "../music/pitch.ts";
import { textShape, type Shape } from "./shapes.ts";
import { measureText } from "./metrics.ts";

const LARGE = 2.8;
export const ALTERNATE = 0.76;
const RAISE = 0.8;
const SMALL = 0.74;

export const pretty = (text: string) => text.replace(/b/g, "♭").replace(/#/g, "♯");
const suffix = (body: string) =>
  pretty(
    body
      .replace("dimMaj7", "o(maj7)")
      .replace(/mMaj(\d+)/, "-(maj$1)")
      .replace(/^m(?!aj)/, "-")
      .replace("dim", "o")
      .replace("aug", "+")
      .replace("69", "6/9")
      .replace(/(sus\d)((?:[b#]\d+)+)/, "$1($2)")
      .replace(/add([b#]?\d+)/g, "(add$1)"),
  );

export type Parens = { open: boolean; close: boolean };
type Piece = { text: string; size: number; rise: number };
export type Look = { parens?: Parens; scale?: number; tone?: string };

const BARE: Parens = { open: false, close: false };

function piecesOf(symbol: string, { parens: { open, close } = BARE, scale = 1 }: Look): Piece[] {
  const chord = symbol === NO_CHORD ? null : parseChord(symbol);
  const large = (text: string): Piece => ({ text, size: LARGE, rise: 0 });
  const inner = chord
    ? [
        large(pretty(nameOf(chord.root))),
        { text: suffix(chord.body), size: LARGE * SMALL, rise: RAISE },
        ...(chord.bass ? [large(`/${pretty(nameOf(chord.bass))}`)] : []),
      ]
    : [{ text: NO_CHORD, size: LARGE * 0.85, rise: 0 }];
  return [...(open ? [large("(")] : []), ...inner, ...(close ? [large(")")] : [])]
    .filter(({ text }) => text)
    .map(({ text, size, rise }) => ({ text, size: size * scale, rise: rise * scale }));
}

export const chordWidth = (symbol: string, look: Look = {}) => piecesOf(symbol, look).reduce((sum, { text, size }) => sum + measureText(text, size).advance, 0);

export function chordShapes(symbol: string, x: number, look: Look = {}): Shape[] {
  let at = x;
  return piecesOf(symbol, look).map(({ text, size, rise }) => {
    const shape = textShape("chord", text, at, -rise, size, look.tone);
    at += measureText(text, size).advance;
    return shape;
  });
}

export const chordLabel = (symbol: string) => piecesOf(symbol, {}).map(({ text }) => text).join("");
