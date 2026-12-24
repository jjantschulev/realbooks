import type { Page } from "../src/sheet/engrave.ts";
import type { Role, Shape } from "../src/sheet/shapes.ts";

const NOTE_PARTS: Role[] = ["head", "stem", "beam", "flag", "ledger", "dot"];
const SOLID: Role[] = ["accidental", "head", "rest", "barline", "clef", "signature", "time", "dot"];
const APART: Role[] = ["chord", "section", "volta", "roadmap", "text", "numeral", "lyric", "credit", "tuplet", "mark"];
const EVERYTHING: Role[] = [...NOTE_PARTS, ...SOLID, ...APART];

const against = (role: Role): Role[] => {
  if (role === "accidental") return ["accidental", "head", "rest", "barline", "clef", "signature", "dot", "beam", "stem"];
  if (role === "head") return ["head", "rest", "barline", "clef", "signature"];
  if (role === "rest") return ["rest", "barline", "clef", "signature", "beam", "stem"];
  if (role === "time") return EVERYTHING;
  if (role === "tie") return ["chord", "volta", "section", "numeral"];
  if (APART.includes(role)) return EVERYTHING;
  return [];
};
const SLACK: Partial<Record<Role, number>> = { chord: 0.12, tuplet: 0.12, volta: 0.05 };

export function overlaps({ shapes }: Page): string[] {
  const found: string[] = [];
  const checked = shapes.filter(({ role }) => role !== "staff");
  const byLeft = [...checked].sort((a, b) => a.box.left - b.box.left);
  const collide = (one: Shape, two: Shape) => {
    const [a, b] = [{ ...one, box: narrowed(one, two) }, { ...two, box: narrowed(two, one) }];
    const slack = Math.max(SLACK[a.role] ?? 0.04, SLACK[b.role] ?? 0.04);
    return a.box.left < b.box.right - slack && b.box.left < a.box.right - slack && a.box.top < b.box.bottom - slack && b.box.top < a.box.bottom - slack;
  };
  byLeft.forEach((a, i) => {
    for (let j = i + 1; j < byLeft.length && byLeft[j].box.left < a.box.right; j++) {
      const b = byLeft[j];
      if (!against(a.role).includes(b.role) && !against(b.role).includes(a.role)) continue;
      if (["volta", "section"].includes(a.role) && a.role === b.role) continue;
      if (collide(a, b)) found.push(`${describe(a)} hits ${describe(b)}`);
    }
  });
  return found;
}

const ASIDE: Partial<Record<Role, number>> = { numeral: 0.8, lyric: 0.35, chord: 2 };
export function crowded({ shapes }: Page): string[] {
  const words = shapes.filter(({ role }) => role in ASIDE);
  return words.filter(({ role }) => role !== "chord").flatMap((label) =>
    words
      .filter((word) => {
        const beside = word.box.top < label.box.bottom && label.box.top < word.box.bottom;
        const gap = Math.max(word.box.left - label.box.right, label.box.left - word.box.right);
        return word !== label && beside && gap < ASIDE[word.role]!;
      })
      .map((word) => `${describe(label)} is too close to ${describe(word)}`),
  );
}

function narrowed(beam: Shape, other: Shape) {
  if (beam.role !== "beam" || beam.ink.kind !== "path") return beam.box;
  const numbers = beam.ink.path.match(/-?[\d.]+/g)!.map(Number);
  const [x1, y1, x2, y2] = numbers;
  const thickness = numbers[7] - y1;
  const at = (x: number) => beam.y + y1 + ((Math.max(x1, Math.min(x2, x)) - x1) / (x2 - x1)) * (y2 - y1);
  const edges = [at(other.box.left), at(other.box.right)].flatMap((y) => [y, y + thickness]);
  return { ...beam.box, top: Math.min(...edges), bottom: Math.max(...edges) };
}

const describe = ({ role, ink, box }: Shape) =>
  `${role}${ink.kind === "text" ? ` "${ink.text}"` : ink.kind === "glyph" ? ` ${ink.name}` : ""} at ${box.left.toFixed(1)},${box.top.toFixed(1)}`;
