import { account, isAdmin, signedOut } from "./account";
import { avatar } from "./avatar";
import { h, icon } from "./dom";
import { forgetOffline } from "./offline";
import { createPopovers, menuItem } from "./popover";
import { forget, sync } from "./sync";
import { toast } from "./toast";

export async function signOut() {
  await sync();
  const response = await fetch("/auth/out", { method: "POST" }).catch(() => undefined);
  if (!response?.ok) return toast("You are offline");
  forget();
  await forgetOffline();
  signedOut();
}

export function profile() {
  const me = account()!;
  const popovers = createPopovers();
  const button = h("button", { className: "me", ariaLabel: "Account" }, avatar(me));
  const panel = h("div", { className: "menu" },
    h("div", { className: "person" }, avatar(me), h("div", {}, h("strong", {}, me.name), h("small", {}, me.email))),
    isAdmin() && menuItem({ label: "People", leading: icon("people"), select: () => (popovers.close(), window.open("/auth/people", "_blank")) }),
    menuItem({ label: "Sign Out", leading: icon("leave"), select: () => void signOut() }),
  );
  popovers.attach(button, panel);
  return { button, panel, guard: popovers.guard };
}
