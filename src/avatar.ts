import type { Person } from "./account";
import { h } from "./dom";

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => [...word][0].toUpperCase()).join("");

export function avatar({ name, picture }: Person) {
  const image = picture && h("img", { src: picture, alt: "", referrerPolicy: "no-referrer", onerror: () => image && image.remove() });
  return h("span", { className: "avatar" }, initials(name), image);
}
