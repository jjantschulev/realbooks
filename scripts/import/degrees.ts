import { settle, writeParts, type Part } from "../../src/music/parts.ts";
import { parsePitch, nameOf, simplify, transposePitch } from "../../src/music/pitch.ts";
import { powerBody, withBass } from "./symbols.ts";

const SHORTHANDS: Record<string, string> = {
  maj: "3 5", min: "b3 5", dim: "b3 b5", aug: "3 #5", "5": "5", "1": "",
  maj7: "3 5 7", min7: "b3 5 b7", "7": "3 5 b7", minmaj7: "b3 5 7", hdim: "b3 b5 b7", hdim7: "b3 b5 b7", dim7: "b3 b5 bb7",
  maj6: "3 5 6", min6: "b3 5 6", "6": "3 5 6", "9": "3 5 b7 9", maj9: "3 5 7 9", min9: "b3 5 b7 9",
  "11": "5 b7 9 11", min11: "b3 5 b7 9 11", maj11: "3 5 7 9", "13": "3 5 b7 9 13", min13: "b3 5 b7 9 13", maj13: "3 5 7 9 13",
  sus4: "4 5", sus2: "2 5",
};

const SPELLED: Record<string, Part> = { "7": "maj7", bb7: "6", "#13": "b7" };
const isThird = (degree: string) => degree === "3" || degree === "b3";

function partsOf(degrees: string[]): Part[] {
  const hasThird = degrees.some(isThird);
  const hasSeventh = degrees.some((degree) => degree === "b7" || degree === "7");
  const parts = degrees.map((degree): Part => {
    if (degree === "4" || degree === "11") return hasThird ? "11" : "sus4";
    if (degree === "2") return hasThird || degrees.includes("4") ? "9" : "sus2";
    if (degree === "6" && hasSeventh) return "13";
    return SPELLED[degree] ?? (degree as Part);
  });
  const seventh = degrees.includes("b7") ? "b7" : undefined;
  return settle([...(seventh ? [seventh as Part] : []), ...parts]);
}

export function chordFrom(root: string, degrees: string[], key: string, bass?: string): string {
  const isOpen = !degrees.some((degree) => !["1", "5"].includes(degree));
  return withBass(root, isOpen ? powerBody(root, key) : writeParts(partsOf(degrees)), bass);
}

const STEPS: Record<string, number> = { "1": 0, "2": 2, "3": 4, "4": 5, "5": 7, "6": 9, "7": 11 };

function bassAt(root: string, degree: string): string {
  const [, signs, number] = degree.match(/^([#b]*)(\d+)$/)!;
  const step = (Number(number) - 1) % 7;
  const alter = [...signs].reduce((sum, sign) => sum + (sign === "#" ? 1 : -1), 0);
  return nameOf(simplify(transposePitch(parsePitch(root), { steps: step, semitones: STEPS[step + 1] + alter })));
}

const HARTE = /^([A-G](?:bb|##|[#b])?)(?::([a-z0-9]*)(?:\(([^)]*)\))?)?(?:\/(.+))?$/;

export function harte(text: string, key: string): string {
  const match = text.match(HARTE);
  if (!match) throw new Error(`"${text}" is not a chord`);
  const [, root, shorthand = "maj", list = "", bass] = match;
  const base = SHORTHANDS[shorthand || "1"];
  if (base === undefined) throw new Error(`"${shorthand}" is not a chord quality`);
  const changes = list.split(",").filter(Boolean).map((degree) => degree.replace("s", "#"));
  const without = changes.filter((degree) => degree.startsWith("*")).map((degree) => degree.slice(1));
  const degrees = [...base.split(" ").filter((degree) => degree && !without.includes(degree)), ...changes.filter((degree) => !degree.startsWith("*"))];
  return chordFrom(root, degrees, key, bass && (/^[A-G]/.test(bass) ? bass : bassAt(root, bass)));
}
