import type { Voice } from "./phrases.ts";

export type Hands = "sticks" | "brushes";
export type Kit = { id: string; name: string; hands: Hands; sounds: Partial<Record<Voice, string>> };

const DRUMS = { kick: "kick", snare: "snare", ghost: "snare-ghost", high: "tom-high", floor: "tom-floor" };
const HATS = { chick: "hihat-pedal", hat: "hihat-closed", open: "hihat-open" };
const CYMBALS = { ride: "ride", bell: "ride-bell", crash: "crash" };
const BRUSHED = { kick: "kick", high: "tom-high", floor: "tom-floor", ride: "ride", bell: "ride", crash: "crash", snare: "slap", ghost: "tap", tap: "tap", slap: "slap", sweep: "sweep-long", swish: "sweep-short" };

const from = (folder: string, sounds: Partial<Record<Voice, string>>): Kit["sounds"] =>
  Object.fromEntries(Object.entries(sounds).map(([voice, sound]) => [voice, `${folder}/${sound}`]));

const JAZZ = from("jazz-kit", { ...DRUMS, ...HATS, ...CYMBALS, cross: "cross-stick" });

export const KITS: Kit[] = [
  { id: "jazz", name: "Jazz", hands: "sticks", sounds: JAZZ },
  { id: "brushes", name: "Brushes", hands: "brushes", sounds: { ...from("brushes", { ...BRUSHED, ...HATS }), cross: JAZZ.cross } },
  { id: "sizzle", name: "Sizzle", hands: "sticks", sounds: from("sizzle-kit", { ...DRUMS, ...HATS, ...CYMBALS, cross: "cross-stick" }) },
  { id: "seventies", name: "70s", hands: "sticks", sounds: { ...JAZZ, ...from("seventies-kit", { ...DRUMS, ...HATS }) } },
];
