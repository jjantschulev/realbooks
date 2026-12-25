import type { Voice } from "./phrases.ts";

export type BassTouch = "hammer" | "slide" | "dead";
export type BassNote = { at: number; ticks: number; midi: number; gain: number; touch?: BassTouch };
export type DrumHit = { at: number; voice: Voice; gain: number };
