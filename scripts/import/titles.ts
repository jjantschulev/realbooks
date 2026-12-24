import { normalize } from "../../src/search.ts";

const TAGS = [
  /^#+$/, /\bgig\b/, /\barr\b/, /^vgls$/, /^p(?:ag|age)?\.? ?\d$/, /^(?:v|version|versi[oó]n|take|part|pt|k ver)\.? ?\d*$/, /version$/, /^alt/, /^(?:alex|hugh|toms|jb|dz|pbe|hltrcb|simple|original|solos?|verse|chorus only|with verse|w verse|no verse|request|fail|draft|live|cover|real book|aebersold|half bar|two bars|tunes?)$/,
  /intro|coda|\btag\b|transpose|capo|half step|\bbars?\b|\btime$|\btuning\b|changes$|^in [a-g]\b|^key|^[a-g][b#]?m?$|^\d+[a-z]?$|\bbpm\b|^\d+ ?\d* ?bar/,
  /^(?:rock|country|bluegrass|jazz|reggae|shuffle|groovy|bossa|samba|latin|ballad|swing|med swing|medium swing|funk|waltz|dixieland tunes|christmas|mariachi|slow|fast|easy|up)$/,
];
const isTag = (text: string) => normalize(text) === "" || TAGS.some((tag) => tag.test(normalize(text)));

const ENDS = /\s+(?:wss|rs|rev|v\d\.\d|dfb|je|jsb|mmb|rn|nmn|dij\d*|ev|omdp|sm|gs|gh3k|ii|v\d|#\s?\d|\d{2,3} ?bpm|www\.\S+|5415\S*|⊙|\*+|bb|eb)$/i;
const UPLOADERS = /^(?:flinner|matt flinner|flinnet|parking lot pickers?|jsb|rn|dfb|sm|downwinders|cdmfsc|jazzcaz version|s ?gol\w*|rev je|scottified|modified|simple|verse|aaba?.*|ab .*|down half step|up half step|capo \d|[a-g][b#]?m?|\d+)\b/;
const PRACTICE = /^(?!room|route|love)[a-z]{1,4} ?\d{3,}\b|\b(?:solo|exercises?|exerc[ií]cios?|ejercicios?|ciclos?|cycles?|circle of|tr[ií]ades?|triads?|penta(?:tonic|t[oô]nica|s)?|scales?|arpeg\w+|patterns?|drills?|warm ?ups?|half ?steps?|chromati\w+|ii ?v|iim?7|i vi|v ?i maior|vamps?|turnarounds?|progressions?|practice|etudes?|voicings?|modes|dorian|mixolydian|lydian|aeolian|phrygian|rhythm changes|backing|play ?along|template|untitled|test|motivo|unknown|chord ?tones?|guide tones?|intervals?|5ths|4ths|3rds|7ths|examples?|lessons?|sequence|cadences?|cadencias?|dominants?|diminished|substitutions?|tritone|comping|licks?|metronome|click|long notes|all keys|12 keys|key of|medley|session)\b/;

export const isPractice = ({ title, composer, feel }: { title: string; composer: string; feel: string }) =>
  PRACTICE.test(normalize(title)) || /exercise|practice|patterns|chord base|develop|leavitt|\bmethod\b|degreg|example/i.test(composer) || /^(practice|marker|book \d)/i.test(feel);

export const isLatin = (title: string) => {
  const letters = title.match(/\p{L}/gu) ?? [];
  return letters.length > 0 && letters.filter((letter) => /\p{Script=Latin}/u.test(letter)).length > letters.length * 0.7;
};

export const isNumber = (title: string) => /^\d[\d\s-]*$/.test(title);

export const keyOfTitle = (title: string) => normalize(title.replace(/&/g, " and ")).replace(/^(?:the|an?) /, "").replace(/([a-z]{2})in(?= |$)/g, "$1ing").replaceAll(" ", "");

export type Named = { title: string; others: string[]; artist?: string };

export function nameIn(raw: string): Named {
  const others: string[] = [];
  let title = raw.replace(/^P\d{1,2} (.*?)(?: [A-G][b#]?m?)?$/, "$1").replace(/\p{Extended_Pictographic}|\uFE0F/gu, "").replace(/[;,]? BIAB by .*$/i, "").replace(/\S+@\S+/g, " ").replace(/_/g, " ").replace(/\|/g, " / ").replace(/\s+/g, " ").trim();
  let artist: string | undefined;
  title = title.replace(/\s*\bp(?:g|ag)?\. ?\d*$/i, "").replace(/: (?:head|solos?(?: section)?|intro|verse)$/i, "").replace(/ in [A-G][b#]? ?(?:m|min|minor|maj|major)?$/, "");
  title = title.replace(/ by ([^()]*?)(?: c(?:irca)?)? ?(1[89]\d\d|20\d\d)$/i, (_, writer: string) => ((artist = writer), "")).replace(/(\D{4,}?) (?:19[2-9]\d|20[01]\d)$/, "$1");
  title = title.replace(/[([]([^)\]]*)[)\]]?/g, (whole, inside: string, at: number) => {
    if (at === 0) return inside;
    if (!isTag(inside)) others.push(inside.trim());
    return " ";
  });
  const [head, ...tail] = title.split(/\s+[-–—]+\s*|\s*[-–—]+\s+/).filter((part) => part.trim());
  const suffix = tail.join(" - ").trim();
  title = head ?? "";
  for (let before = ""; before !== title; ) (before = title), (title = title.replace(ENDS, "").trim());
  title = title.replace(/^(.*), (The|A|An|La|Le|El|L')$/i, "$2 $1").replace(/[\s,;:*.\-]+$/, (end) => (end.trim() === "..." ? "..." : "")).replace(/\s+/g, " ").trim();
  title = title.replace(/--\w{1,3}$/, "").replace(/(\p{Ll}{3})\d$/u, "$1").trim();
  if ((title.match(/\p{Lu}/gu)?.length ?? 0) > (title.match(/\p{Ll}/gu)?.length ?? 0) * 2 && title.length > 4) title = title.toLowerCase();
  if (title === title.toLowerCase()) title = title.replace(/(^|[\s"])(\p{L})/gu, (_, gap: string, letter: string) => gap + letter.toUpperCase());
  const [first, ...second] = title.split(/\s*\/\s*/);
  if (second.length && keyOfTitle(first).length > 5) others.push(...second.filter((part) => keyOfTitle(part).length > 5)), (title = first);
  artist ??= suffix && !UPLOADERS.test(normalize(suffix)) && !isTag(suffix) ? suffix : undefined;
  return { title, others: others.filter((other) => keyOfTitle(other).length > 3 && other.length < 60 && isLatin(other)), artist };
}

export const numbered = (title: string) => title.match(/^(.*[^\d\s].*?) [1-9]$/)?.[1];
export const isFirst = (title: string) => / 1$/.test(title) && !/\b(?:no|number|part|pt|opus|op|vol|volume|symphony|study|gymnop[eé]die|suite|sonata|movement|section|area|chapter|route|formula|book)\.? 1$/i.test(title);
