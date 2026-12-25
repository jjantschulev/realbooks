import type { Hands } from "../band/kits.ts";
import { SOUNDS } from "./touch.ts";

const HANDS = ["snare", "ghost", "cross", "hat", "open", "ride", "bell", "crash", "high", "floor"];
const LEFT = ["snare", "ghost", "cross"];
const HAT = ["hat", "open", "chick"];
const STICKS_ONLY = ["cross", "hat", "open", "bell", "high", "floor"];
const voicesIn = (bits: number) => SOUNDS.filter((_, at) => (bits >> at) & 1);
const count = (voices: string[], among: string[]) => voices.filter((voice) => among.includes(voice)).length;

export const overshoots = (from: number, to: number) => {
  const by = Math.abs(to - from);
  return by > 1 && (by % 12 === 1 || by % 12 === 11);
};

export const isPlayable = (bits: number, hands: Hands) => {
  const voices = voicesIn(bits);
  return count(voices, HANDS) <= 2 && count(voices, LEFT) <= 1 && count(voices, HAT) <= 1 && (hands === "sticks" || !count(voices, STICKS_ONLY));
};
