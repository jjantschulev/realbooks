import type { Handler } from "./index.ts";

export const getPage: Handler = async ({ PAGES }, [book, page]) => {
  const image = await PAGES.get(`${book}/${page}.png`);
  if (!image) return new Response("Not found", { status: 404 });
  return new Response(image.body, {
    headers: { "content-type": "image/png", "cache-control": "private, max-age=31536000, immutable", etag: image.httpEtag },
  });
};
