import type { CreatedSong } from "./api";
import { BOOKS, type Book } from "./books";
import { createdSongs, styleNamed } from "./charts";
import { rowsOf } from "./csv";
import { normalize } from "./search";
import { styleById, type Style } from "./styles";

export type Scan = { song: Song; book: Book; page: number; end: number };
export type Song = { slug: string; title: string; names: string[]; by: string; credit: string; chart?: "melody" | "chords"; scans: Scan[]; style: Style; blues: boolean; rank: number; created?: CreatedSong };
export type Catalog = {
  readonly songs: Song[];
  song(slug: string): Song | undefined;
  scan(bookId: string, page: number): Scan | undefined;
  scanAt(book: Book, page: number): Scan | undefined;
};

const MAX_SCAN_PAGES = 6;

export async function loadCatalog(): Promise<Catalog> {
  const [{ default: index }, { default: details }] = await Promise.all([
    import("../data/master-index.csv?raw"),
    import("../data/songs.csv?raw"),
  ]);
  return buildCatalog(index, details);
}

function buildCatalog(index: string, details: string): Catalog {
  const songs = new Map<string, Song>(
    rowsOf(details).map(([slug, title, also, by, style, blues, rank, chart]) => {
      const names = [title, ...also.split("|")].filter(Boolean).map(normalize);
      return [slug, { slug, title, names, by, credit: normalize(by), chart: (chart || undefined) as Song["chart"], scans: [], style: styleById(style)!, blues: blues === "1", rank: Number(rank) }];
    }),
  );
  const byBook = new Map<string, Scan[]>(BOOKS.map((book) => [book.id, []]));

  for (const [slug, bookId, page] of rowsOf(index)) {
    const song = songs.get(slug)!;
    const book = BOOKS.find(({ id }) => id === bookId)!;
    const scan = { song, book, page: Number(page), end: book.pages };
    song.scans.push(scan);
    byBook.get(bookId)!.push(scan);
  }

  for (const [, scans] of byBook) {
    scans.sort((a, b) => a.page - b.page);
    scans.forEach((scan) => {
      const next = scans.find((other) => other.page > scan.page);
      scan.end = Math.min(next ? next.page - 1 : scan.book.pages, scan.page + MAX_SCAN_PAGES - 1);
    });
  }
  for (const song of songs.values()) song.scans.sort((a, b) => BOOKS.indexOf(a.book) - BOOKS.indexOf(b.book));

  const books = [...songs.values()].sort((a, b) => a.rank - b.rank);
  const created = createdCatalog(books.length + 1);
  return {
    get songs() {
      return [...books, ...created()];
    },
    song: (slug) => songs.get(slug) ?? created().find((song) => song.slug === slug),
    scan: (bookId, page) => byBook.get(bookId)?.find((scan) => scan.page === page),
    scanAt: (book, page) => byBook.get(book.id)!.findLast((scan) => scan.page <= page),
  };
}

function createdCatalog(first: number) {
  let known: CreatedSong[] = [];
  let songs: Song[] = [];
  return () => {
    const now = createdSongs();
    if (JSON.stringify(now) !== JSON.stringify(known)) {
      known = now;
      songs = now.map((created, at) => ({ slug: created.song, title: created.title, names: [normalize(created.title)], by: created.composer, credit: normalize(created.composer), chart: "melody" as const, scans: [], style: styleNamed(created.style), blues: false, rank: first + at, created }));
    }
    return songs;
  };
}
