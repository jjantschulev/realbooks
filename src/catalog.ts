import { BOOKS, type Book } from "./books";
import { styleById, type Style } from "./styles";

export type Chart = { song: Song; book: Book; page: number; end: number };
export type Song = { slug: string; title: string; words: string[]; charts: Chart[]; style: Style; blues: boolean; rank: number };
export type Catalog = {
  songs: Song[];
  song(slug: string): Song | undefined;
  chart(bookId: string, page: number): Chart | undefined;
  chartAt(book: Book, page: number): Chart | undefined;
};

const MAX_CHART_PAGES = 6;

export async function loadCatalog(): Promise<Catalog> {
  const [{ default: index }, { default: details }] = await Promise.all([
    import("../data/master-index.csv?raw"),
    import("../data/songs.csv?raw"),
  ]);
  return buildCatalog(index, details);
}

function buildCatalog(index: string, details: string): Catalog {
  const songDetails = new Map(
    parseCsv(details)
      .slice(1)
      .map(([slug, style, blues, rank]) => [slug, { style: styleById(style), blues: blues === "1", rank: Number(rank) }]),
  );
  const songs = new Map<string, Song>();
  const byBook = new Map<string, Chart[]>(BOOKS.map((book) => [book.id, []]));

  for (const [title, bookId, page] of parseCsv(index).slice(1)) {
    const book = BOOKS.find((b) => b.id === bookId);
    if (!book) throw new Error(`Unknown book ${bookId}`);
    const slug = slugify(title);
    const detail = songDetails.get(slug);
    if (!detail?.style) throw new Error(`No details for ${slug}`);
    const song = songs.get(slug) ?? { slug, title, words: normalize(title).split(" "), charts: [], ...detail, style: detail.style };
    songs.set(slug, song);
    const chart = { song, book, page: Number(page), end: book.pages };
    song.charts.push(chart);
    byBook.get(book.id)!.push(chart);
  }

  for (const [, charts] of byBook) {
    charts.sort((a, b) => a.page - b.page);
    charts.forEach((chart) => {
      const next = charts.find((other) => other.page > chart.page);
      chart.end = Math.min(next ? next.page - 1 : chart.book.pages, chart.page + MAX_CHART_PAGES - 1);
    });
  }
  for (const song of songs.values()) song.charts.sort((a, b) => BOOKS.indexOf(a.book) - BOOKS.indexOf(b.book));

  return {
    songs: [...songs.values()].sort((a, b) => a.rank - b.rank),
    song: (slug) => songs.get(slug),
    chart: (bookId, page) => byBook.get(bookId)?.find((chart) => chart.page === page),
    chartAt: (book, page) => byBook.get(book.id)!.findLast((chart) => chart.page <= page),
  };
}

export function search(songs: Song[], query: string, limit = 60): Song[] {
  const tokens = normalize(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return songs;
  const phrase = tokens.join(" ");
  return songs
    .map((song) => ({ song, score: score(song, phrase, tokens) }))
    .filter((match) => match.score > 0)
    .sort((a, b) => b.score - a.score || a.song.rank - b.song.rank)
    .slice(0, limit)
    .map((match) => match.song);
}

function score(song: Song, phrase: string, tokens: string[]) {
  const text = song.words.join(" ");
  const bare = withoutArticle(song.words).join(" ");
  if (text === phrase || bare === phrase) return 100;
  if (text.startsWith(phrase) || bare.startsWith(phrase)) return 90;
  if (tokens.every((token) => song.words.some((word) => word.startsWith(token)))) return 80;
  if (text.includes(phrase)) return 60;
  if (tokens.every((token) => song.words.some((word) => similar(token, word)))) return 40;
  return 0;
}

function similar(token: string, word: string) {
  if (token.length < 3) return word.startsWith(token);
  const allowed = token.length < 6 ? 1 : 2;
  return [token.length - 1, token.length, token.length + 1].some(
    (length) => distance(token, word.slice(0, length)) <= allowed,
  );
}

function distance(a: string, b: string) {
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return previous[b.length];
}

const ARTICLES = new Set(["the", "a", "an"]);
const withoutArticle = (words: string[]) => (ARTICLES.has(words[0]) ? words.slice(1) : words);

export const normalize = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/['’`"]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const slugify = (text: string) => normalize(text).replace(/ /g, "-");

function parseCsv(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') (field += '"'), i++;
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") row.push(field), (field = "");
    else if (char === "\n") row.push(field), rows.push(row), (row = []), (field = "");
    else if (char !== "\r") field += char;
  }
  if (field || row.length) row.push(field), rows.push(row);
  return rows;
}
