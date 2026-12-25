import { KITS } from "./band/kits";
import { CLASSIC, DETAILS, type Part, type Touch } from "./band/taste";
import type { Block } from "./music/blocks";
import { savedFolder, savedGroup } from "./saved";
import { flag, group, isRecord, level, oneOf, when, type Schema } from "./schema";
import { createStore } from "./storage";

export const DISPLAY_MODES = ["fit", "fill", "spread"] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];
export const SHEET_MODES = ["fit", "fill", "compare"] as const;
export type SheetMode = (typeof SHEET_MODES)[number];

export const scanDisplay = createStore("settings", 1, group({ mode: oneOf(DISPLAY_MODES, "fit") }));
export const sheetDisplay = createStore("sheet", 1, group({ mode: oneOf(SHEET_MODES, "fit") }));

export const layers = savedGroup("layers", { melody: flag(true), functions: flag(false), tones: flag(false), alternates: flag(false), lyrics: flag(false) });
export type Layers = ReturnType<typeof layers.get>;

const isLevel = (value: unknown): value is number => typeof value === "number" && value >= 0 && value <= 1;
const touch = (part: Part): Schema<Touch> => (value) => {
  const { x, y } = CLASSIC[part];
  const { held, ...spot } = isRecord(value) ? value : {};
  const known = isRecord(held) ? DETAILS[part].flatMap((detail) => (isLevel(held[detail]) ? [[detail, held[detail]]] : [])) : [];
  return { ...group({ x: level(x), y: level(y) })(spot), held: Object.fromEntries(known) };
};

export const bandSettings = savedGroup("band", {
  sound: oneOf(["acoustic", "electric"] as const, "acoustic"),
  bassOn: flag(true),
  drumsOn: flag(true),
  bass: level(0.8),
  drums: level(0.8),
  bassTouch: touch("bass"),
  drumsTouch: touch("drums"),
  swing: when((value): value is number | undefined => isLevel(value), undefined),
  kit: oneOf(["", ...KITS.map(({ id }) => id)], ""),
});

export type Practice = { key?: string; tempo?: number; groove?: string; arrangement?: Block[] };
export const practice = savedFolder("practice", (value) => (isRecord(value) ? (value as Practice) : undefined));

export const practiceOf = (slug: string): Practice => practice.get(slug) ?? {};
export const setPractice = (slug: string, change: Practice) => practice.set(slug, { ...practiceOf(slug), ...change });
