import { mkdir, readdir } from "node:fs/promises";
import { availableParallelism } from "node:os";
import sharp from "sharp";
import { BOOKS } from "../src/books.ts";

const WIDTH = 2550;
const LEVELS = [0, 85, 170, 255];

const [source, target] = process.argv.slice(2);
if (!source || !target) throw new Error("usage: convert-pages.ts <jpeg-dir> <png-dir>");

const level = (value: number) => LEVELS[Math.min(LEVELS.length - 1, Math.max(0, Math.round(((value - 40) / 175) * (LEVELS.length - 1))))];

async function toPng(input: string, output: string) {
  const { data, info } = await sharp(input).grayscale().resize(WIDTH, null, { kernel: "lanczos3" }).raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i++) data[i] = level(data[i]);
  await sharp(data, { raw: { width: info.width, height: info.height, channels: 1 } })
    .png({ palette: true, colours: LEVELS.length, compressionLevel: 9, dither: 0 })
    .toFile(output);
}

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
