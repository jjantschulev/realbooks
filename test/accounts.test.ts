import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { after, before, test } from "node:test";
import type { D1Database } from "@cloudflare/workers-types";
import { createTestHarness } from "wrangler";
import { fakeWhop } from "./fake-whop.ts";

const SITE = "https://realbooks.ausjan.com";
const CHART = {
  song: "test-tune", title: "Test Tune", composer: "Nobody", key: "C", time: "4/4", feel: "Swing", tempo: 120, source: { book: "real-book-1", page: 1 },
  bars: [{ chords: [{ beat: 1, symbol: "Cmaj7" }], notes: [{ pitch: "C5", duration: "w" }] }, { notes: [{ pitch: "D5", duration: "w" }] }, { chords: [{ beat: 1, symbol: "G7" }], notes: [{ pitch: "D5", duration: "w" }] }],
};

let whop: Awaited<ReturnType<typeof fakeWhop>>;
let site: ReturnType<typeof createTestHarness>;
let db: D1Database;

before(async () => {
  whop = await fakeWhop();
  mkdirSync("dist", { recursive: true });
  site = createTestHarness({ workers: [{ configPath: "wrangler.jsonc", vars: { WHOP_API: whop.url } }] });
  await site.listen();
  const worker = site.getWorker<{ DB: D1Database }>();
  await worker.applyD1Migrations("DB");
  db = (await worker.getEnv()).DB;
  await db.prepare("INSERT INTO charts (song, data) VALUES (?, ?)").bind(CHART.song, JSON.stringify(CHART)).run();
});
after(async () => {
  await site.close();
  await whop.close();
});

const cookiesOf = (response: { headers: { getSetCookie(): string[] } }) => response.headers.getSetCookie().map((each) => each.split(";")[0]);
const go = (path: string, { cookie = "", ...init }: { cookie?: string; method?: string; body?: string } = {}) => site.fetch(SITE + path, { ...init, headers: { cookie }, redirect: "manual" });

async function visitWhop(who: string, back = "") {
  const start = await go(`/auth/start${back && `?back=${encodeURIComponent(back)}`}`);
  assert.equal(start.status, 302);
  const page = await (await fetch(start.headers.get("location")!)).text();
  const link = page.match(new RegExp(`id="${who}" href="([^"]+)"`))![1].replaceAll("&amp;", "&");
  const { host, pathname, search } = new URL(link);
  assert.equal(host + pathname, "realbooks.ausjan.com/auth/callback");
  return { path: pathname + search, cookie: cookiesOf(start)[0] };
}

async function signIn(who: string) {
  const { path, cookie } = await visitWhop(who);
  const response = await go(path, { cookie });
  assert.equal(response.headers.get("location"), "/");
  return cookiesOf(response).find((each) => each.startsWith("session="))!;
}

const age = (role: string) => db.prepare("UPDATE sessions SET checked_at = checked_at - 3600000 WHERE email IN (SELECT email FROM users WHERE role = ?)").bind(role).run();
const me = async (cookie: string) => (await (await go("/api/me", { cookie })).json()) as { name: string; role: string; email: string };
const sync = async (cookie: string, since: number, changes: unknown[] = []) => (await (await go("/api/sync", { cookie, method: "POST", body: JSON.stringify({ since, changes }) })).json()) as { revision: number; changes: { name: string; value: string; at: number }[] };
const change = (name: string, value: unknown, at: number) => ({ name, value: JSON.stringify(value), at });

test("nothing opens without an account", async () => {
  for (const path of ["/api/me", "/api/charts", "/api/charts/test-tune", "/pages/real-book-1/1.png"]) assert.equal((await go(path)).status, 401, path);
  assert.equal((await go("/api/charts", { cookie: "session=guess" })).status, 401);
  assert.equal((await go("/api/charts", { cookie: "key=old-password" })).status, 401);
});

test("signing in makes an account and returns to the page", async () => {
  const { path, cookie } = await visitWhop("anna", "/s/test-tune/chart");
  const response = await go(path, { cookie });
  assert.equal(response.headers.get("location"), "/s/test-tune/chart");
  const session = response.headers.getSetCookie().find((each) => each.startsWith("session="))!;
  for (const part of ["HttpOnly", "Secure", "SameSite=Lax"]) assert.ok(session.includes(part));
  assert.deepEqual(await me(session.split(";")[0]), { email: "anna@realbooks.invalid", name: "Anna", picture: null, role: "member" });
  const { id } = (await db.prepare("SELECT id FROM sessions").first<{ id: string }>())!;
  assert.ok(!session.includes(id));
});

test("a sign-in needs the browser that started it, and works once", async () => {
  const first = await visitWhop("anna");
  const other = await visitWhop("anna");
  assert.equal((await go(first.path, {})).headers.get("location"), "/?problem=sign-in");
  assert.equal((await go(first.path, { cookie: other.cookie })).headers.get("location"), "/?problem=sign-in");
  assert.equal((await go(first.path, { cookie: first.cookie })).headers.get("location"), "/");
  assert.equal((await go(first.path, { cookie: first.cookie })).headers.get("location"), "/?problem=sign-in");
});

test("the return path stays on this site", async () => {
  for (const back of ["https://evil.example", "//evil.example", "/s/..//evil.example?x"]) {
    const { path, cookie } = await visitWhop("anna", back);
    assert.equal((await go(path, { cookie })).headers.get("location"), "/", back);
  }
});

test("an email that Whop did not verify gets no account", async () => {
  const { path, cookie } = await visitWhop("carl");
  const response = await go(path, { cookie });
  assert.equal(response.headers.get("location"), "/?problem=email");
  assert.ok(!cookiesOf(response).some((each) => each.startsWith("session=")));
});

test("a person waits until the owner lets them in", async () => {
  const cookie = await signIn("ben");
  assert.deepEqual(whop.waitlist, ["ben"]);
  assert.equal((await me(cookie)).role, "waiting");
  assert.equal((await go("/api/charts", { cookie })).status, 403);
  whop.cast.ben.member = true;
  await age("waiting");
  assert.equal((await me(cookie)).role, "member");
  assert.equal((await go("/api/charts", { cookie })).status, 200);
  whop.cast.ben.member = false;
  await age("member");
  await go("/api/charts", { cookie });
  await new Promise((done) => setTimeout(done, 300));
  assert.equal((await go("/api/charts", { cookie })).status, 403);
});

test("a session renews itself with the stored refresh token, once for many requests", async () => {
  whop.state.tokenLife = 1;
  const cookie = await signIn("anna");
  whop.state.tokenLife = 3600;
  whop.expireAccess();
  whop.cast.anna.name = "Anna Maria";
  await age("member");
  whop.calls.length = 0;
  const answers = await Promise.all(Array.from({ length: 6 }, () => go("/api/me", { cookie })));
  assert.ok(answers.every(({ status }) => status === 200));
  await new Promise((done) => setTimeout(done, 300));
  assert.equal(whop.calls.filter((call) => call === "POST /oauth/token").length, 1);
  assert.equal((await me(cookie)).name, "Anna Maria");
  whop.cast.anna.name = "Anna";
});

test("people keep their access while Whop is down, and sign in again when Whop ends the grant", async () => {
  const cookie = await signIn("anna");
  whop.state.down = true;
  await age("member");
  await go("/api/me", { cookie });
  await new Promise((done) => setTimeout(done, 200));
  assert.equal((await me(cookie)).role, "member");
  whop.state.down = false;
  whop.forgetRefresh();
  await db.prepare("UPDATE sessions SET expires_at = 0").run();
  await age("member");
  await go("/api/me", { cookie });
  await new Promise((done) => setTimeout(done, 300));
  assert.equal((await go("/api/me", { cookie })).status, 401);
});

test("signing out ends the session and the Whop token", async () => {
  const cookie = await signIn("anna");
  const response = await go("/auth/out", { cookie, method: "POST" });
  assert.equal(response.status, 204);
  assert.ok(response.headers.getSetCookie()[0].startsWith("session=;"));
  assert.equal((await go("/api/me", { cookie })).status, 401);
});

test("a new email keeps the account, and nobody takes over an email", async () => {
  const cookie = await signIn("anna");
  await sync(cookie, 0, [change("favourites/test-tune", 5, 5)]);
  whop.cast.anna.email = "New@Realbooks.invalid";
  const again = await signIn("anna");
  assert.equal((await me(again)).email, "new@realbooks.invalid");
  assert.equal((await sync(again, 0)).changes[0].name, "favourites/test-tune");
  whop.cast.thief = { ...whop.cast.anna, sub: "user_thief" };
  const { path, cookie: started } = await visitWhop("thief");
  assert.equal((await go(path, { cookie: started })).headers.get("location"), "/?problem=account");
  whop.cast.anna.email = "anna@realbooks.invalid";
  await signIn("anna");
});

test("saved things follow the account, and the last change wins", async () => {
  const [one, two, other] = [await signIn("owner"), await signIn("owner"), await signIn("anna")];
  const first = await sync(one, 0, [change("favourites/a", 1, 1000), change("practice/a", { tempo: 120 }, 1000)]);
  assert.equal(first.changes.length, 2);
  assert.deepEqual((await sync(two, 0)).changes.map(({ name }) => name).sort(), ["favourites/a", "practice/a"]);
  const late = await sync(two, first.revision, [change("practice/a", { tempo: 90 }, 900)]);
  assert.deepEqual(late, { revision: first.revision, changes: [] });
  const newer = await sync(two, first.revision, [change("practice/a", { tempo: 200 }, 2000)]);
  assert.deepEqual((await sync(one, first.revision)).changes, [change("practice/a", { tempo: 200 }, 2000)]);
  assert.deepEqual((await sync(one, newer.revision)).changes, []);
  const future = await sync(one, newer.revision, [change("favourites/a", null, Date.now() + 9e9)]);
  assert.ok(future.changes[0].at <= Date.now());
  assert.ok(!(await sync(other, 0)).changes.some(({ name }) => name === "favourites/a"));
});

test("the server refuses changes that it cannot read", async () => {
  const cookie = await signIn("anna");
  for (const wrong of [change("../x", 1, 1), change("a/b", 1, -1), { name: "a/b", value: "{", at: 1 }, { name: "a/b", value: "1" }, null, change("a/b", "x".repeat(5000), 1)]) {
    assert.equal((await go("/api/sync", { cookie, method: "POST", body: JSON.stringify({ since: 0, changes: [wrong] }) })).status, 400, JSON.stringify(wrong)?.slice(0, 60));
  }
});

test("everyone sees a variation, only its author changes it", async () => {
  const [anna, owner] = [await signIn("anna"), await signIn("owner")];
  const path = "/api/charts/test-tune/variations/0123456789";
  const body = JSON.stringify({ name: "Darker", chords: { 0: [{ beat: 1, symbol: "Cm7" }] } });
  const seen = async (cookie: string) => ((await (await go("/api/charts/test-tune", { cookie })).json()) as { variations: { name: string; mine: boolean; author: object }[] }).variations;
  assert.equal((await go(path, { cookie: anna, method: "PUT", body })).status, 204);
  assert.deepEqual((await seen(owner)).map(({ name, mine, author }) => ({ name, mine, author })), [{ name: "Darker", mine: false, author: { name: "Anna", picture: null } }]);
  assert.equal((await seen(anna))[0].mine, true);
  assert.ok(!JSON.stringify(await seen(owner)).includes("@"));
  assert.equal((await go(path, { cookie: owner, method: "PUT", body: body.replace("Darker", "Mine now") })).status, 403);
  await go(path, { cookie: owner, method: "DELETE" });
  assert.equal((await seen(anna))[0].name, "Darker");
  await go(path, { cookie: anna, method: "DELETE" });
  assert.deepEqual(await seen(anna), []);
});

type Chart = typeof CHART;
type File = { chart: Chart; version: string; author: object | null; editor: object | null; editable: boolean; lyrics: string; variations: { chords: object }[] };
const open = async (cookie: string, song: string) => (await (await go(`/api/charts/${song}`, { cookie })).json()) as File;
const send = async (cookie: string, chart: unknown, version: string | null, song = (chart as Chart).song) => {
  const response = await go(`/api/charts/${song}`, { cookie, method: "PUT", body: JSON.stringify({ chart, version }) });
  return { status: response.status, ...((await response.json()) as { version?: string; error?: string }) };
};
const withBars = (chart: Chart, bars: unknown[]) => ({ ...chart, bars }) as Chart;
const symbols = ({ bars }: Chart) => bars.map(({ chords }) => chords?.[0].symbol);

test("only an admin corrects a song from the books and its lyrics", async () => {
  const [anna, owner] = [await signIn("anna"), await signIn("owner")];
  const { chart, version, editable, author, editor } = await open(anna, "test-tune");
  assert.deepEqual([editable, author, editor], [false, null, null]);
  assert.equal((await open(owner, "test-tune")).editable, true);
  const fixed = withBars(chart, [{ ...chart.bars[0], chords: [{ beat: 1, symbol: "C6" }] }, ...chart.bars.slice(1)]);
  assert.equal((await send(anna, fixed, version)).status, 403);
  assert.equal((await send(owner, fixed, version)).status, 200);
  for (const [cookie, status] of [[anna, 403], [owner, 204]] as const) assert.equal((await go("/api/charts/test-tune/lyrics", { cookie, method: "PUT", body: "La la la" })).status, status);
  const after = await open(anna, "test-tune");
  assert.deepEqual(symbols(after.chart), ["C6", undefined, "G7"]);
  assert.deepEqual([after.lyrics, after.author, after.editor], ["La la la", null, { name: "Owner", picture: null }]);
  const [first, ...rest] = fixed.bars;
  const sour = (bar: object) => withBars(fixed, [bar, ...rest]);
  for (const wrong of [{ ...fixed, song: "other" }, { ...fixed, source: undefined }, { ...fixed, title: " " }, { ...fixed, secret: 1 }, { ...fixed, bars: "none" }, sour({ ...first, chords: [{ beat: 1, symbol: "Hxx" }] }), sour({ ...first, chords: [{ beat: 3, symbol: "C" }, { beat: 2, symbol: "C" }] }), sour({ ...first, notes: [{ pitch: "C5", duration: "h" }] }), null]) {
    assert.equal((await send(owner, wrong, after.version, "test-tune")).status, 400, JSON.stringify(wrong));
  }
  assert.equal((await go("/api/charts/test-tune", { cookie: owner, method: "DELETE" })).status, 403);
  assert.equal((await send(owner, { ...fixed, song: "not-a-book-song" }, null)).status, 404);
});

test("a correction never overwrites a change that it has not seen", async () => {
  const owner = await signIn("owner");
  const { chart, version } = await open(owner, "test-tune");
  const [one, two] = ["Slow", "Fast"].map((feel) => ({ ...chart, feel }));
  const first = await send(owner, one, version);
  assert.equal(first.status, 200);
  assert.deepEqual(await send(owner, two, version), { status: 409, error: "This song changed on another device", version: first.version });
  assert.equal((await send(owner, one, version)).version, first.version);
  assert.equal((await send(owner, two, first.version!)).status, 200);
  assert.equal((await open(owner, "test-tune")).chart.feel, "Fast");
});

const NEW = { ...CHART, song: "blue-rain-012345", title: "Blue Rain", composer: "", source: undefined, bars: [{}, {}, { barline: "final" }] } as unknown as Chart;

test("anyone makes a song that everyone sees, and only its author or an admin changes it", async () => {
  const [anna, ben, owner] = [await signIn("anna"), (whop.cast.ben.member = true, await signIn("ben")), await signIn("owner")];
  const made = await send(anna, NEW, null);
  assert.equal(made.status, 200);
  const list = async (cookie: string) => (await (await go("/api/charts", { cookie })).json()) as { songs: object; created: { song: string; mine: boolean }[] };
  assert.deepEqual((await list(ben)).created, [{ song: NEW.song, title: "Blue Rain", composer: "", style: "Swing", author: { name: "Anna", picture: null }, mine: false }]);
  assert.equal((await list(anna)).created[0].mine, true);
  assert.deepEqual(Object.keys((await list(ben)).songs), ["test-tune"]);
  assert.ok(!JSON.stringify([await list(ben), await open(ben, NEW.song)]).includes("@"));
  assert.deepEqual([(await open(ben, NEW.song)).editable, (await open(anna, NEW.song)).editable, (await open(owner, NEW.song)).editable], [false, true, true]);
  assert.equal((await send(ben, { ...NEW, title: "Mine" }, made.version!)).status, 403);
  assert.equal((await go(`/api/charts/${NEW.song}`, { cookie: ben, method: "DELETE" })).status, 403);
  assert.equal((await send(owner, { ...NEW, title: "Blue Rain Blues" }, made.version!)).status, 200);
  const { author, editor } = await open(ben, NEW.song);
  assert.deepEqual([author, editor], [{ name: "Anna", picture: null }, { name: "Owner", picture: null }]);
  for (const bars of [[5], [{ notes: null }], [[]], null, []]) assert.equal((await send(anna, { ...NEW, song: "blue-rain-543210", bars }, null)).status, 400, JSON.stringify(bars));
  assert.equal((await send(anna, { ...NEW, song: "blue-rain-543210", source: CHART.source }, null)).status, 400);
});

test("variations stay on their chords when the song gets or loses bars", async () => {
  const [anna, ben] = [await signIn("anna"), await signIn("ben")];
  const path = `/api/charts/${NEW.song}/variations/9876543210`;
  assert.equal((await go(path, { cookie: ben, method: "PUT", body: JSON.stringify({ name: "Ben's", chords: { 0: [{ beat: 1, symbol: "Cm7" }], 2: [{ beat: 1, symbol: "F7" }, { beat: 4, symbol: "E7" }] } }) })).status, 204);
  const { chart, version } = await open(anna, NEW.song);
  const longer = withBars(chart, [chart.bars[0], {}, {}, ...chart.bars.slice(1)]);
  const grown = await send(anna, longer, version);
  const chords = async () => Object.entries((await open(anna, NEW.song)).variations[0].chords).map(([bar, events]) => [bar, events.length]);
  assert.deepEqual(await chords(), [["0", 1], ["4", 2]]);
  const waltz = await send(anna, { ...longer, time: "3/4" }, grown.version!);
  assert.deepEqual(await chords(), [["0", 1]]);
  assert.equal((await send(anna, withBars({ ...chart, time: "3/4" }, chart.bars.slice(1)), waltz.version!)).status, 200);
});

test("a deleted song is gone with everything on it", async () => {
  const [anna, ben] = [await signIn("anna"), await signIn("ben")];
  await go(`/api/charts/${NEW.song}/lyrics`, { cookie: anna, method: "PUT", body: "La" });
  assert.equal((await go(`/api/charts/${NEW.song}`, { cookie: anna, method: "DELETE" })).status, 204);
  assert.equal((await go(`/api/charts/${NEW.song}`, { cookie: ben })).status, 404);
  for (const table of ["charts", "lyrics", "variations"]) assert.equal(await db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE song = ?`).bind(NEW.song).first("n"), 0, table);
  assert.deepEqual(await send(anna, NEW, "old-version"), { status: 409, error: "This song changed on another device", version: null });
});
