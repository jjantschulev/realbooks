import { h, icon } from "./dom";

export type Screen = { title: () => string; elements: Node[]; action?: HTMLElement; show?: () => void };
export type MakeScreen = (stack: Stack) => Screen;
export type Stack = { element: HTMLElement; open: (...path: MakeScreen[]) => void; push: (make: MakeScreen) => void; back: () => void; show: () => void };
type Page = { screen: Screen; element: HTMLElement; heading: HTMLElement };

const PULL = 80;

export function createStack(close: () => void): Stack {
  const element = h("div", { className: "stack", role: "dialog" });
  let pages: Page[] = [];

  function add(make: MakeScreen) {
    const screen = make(stack);
    const below = pages.at(-1);
    const heading = h("h2");
    const page = h("section", { className: "page" },
      h("header", {},
        below ? h("button", { className: "up", ariaLabel: `Back to ${below.screen.title()}`, onclick: stack.back }, icon("back")) : h("span"),
        heading,
        screen.action ?? (below ? h("span") : h("button", { className: "dismiss", ariaLabel: "Close", onclick: close }, icon("clear"))),
      ),
      h("div", { className: "body" }, ...screen.elements),
    );
    if (below) below.element.inert = true;
    pages.push({ screen, element: page, heading });
    element.append(page);
    return page;
  }

  const stack: Stack = {
    element,
    open(...path) {
      pages = [];
      element.replaceChildren();
      path.forEach(add);
      stack.show();
    },
    push(make) {
      add(make).classList.add("arriving");
      stack.show();
    },
    back() {
      const gone = pages.pop()!.element;
      gone.inert = true;
      gone.classList.remove("arriving");
      gone.classList.add("departing");
      gone.addEventListener("animationend", () => gone.remove());
      pages.at(-1)!.element.inert = false;
      stack.show();
    },
    show() {
      pages.forEach(({ screen, heading }) => {
        screen.show?.();
        heading.textContent = screen.title();
      });
      element.ariaLabel = pages.at(-1)?.screen.title() ?? "";
    },
  };

  pullable(element, close);
  return stack;
}

function pullable(element: HTMLElement, close: () => void) {
  element.addEventListener("pointerdown", (event) => {
    const target = event.target as Element;
    if (!target.closest("header") || target.closest("button")) return;
    element.setPointerCapture(event.pointerId);
    const pulled = ({ clientY }: PointerEvent) => Math.max(0, clientY - event.clientY);
    const move = (next: PointerEvent) => void (element.style.translate = `0 ${pulled(next)}px`);
    const release = (next: PointerEvent) => {
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", release);
      element.removeEventListener("pointercancel", release);
      element.style.translate = "";
      if (next.type === "pointerup" && pulled(next) > PULL) close();
    };
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", release);
    element.addEventListener("pointercancel", release);
  });
}
