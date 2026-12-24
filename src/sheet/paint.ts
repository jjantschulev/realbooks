import type { Page } from "./engrave.ts";
import { glyph } from "./metrics.ts";
import type { Shape } from "./shapes.ts";

const n = (value: number) => Number(value.toFixed(3));
const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function element({ role, x, y, ink, tone }: Shape): string {
  const attributes = `class="${role}${tone ? ` tone-${tone}` : ""}"`;
  if (ink.kind === "path") return `<path ${attributes} d="${ink.path}"${x || y ? ` transform="translate(${n(x)} ${n(y)})"` : ""}/>`;
  const [family, text, size] = ink.kind === "glyph" ? ["music", glyph(ink.name).character, 4 * ink.scale] : ["script", escape(ink.text), ink.size];
  return `<text ${attributes} data-font="${family}" x="${n(x)}" y="${n(y)}" font-size="${n(size)}" xml:space="preserve">${text}</text>`;
}

export function toSvg({ width, height, shapes }: Page, margin: { x: number; y: number }): string {
  const box = [-margin.x, -margin.y, width + margin.x * 2, height + margin.y * 2].map(n).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${shapes.map(element).join("")}</svg>`;
}
