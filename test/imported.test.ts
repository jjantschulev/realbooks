import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { hasNotes, problemsIn, type Chart } from "../src/music/chart.ts";
import { MAJOR_KEYS } from "../src/music/key.ts";
import { transposeChart } from "../src/music/transpose.ts";
import { annotate } from "../src/sheet/annotate.ts";
import { engrave, narrowest, read, readChords } from "../src/sheet/engrave.ts";
import { withOrderedEndings } from "../scripts/import/endings.ts";
import { withDirections } from "../scripts/import/directions.ts";
import { crowded, overlaps } from "./overlaps.ts";

const FILE = "data/imported.jsonl";
const WIDTHS = [58, 100];
const [shard, shards] = (process.env.SHARD ?? "0/1").split("/").map(Number);
const lines = existsSync(FILE) ? readFileSync(FILE, "utf8").split("\n").filter(Boolean) : [];

test("endings count up from one, and an ending without a first one is not an ending", () => {
  const endings = (...numbers: (number | undefined)[]) => withOrderedEndings(numbers.map((ending) => ({ ...(ending && { ending }) }))).map(({ ending }) => ending ?? 0);
  assert.deepEqual(endings(undefined, 1, 1, 2), [0, 1, 1, 2]);
  assert.deepEqual(endings(undefined, 1, 3), [0, 1, 2]);
  assert.deepEqual(endings(2, undefined, 1, 2), [0, 0, 1, 2]);
});

test("a chart keeps playing directions and drops other words", () => {
  const texts = ["Vamp and fade", "4x", "(Solo)", "oh how I miss my baby", "solo · la la la", "www.example.com"].map((text) => withDirections([{ text }])[0].text);
  assert.deepEqual(texts, ["Vamp and fade", "4x", "Solo", undefined, "solo", undefined]);
});

test("every imported chart is valid and prints without overlaps in its own key and one other", () => {
  const faults: string[] = [];
  lines.forEach((line, at) => {
    if (at % shards !== shard) return;
    const chart = JSON.parse(line) as Chart;
    faults.push(...problemsIn(chart).map((problem) => `${chart.song}: ${problem}`));
    for (const key of [chart.key, MAJOR_KEYS[at % MAJOR_KEYS.length]]) {
      const moved = transposeChart(chart, key);
      const reading = (hasNotes(chart) ? read : readChords)(moved, annotate(moved));
      for (const width of WIDTHS.map((each) => Math.max(each, narrowest(reading)))) {
        const page = engrave(reading, { width });
        const right = Math.max(...page.shapes.map(({ box }) => box.right));
        const wrong = [...overlaps(page), ...crowded(page), ...(right > width + 0.3 ? [`ink ends at ${right.toFixed(1)}`] : [])];
        if (wrong.length) faults.push(`${chart.song} in ${key} at width ${width}: ${JSON.stringify(wrong[0])}`);
      }
    }
  });
  assert.equal(faults.length, 0, `${faults.length} faults\n${faults.slice(0, 40).join("\n")}`);
});
