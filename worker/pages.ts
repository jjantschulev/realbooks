import type { MemberHandler } from "./session.ts";
import { refuse } from "./reply.ts";

export const getPage: MemberHandler = async ({ env: { PAGES }, params: [book, page] }) => {
  const image = await PAGES.get(`${book}/${page}.png`);
  if (!image) return refuse(404, "Not found");
  return new Response(image.body, {
    headers: { "content-type": "image/png", "cache-control": "private, max-age=31536000, immutable", etag: image.httpEtag },
  });
};
