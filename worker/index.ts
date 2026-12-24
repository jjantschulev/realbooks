import { deleteVariation, getChart, listCharts, putLyrics, putVariation } from "./charts.ts";
import { getPage } from "./pages.ts";

export interface Env {
  ASSETS: Fetcher;
  PAGES: R2Bucket;
  DB: D1Database;
  PASSWORD: string;
}

export type Handler = (env: Env, params: string[], request: Request) => Response | Promise<Response>;

const ROUTES: [method: string, path: RegExp, handler: Handler][] = [
  ["GET", /^\/auth$/, () => new Response(null, { status: 204 })],
  ["GET", /^\/pages\/([a-z0-9-]+)\/(\d+)\.png$/, getPage],
  ["GET", /^\/api\/charts$/, listCharts],
  ["GET", /^\/api\/charts\/([a-z0-9-]+)$/, getChart],
  ["PUT", /^\/api\/charts\/([a-z0-9-]+)\/lyrics$/, putLyrics],
  ["PUT", /^\/api\/charts\/([a-z0-9-]+)\/variations\/([a-z0-9-]{8,64})$/, putVariation],
  ["DELETE", /^\/api\/charts\/([a-z0-9-]+)\/variations\/([a-z0-9-]{8,64})$/, deleteVariation],
];

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith("/s/")) return env.ASSETS.fetch(new URL("/", request.url));
    for (const [method, path, handler] of ROUTES) {
      const match = method === request.method && pathname.match(path);
      if (!match) continue;
      return (await authorized(request, env)) ? handler(env, match.slice(1), request) : new Response("Unauthorized", { status: 401 });
    }
    return new Response("Not found", { status: 404 });
  },
} satisfies ExportedHandler<Env>;

async function authorized(request: Request, env: Env) {
  const cookie = request.headers.get("cookie") ?? "";
  const key = cookie.match(/(?:^|;\s*)key=([^;]*)/)?.[1];
  if (!key || !env.PASSWORD) return false;
  const [given, expected] = await Promise.all([sha256(decodeURIComponent(key)), sha256(env.PASSWORD)]);
  return crypto.subtle.timingSafeEqual(given, expected);
}

const sha256 = (text: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
