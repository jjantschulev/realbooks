import { h, icon } from "./dom";

export type MenuItem = { label: string; note?: string; leading?: Element; checked?: boolean; select: () => void };

export function menuItem({ label, note, leading, checked, select }: MenuItem) {
  return h("button", { className: "item", onclick: select }, leading ?? null, h("span", {}, label, note ? h("small", {}, note) : null), checked ? icon("check") : null);
}

export function createPopovers() {
  const pairs: { button: HTMLElement; panel: HTMLElement }[] = [];
  const quiet: HTMLElement[] = [];
  const openPair = () => pairs.find(({ panel }) => panel.isConnected && !panel.hidden);
  function close(): boolean {
    const wasOpen = openPair() !== undefined;
    pairs.forEach(({ button, panel }) => {
      panel.hidden = true;
      button.classList.remove("open");
    });
    return wasOpen;
  }
  return {
    attach(button: HTMLElement, panel: HTMLElement, onOpen?: () => unknown) {
      panel.hidden = true;
      pairs.push({ button, panel });
      button.setAttribute("aria-haspopup", "true");
      button.addEventListener("click", () => {
        const opens = panel.hidden;
        close();
        if (!opens) return;
        if (onOpen?.() === false) return;
        panel.hidden = false;
        button.classList.add("open");
      });
    },
    close,
    ignore: (element: HTMLElement) => void quiet.push(element),
    guard(root: HTMLElement) {
      root.addEventListener("click", (event) => {
        const open = openPair();
        const target = event.target as Element;
        if (!open || open.panel.contains(target) || [...pairs.map(({ button }) => button), ...quiet].some((element) => element.contains(target))) return;
        event.stopPropagation();
        close();
      }, true);
    },
  };
}

export type Popovers = ReturnType<typeof createPopovers>;
