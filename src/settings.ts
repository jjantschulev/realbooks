import { createStore } from "./storage";

export const DISPLAY_MODES = ["fit", "fill", "spread"] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];
export const SHEET_MODES = ["fit", "fill", "compare"] as const;
export type SheetMode = (typeof SHEET_MODES)[number];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isVolume = (value: unknown) => typeof value === "number" && value >= 0 && value <= 1;

export const settings = createStore<{ mode: DisplayMode }>("settings", 1, { mode: "fit" }, (value): value is { mode: DisplayMode } => isRecord(value) && DISPLAY_MODES.includes(value.mode as DisplayMode));

export type SheetSettings = { mode: SheetMode; functions: boolean; tones: boolean };
export const sheetSettings = createStore<SheetSettings>("sheet", 1, { mode: "fit", functions: false, tones: false }, (value): value is SheetSettings =>
  isRecord(value) && SHEET_MODES.includes(value.mode as SheetMode) && typeof value.functions === "boolean" && typeof value.tones === "boolean");

export type BandSettings = { sound: "acoustic" | "electric"; bassOn: boolean; drumsOn: boolean; bass: number; drums: number; adventure: number; choruses: number };
export const bandSettings = createStore<BandSettings>("band", 1, { sound: "acoustic", bassOn: true, drumsOn: true, bass: 0.8, drums: 0.8, adventure: 0.4, choruses: 0 }, (value): value is BandSettings =>
  isRecord(value) && ["acoustic", "electric"].includes(value.sound as string) && typeof value.bassOn === "boolean" && typeof value.drumsOn === "boolean" &&
  isVolume(value.bass) && isVolume(value.drums) && isVolume(value.adventure) && Number.isInteger(value.choruses));

export type Practice = { key?: string; tempo?: number; groove?: string };
export const practice = createStore<Record<string, Practice>>("practice", 1, {}, (value): value is Record<string, Practice> => isRecord(value) && Object.values(value).every(isRecord));

export const practiceOf = (slug: string): Practice => practice.get()[slug] ?? {};
export const setPractice = (slug: string, change: Practice) => practice.update((all) => ({ ...all, [slug]: { ...all[slug], ...change } }));
