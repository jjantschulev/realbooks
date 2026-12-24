import { createHash, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";

export type Person = { sub: string; name: string | null; preferred_username: string; email: string; email_verified: boolean; picture: string | null; member: boolean; admin?: boolean };

const person = (name: string, rest: Partial<Person> = {}): Person => ({
  sub: `user_${name}`, name: name[0].toUpperCase() + name.slice(1), preferred_username: name, email: `${name}@realbooks.invalid`, email_verified: true, picture: null, member: true, ...rest,
});

export const people = () => ({
  owner: person("owner", { admin: true }),
  anna: person("anna"),
  ben: person("ben", { member: false }),
  carl: person("carl", { email_verified: false }),
});

export async function fakeWhop({ port = 0, tokenLife = 3600 } = {}) {
  const cast: Record<string, Person> = people();
  const codes = new Map<string, { who: string; challenge: string }>();
  const access = new Map<string, string>();
  const refresh = new Map<string, string>();
  const waitlist: string[] = [];
  const calls: string[] = [];
  const state = { down: false, tokenLife };

  const issue = (who: string) => {
    const tokens = { access_token: randomUUID(), refresh_token: randomUUID(), expires_in: state.tokenLife };
    access.set(tokens.access_token, who);
    refresh.set(tokens.refresh_token, who);
    return tokens;
  };
  const read = async (request: IncomingMessage) => {
    let text = "";
    for await (const part of request) text += part;
    return JSON.parse(text || "{}") as Record<string, string>;
  };

  const server = createServer(async (request, response) => {
    const url = new URL(request.url!, "http://whop");
    const send = (status: number, body: unknown) => void response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    calls.push(`${request.method} ${url.pathname}`);
    if (state.down) return send(503, { error: "down" });

    if (url.pathname === "/cast") {
      const { name, ...rest } = await read(request);
      cast[name] = person(name, { ...cast[name], ...rest });
      return send(200, cast[name]);
    }
    if (url.pathname === "/oauth/authorize") {
      const back = (who: string) => {
        const code = `${who}-${randomUUID()}`;
        codes.set(code, { who, challenge: url.searchParams.get("code_challenge")! });
        return `${url.searchParams.get("redirect_uri")}?${new URLSearchParams({ code, state: url.searchParams.get("state")! })}`;
      };
      return void response.writeHead(200, { "content-type": "text/html" }).end(`<h1>Fake Whop</h1>${Object.keys(cast).map((who) => `<p><a id="${who}" href="${back(who).replaceAll("&", "&amp;")}">${who}</a></p>`).join("")}`);
    }
    if (url.pathname === "/oauth/token") {
      const body = await read(request);
      if (body.grant_type === "refresh_token") {
        const who = refresh.get(body.refresh_token);
        refresh.delete(body.refresh_token);
        return who ? send(200, issue(who)) : send(400, { error: "invalid_grant" });
      }
      const code = codes.get(body.code);
      codes.delete(body.code);
      const right = code && createHash("sha256").update(body.code_verifier).digest("base64url") === code.challenge;
      return right ? send(200, issue(code.who)) : send(400, { error: "invalid_grant" });
    }
    if (url.pathname === "/oauth/revoke") {
      const { token } = await read(request);
      refresh.delete(token);
      return void response.writeHead(200).end();
    }

    const who = access.get((request.headers.authorization ?? "").replace("Bearer ", ""));
    if (!who) return send(401, { error: "invalid_token" });
    const { member, admin, ...profile } = cast[who];
    if (url.pathname === "/oauth/userinfo") return send(200, profile);
    if (url.pathname === "/api/v1/waitlist_entries") return void (waitlist.push(who), send(200, { id: "entry" }));
    const [, user, resource] = url.pathname.match(/^\/api\/v1\/users\/([^/]+)\/access\/([^/]+)$/) ?? [];
    if (user !== profile.sub) return send(403, { error: "other user" });
    const level = admin ? "admin" : member ? "customer" : "no_access";
    return resource ? send(200, { has_access: level !== "no_access", access_level: level }) : send(404, {});
  });
  await new Promise<void>((ready) => server.listen(port, "127.0.0.1", ready));

  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    cast, waitlist, calls, state,
    expireAccess: () => access.clear(),
    forgetRefresh: () => refresh.clear(),
    close: () => new Promise((closed) => (server.close(closed), server.closeAllConnections())),
  };
}

if (process.argv[1] === import.meta.filename) console.log((await fakeWhop({ port: Number(process.argv[2] ?? 8799) })).url);
