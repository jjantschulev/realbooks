export const SEMITONES = {
  b3: 3, "3": 4, sus2: 2, sus4: 5,
  b5: 6, "5": 7, "#5": 8,
  "6": 9, b7: 10, maj7: 11,
  b9: 1, "9": 2, "#9": 3,
  "11": 5, "#11": 6,
  b13: 8, "13": 9,
} as const;

export type Part = keyof typeof SEMITONES;

const THIRDS: Part[] = ["b3", "3", "sus2", "sus4"];
const FIFTHS: Part[] = ["b5", "5", "#5"];
const SEVENTHS: Part[] = ["6", "b7", "maj7"];
const NINTHS: Part[] = ["b9", "9", "#9"];
const ELEVENTHS: Part[] = ["11", "#11"];
const THIRTEENTHS: Part[] = ["b13", "13"];
export const GROUPS = [THIRDS, FIFTHS, SEVENTHS, NINTHS, ELEVENTHS, THIRTEENTHS];
export const ALTERATIONS: Part[] = ["b9", "#9", "#11", "b13"];

const ORDER = GROUPS.flat();
const CORE = [...THIRDS, ...FIFTHS, ...SEVENTHS];
export const isCore = (part: Part) => CORE.includes(part);

const holds = (parts: Part[], ...wanted: Part[]) => wanted.every((part) => parts.includes(part));
const oneOf = (parts: Part[], group: Part[]) => parts.find((part) => group.includes(part));
const canMeet = (one: Part, two: Part) => one !== two && [one, two].every((part) => part === "b9" || part === "#9");
export const isAltered = (parts: Part[]) => holds(parts, "3", "b7", ...ALTERATIONS);

export function settle(parts: Part[]): Part[] {
  const third = oneOf(parts, THIRDS) ?? "3";
  const seventh = oneOf(parts, SEVENTHS) ?? (parts.includes("13") ? "6" : undefined);
  const fifth = isAltered([third, ...parts]) ? undefined : (oneOf(parts, FIFTHS) ?? "5");
  const core = [third, fifth, seventh].filter((part) => part !== undefined);
  const free = parts.filter((part) => !isCore(part) && !core.some((each) => SEMITONES[each] === SEMITONES[part]));
  return ORDER.filter((part) => core.includes(part) || free.includes(part));
}

function add(parts: Part[], part: Part): Part[] {
  const group = GROUPS.find((each) => each.includes(part))!;
  return settle([...parts.filter((each) => !group.includes(each) || canMeet(each, part)), part]);
}

export const canAdd = (parts: Part[], part: Part) => add(parts, part).includes(part);

export function toggle(parts: Part[], part: Part): Part[] {
  if (parts.includes(part)) return settle(parts.filter((each) => each !== part));
  const isStacked = (part === "11" || part === "13") && !oneOf(parts, NINTHS);
  return add(isStacked ? add(parts, "9") : parts, part);
}

export const toggleAltered = (parts: Part[]) => settle(isAltered(parts) ? parts.filter(isCore) : ["3", "b7", ...ALTERATIONS]);

const TRIADS: Record<string, [triad: Part[], seventh: Part]> = {
  "": [["3", "5"], "b7"],
  m: [["b3", "5"], "b7"],
  maj: [["3", "5"], "maj7"],
  mMaj: [["b3", "5"], "maj7"],
  dim: [["b3", "b5"], "6"],
  dimMaj: [["b3", "b5"], "maj7"],
  aug: [["3", "#5"], "b7"],
};
const STACKS: Record<string, Part[]> = { "7": [], "9": ["9"], "11": ["9", "11"], "13": ["9", "13"] };
const SIXTHS: Record<string, Part[]> = { "": [], "6": ["6"], "69": ["6", "9"] };

const SHAPE = /^(dimMaj|mMaj|maj|dim|aug|m|)(69|6|7|9|11|13|)/;
const CHANGE = /^(?:sus([24]?)|(alt)|\(?([b#]5)\)?|(?:add)?([b#]9|#11|b13)|add(9|11|13))/;

export function readParts(body: string): Part[] {
  const [shape, quality, number] = body.match(SHAPE)!;
  const [triad, seventh] = TRIADS[quality];
  let parts = settle([...triad, ...(number in STACKS ? [seventh, ...STACKS[number]] : SIXTHS[number])]);
  let rest = body.slice(shape.length);
  while (rest) {
    const change = rest.match(CHANGE);
    if (!change) throw new Error(`unknown part "${rest}"`);
    const [text, sus, alt, fifth, altered, added] = change;
    if (alt) parts = settle([...parts.filter(isCore), ...ALTERATIONS]);
    else parts = add(parts, (sus !== undefined ? `sus${sus || 4}` : (fifth ?? altered ?? added)) as Part);
    rest = rest.slice(text.length);
  }
  return parts;
}

export function writeParts(parts: Part[]): string {
  if (isAltered(parts)) return "7alt";
  const third = oneOf(parts, THIRDS)!;
  const fifth = oneOf(parts, FIFTHS)!;
  const seventh = oneOf(parts, SEVENTHS);
  const extensions = parts.filter((part) => !isCore(part));

  const isDiminished = third === "b3" && fifth === "b5" && seventh !== "b7";
  const isAugmented = third === "3" && fifth === "#5" && !seventh;
  const isStacked = !isDiminished && (seventh === "b7" || seventh === "maj7");
  const top = isStacked && oneOf(parts, NINTHS) ? (["13", "11"] as const).find((part) => parts.includes(part)) : undefined;
  const isSixNine = !isDiminished && seventh === "6" && parts.includes("9");

  const name = [
    isDiminished ? "dim" : isAugmented ? "aug" : third === "b3" ? "m" : "",
    seventh === "maj7" ? (third === "b3" ? "Maj" : "maj") : "",
    isStacked ? (top ?? (parts.includes("9") ? "9" : "7")) : isDiminished ? (seventh ? "7" : "") : seventh ? (isSixNine ? "69" : "6") : "",
  ].join("");
  const sus = third.startsWith("sus") ? third : "";
  const bend = isDiminished || isAugmented || fifth === "5" ? "" : name + sus ? fifth : `(${fifth})`;
  const spoken: Part[] = [...(isStacked || isSixNine ? (["9"] as const) : []), ...(top ? [top] : [])];
  const rest = extensions.filter((part) => !spoken.includes(part)).map((part) => (ALTERATIONS.includes(part) && seventh && !isDiminished ? part : `add${part}`));
  return [name, sus, bend, ...rest].join("");
}
