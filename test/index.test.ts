import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { BOOKS } from "../src/books.ts";
import { rowsOf } from "../src/csv.ts";
import { normalize, search } from "../src/search.ts";
import { isCreatedId } from "../src/music/edit/song.ts";
import { STYLES } from "../src/styles.ts";

const read = (file: string) => rowsOf(readFileSync(`data/${file}`, "utf8"));
const songs = read("songs.csv").map(([slug, title, also, by, style, , rank, chart]) => ({ slug, title, names: [title, ...also.split("|")].filter(Boolean).map(normalize), credit: normalize(by), style, rank: Number(rank), chart }));
const pages = read("master-index.csv");

test("a song is listed once, whatever a book calls it", () => {
  const owners = new Map<string, string>();
  for (const { slug, names } of songs) {
    for (const name of names) {
      const key = name.replace(/^(the|a|an) /, "").replaceAll(" ", "");
      assert.equal(owners.get(key) ?? slug, slug, `"${name}" names two songs`);
      owners.set(key, slug);
    }
  }
});

test("every song has a style, its own rank, and a chart or a page", () => {
  const paged = new Set(pages.map(([slug]) => slug));
  assert.deepEqual(songs.map(({ rank }) => rank).sort((a, b) => a - b), songs.map((_, at) => at + 1));
  for (const { slug, style, chart } of songs) assert.ok((["melody", "chords"].includes(chart) || paged.has(slug)) && !isCreatedId(slug) && STYLES.some(({ id }) => id === style), slug);
});

test("every page belongs to a known song and book, and a book holds a song once", () => {
  const slugs = new Set(songs.map(({ slug }) => slug));
  for (const [slug, book, page] of pages) assert.ok(slugs.has(slug) && Number(page) <= (BOOKS.find(({ id }) => id === book)?.pages ?? 0), `${slug} ${book} ${page}`);
  assert.equal(new Set(pages.map(([slug, book]) => `${slug} ${book}`)).size, pages.length);
});

test("search finds the songs of an artist, the best known first", () => {
  const top = (query: string) => search(songs, query).slice(0, 10);
  for (const artist of ["beatles", "billy joel", "bill withers", "dire straits"]) assert.ok(top(artist).every(({ credit, names }) => `${credit} ${names}`.includes(artist)), artist);
  assert.equal(top("beatles yesterday")[0].slug, "yesterday");
});

test("search finds a song by any of its names and spellings", () => {
  const found = { "no more blues": "chega-de-saudade", "manha de carnaval": "black-orpheus", "quiet nights": "corcovado", "algo bueno": "woodyn-you", "airmail special": "air-mail-special", "star dust": "stardust", "the girl from ipanema": "girl-from-ipanema", "saint thomas": "st-thomas", "somewhere over": "over-the-rainbow", "blak orfeus": "black-orpheus", autumn: "autumn-leaves", georgia: "georgia-on-my-mind" };
  for (const [query, slug] of Object.entries(found)) assert.equal(search(songs, query)[0]?.slug, slug, query);
});
