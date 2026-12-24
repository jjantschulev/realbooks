type Options = { list: HTMLElement; handle: string; moved: (from: number, to: number) => void };

export function reorderable({ list, handle, moved }: Options) {
  list.addEventListener("pointerdown", (event) => {
    const grip = (event.target as Element).closest(handle);
    const item = grip && [...list.children].find((child) => child.contains(grip));
    if (!(item instanceof HTMLElement)) return;
    event.preventDefault();
    const items = [...list.children] as HTMLElement[];
    const from = items.indexOf(item);
    const boxes = items.map((each) => each.getBoundingClientRect());
    let to = from;
    item.classList.add("dragged");
    list.setPointerCapture(event.pointerId);

    const move = ({ clientY }: PointerEvent) => {
      const by = clientY - event.clientY;
      const middle = boxes[from].top + by + boxes[from].height / 2;
      to = boxes.filter((box, at) => at !== from && box.top + box.height / 2 < middle).length;
      items.forEach((each, at) => {
        const shift = at === from ? by : at > from && at <= to ? -boxes[from].height : at < from && at >= to ? boxes[from].height : 0;
        each.style.transform = `translateY(${shift}px)`;
      });
    };
    const drop = ({ type }: Event) => {
      list.removeEventListener("pointermove", move);
      list.removeEventListener("pointerup", drop);
      list.removeEventListener("pointercancel", drop);
      item.classList.remove("dragged");
      items.forEach((each) => (each.style.transform = ""));
      if (type === "pointerup" && to !== from) moved(from, to);
    };
    list.addEventListener("pointermove", move);
    list.addEventListener("pointerup", drop);
    list.addEventListener("pointercancel", drop);
  });
}
