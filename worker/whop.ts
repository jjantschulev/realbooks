import type { Env } from "./index.ts";
import type { Role } from "./session.ts";

const SCOPES = "openid profile email member:basic:read waitlist_entry:create";

export type Tokens = { access_token: string; refresh_token: string; expires_in: number };
export type Profile = { sub: string; name?: string | null; preferred_username?: string | null; picture?: string | null; email?: string | null; email_verified?: boolean };
type Access = { has_access: boolean; access_level: "no_access" | "customer" | "admin" };

export class SignedOut extends Error {}

export function whop({ WHOP_API, WHOP_APP, WHOP_BUSINESS, WHOP_PRODUCT, WHOP_PLAN }: Env) {
  async function call<T>(path: string, init: { method?: string; token?: string; body?: Record<string, string> } = {}): Promise<T> {
    const { method = "GET", token, body } = init;
    const response = await fetch(WHOP_API + path, {
      method,
      headers: { accept: "application/json", ...(token && { authorization: `Bearer ${token}` }), ...(body && { "content-type": "application/json" }) },
      ...(body && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(10_000),
    });
    const text = await response.text();
    if (response.ok) return (text ? JSON.parse(text) : undefined) as T;
    if (path === "/oauth/token" && text.includes("invalid_grant")) throw new SignedOut(text);
    throw new Error(`Whop answered ${response.status} to ${method} ${path}: ${text.slice(0, 300)}`);
  }

  const token = (body: Record<string, string>) => call<Tokens>("/oauth/token", { method: "POST", body: { ...body, client_id: WHOP_APP } });
  const access = (token: string, user: string, resource: string) => call<Access>(`/api/v1/users/${user}/access/${resource}`, { token });

  return {
    signInUrl(fields: { redirect_uri: string; state: string; nonce: string; code_challenge: string }) {
      return `${WHOP_API}/oauth/authorize?${new URLSearchParams({ response_type: "code", client_id: WHOP_APP, scope: SCOPES, code_challenge_method: "S256", ...fields })}`;
    },
    exchange: (code: string, code_verifier: string, redirect_uri: string) => token({ grant_type: "authorization_code", code, code_verifier, redirect_uri }),
    refresh: (refresh_token: string) => token({ grant_type: "refresh_token", refresh_token }),
    profile: (token: string) => call<Profile>("/oauth/userinfo", { token }),
    async role(token: string, user: string): Promise<Role> {
      const [product, business] = await Promise.all([access(token, user, WHOP_PRODUCT), access(token, user, WHOP_BUSINESS)]);
      if (business.access_level === "admin") return "admin";
      return product.has_access && business.has_access ? "member" : "waiting";
    },
    joinWaitlist: (token: string) => call("/api/v1/waitlist_entries", { method: "POST", token, body: { variant_id: WHOP_PLAN } }),
    revoke: (token: string) => call("/oauth/revoke", { method: "POST", body: { token, client_id: WHOP_APP } }),
  };
}
