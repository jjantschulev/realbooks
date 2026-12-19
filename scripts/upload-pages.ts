import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { BOOKS } from "../src/books.ts";

const source = process.argv[2];
if (!source) throw new Error("usage: upload-pages.ts <png-dir>");

const entries = BOOKS.flatMap((book) =>
  Array.from({ length: book.pages }, (_, i) => {
    const file = resolve(source, book.id, `${i + 1}.png`);
    if (!existsSync(file)) throw new Error(`Missing ${file}`);
    return { key: `${book.id}/${i + 1}.png`, file };
  }),
);

const CHUNK = 200;
const CHUNK_SECONDS = 60;
const ATTEMPTS = 5;
const manifest = join(tmpdir(), "realbooks-pages.json");
const sleep = (seconds: number) => new Promise((done) => setTimeout(done, seconds * 1000));

for (let start = 0; start < entries.length; start += CHUNK) {
  const pace = sleep(CHUNK_SECONDS);
  writeFileSync(manifest, JSON.stringify(entries.slice(start, start + CHUNK)));
  for (let attempt = 1; ; attempt++) {
    try {
      execFileSync(
        "npx",
        ["wrangler", "r2", "bulk", "put", "realbooks", "--remote", "--force", "--filename", manifest, "--ct", "image/png"],
        { stdio: ["ignore", "ignore", "inherit"], env: { ...process.env, WRANGLER_HIDE_BANNER: "true" } },
      );
      break;
    } catch (error) {
      if (attempt === ATTEMPTS) throw error;
      console.log(`Chunk at ${start} failed, retry ${attempt}`);
      await sleep(CHUNK_SECONDS);
    }
  }
  console.log(`${Math.min(start + CHUNK, entries.length)} of ${entries.length} pages uploaded`);
  await pace;
}
