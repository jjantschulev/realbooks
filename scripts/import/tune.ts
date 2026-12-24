import type { Bar, ChordEvent, Jump } from "../../src/music/chart.ts";

export type Tune = {
  source: string;
  title: string;
  composer: string;
  feel: string;
  key: string;
  time: string;
  tempo: number;
  bars: Bar[];
};

export function squeeze(bars: Bar[]): Bar[] {
  let sounding: string | undefined;
  return bars.map((bar, at) => {
    const { chords = [], ...signs } = bar;
    const opens = at === 0 || signs.section !== undefined || signs.repeat === "start" || signs.repeat === "both" || signs.coda || signs.segno || (signs.ending !== undefined && bars[at - 1].ending !== signs.ending);
    const kept = chords.filter(({ symbol }, index) => symbol !== (index ? chords[index - 1].symbol : sounding) || (index === 0 && (opens || chords.length > 1)));
    sounding = chords.at(-1)?.symbol ?? sounding;
    return { ...signs, ...(kept.length && { chords: kept }) };
  });
}

export function sounded(bars: Bar[]): Bar[] {
  let sounding: ChordEvent["symbol"] | undefined;
  return bars.map((bar) => {
    const first = bar.chords?.[0];
    const chords = first?.beat === 1 || !sounding ? (bar.chords ?? []) : [{ beat: 1, symbol: sounding }, ...(bar.chords ?? [])];
    sounding = chords.at(-1)?.symbol ?? sounding;
    return { ...bar, chords };
  });
}

export function paired(bars: Bar[]): Bar[] {
  const opens = (bar: Bar) => bar.repeat === "start" || bar.repeat === "both";
  const closes = (bar: Bar) => bar.repeat === "end" || bar.repeat === "both";
  return bars.map((bar, at) => {
    if (!opens(bar) || bars.slice(at).some((later, step) => closes(later) && !bars.slice(at + 1, at + step + (closes(later) && opens(later) ? 0 : 1)).some(opens))) return bar;
    const { repeat, ...rest } = bar;
    return repeat === "both" ? { ...rest, repeat: "end" } : rest;
  });
}

const ENDINGS: Record<string, Jump> = { fine: "D.C. al Fine", coda: "D.C. al Coda", "1": "D.C. al 1st ending", "2": "D.C. al 2nd ending", "3": "D.C. al 3rd ending" };

export function jumpOf(text: string): { jump: Jump; afterSolos: boolean } | undefined {
  const match = text.match(/\bD\.? ?([CS])\.?(?: al (?:(fine|coda)|(\d)(?:st|nd|rd|th)? end))?/i);
  if (!match) return undefined;
  const [, letter, place, ending] = match;
  const target = ENDINGS[place?.toLowerCase() ?? ending];
  const jump = (target ?? "D.C.").replace("D.C.", `D.${letter.toUpperCase()}.`) as Jump;
  return { jump, afterSolos: /after solos/i.test(text) };
}
