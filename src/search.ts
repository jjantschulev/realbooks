import type { Song } from "./catalog";

type Named = Pick<Song, "names" | "credit" | "rank">;

const FEW = 5;
const [WHOLE, START] = [100, 90];
const WHOLE_NAME_LEAD = 10;

export function search<T extends Named>(songs: T[], query: string): T[] {
  const tokens = normalize(query).split(" ").filter(Boolean);
  if (tokens.length === 0) return songs;
  const phrase = tokens.join(" ");
  const exact = ranked(songs, (song) => Math.max(...song.names.map((name) => scoreOf(name, phrase, tokens)), creditScore(song, tokens)));
  if (exact.length >= FEW) return exact;
  const found = new Set(exact);
  return [...exact, ...ranked(songs.filter((song) => !found.has(song)), alike(tokens))];
}

const ranked = <T extends Named>(songs: T[], scoreFor: (song: T) => number) =>
  songs
    .map((song) => ({ song, score: scoreFor(song) }))
    .filter(({ score }) => score > 0)
    .map(({ song, score }) => (score === WHOLE ? { song, score: START, rank: song.rank / WHOLE_NAME_LEAD } : { song, score, rank: song.rank }))
    .sort((a, b) => b.score - a.score || a.rank - b.rank)
    .map(({ song }) => song);

const isIn = (words: string[]) => (token: string) => words.some((word) => word.startsWith(token));

function creditScore({ names, credit }: Named, tokens: string[]) {
  const by = credit.split(" ");
  if (!tokens.some(isIn(by))) return 0;
  return tokens.every(isIn(by)) ? 75 : names.some((name) => tokens.every(isIn([...by, ...name.split(" ")]))) ? 70 : 0;
}

function alike(tokens: string[]) {
  const known = tokens.map(() => new Map<string, boolean>());
  const isSimilar = (at: number, word: string) => {
    if (!known[at].has(word)) known[at].set(word, similar(tokens[at], word));
    return known[at].get(word)!;
  };
  return ({ names, credit }: Named) => Number([...names, credit].some((name) => {
    const words = name.split(" ");
    return tokens.every((_, at) => words.some((word) => isSimilar(at, word)));
  }));
}

function scoreOf(name: string, phrase: string, tokens: string[]) {
  const words = name.split(" ");
  const bare = withoutArticle(words).join(" ");
  if (name === phrase || bare === phrase) return WHOLE;
  if (name.startsWith(phrase) || bare.startsWith(phrase)) return START;
  if (closed(name).startsWith(closed(phrase)) || closed(bare).startsWith(closed(phrase))) return 85;
  if (tokens.every(isIn(words))) return 80;
  if (name.includes(phrase)) return 60;
  return 0;
}

const closed = (text: string) => text.replaceAll(" ", "");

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

export const slugify = (text: string) => normalize(text).replace(/ /g, "-");
