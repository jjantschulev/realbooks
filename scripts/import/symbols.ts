import { MAJOR_KEYS, signature } from "../../src/music/key.ts";
import { readParts, writeParts } from "../../src/music/parts.ts";
import { nameOf, parsePitch, pitchClass } from "../../src/music/pitch.ts";

const WHOLE: [RegExp, string][] = [
  [/^7susadd3$/, "7add11"],
  [/^phryg$/, "7sus4b9"],
  [/^sus24$/, "sus4"],
  [/^2$/, "add9"],
  [/^4$/, "sus4"],
  [/^67$/, "13"],
  [/^7add6$/, "13"],
  [/^add9no3$/, "sus2"],
];

const STEPS: [RegExp, string][] = [
  [/[_()\s]/g, ""],
  [/^(\^|M|maj|Maj|\^7)$/, "maj7"],
  [/^M6/, "6"],
  [/^M7[+]/, "maj7#5"],
  [/^M?69/, "69"],
  [/^M?b5$/, "b5"],
  [/^(oM7|o\^7?|o7M7)/, "dimMaj7"],
  [/^(o7|dim7)/, "dim7"],
  [/^(o|dim)/, "dim"],
  [/^h7?$/, "m7b5"],
  [/^h9$/, "m9b5"],
  [/^(-\^|mM|mMaj|m\^)7?$/, "mMaj7"],
  [/^(-\^|mM(?!aj))/, "mMaj"],
  [/^-/, "m"],
  [/^min/, "m"],
  [/^(\^|M(?=[#b\d]))/, "maj"],
  [/^maj(?=[#b])/, "maj7"],
  [/^m[+]$/, "m#5"],
  [/^[+]7/, "7#5"],
  [/^[+]/, "aug"],
  [/^(\d+)[+]/, "$1#5"],
  [/#4/, "#11"],
  [/add2/, "add9"],
  [/[+]5|5[+]/, "#5"],
  [/add4/, "add11"],
  [/^m7add13$/, "m13"],
  [/^([^s]*?)((?:[#b]\d+)+)sus4?/, "$1sus4$2"],
  [/sus(?![24])/, "sus4"],
  [/^b6/, "addb13"],
  [/b6/, "b13"],
  [/^6#11/, "6#11"],
];

export function bodyOf(quality: string): string {
  const known = WHOLE.find(([shape]) => shape.test(quality));
  const text = known ? known[1] : STEPS.reduce((now, [from, to]) => now.replace(from, to), quality);
  return writeParts(readParts(text));
}

export function powerBody(root: string, key: string): string {
  const { step, alter } = parsePitch(root);
  const altered = signature(key);
  if (altered[step] !== alter) return "";
  const third = pitchClass({ step: (step + 2) % 7, alter: altered[(step + 2) % 7], octave: 4 });
  return (third - pitchClass(parsePitch(root)) + 12) % 12 === 3 ? "m" : "";
}

const plain = (name: string) => MAJOR_KEYS.find((key) => pitchClass(parsePitch(key)) === pitchClass(parsePitch(name)))!;

export function majorKeyOf(tonic: string, minor: boolean): string {
  if (!minor) return plain(tonic);
  const { step, alter } = parsePitch(tonic);
  const target = (pitchClass({ step, alter, octave: 4 }) + 3) % 12;
  return MAJOR_KEYS.find((key) => pitchClass(parsePitch(key)) === target)!;
}

export const withBass = (root: string, body: string, bass?: string) => {
  const isSame = bass && pitchClass(parsePitch(bass)) === pitchClass(parsePitch(root));
  return root + body + (bass && !isSame ? `/${nameOf(parsePitch(bass))}` : "");
};
