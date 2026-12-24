import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { problemsIn, type Chart } from "../src/music/chart.ts";

const FOLDER = "data/charts";
const [direction, where = "--local"] = process.argv.slice(2);

const wrangler = (...args: string[]) => execFileSync("npx", ["wrangler", "d1", "execute", "realbooks", where, "--yes", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const quote = (text: string) => `'${text.replaceAll("'", "''")}'`;

function push() {
  const charts = readdirSync(FOLDER).filter((file) => file.endsWith(".json")).map((file) => JSON.parse(readFileSync(join(FOLDER, file), "utf8")) as Chart);
  const wrong = charts.flatMap((chart) => problemsIn(chart).map((problem) => `${chart.song}: ${problem}`));
  if (wrong.length) throw new Error(wrong.join("\n"));
  const file = join(mkdtempSync(join(tmpdir(), "charts-")), "charts.sql");
  writeFileSync(file, charts.map((chart) =>
    `INSERT INTO charts (song, data) VALUES (${quote(chart.song)}, ${quote(JSON.stringify(chart))}) ON CONFLICT (song) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP WHERE data <> excluded.data;`,
  ).join("\n"));
  wrangler("--file", file);
  console.log(`${charts.length} charts sent to D1 (${where})`);
}

function pull() {
  const [{ results }] = JSON.parse(wrangler("--json", "--command", "SELECT song, data FROM charts")) as [{ results: { song: string; data: string }[] }];
  mkdirSync(FOLDER, { recursive: true });
  for (const { song, data } of results) writeFileSync(join(FOLDER, `${song}.json`), `${JSON.stringify(JSON.parse(data), null, 1)}\n`);
  console.log(`${results.length} charts copied from D1 (${where})`);
}

const actions: Record<string, () => void> = { push, pull };
const action = actions[direction];
if (!action) throw new Error("Use: npm run charts -- push|pull --local|--remote");
action();
