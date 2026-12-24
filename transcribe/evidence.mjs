import { existsSync, readFileSync, writeFileSync } from "node:fs";
const root = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const work = process.env.REALBOOKS_WORK ?? `${process.env.HOME}/realbooks-work`;
const { isNote } = await import(`${root}/src/music/chart.ts`);
const { parseChord } = await import(`${root}/src/music/chord.ts`);
const { parsePitch, staffPosition, pitchClass } = await import(`${root}/src/music/pitch.ts`);
const { playOrder, spansOf } = await import(`${root}/src/music/timeline.ts`);
const { TICKS } = await import(`${root}/src/music/duration.ts`);
const standards = JSON.parse(readFileSync(`${work}/ireal/JazzStandards.json`, "utf8"));
const plain = (text) => text.toLowerCase().replace(/\(.*?\)/g, "").replace(/^the /, "").replace(/, the$/, "").replace(/[^a-z0-9]/g, "");
const position = (pitch) => staffPosition(parsePitch(pitch));

function noteEvidence(song, chart, layout) {
  const lines = [];
  let at = 0;
  let matched = 0;
  let total = 0;
  for (const { page, systems } of layout) {
    const path = `${work}/pipeline/work/${song}/${page.replace("/", "-")}/index.json`;
    const measured = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : [];
    systems.forEach((entry, i) => {
      const bars = Array.isArray(entry) ? entry : Array.from({ length: entry }, () => at++);
      if (Array.isArray(entry)) at = Math.max(at, ...entry.map((bar) => bar + 1));
      const heads = (measured[i]?.heads ?? []).map((text) => { const [x, name] = text.split(":"); return { x: Number(x), name: name.replace(/[o?]/g, ""), sure: !name.includes("?") }; }).map((head) => ({ ...head, y: position(head.name) }));
      const ours = bars.flatMap((bar) => (chart.bars[bar].notes ?? []).flatMap((event, n) => (isNote(event) ? [{ bar, n: n + 1, name: event.pitch, y: position(event.pitch) }] : [])));
      if (!ours.length || !heads.length) return;
      const [m, k] = [ours.length, heads.length];
      const cost = Array.from({ length: m + 1 }, () => new Array(k + 1).fill(Infinity));
      const step = Array.from({ length: m + 1 }, () => new Array(k + 1).fill(""));
      cost[0][0] = 0;
      for (let a = 0; a <= m; a++) for (let b = 0; b <= k; b++) {
        const consider = (value, name) => { if (value < cost[a][b]) { cost[a][b] = value; step[a][b] = name; } };
        if (b && a <= m) consider(cost[a][b - 1] + 0.15, "extra");
        if (a) consider(cost[a - 1][b] + 1.2, "missing");
        if (a && b) consider(cost[a - 1][b - 1] + Math.min(1.1, Math.abs(ours[a - 1].y - heads[b - 1].y) * 0.7), "pair");
      }
      let [a, b] = [m, k];
      total += m;
      const found = [];
      while (a || b) {
        const move = step[a][b];
        if (move === "pair") {
          const [note, head] = [ours[a - 1], heads[b - 1]];
          if (note.y === head.y) matched++;
          else found.push(`bar ${note.bar} note ${note.n}: ours ${note.name}, measured ${head.name}${head.sure ? "" : "?"} (scan ${page} line ${i + 1}, x=${head.x})`);
          a--; b--;
        } else if (move === "missing") { found.push(`bar ${ours[a - 1].bar} note ${ours[a - 1].n}: ours ${ours[a - 1].name}, no head measured (line ${i + 1})`); a--; }
        else b--;
      }
      lines.push(...found.reverse());
    });
  }
  return { summary: `${matched} of ${total} noteheads measured at our pitch`, lines };
}

const expand = ({ Sections, TimeSignature }) => Sections.flatMap(({ MainSegment, Endings, Repeats = 0 }) => {
  const main = MainSegment.Chords.split("|");
  if (Endings) return Endings.flatMap(({ Chords }) => [...main, ...Chords.split("|")]);
  return Array.from({ length: Repeats + 1 }, () => main).flat();
});
const rootOf = (symbol) => { const match = symbol.replace(/[()]/g, "").match(/^([A-G][b#]?)(.*)$/); return match ? { pc: pitchClass(parsePitch(match[1])), body: match[2] } : null; };
const kindOf = (body) => (/^(m7b5|h|ø|m9b5)/.test(body) ? "half-dim" : /^(dim|o)/.test(body) ? "dim" : /^(m|-)(?!aj)/.test(body) ? "minor" : /^(maj|\^|6|$|add|M)/.test(body) ? "major" : "dominant");

function chordEvidence(chart) {
  const found = standards.find(({ Title }) => plain(Title) === plain(chart.title));
  if (!found) return { summary: "not in the iReal dataset", lines: [] };
  const theirs = expand(found).map((bar) => bar.replace(/\([^)]*\)/g, "").split(",").map(rootOf).filter(Boolean));
  const spans = spansOf(chart);
  const order = playOrder(chart);
  const ours = order.map((bar) => ({ bar, chords: spans[bar].filter(({ optional }) => !optional).map(({ symbol }) => ({ ...rootOf(symbol), symbol })) }));
  const same = (a, b, shift) => a && b && (a.pc - b.pc - shift + 24) % 12 === 0;
  const length = Math.min(theirs.length, ours.length);
  const scoreAt = (shift) => ours.slice(0, length).filter(({ chords }, i) => same(chords[0], theirs[i][0], shift)).length;
  const shift = Array.from({ length: 12 }, (_, at) => at).reduce((best, each) => (scoreAt(each) > scoreAt(best) ? each : best), 0);
  const names = ["C", "Db", "D", "Eb", "E", "F", "Gb", "G", "Ab", "A", "Bb", "B"];
  const lines = [];
  ours.slice(0, length).forEach(({ bar, chords }, i) => {
    const other = theirs[i].map(({ pc, body }) => ({ pc: (pc + shift) % 12, body }));
    const key = (list) => list.map(({ pc, body }) => `${pc}${kindOf(body)}`).join(" ");
    if (key(chords) !== key(other)) lines.push(`bar ${bar}: ours ${chords.map(({ symbol }) => symbol).join(" ")} | iReal ${other.map(({ pc, body }) => names[pc] + body).join(" ")}`);
  });
  return { summary: `form ${ours.length} bars, iReal ${theirs.length} bars; ${lines.length} bars differ`, lines };
}

for (const song of process.argv.slice(2)) {
  const chart = JSON.parse(readFileSync(`${root}/data/charts/${song}.json`, "utf8"));
  const layout = JSON.parse(readFileSync(`${work}/pipeline/work/${song}/layout.json`, "utf8"));
  const notes = noteEvidence(song, chart, layout);
  const chords = chordEvidence(chart);
  writeFileSync(`${work}/pipeline/work/${song}/evidence.txt`, [`NOTES ${notes.summary}`, ...notes.lines, "", `CHORDS ${chords.summary}`, ...chords.lines, ""].join("\n"));
  console.log(song.padEnd(34), notes.summary.padEnd(48), `${notes.lines.length} to check`.padEnd(16), chords.summary);
}
