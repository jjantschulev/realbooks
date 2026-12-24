import { h } from "./dom";
import { LYRICS_LIMIT } from "./music/lyrics";
import { syllabify } from "./music/syllables";

type Actions = { text: string; change: (text: string) => void; done: () => void };

export function wordsEditor({ text, change, done }: Actions) {
  const input = h("textarea", { className: "words", ariaLabel: "Lyrics", value: text, maxLength: LYRICS_LIMIT, rows: 6, spellcheck: false, placeholder: "Paste the lyrics here, one phrase on each line" });
  const note = h("p", { className: "hint" });
  input.oninput = () => change(input.value);
  input.onpaste = (event) => {
    const pasted = event.clipboardData?.getData("text/plain");
    if (!pasted) return;
    event.preventDefault();
    input.setRangeText(syllabify(pasted.replace(/\r/g, "")), input.selectionStart, input.selectionEnd, "end");
    change(input.value);
  };
  const element = h("div", { className: "editor" },
    h("div", { className: "line" }, h("strong", { className: "name" }, "Lyrics"), h("button", { className: "done", textContent: "Done", onclick: done })),
    input,
    note,
  );
  return {
    element,
    focus: () => input.focus(),
    report(leftOut: string[]) {
      note.textContent = leftOut.length ? `${leftOut.length === 1 ? "1 line does" : `${leftOut.length} lines do`} not fit the melody.` : "A hyphen splits a word over two notes. An underscore holds a word for one more note.";
    },
  };
}
