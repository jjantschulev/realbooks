import type { Env, Handler, Visit } from "./index.ts";
import { refuse } from "./reply.ts";
import { SignedOut, whop, type Profile, type Tokens } from "./whop.ts";

const ROLES = ["waiting", "member", "admin"] as const;
export type Role = (typeof ROLES)[number];
export type User = { email: string; whop_id: string; name: string; picture: string | null; role: Role };
type Session = User & { id: string; access_token: string; refresh_token: string; expires_at: number; checked_at: number };

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const YEAR = 365 * 24 * 60 * 60;
const CHECK_EVERY: Record<Role, number> = { waiting: 3 * SECOND, member: 10 * MINUTE, admin: 10 * MINUTE };

const COOKIE = "session";
export const cookie = (name: string, value: string, seconds: number, path = "/") => `${name}=${value}; Path=${path}; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
export const readCookie = (request: Request, name: string) => (request.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`))?.[1];

export const base64url = (bytes: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
export const secret = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async (text: string) => base64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

const expiry = ({ expires_in }: Tokens) => Date.now() + (expires_in - 60) * SECOND;

export class Unwelcome extends Error {}

async function saveUser({ DB }: Env, profile: Profile, role: Role): Promise<User> {
  if (!profile.email || !profile.email_verified) throw new Unwelcome("email");
  const user: User = {
    email: profile.email.toLowerCase(),
    whop_id: profile.sub,
    name: profile.name?.trim() || profile.preferred_username || "Musician",
    picture: profile.picture?.startsWith("https://") ? profile.picture : null,
    role,
  };
  const owner = await DB.prepare("SELECT whop_id FROM users WHERE email = ?").bind(user.email).first<string>("whop_id");
  if (owner && owner !== user.whop_id) throw new Unwelcome("account");
  await DB.batch([
    DB.prepare("UPDATE users SET email = ?1 WHERE whop_id = ?2 AND email <> ?1").bind(user.email, user.whop_id),
    DB.prepare(
      `INSERT INTO users (email, whop_id, name, picture, role) VALUES (?1, ?2, ?3, ?4, ?5)
       ON CONFLICT (email) DO UPDATE SET name = ?3, picture = ?4, role = ?5, updated_at = CURRENT_TIMESTAMP`,
    ).bind(user.email, user.whop_id, user.name, user.picture, user.role),
  ]);
  return user;
}

export async function beginSession(env: Env, tokens: Tokens) {
  const client = whop(env);
  const profile = await client.profile(tokens.access_token);
  const user = await saveUser(env, profile, await client.role(tokens.access_token, profile.sub));
  if (user.role === "waiting") await client.joinWaitlist(tokens.access_token);
  const key = secret();
  await env.DB.prepare("INSERT INTO sessions (id, email, access_token, refresh_token, expires_at, checked_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(await digest(key), user.email, tokens.access_token, tokens.refresh_token, expiry(tokens), Date.now())
    .run();
  return cookie(COOKIE, key, YEAR);
}

const findSession = async (env: Env, key: string) =>
  env.DB.prepare("SELECT * FROM sessions JOIN users USING (email) WHERE id = ?").bind(await digest(key)).first<Session>();

async function renew(env: Env, session: Session): Promise<User | undefined> {
  const claim = await env.DB.prepare("UPDATE sessions SET checked_at = ? WHERE id = ? AND checked_at = ?").bind(Date.now(), session.id, session.checked_at).run();
  if (!claim.meta.changes) return session;
  const client = whop(env);
  try {
    let token = session.access_token;
    if (session.expires_at <= Date.now()) {
      const tokens = await client.refresh(session.refresh_token);
      await env.DB.prepare("UPDATE sessions SET access_token = ?, refresh_token = ?, expires_at = ? WHERE id = ?").bind(tokens.access_token, tokens.refresh_token, expiry(tokens), session.id).run();
      token = tokens.access_token;
    }
    const [profile, role] = await Promise.all([client.profile(token), client.role(token, session.whop_id)]);
    return await saveUser(env, profile, role);
  } catch (error) {
    if (error instanceof SignedOut) {
      await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(session.id).run();
      return undefined;
    }
    console.error("The account is not checked with Whop", error);
    return session;
  }
}

export async function currentUser({ env, request, after }: Visit): Promise<User | undefined> {
  const key = readCookie(request, COOKIE);
  const session = key ? await findSession(env, key) : null;
  if (!session) return undefined;
  if (Date.now() - session.checked_at < CHECK_EVERY[session.role]) return session;
  const renewed = renew(env, session);
  after(renewed);
  return session.role === "waiting" ? renewed : session;
}

export const keepCookie = (request: Request) => cookie(COOKIE, readCookie(request, COOKIE)!, YEAR);

export async function endSession(env: Env, request: Request) {
  const key = readCookie(request, COOKIE);
  const ended = key ? await env.DB.prepare("DELETE FROM sessions WHERE id = ? RETURNING refresh_token").bind(await digest(key)).first<string>("refresh_token") : null;
  if (ended) await whop(env).revoke(ended).catch((error) => console.error("The Whop token is not revoked", error));
  return cookie(COOKIE, "", 0);
}

export type MemberHandler = (visit: Visit & { user: User }) => Response | Promise<Response>;

export const allow = (role: Role, handler: MemberHandler): Handler => async (visit) => {
  const user = await currentUser(visit);
  if (!user) return refuse(401, "Sign in first");
  if (ROLES.indexOf(user.role) < ROLES.indexOf(role)) return refuse(403, "This account cannot do that");
  return handler({ ...visit, user });
};
