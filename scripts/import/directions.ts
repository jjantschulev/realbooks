import type { Bar } from "../../src/music/chart.ts";
import { normalize } from "../../src/search.ts";

const WORDS = new Set(
  `a accel ad ah all alt alternate and arco at b back backbeat ballad band bar bars bass beat beats before bossa both bowed break breakdown bridge bright build c chorus choruses clarinet coda comp continue count cresc cue cut d dbl decresc dim double down drum drums end ending enter even every fade fast faster feel fill fills fine first flute for form four freely from full funk groove guitar half harmonica hats head heads hit hits hold horn horns i if in instrumental interlude into intro it kick kicks last latin lay lead lib lick light link loco long loop loud main medium melody middle mute no notes now of on once one only open organ original out outro over partial pause pedal piano pick pickup pizz play post pre prechorus quiet rall refrain reggae repeat repeats rest rhythm rit ritard riff rock rubato samba same sax second section segue shout shuffle sim simile slow slower slowly soft softly solo solos soloist solis soli song staccato stop stops straight strings swing synth tacet tag tempo theme then third three through throughout till time times to transition trombone trumpet turnaround tutti twice two unison until up vamp verse verses vibes violin vocal vocals voice waltz walk walking with without x`.split(" "),
);
const LONGEST = 32;

const isDirection = (part: string) => {
  const words = normalize(part).split(" ").filter(Boolean);
  return words.length > 0 && part.length <= LONGEST && words.some((word) => /^x\d|\dx$|[a-z]{3}/.test(word)) && words.every((word) => WORDS.has(word) || /^(?:x?\d{1,2}x?|\d(?:st|nd|rd|th))$/.test(word));
};

export const withDirections = (bars: Bar[]): Bar[] =>
  bars.map(({ text, ...bar }) => {
    const parts = (text ?? "").split(" · ").map((part) => part.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).filter(isDirection);
    return parts.length && parts.join(" · ").length <= LONGEST ? { ...bar, text: parts.join(" · ") } : bar;
  });
