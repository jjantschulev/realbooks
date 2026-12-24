import type { Chart } from "./music/chart.ts";
import type { SharedVariation } from "./music/variation.ts";

export type Person = { name: string; picture: string | null };
export type CreatedSong = { song: string; title: string; composer: string; style: string; author: Person; mine: boolean };
export type SongList = { songs: Record<string, string>; created: CreatedSong[] };
export type SongFile = { chart: Chart; version: string | null; author: Person | null; editor: Person | null; editable: boolean; lyrics: string; variations: SharedVariation[] };
export type SentSong = { chart: Chart; version: string | null };
