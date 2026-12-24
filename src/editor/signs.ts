const SIGNS = {
  w: { char: "\uECA2", size: 32, width: 38, up: 17, down: 19 },
  "h.": { char: "\uECA3\uECB7", size: 32, width: 41, up: 55, down: 15 },
  h: { char: "\uECA3", size: 32, width: 31, up: 55, down: 15 },
  "q.": { char: "\uECA5\uECB7", size: 32, width: 41, up: 56, down: 15 },
  q: { char: "\uECA5", size: 32, width: 31, up: 56, down: 15 },
  "8": { char: "\uECA7", size: 32, width: 48, up: 58, down: 15 },
  "16": { char: "\uECA9", size: 32, width: 55, up: 67, down: 15 },
  dot: { char: "\uECB7", size: 60, width: 10, up: 6, down: 6 },
  triplet: { char: "\uE883", size: 32, width: 36, up: 48, down: 2 },
  rest: { char: "\uE4E5", size: 28, width: 26, up: 42, down: 42 },
  tie: { char: "\uE1FD", size: 64, width: 36, up: -18, down: 31 },
  sharp: { char: "\uE262", size: 26, width: 39, up: 39, down: 39 },
  flat: { char: "\uE260", size: 28, width: 21, up: 47, down: 22 },
  segno: { char: "\uE047", size: 26, width: 80, up: 81, down: 7 },
  coda: { char: "\uE048", size: 18, width: 139, up: 104, down: 21 },
} as const;
export type Sign = keyof typeof SIGNS;

export function sign(name: Sign) {
  const { char, size, width, up, down } = SIGNS[name];
  const template = document.createElement("template");
  const height = up + down;
  template.innerHTML = `<svg class="sign" viewBox="0 ${-up} ${width} ${height}" width="${(width * size) / 100}" height="${(height * size) / 100}" fill="currentColor" aria-hidden="true"><text font-size="100">${char}</text></svg>`;
  return template.content.firstElementChild!;
}

export const isSign = (name: string): name is Sign => name in SIGNS;
