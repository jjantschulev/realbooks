import { h } from "./dom";

export function toast(message: string) {
  const element = h("div", { className: "toast", role: "status" }, message);
  document.body.append(element);
  setTimeout(() => element.remove(), 4000);
}
