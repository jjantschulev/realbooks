import type { Song } from "./catalog";

type Named = Pick<Song, "names" | "rank">;

export function search<T extends Named>(songs: T[], query: string, limit = 60): T[] {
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

const score = (song: Named, phrase: string, tokens: string[]) => Math.max(...song.names.map((name) => scoreOf(name, phrase, tokens)));

function scoreOf(name: string, phrase: string, tokens: string[]) {
  const words = name.split(" ");
  const bare = withoutArticle(words).join(" ");
  if (name === phrase || bare === phrase) return 100;
  if (name.startsWith(phrase) || bare.startsWith(phrase)) return 90;
  if (closed(name).startsWith(closed(phrase)) || closed(bare).startsWith(closed(phrase))) return 85;
  if (tokens.every((token) => words.some((word) => word.startsWith(token)))) return 80;
  if (name.includes(phrase)) return 60;
  if (tokens.every((token) => words.some((word) => similar(token, word)))) return 40;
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
