import metrics from "./metrics.json" with { type: "json" };

export type GlyphName = keyof typeof metrics.glyphs;
type Extent = { advance: number; left: number; top: number; right: number; bottom: number };

const extent = ([advance, left, top, right, bottom]: number[]): Extent => ({ advance, left, top, right, bottom });

const GLYPHS = new Map(Object.entries(metrics.glyphs).map(([name, { code, box }]) => [name, { character: String.fromCodePoint(code), ...extent(box) }]));
const TEXT = new Map(Object.entries(metrics.text).map(([character, box]) => [character, extent(box)]));

export const glyph = (name: GlyphName) => GLYPHS.get(name)!;
export const stemAnchor = (name: "noteheadBlack" | "noteheadHalf", up: boolean) => metrics.glyphs[name][up ? "stemUp" : "stemDown"];

export function measureText(text: string, size: number): Extent {
  let advance = 0;
  let top = 0;
  let bottom = 0;
  for (const character of text) {
    const box = TEXT.get(character) ?? TEXT.get("n")!;
    advance += box.advance;
    top = Math.min(top, box.top);
    bottom = Math.max(bottom, box.bottom);
  }
  return { advance: advance * size, left: 0, top: top * size, right: advance * size, bottom: bottom * size };
}
