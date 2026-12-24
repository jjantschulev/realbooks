export type Sound = { style: string; feel: string; tempo: number };

const POP = "pop-rock";
const SOUNDS: Record<string, Sound> = {
  Reggae: { style: POP, feel: "Reggae", tempo: 76 },
  Disco: { style: POP, feel: "Disco", tempo: 116 },
  "Slow 12/8": { style: POP, feel: "Slow 12/8", tempo: 66 },
  Country: { style: POP, feel: "Country", tempo: 104 },
  Shuffle: { style: POP, feel: "Shuffle", tempo: 116 },
  Rock: { style: POP, feel: "Rock", tempo: 116 },
  "Pop Ballad": { style: POP, feel: "Pop Ballad", tempo: 74 },
  Soul: { style: "funk-soul", feel: "Soul", tempo: 96 },
  Funk: { style: "funk-soul", feel: "Funk", tempo: 104 },
  Bossa: { style: "bossa-samba", feel: "Bossa", tempo: 132 },
  Samba: { style: "bossa-samba", feel: "Samba", tempo: 184 },
  Latin: { style: "afro-cuban", feel: "Latin", tempo: 168 },
  Bolero: { style: "afro-cuban", feel: "Bolero", tempo: 100 },
  "Afro 6/8": { style: "afro-cuban", feel: "Afro 6/8", tempo: 120 },
  Even: { style: "straight-8ths", feel: "Straight 8ths", tempo: 132 },
  Ballad: { style: "ballad", feel: "Ballad", tempo: 66 },
  Fast: { style: "fast-swing", feel: "Fast Swing", tempo: 220 },
  Two: { style: "swing", feel: "Two Feel", tempo: 160 },
  Waltz: { style: "jazz-waltz", feel: "Jazz Waltz", tempo: 144 },
  Swing: { style: "swing", feel: "Swing", tempo: 132 },
};
export type SoundName = keyof typeof SOUNDS & string;

const WORDS: [RegExp, SoundName][] = [
  [/reggae(?!ton)|\bska\b|\bdub\b/, "Reggae"],
  [/disco|house|\bdance\b|techno|edm/, "Disco"],
  [/slo-?mo|mo-slo|slow blues|doo.?wop|12[/-]8(?!.*afro)/, "Slow 12/8"],
  [/bluegrass|country|fiddle|clawhammer|old.?time|new ?grass|cajun|polka|\bjig\b|\breel\b|march/, "Country"],
  [/bossa/, "Bossa"],
  [/samba|choro|bai[aã]o|maxixe|\bmpb\b|brazil|afox|frevo|forr/, "Samba"],
  [/bolero|bachata|beguine/, "Bolero"],
  [/afro/, "Afro 6/8"],
  [/funk|glam|nola/, "Funk"],
  [/\bsoul\b(?! ballad)|stax|r ?.?n.? ?b\b|motown|boogaloo|blue note/, "Soul"],
  [/shuffle|chicago|texas|flat tire|lucille|muddy|shout|boogie/, "Shuffle"],
  [/pop ballad|rock ballad|folk ballad|soul ballad|gospel ballad|slow (?:rock|pop|soul)|rock slow|worship|hymn|pop.smooth/, "Pop Ballad"],
  [/latin.swing/, "Swing"],
  [/latin|cha|mambo|salsa|\bson\b|cumbia|merengue|rh?umba|tango|calypso|montuno|reggaeton|guaracha/, "Latin"],
  [/even (?:8|16)|straight|\becm\b|fusion/, "Even"],
  [/\brock\b|\bpop\b/, "Rock"],
  [/waltz|vals/, "Waltz"],
  [/trad|dixie|second line|new orleans|two.four|gypsy|ragtime|charleston|foxtrot/, "Two"],
  [/ballad|slow|lento|moderately slow/, "Ballad"],
  [/up.?tempo|fast|double time swing|brightly|\bpresto/, "Fast"],
  [/blues/, "Shuffle"],
  [/swing|jazz|bop\b|standard/, "Swing"],
];

const POPULAR = new Set(["pop-rock-blues", "bluegrass-country"]);
const HOUSE: Record<string, SoundName> = { "pop-rock-blues": "Rock", "bluegrass-country": "Country", "brazilian-latin": "Samba", billboard: "Rock", hooktheory: "Rock" };

export type Vote = { name: SoundName; weight: number; isGuess?: boolean };

export function heard(feel: string, shelf: string): Vote {
  const text = feel.toLowerCase().replace(/^zz [^/]*/, "");
  const [, groove = ""] = text.split(" / ");
  const isDefault = /^(?:medium swing)?(?: \/ jazz-medium swing)?$/.test(text.trim()) || text.trim() === "";
  if (isDefault) return { name: HOUSE[shelf] ?? "Swing", weight: 0.2, isGuess: true };
  const find = (words: string) => WORDS.find(([shape]) => shape.test(words))?.[1];
  const name = find(text.split(" / ")[0]) ?? find(groove) ?? HOUSE[shelf] ?? "Swing";
  if (name === "Ballad" && POPULAR.has(shelf) && /even|balada|^ballad$/.test(text.split(" / ")[0])) return { name: "Pop Ballad", weight: 1 };
  if (name === "Shuffle" && !POPULAR.has(shelf) && /blues/.test(text) && !/shuffle/.test(text)) return { name: "Swing", weight: 0.6 };
  return { name, weight: 1 };
}

const JAZZY = new Set<SoundName>(["Swing", "Two", "Fast"]);

export function soundOf(votes: Vote[], time: string, tempo?: number): Sound {
  const totals = new Map<SoundName, number>();
  for (const { name, weight } of votes) totals.set(name, (totals.get(name) ?? 0) + weight);
  const [loudest] = [...totals].reduce((best, each) => (each[1] > best[1] ? each : best));
  const name = loudest === "Rock" && tempo && tempo < 84 ? "Pop Ballad" : loudest;
  const isCompound = time === "6/8" || time === "12/8";
  const isGuess = votes.every((vote) => vote.isGuess);
  if (time === "2/4" && isGuess) return SOUNDS.Country;
  if (isCompound && (["Soul", "Funk", "Ballad"].includes(name) || SOUNDS[name].style === POP || isGuess)) return { style: isGuess ? POP : SOUNDS[name].style, feel: "Slow 12/8", tempo: 98 };
  if (time === "3/4" && JAZZY.has(name)) return SOUNDS.Waltz;
  if (name === "Waltz" && time !== "3/4") return isCompound ? SOUNDS.Waltz : SOUNDS.Swing;
  return SOUNDS[name];
}
