import { createStore } from "./storage";

const auth = createStore<{ password: string | null }>(
  "auth",
  1,
  { password: null },
  (value): value is { password: string | null } =>
    typeof value === "object" && value !== null && ["string", "object"].includes(typeof (value as { password: unknown }).password),
);

const YEAR = 60 * 60 * 24 * 365;

function writeCookie(password: string | null) {
  const value = password === null ? "" : encodeURIComponent(password);
  document.cookie = `key=${value}; Path=/; Max-Age=${password === null ? 0 : YEAR}; Secure; SameSite=Strict`;
}

export type AuthState = "ok" | "locked" | "offline";

export async function checkAuth(): Promise<AuthState> {
  const { password } = auth.get();
  if (password === null) return "locked";
  writeCookie(password);
  try {
    const response = await fetch("/auth", { cache: "no-store" });
    if (response.ok) return "ok";
    if (response.status === 401) return "locked";
    return "offline";
  } catch {
    return "offline";
  }
}

export async function signIn(password: string) {
  auth.set({ password });
  const state = await checkAuth();
  if (state === "locked") auth.set({ password: null });
  return state !== "locked";
}
