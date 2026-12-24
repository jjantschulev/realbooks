import { h } from "./dom";

const PORTION = 80;

export function growingList<T>(row: (item: T) => HTMLElement) {
  const list = h("ul", { className: "list" });
  const end = h("div", { className: "list-end" });
  let items: T[] = [];
  let shown = 0;

  function grow(to: number) {
    list.append(...items.slice(shown, to).map(row));
    shown = Math.min(to, items.length);
    end.hidden = shown === items.length;
  }
  new IntersectionObserver((entries) => entries.some(({ isIntersecting }) => isIntersecting) && grow(shown + PORTION), { rootMargin: "1600px" }).observe(end);

  return {
    elements: [list, end],
    show(next: T[], { again = false } = {}) {
      const before = again ? shown : 0;
      items = next;
      shown = 0;
      list.replaceChildren();
      grow(Math.max(before, PORTION));
    },
  };
}
