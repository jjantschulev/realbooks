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
    attach<At>(button: HTMLElement, panel: HTMLElement, onOpen?: (at?: At) => unknown) {
      panel.hidden = true;
      pairs.push({ button, panel });
      button.setAttribute("aria-haspopup", "true");
      const flip = (at?: At) => {
        const opens = panel.hidden;
        close();
        if (!opens) return;
        if (onOpen?.(at) === false) return;
        panel.hidden = false;
        button.classList.add("open");
      };
      button.addEventListener("click", () => flip());
      return flip;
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
