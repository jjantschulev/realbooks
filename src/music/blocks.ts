import type { Bar } from "./chart.ts";

export const PLAYS = ["intro", "head", "solo", "ending"] as const;

export type Block = {
  play: (typeof PLAYS)[number];
  times?: number;
  over?: string[] | { last: number } | Bar[];
};

export const MOST_TIMES = 99;
export const MOST_OWN_BARS = 64;
const MOST_BLOCKS = 24;
const FIELDS = ["play", "times", "over"];

export const ownBars = ({ over }: Block): Bar[] | undefined => (Array.isArray(over) && typeof over[0] === "object" ? (over as Bar[]) : undefined);
export const namesIn = ({ over }: Block): string[] | undefined => (Array.isArray(over) && typeof over[0] === "string" ? (over as string[]) : undefined);
export const tailOf = ({ over }: Block): number | undefined => (over && !Array.isArray(over) ? over.last : undefined);
export const timesOf = ({ times = 1 }: Block) => times;

const isCount = (value: unknown, least: number, most: number) => Number.isInteger(value) && (value as number) >= least && (value as number) <= most;

function isBlock(value: unknown): value is Block {
  if (typeof value !== "object" || value === null || Object.keys(value).some((field) => !FIELDS.includes(field))) return false;
  const { play, times, over } = value as Block;
  const list = Array.isArray(over) ? (over as unknown[]) : undefined;
  return (
    PLAYS.includes(play) &&
    (times === undefined || isCount(times, 0, MOST_TIMES)) &&
    (over === undefined ||
      (list
        ? list.length > 0 && (list.every((each) => typeof each === "string" && each.length <= 40) || (list.length <= MOST_OWN_BARS && list.every((each) => typeof each === "object" && each !== null)))
        : typeof over === "object" && over !== null && isCount((over as { last: number }).last, 1, MOST_OWN_BARS)))
  );
}

export const isArrangement = (value: unknown): value is Block[] => Array.isArray(value) && value.length > 0 && value.length <= MOST_BLOCKS && value.every(isBlock);
