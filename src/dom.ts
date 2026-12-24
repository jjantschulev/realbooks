type Child = Node | string | null | undefined | false;
type Props = Record<string, unknown>;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]) {
  const element: HTMLElementTagNameMap[K] = Object.assign(document.createElement(tag), props);
  element.append(...children.filter((child): child is Node | string => !!child));
  return element;
}

export function fill(element: Element, children: Element[]) {
  const isSame = element.children.length === children.length && children.every((child, at) => element.children[at] === child);
  if (!isSame) element.replaceChildren(...children);
}

export type IconName = keyof typeof ICONS;

export function icon(name: IconName) {
  const template = document.createElement("template");
  template.innerHTML = ICONS[name];
  return template.content.firstElementChild!;
}

const svg = (body: string, fill = "none") =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="${fill}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const STAR = '<path d="M12 3.2l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17.2l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>';

const ICONS = {
  back: svg('<path d="M15 5l-7 7 7 7"/>'),
  star: svg(STAR),
  starred: svg(STAR, "currentColor"),
  books: svg('<path d="M4 5h4v14H4zM10 5h4v14h-4zM16.5 5.5l3.5 1-3.5 12.5-3.5-1z"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>'),
  clear: svg('<path d="M7 7l10 10M17 7L7 17"/>'),
  fit: svg('<rect x="6" y="3" width="12" height="18" rx="1.5"/>'),
  fill: svg('<rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M8 12h8M8 12l2-2M8 12l2 2M16 12l-2-2M16 12l-2 2"/>'),
  spread: svg('<rect x="2.5" y="4" width="8.5" height="16" rx="1.5"/><rect x="13" y="4" width="8.5" height="16" rx="1.5"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  shuffle: svg('<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>'),
  chart: svg('<path d="M6 3h8.5L19 7.5V21H6z"/><circle cx="10.2" cy="16.2" r="1.7" fill="currentColor"/><path d="M11.9 16.2V10l3.4 1.6"/>'),
  compare: svg('<rect x="2.5" y="4" width="19" height="16" rx="1.5"/><path d="M12 4v16M5.5 9h3.5M5.5 13h3.5M15 9h3.5M15 13h3.5"/>'),
  play: svg('<path d="M7 4.5v15l12.5-7.5z"/>', "currentColor"),
  stop: svg('<rect x="6" y="6" width="12" height="12" rx="2"/>', "currentColor"),
  layers: svg('<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>'),
  structure: svg('<path d="M4 7h9M18.5 7H20M4 17h1.5M11 17h9"/><circle cx="15.7" cy="7" r="2.5"/><circle cx="8.2" cy="17" r="2.5"/>'),
  grip: svg('<path d="M5 9h14M5 15h14"/>'),
  edit: svg('<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/><path d="M14.5 6.5l3 3"/>'),
  trash: svg('<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>'),
  erase: svg('<path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7z"/><path d="M12 9.5l5 5M17 9.5l-5 5"/>'),
  undo: svg('<path d="M8 5L4 9l4 4"/><path d="M4 9h10a5.5 5.5 0 0 1 0 11h-3"/>'),
  redo: svg('<path d="M16 5l4 4-4 4"/><path d="M20 9H10a5.5 5.5 0 0 0 0 11h3"/>'),
  info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.7" r="0.6" fill="currentColor"/>'),
  copy: svg('<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>'),
  paste: svg('<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3h6v1.5M12 9.5v7M9 13.5l3 3 3-3"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  next: svg('<path d="M9 5l7 7-7 7"/>'),
  people: svg('<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5"/><path d="M15.5 5.6a3.2 3.2 0 0 1 0 5.8M18 14.6c1.7.8 2.7 2.3 3 4.4"/>'),
  leave: svg('<path d="M14 4H6v16h8M11 12h10M17.5 8.5L21 12l-3.5 3.5"/>'),
  repeat: svg('<path stroke-width="1.5" d="M13 4.5v15"/><path stroke-width="3.5" stroke-linecap="butt" d="M18 4v16"/><path stroke-width="3" d="M8 9.5h.01M8 14.5h.01"/>'),
  double: svg('<path stroke-width="1.5" d="M9.5 4.5v15M14.5 4.5v15"/>'),
  retry: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'),
};
