import assert from "node:assert/strict";
import { test } from "node:test";
import { FIRST } from "../src/duo/net.ts";
import { brain, played, styleOf } from "./performing.ts";
import { CYCLE, MINOR, RHYTHM } from "./tunes.ts";

const KICK = 1;
const SPAN = 16;
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

function togetherness(groove: string, tempo: number): number {
  let heard = 0;
  let chance = 0;
  for (const chart of [CYCLE, MINOR, RHYTHM])
    for (const seed of [1, 2, 3, 4]) {
      const bars = played({ chart, style: { ...styleOf(groove), tempo }, seed, blocks: [{ play: "solo", times: 3 }] }).flatMap(({ passage }) => passage.said);
      const kicks = bars.map(({ played }) => played.flatMap(({ drums }) => drums.map((combo) => brain().net.combos[combo] & KICK)));
      const plucks = bars.map(({ played }) => played.flatMap(({ bass }) => bass.map((token) => Number(token >= FIRST))));
      for (let from = 0; from + SPAN <= bars.length; from += SPAN) {
        const [kick, pluck] = [kicks, plucks].map((lines) => lines.slice(from, from + SPAN));
        heard += sum(kick.flatMap((line, bar) => line.map((hit, step) => hit * pluck[bar][step])));
        chance += sum(kick[0].map((_, step) => (sum(kick.map((line) => line[step])) * sum(pluck.map((line) => line[step]))) / SPAN));
      }
    }
  return heard / chance;
}

for (const { groove, tempo } of [{ groove: "latin", tempo: 180 }, { groove: "funk", tempo: 100 }, { groove: "rock", tempo: 120 }])
  test(`${groove}: the kick meets the bass at least as often as by chance`, () => {
    const more = togetherness(groove, tempo);
    assert.ok(more >= 1, `they meet ${more.toFixed(3)} times as often as by chance`);
  });
