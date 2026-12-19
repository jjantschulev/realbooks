import { mkdir, readdir } from "node:fs/promises";
import { availableParallelism } from "node:os";
import sharp from "sharp";
import { BOOKS } from "../src/books.ts";

const [source, target] = process.argv.slice(2);
if (!source || !target) throw new Error("usage: convert-pages.ts <jpeg-dir> <png-dir>");

const toPng = (input: string, output: string) =>
  sharp(input)
    .grayscale()
    .linear(255 / 175, (-40 * 255) / 175)
    .png({ palette: true, colours: 4, compressionLevel: 9, effort: 10, dither: 0 })
    .toFile(output);

const jobs: [string, string][] = [];
for (const book of BOOKS) {
  await mkdir(`${target}/${book.id}`, { recursive: true });
  const files = (await readdir(`${source}/${book.source}`)).filter((f) => f.endsWith(".jpeg"));
  if (files.length !== book.pages) throw new Error(`${book.source}: ${files.length} files, expected ${book.pages}`);
  for (let page = 1; page <= book.pages; page++) {
    jobs.push([`${source}/${book.source}/${book.source}-${page}.jpeg`, `${target}/${book.id}/${page}.png`]);
  }
}

sharp.concurrency(1);
let done = 0;
const worker = async () => {
  for (let job = jobs.pop(); job; job = jobs.pop()) {
    await toPng(...job);
    if (++done % 250 === 0) console.log(`${done} pages`);
  }
};
await Promise.all(Array.from({ length: availableParallelism() }, worker));
console.log(`${done} pages converted`);
