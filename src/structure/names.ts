import { namesIn, ownBars, soloistsOf, tailOf, type Block, type Soloist } from "../music/blocks";

export const PLAYERS: Record<Soloist, string> = { you: "You", bass: "Bass", drums: "Drums" };
const PLAYS = { intro: "Intro", head: "Head", solo: "Solos", ending: "Ending" };

export function nameOf(block: Block): string {
  const by = soloistsOf(block);
  if (by.length > 1) return block.every ? `Trade ${block.every}s` : "Trade";
  return by[0] === "drums" ? "Drum Solo" : by[0] === "bass" ? "Bass Solo" : PLAYS[block.play];
}

export function detailOf(block: Block, isWritten: boolean): string {
  const tail = tailOf(block);
  if (ownBars(block)) return `${ownBars(block)!.length} Bars`;
  if (tail) return `Last ${tail} Bars`;
  if (block.play === "intro") return "Written";
  if (block.play === "ending") return isWritten ? "Coda" : "Last Chord";
  const names = namesIn(block)?.join(" ");
  const by = soloistsOf(block);
  const players = by.length > 1 ? by.map((each) => PLAYERS[each]).join(", ") : undefined;
  return [players, names].filter(Boolean).join(" · ") || "Whole Song";
}
