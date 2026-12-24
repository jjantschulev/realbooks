import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const work = process.env.REALBOOKS_WORK ?? `${process.env.HOME}/realbooks-work`;
const { problemsIn, lengthOf, isNote } = await import(`${root}/src/music/chart.ts`);
const { MAJOR_KEYS } = await import(`${root}/src/music/key.ts`);
const { transposeChart } = await import(`${root}/src/music/transpose.ts`);
const { playOrder } = await import(`${root}/src/music/timeline.ts`);
const { read, engrave, narrowest } = await import(`${root}/src/sheet/engrave.ts`);
const { alternatesOf } = await import(`${root}/src/sheet/annotate.ts`);
const { toSvg } = await import(`${root}/src/sheet/paint.ts`);
const { overlaps } = await import(`${root}/test/overlaps.ts`);

const song = process.argv[2];
const path = `${root}/data/charts/${song}.json`;
const dir = `${work}/pipeline/work/${song}`;
mkdirSync(dir, { recursive: true });
const chart = JSON.parse(readFileSync(path, "utf8"));
const problems = problemsIn(chart);
if (problems.length) {
  console.log(`${problems.length} PROBLEMS\n` + problems.join("\n"));
  process.exit(1);
}
const reading = read(chart, { alternates: alternatesOf(chart) });
const bumps = new Set();
for (const key of MAJOR_KEYS) for (const width of [60, 100, 130]) {
  const transposed = transposeChart(chart, key);
  const moved = read(transposed, { alternates: alternatesOf(transposed) });
  overlaps(engrave(moved, { width: Math.max(width, narrowest(moved)) })).forEach((hit) => bumps.add(`${key} at width ${width}: ${hit}`));
}
console.log(bumps.size ? `OVERLAPS (report these, they are renderer bugs)\n${[...bumps].slice(0, 8).join("\n")}` : "valid, no overlaps in any key");
console.log("form plays bars:", playOrder(chart).join(" "), "\nlast chorus:", playOrder(chart, { last: true }).join(" "));

const font = (file) => `url(data:font/woff2;base64,${readFileSync(`${root}/node_modules/@vexflow-fonts/${file}`).toString("base64")})`;
const css = `@font-face{font-family:M;src:${font("petaluma/petaluma.woff2")}}@font-face{font-family:S;src:${font("petalumascript/petalumascript.woff2")}}body{margin:0;background:#fff;font:26px sans-serif}svg,img{display:block;width:100%}[data-font=music]{font-family:M}[data-font=script]{font-family:S}.label{background:#ffe9a8;padding:4px 12px}`;
const browser = await chromium.launch();
const shoot = async (html, out, width, height = 600) => {
  const tab = await browser.newPage({ viewport: { width, height } });
  await tab.setContent(`<style>${css}</style>${html}`);
  await tab.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map((image) => image.decode())); });
  await tab.screenshot({ path: out, fullPage: true });
  await tab.close();
};
const page = engrave(reading, { width: 104 });
await shoot(toSvg(page, { x: 3, y: 3 }), `${dir}/chart.png`, 1600);
console.log(`whole chart: ${dir}/chart.png`);

const layoutPath = `${dir}/layout.json`;
if (existsSync(layoutPath)) {
  const layout = JSON.parse(readFileSync(layoutPath, "utf8"));
  const pairs = [];
  let at = 0;
  for (const { page: scan, systems } of layout) {
    const cuts = `${dir}/${scan.replace("/", "-")}`;
    if (!existsSync(`${cuts}/index.json`)) execFileSync("uv", ["run", "-q", "--with", "opencv-python-headless", "--with", "numpy", "python3", `${root}/transcribe/systems.py`, `${work}/png2/${scan}.png`, cuts]);
    systems.forEach((entry, i) => {
      if (!entry) return;
      const bars = Array.isArray(entry) ? entry : Array.from({ length: entry }, () => at++);
      if (Array.isArray(entry)) at = Math.max(at, ...entry.map((bar) => bar + 1));
      pairs.push({ image: `${cuts}/s${i + 1}.png`, bars, name: `${scan} system ${i + 1}` });
    });
  }
  if (at !== chart.bars.length) console.log(`LAYOUT covers ${at} bars, but the chart has ${chart.bars.length}`);
  for (let i = 0; i < pairs.length; i += 2) {
    const html = pairs.slice(i, i + 2).map(({ image, bars, name }) => {
      const line = engrave(reading, { width: Math.max(104, narrowest(reading)), lines: [{ bars, slots: 1 }] });
      const clipped = { ...line, shapes: line.shapes.filter(({ role }) => role !== "credit") };
      const top = Math.min(...clipped.shapes.map(({ box }) => box.top));
      const svg = toSvg({ ...clipped, height: line.height - top }, { x: 3, y: 1 }).replace(/viewBox="(\S+) (\S+) /, (_, x) => `viewBox="${x} ${top - 1} `);
      return `<div class="label">SCAN ${name}</div><img src="data:image/png;base64,${readFileSync(image).toString("base64")}"><div class="label">OURS bars ${bars[0]} to ${bars.at(-1)}</div>${svg}`;
    }).join("");
    const out = `${dir}/compare-${i / 2 + 1}.png`;
    await shoot(html, out, 1600);
    console.log(`compare: ${out}`);
  }
}
await browser.close();
