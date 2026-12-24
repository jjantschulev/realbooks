const KNOWN: Record<string, string> = Object.fromEntries(
  "a-gain a-gainst a-long a-lone a-mong a-round a-way a-while a-sleep a-wake a-live al-ways an-gel an-y an-y-bod-y an-y-one an-y-thing be-cause be-fore be-gin be-hind be-ing be-lieve be-low be-side be-tween be-ware be-yond birds bod-y broth-er buil-ding cho-sen cra-zy cre-ate cry-ing dai-sy dar-ling di-vine do-ing dream-er ea-ger ear-ly eas-i-ly eas-y e-ven eve-ning ev-er eve-ry ev-'ry eve-ry-bod-y eve-ry-one eve-ry-thing eve-ry-where eyes fa-ther fate fea-ther flow-er for-ev-er for-get for-got-ten gar-den go-ing gold-en good-bye hap-pi-ness hap-py heart-ache heav-en heav-en-ly hon-ey hon-ey-moon hu-man i-de-a i-dle in-side in-to it's jeal-ous-y kiss-es la-dy li-on lit-tle lone-ly lone-some long-ing lov-er lov-ers lov-ing ma-gic mak-ing may-be me-lo-di-ous mel-o-dy mem-o-ry mir-ror moon-light morn-ing moth-er mu-sic my-self mys-ter-y nev-er noth-ing o-cean on-ly o-pen oth-er o-ver par-a-dise peo-ple per-haps pic-ture po-em po-et pret-ty qui-et rain-bow rhy-thm riv-er ro-mance ro-man-tic ro-ses sev-en sha-dow sha-dows si-lent sis-ter some-bod-y some-bod-y's some-day some-how some-one some-thing some-time some-times some-where sor-row spe-cial spi-rit sto-ry sum-mer sun-day sun-ny sun-shine sur-ren-der ten-der ten-der-ly to-day to-geth-er to-mor-row to-night treas-ure trou-ble true-ly try-ing un-der un-der-stand un-til up-on vi-o-lin vi-o-lins wait-ing wan-der want-ed wa-ter wear-y week-end wick-ed win-dow win-ter with-in with-out won-der won-der-ful wor-ry yel-low yes-ter-day yes-ter-days geor-gia prom-ise prom-is-es"
    .split(" ")
    .map((word) => [word.replaceAll("-", ""), word]),
);
const ONE = new Set("fire hour hours our ours you're we're they're real feel fool cool poor prayer world girl whole while smiled filed tired desire's dreamed loved lived seemed kissed passed blue true due sue".split(" "));

const VOWELS = "aeiouy";
const PAIRS = ["ai", "au", "aw", "ay", "ea", "ee", "ei", "eu", "ew", "ey", "ie", "oa", "oi", "oo", "ou", "ow", "oy", "ue", "ui", "eau", "io", "iou"];
const CLUSTERS = ["bl", "br", "ch", "cl", "cr", "dr", "fl", "fr", "gh", "gl", "gr", "ph", "pl", "pr", "sh", "sl", "th", "tr", "tw", "wh", "qu"];

const isVowel = (word: string, at: number) => VOWELS.includes(word[at]) && !(word[at] === "y" && at === 0) && !(word[at] === "u" && word[at - 1] === "q");

function nuclei(word: string): [number, number][] {
  const found: [number, number][] = [];
  for (let at = 0; at < word.length; at++) {
    if (!isVowel(word, at)) continue;
    let end = at + 1;
    while (end < word.length && isVowel(word, end) && PAIRS.includes(word.slice(at, end + 1))) end++;
    found.push([at, end]);
    at = end - 1;
  }
  const [last] = found.slice(-1);
  const silent = found.length > 1 && last && (
    (word.endsWith("e") && last[0] === word.length - 1 && !/[^aeiouy]le$/.test(word)) ||
    (/[^td]ed$/.test(word) && last[0] === word.length - 2) ||
    (/[^scxzhg]es$/.test(word) && last[0] === word.length - 2)
  );
  return silent ? found.slice(0, -1) : found;
}

function split(word: string): string[] {
  const ending = word.match(/^(.*[aeiouy].*?)(ing|ings|ingly)$/);
  if (ending && /(ng|ck|sh|ch|x|w|y|[^aeiou][^aeioulrs])$/.test(ending[1])) return [...split(ending[1]), ending[2]];
  const vowels = nuclei(word);
  const cuts = vowels.slice(1).map(([start], index) => {
    const end = vowels[index][1];
    const between = word.slice(end, start);
    if (between.length <= 1) return end;
    if (/[^aeiouy]le$/.test(word) && start === word.length - 1) return word.length - 3;
    return CLUSTERS.includes(between.slice(-2)) ? (between.length === 2 ? end : start - 2) : start - 1;
  });
  return [0, ...cuts].map((cut, index) => word.slice(cut, cuts[index]));
}

function known(word: string): string[] | undefined {
  const [, stem, ending] = word.match(/^(.*?)('s|s)?$/)!;
  const found = KNOWN[word]?.split("-") ?? KNOWN[stem]?.split("-");
  return found && [...found.slice(0, -1), found.at(-1)! + (KNOWN[word] ? "" : (ending ?? ""))];
}

const letters = /[\p{L}'’]+/gu;

export const syllabify = (text: string) =>
  text.split(/(\s+)/).map((word) =>
    /[-_]/.test(word) ? word : word.replace(letters, (written) => {
      const plain = written.toLowerCase().replaceAll("’", "'");
      if (ONE.has(plain)) return written;
      const parts = (known(plain) ?? split(plain)).filter(Boolean);
      let at = 0;
      return parts.map((part) => written.slice(at, (at += part.length))).join("-");
    }),
  ).join("");
