import type { Listed } from "./clusters.ts";
import { keyOfTitle } from "./titles.ts";

const PAGE = /[\s\-–(]*(?:\b(p|pg|page|pag|part|pt)\.? ?(\d)(?: ?(?:of|\/) ?\d)?|\b([1-9])-([2-9]))\)?$/i;

type Page = { base: string; page: number; isPage: boolean };

function pageOf(title: string): Page | undefined {
  const match = title.match(PAGE);
  if (!match || match.index === 0) return undefined;
  const [, word, number, first] = match;
  return { base: title.slice(0, match.index).trim(), page: Number(number ?? first), isPage: !/^(?:part|pt)$/i.test(word ?? "") };
}

function together(pages: Listed[], base: string): Listed {
  const [first] = pages;
  let { time, key } = first;
  const bars = pages.flatMap((page) => {
    const [opening, ...rest] = page.bars.map(({ barline, ...bar }) => ({ ...bar, ...(barline === "double" && { barline }) }));
    const changes = { ...(page.time !== time && { time: page.time }), ...(page.key !== key && { key: page.key }) };
    ({ key } = page);
    time = page.bars.findLast((bar) => bar.time)?.time ?? page.time;
    return [{ ...changes, ...opening }, ...rest];
  });
  return { ...first, title: base, bars: [...bars.slice(0, -1), { ...bars.at(-1)!, barline: "final" }] };
}

export function joinPages(tunes: Listed[], count: (name: string) => void): Listed[] {
  const whole: Listed[] = [];
  const parts = new Map<string, { page: Page; tune: Listed }[]>();
  for (const tune of tunes) {
    const page = pageOf(tune.title);
    if (!page) whole.push(tune);
    else {
      const name = [keyOfTitle(page.base), tune.composer, tune.list].join("|");
      (parts.get(name) ?? parts.set(name, []).get(name)!).push({ page, tune });
    }
  }
  for (const found of parts.values()) {
    const byPage = new Map(found.map((each) => [each.page.page, each]));
    const pages = Array.from({ length: Math.max(...byPage.keys()) }, (_, at) => byPage.get(at + 1));
    if (pages.length > 1 && pages.every((page) => page)) {
      count("pages joined into one song");
      whole.push(together(pages.map((page) => page!.tune), found[0].page.base));
    } else if (found.some(({ page }) => page.isPage)) count("a single page of a longer song");
    else whole.push(...found.map(({ tune }) => tune));
  }
  return whole;
}
