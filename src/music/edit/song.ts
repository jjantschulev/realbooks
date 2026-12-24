import type { Bar, Chart } from "../chart.ts";
import { setSigns, untilNext } from "./form.ts";

const section = (name: string, bars = 8): Bar[] => Array.from({ length: bars }, (_, at): Bar => ({ ...(at === 0 && { section: name }), ...(at === bars - 1 && { barline: "double" }) }));

export const FORMS = {
  blank: { name: "Blank", note: "4 bars", bars: (): Bar[] => [{}, {}, {}, {}] },
  blues: { name: "Blues", note: "12 bars", bars: (): Bar[] => Array.from({ length: 12 }, () => ({})) },
  aaba: { name: "A A B A", note: "32 bars", bars: () => ["A", "A", "B", "A"].flatMap((name) => section(name)) },
  abac: { name: "A B A C", note: "32 bars", bars: () => ["A", "B", "A", "C"].flatMap((name) => section(name)) },
} as const;
export type FormId = keyof typeof FORMS;

export type Details = Pick<Chart, "title" | "composer" | "key" | "time" | "feel" | "tempo">;

export function newSong(song: string, details: Details, form: FormId): Chart {
  const bars = FORMS[form].bars();
  return { song, ...details, bars: [...bars.slice(0, -1), { ...bars.at(-1)!, barline: "final" }] };
}

export function withDetails(chart: Chart, { key, time, ...others }: Details): Chart {
  const start = { from: 0, to: 0 };
  const signed = (["key", "time"] as const).reduce((now, field) => {
    const value = { key, time }[field];
    return now[field] === value ? now : setSigns(now, untilNext(now, start, field), { [field]: value });
  }, chart);
  return { ...signed, ...others };
}

const CREATED = /-\d{6}$/;
export const isCreatedId = (song: string) => CREATED.test(song);
export const createdId = (slug: string, random = Math.random) => `${slug.slice(0, 60).replace(/-+$/, "") || "song"}-${String(Math.floor(random() * 1e6)).padStart(6, "0")}`;
