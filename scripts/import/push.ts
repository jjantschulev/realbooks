import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const where = process.argv[2] ?? "--local";
const LARGEST = 8 * 1024 * 1024;

const quote = (text: string) => `'${text.replaceAll("'", "''")}'`;
const statement = (line: string) =>
  `INSERT INTO charts (song, data, created_at) VALUES (${quote((JSON.parse(line) as { song: string }).song)}, ${quote(line)}, CURRENT_TIMESTAMP)
ON CONFLICT (song) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP
WHERE data <> excluded.data AND created_by IS NULL AND edited_by IS NULL AND data ->> '$.source.page' IS NULL AND NOT EXISTS (SELECT 1 FROM variations WHERE variations.song = charts.song);`;

const parts: string[][] = [[]];
let size = 0;
for (const line of readFileSync("data/imported.jsonl", "utf8").split("\n").filter(Boolean)) {
  if (size > LARGEST) parts.push([]), (size = 0);
  parts.at(-1)!.push(statement(line));
  size += line.length;
}

const folder = mkdtempSync(join(tmpdir(), "imported-"));
parts.forEach((part, at) => {
  const file = join(folder, `${at}.sql`);
  writeFileSync(file, part.join("\n"));
  execFileSync("npx", ["wrangler", "d1", "execute", "realbooks", where, "--yes", "--file", file], { stdio: ["ignore", "ignore", "inherit"] });
  console.log(`${at + 1} of ${parts.length} parts sent (${where})`);
});
