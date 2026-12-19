interface Env {
  PAGES: R2Bucket;
  PASSWORD: string;
}

const PAGE = /^\/pages\/([a-z0-9-]+)\/(\d+)\.png$/;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!(await authorized(request, env))) return new Response("Unauthorized", { status: 401 });
    if (url.pathname === "/auth") return new Response(null, { status: 204 });

    const match = url.pathname.match(PAGE);
    if (!match) return new Response("Not found", { status: 404 });

    const page = await env.PAGES.get(`${match[1]}/${match[2]}.png`);
    if (!page) return new Response("Not found", { status: 404 });
    return new Response(page.body, {
      headers: {
        "content-type": "image/png",
        "cache-control": "private, max-age=31536000, immutable",
        etag: page.httpEtag,
      },
    });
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
