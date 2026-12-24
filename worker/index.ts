import { finishSignIn, getMe, showPeople, signOut, startSignIn } from "./account.ts";
import { deleteSong, deleteVariation, getChart, listCharts, putLyrics, putSong, putVariation } from "./charts.ts";
import { getPage } from "./pages.ts";
import { refuse } from "./reply.ts";
import { allow } from "./session.ts";
import { sync } from "./sync.ts";

export interface Env {
  ASSETS: Fetcher;
  PAGES: R2Bucket;
  DB: D1Database;
  WHOP_API: string;
  WHOP_APP: string;
  WHOP_BUSINESS: string;
  WHOP_PRODUCT: string;
  WHOP_PLAN: string;
}

export type Visit = { env: Env; params: string[]; request: Request; after: (work: Promise<unknown>) => void };
export type Handler = (visit: Visit) => Response | Promise<Response>;

const ROUTES: [method: string, path: RegExp, handler: Handler][] = [
  ["GET", /^\/s\/.*$/, ({ env, request }) => env.ASSETS.fetch(new URL("/", request.url))],
  ["GET", /^\/auth\/start$/, startSignIn],
  ["GET", /^\/auth\/callback$/, finishSignIn],
  ["POST", /^\/auth\/out$/, signOut],
  ["GET", /^\/auth\/people$/, allow("admin", showPeople)],
  ["GET", /^\/api\/me$/, allow("waiting", getMe)],
  ["POST", /^\/api\/sync$/, allow("member", sync)],
  ["GET", /^\/pages\/([a-z0-9-]+)\/(\d+)\.png$/, allow("member", getPage)],
  ["GET", /^\/api\/charts$/, allow("member", listCharts)],
  ["GET", /^\/api\/charts\/([a-z0-9-]+)$/, allow("member", getChart)],
  ["PUT", /^\/api\/charts\/([a-z0-9-]+)$/, allow("member", putSong)],
  ["DELETE", /^\/api\/charts\/([a-z0-9-]+)$/, allow("member", deleteSong)],
  ["PUT", /^\/api\/charts\/([a-z0-9-]+)\/lyrics$/, allow("member", putLyrics)],
  ["PUT", /^\/api\/charts\/([a-z0-9-]+)\/variations\/([a-z0-9-]{8,64})$/, allow("member", putVariation)],
  ["DELETE", /^\/api\/charts\/([a-z0-9-]+)\/variations\/([a-z0-9-]{8,64})$/, allow("member", deleteVariation)],
];

export default {
  async fetch(request, env, context) {
    const { pathname } = new URL(request.url);
    for (const [method, path, handler] of ROUTES) {
      const match = method === request.method && pathname.match(path);
      if (match) return handler({ env, params: match.slice(1), request, after: (work) => context.waitUntil(work) });
    }
    return refuse(404, "Not found");
  },
} satisfies ExportedHandler<Env>;
