import { choiceTiles, counter, row } from "./controls";
import { h, icon } from "./dom";
import { keyOptions, selector, timeOptions } from "./editor/pickers";
import { FORMS, type Details, type FormId } from "./music/edit/song";
import { STYLES } from "./styles";

const TEMPOS: Record<string, number> = { Ballad: 66, Swing: 132, "Fast Swing": 220, "Jazz Waltz": 144, "Bossa & Samba": 132, "Afro-Cuban": 180, "Funk & Soul": 104, "Straight 8ths": 132, "Pop & Rock": 116 };
export const BLANK: Details = { title: "", composer: "", key: "C", time: "4/4", feel: "Swing", tempo: TEMPOS.Swing };

type Options = {
  name: string;
  action: string;
  details: Details;
  isOwn: boolean;
  forms?: boolean;
  submit: (details: Details, form: FormId) => void;
  remove?: () => void;
};

export function songForm({ name, action, details, isOwn, forms, submit, remove }: Options) {
  let next = details;
  let form: FormId = "aaba";
  const change = (fields: Partial<Details>) => {
    next = { ...next, ...fields };
    show();
  };

  const field = (label: string, value: string, most: number, change: (value: string) => void) => {
    const input = h("input", { value, maxLength: most, ariaLabel: label, placeholder: label, autocomplete: "off", spellcheck: false, enterKeyHint: "done", oninput: () => change(input.value) });
    return input;
  };
  const title = field("Title", details.title, 120, (value) => change({ title: value }));
  const composer = field("Composer", details.composer, 160, (value) => change({ composer: value }));
  const style = selector("Style", (feel) => change({ feel, tempo: TEMPOS[feel], ...(forms && { time: feel === "Jazz Waltz" ? "3/4" : "4/4" }) }));
  const key = selector("Key", (value) => change({ key: value }));
  const time = selector("Time", (value) => change({ time: value }));
  const tempo = counter("Tempo", { min: 40, max: 320, step: 4 }, (value) => change({ tempo: value }));
  const done = h("button", { className: "main", type: "submit", textContent: action });
  const cancel = h("button", { type: "button", textContent: "Cancel", onclick: () => dialog.close() });

  const page = h("form", { onsubmit: (event: Event) => {
    event.preventDefault();
    if (!isReady()) return;
    dialog.close();
    submit({ ...next, title: next.title.trim(), composer: next.composer.trim() }, form);
  } },
    h("header", {}, cancel, h("h2", {}, name), done),
    h("div", { className: "fields" }, isOwn && title, composer),
    h("div", { className: "fields" }, isOwn && row("Style", style.element), row("Key", key.element), row("Time", time.element), row("Tempo", tempo.element)),
    forms && choiceTiles("Form", Object.entries(FORMS).map(([value, { name: label, note }]) => ({ value: value as FormId, name: label, note })), form, (value) => (form = value)),
    remove && h("button", { type: "button", className: "remove", onclick: () => {
      if (!confirm(`Delete “${details.title}”?`)) return;
      dialog.close();
      remove();
    } }, icon("trash"), "Delete Song"),
  );
  const dialog = h("dialog", { className: "song-form", onclose: () => dialog.remove() }, page);
  dialog.addEventListener("click", (event) => event.target === dialog && dialog.close());

  const isReady = () => next.title.trim() !== "";
  function show() {
    const styles = [...new Set([...STYLES.map((each) => each.name as string), next.feel])];
    style.show(styles.map((value) => ({ value, name: value })), next.feel);
    key.show(keyOptions(next.key), next.key);
    time.show(timeOptions(next.time), next.time);
    tempo.show(next.tempo);
    done.disabled = !isReady();
  }
  show();
  document.body.append(dialog);
  dialog.showModal();
  if (forms) title.focus();
  else cancel.blur();
}
