import type { Handler } from "./index.ts";
import { done, reply } from "./reply.ts";
import { beginSession, cookie, digest, endSession, keepCookie, readCookie, secret, Unwelcome, type MemberHandler } from "./session.ts";
import { SignedOut, whop } from "./whop.ts";

const COOKIE = "sign-in";
const PATH = "/auth";
const TEN_MINUTES = 600;

const redirect = (location: string, ...cookies: string[]) => {
  const headers = new Headers({ location, "cache-control": "no-store" });
  cookies.forEach((each) => headers.append("set-cookie", each));
  return new Response(null, { status: 302, headers });
};
const callback = (request: Request) => new URL(`${PATH}/callback`, request.url).href;
const ownPath = (path: string | null) => (path && /^\/s\/[a-z0-9/-]+$/.test(path) ? path : "/");

export const startSignIn: Handler = async ({ env, request }) => {
  const [state, verifier] = [secret(), secret()];
  const back = ownPath(new URL(request.url).searchParams.get("back"));
  const url = whop(env).signInUrl({ redirect_uri: callback(request), state, nonce: secret(), code_challenge: await digest(verifier) });
  return redirect(url, cookie(COOKIE, [state, verifier, encodeURIComponent(back)].join("."), TEN_MINUTES, PATH));
};

export const finishSignIn: Handler = async ({ env, request }) => {
  const query = new URL(request.url).searchParams;
  const [state, verifier, back] = (readCookie(request, COOKIE) ?? "").split(".");
  const used = cookie(COOKIE, "", 0, PATH);
  const code = query.get("code");
  if (!state || state !== query.get("state") || !code) return redirect(query.get("error") === "access_denied" ? "/" : "/?problem=sign-in", used);
  try {
    const tokens = await whop(env).exchange(code, verifier, callback(request));
    return redirect(ownPath(decodeURIComponent(back)), used, await beginSession(env, tokens));
  } catch (error) {
    if (error instanceof Unwelcome) return redirect(`/?problem=${error.message}`, used);
    if (!(error instanceof SignedOut)) console.error("The sign-in failed", error);
    return redirect("/?problem=sign-in", used);
  }
};

export const signOut: Handler = async ({ env, request }) => done({ "set-cookie": await endSession(env, request) });

export const showPeople: MemberHandler = ({ env }) => redirect(`https://whop.com/dashboard/${env.WHOP_BUSINESS}/waitlists`);

export const getMe: MemberHandler = ({ request, user: { email, name, picture, role } }) => reply({ email, name, picture, role }, 200, { "set-cookie": keepCookie(request) });
