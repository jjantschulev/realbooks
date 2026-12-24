import { glyph, measureText, type GlyphName } from "./metrics.ts";

export type Box = { left: number; top: number; right: number; bottom: number };
export type Role =
  | "staff" | "ledger" | "barline" | "clef" | "signature" | "time" | "head" | "stem" | "beam" | "flag" | "accidental" | "dot" | "rest" | "tie" | "tuplet"
  | "mark" | "chord" | "section" | "volta" | "roadmap" | "text" | "numeral" | "lyric" | "link";
type Ink = { kind: "glyph"; name: GlyphName; scale: number } | { kind: "text"; text: string; size: number } | { kind: "path"; path: string };
export type Shape = { role: Role; box: Box; x: number; y: number; ink: Ink; tone?: string; spot?: string };

const n = (value: number) => Number(value.toFixed(3));

export function glyphShape(role: Role, name: GlyphName, x: number, y: number, { scale = 1, tone }: { scale?: number; tone?: string } = {}): Shape {
  const { left, top, right, bottom } = glyph(name);
  return { role, x, y, tone, ink: { kind: "glyph", name, scale }, box: { left: x + left * scale, top: y + top * scale, right: x + right * scale, bottom: y + bottom * scale } };
}

export function textShape(role: Role, text: string, x: number, y: number, size: number, tone?: string): Shape {
  const { advance, top, bottom } = measureText(text, size);
  return { role, x, y, tone, ink: { kind: "text", text, size }, box: { left: x, top: y + top, right: x + advance, bottom: y + bottom } };
}

export function polygon(role: Role, points: [number, number][], tone?: string): Shape {
  const xs = points.map(([x]) => x);
  const ys = points.map(([, y]) => y);
  const path = `M${points.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}Z`;
  return { role, x: 0, y: 0, tone, ink: { kind: "path", path }, box: { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) } };
}

export function bar(role: Role, left: number, top: number, right: number, bottom: number, tone?: string): Shape {
  return polygon(role, [[left, top], [right, top], [right, bottom], [left, bottom]], tone);
}

export function frame(role: Role, { left, top, right, bottom }: Box, thickness: number): Shape {
  const outer = `M${n(left)} ${n(top)}H${n(right)}V${n(bottom)}H${n(left)}Z`;
  const inner = `M${n(left + thickness)} ${n(top + thickness)}V${n(bottom - thickness)}H${n(right - thickness)}V${n(top + thickness)}Z`;
  return { role, x: 0, y: 0, ink: { kind: "path", path: outer + inner }, box: { left, top, right, bottom } };
}

export function arc(role: Role, from: [number, number], to: [number, number], height: number, thickness: number, tone?: string): Shape {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const third = (x2 - x1) / 4;
  const curve = (h: number, start: [number, number], end: [number, number], sign: number) =>
    `${n(start[0] + third * sign)} ${n(start[1] + h)} ${n(end[0] - third * sign)} ${n(end[1] + h)} ${n(end[0])} ${n(end[1])}`;
  const outer = height * 1.333;
  const inner = outer - Math.sign(height) * thickness * 1.333;
  const path = `M${n(x1)} ${n(y1)}C${curve(outer, from, to, 1)}C${curve(inner, to, from, -1)}Z`;
  const top = Math.min(y1, y2) + Math.min(0, height);
  const bottom = Math.max(y1, y2) + Math.max(0, height);
  return { role, x: 0, y: 0, tone, ink: { kind: "path", path }, box: { left: x1, top, right: x2, bottom } };
}

export const around = (shapes: Shape[]): Box => ({
  left: Math.min(...shapes.map(({ box }) => box.left)), top: Math.min(...shapes.map(({ box }) => box.top)),
  right: Math.max(...shapes.map(({ box }) => box.right)), bottom: Math.max(...shapes.map(({ box }) => box.bottom)),
});

export function spotsOf(shapes: Shape[]): Map<string, Box> {
  const spots = Map.groupBy(shapes.filter(({ spot }) => spot !== undefined), ({ spot }) => spot!);
  return new Map([...spots].map(([spot, drawn]) => [spot, around(drawn)]));
}

export function shift(shape: Shape, dx: number, dy: number): Shape {
  const { left, top, right, bottom } = shape.box;
  return { ...shape, x: shape.x + dx, y: shape.y + dy, box: { left: left + dx, top: top + dy, right: right + dx, bottom: bottom + dy } };
}
