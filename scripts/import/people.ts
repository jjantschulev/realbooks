import { normalize } from "../../src/search.ts";

const NOBODY = /^(?:unknown(?: composer)?|traditional(?: .*)?|trad|anon(?:ymous)?|various(?: artists)?|composer|public domain|arr .*|n ?a|none|\?*|- ?-|l ?w|christmas(?: carol| song)?|folk(?: song)?|spiritual|standard|chinese songs?|holiday|gospel|hymn|film|tv|test|me|misc)?$/;
const COMMON = new Set("unknown composer traditional trad arranged music words lyrics band orchestra quartet trio group with from feat featuring version john james george paul michael david robert richard william charles thomas joseph frank peter jack harry steve mike johnny jimmy bill arthur sammy jerry eddie bobby billy tony walter henry edward brothers sisters boys girls the and song songs king jones smith brown johnson williams davis miller wilson moore taylor thompson young lewis walker green white black".split(" "));

export const isKnown = (name: string) => !NOBODY.test(normalize(name)) && normalize(name).length > 2;
export const peopleIn = (...names: string[]) => new Set(names.filter(isKnown).flatMap((name) => normalize(name).split(" ")).filter((word) => word.length > 3 && !COMMON.has(word)));
export const wholeNames = (...names: string[]) => names.filter(isKnown).map((name) => normalize(name).split(" ").sort().join(" "));
export const meets = (one: Set<string>, other: Set<string>) => [...one].some((name) => other.has(name));

const BANDS: [RegExp, string][] = [
  [/beatles|lennon.*mccartney|mccartney.*lennon/, "The Beatles"],
  [/dire straits/, "Dire Straits"],
  [/rolling stones|jagger.*richards?/, "The Rolling Stones"],
  [/steely dan|becker.*fagen|fagen.*becker/, "Steely Dan"],
  [/^abba$|andersson.*ulvaeus|ulvaeus.*andersson/, "ABBA"],
  [/^queen$/, "Queen"],
  [/pink floyd|waters.*gilmour|gilmour.*waters/, "Pink Floyd"],
  [/^(?:the )?eagles$|henley.*frey|frey.*henley/, "Eagles"],
  [/bee gees|gibb.*gibb/, "Bee Gees"],
  [/elton john.*taupin|taupin.*elton john/, "Elton John"],
  [/^knopfler$|mark? knopfler/, "Mark Knopfler (Dire Straits)"],
  [/freddie mercury/, "Freddie Mercury (Queen)"],
];
export const bandOf = (names: string[]) => BANDS.find(([shape]) => names.some((name) => shape.test(normalize(name))))?.[1];

export function facing(known: Set<string>, firstNames: Map<string, number>) {
  return (name: string) => {
    const words = name.split(" ");
    if (words.length !== 2) return name;
    const turned = `${words[1]} ${words[0]}`;
    if (known.has(normalize(name))) return name;
    if (known.has(normalize(turned))) return turned;
    const [first, second] = words.map((word) => firstNames.get(normalize(word)) ?? 0);
    return second > 4 && second > first * 4 ? turned : name;
  };
}
