import { group, isRecord, when } from "./schema";
import { createStore } from "./storage";

const ROLES = ["waiting", "member", "admin"] as const;
export type Account = { email: string; name: string; picture: string | null; role: (typeof ROLES)[number] };
export type Person = Pick<Account, "name" | "picture">;

const isAccount = (value: unknown): value is Account =>
  isRecord(value) && typeof value.email === "string" && typeof value.name === "string" && (value.picture === null || typeof value.picture === "string") && ROLES.includes(value.role as Account["role"]);

const store = createStore("account", 1, group({ account: when((value): value is Account | null => isAccount(value), null) }));

export const account = () => store.get().account;
export const onAccount = (listener: () => void) => store.subscribe(listener);
export const isIn = () => account() !== null && account()!.role !== "waiting";
export const isAdmin = () => account()?.role === "admin";

export const signedOut = () => store.set({ account: null });

export async function refreshAccount() {
  const response = await fetch("/api/me", { cache: "no-store" });
  if (response.status === 401) return signedOut();
  if (!response.ok) throw new Error(`The account answered ${response.status}`);
  const next: unknown = await response.json();
  if (isAccount(next) && JSON.stringify(next) !== JSON.stringify(account())) store.set({ account: next });
}

export const signIn = () => location.assign(`/auth/start?back=${encodeURIComponent(location.pathname)}`);
