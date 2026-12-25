import type { BassSound } from "../band/basses.ts";
import type { Kit, KitSound } from "../band/kits.ts";
import acoustic from "./packs/acoustic.json" with { type: "json" };
import brushes from "./packs/brushes.json" with { type: "json" };
import electric from "./packs/electric.json" with { type: "json" };
import jazz from "./packs/jazz.json" with { type: "json" };
import seventies from "./packs/seventies.json" with { type: "json" };
import sizzle from "./packs/sizzle.json" with { type: "json" };
import type { Take } from "./takes.ts";

export type Pack = { path: string; sounds: Record<string, Take[]> };
type Listing = { file: string; sounds: Record<string, number[][]> };

const open = ({ file, sounds }: Listing): Pack => ({
  path: `/sounds/${file}.mp3`,
  sounds: Object.fromEntries(Object.entries(sounds).map(([name, takes]) => [name, takes.map(([at, seconds, force, level, midi]) => ({ at, seconds, force, level, midi }))])),
});

export const PACKS: Record<KitSound | BassSound, Pack> = {
  jazz: open(jazz),
  brushes: open(brushes),
  sizzle: open(sizzle),
  seventies: open(seventies),
  acoustic: open(acoustic),
  electric: open(electric),
};

export const SOUNDS = Object.values(PACKS).map(({ path }) => path);
export const soundPaths = (kit: Kit, bass: BassSound) => [PACKS[kit.id].path, PACKS[bass].path];
