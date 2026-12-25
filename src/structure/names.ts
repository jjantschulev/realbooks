import { namesIn, ownBars, tailOf, type Block } from "../music/blocks";

const PLAYS = { intro: "Intro", head: "Head", solo: "Solos", ending: "Ending" };

export const nameOf = ({ play }: Block) => PLAYS[play];

export function detailOf(block: Block, isWritten: boolean): string {
  const tail = tailOf(block);
  if (ownBars(block)) return `${ownBars(block)!.length} Bars`;
  if (tail) return `Last ${tail} Bars`;
  if (block.play === "intro") return "Written";
  if (block.play === "ending") return isWritten ? "Coda" : "Last Chord";
  return namesIn(block)?.join(" ") ?? "Whole Song";
}
