import { account, refreshAccount, signIn } from "./account";
import { avatar } from "./avatar";
import { h } from "./dom";
import { signOut } from "./profile";
import { toast } from "./toast";

const PROBLEMS: Record<string, string> = {
  email: "Verify your email on Whop first",
  account: "This email belongs to another Whop account",
  "sign-in": "That did not work. Try again.",
};

const signInScreen = () => {
  const problem = PROBLEMS[new URLSearchParams(location.search).get("problem") ?? ""];
  if (problem) history.replaceState(null, "", "/");
  return [
    h("img", { src: "/icon-192.png", alt: "", className: "logo" }),
    h("button", { className: "main", textContent: "Sign in with Whop", onclick: signIn }),
    h("p", { role: "alert" }, problem),
  ];
};

function waitingScreen() {
  const me = account()!;
  const check = async () => {
    again.disabled = true;
    await refreshAccount().catch(() => toast("You are offline"));
    again.disabled = false;
  };
  const again = h("button", { className: "main", textContent: "Check Again", onclick: check });
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && void check());
  return [avatar(me), h("h1", {}, "You’re on the list"), again, h("button", { className: "quiet", textContent: "Sign Out", onclick: () => void signOut() })];
}

export const gate = () => h("div", { className: "gate" }, ...(account() ? waitingScreen() : signInScreen()));
