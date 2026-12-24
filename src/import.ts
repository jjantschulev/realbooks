import { saved } from "./saved";
import { isRecord } from "./schema";

type OldLibrary = { favourites: string[]; recent: string[]; places: Record<string, object> };

const FIRST = 0;

function take(key: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return isRecord(value) ? value : undefined;
  } catch {
    return undefined;
  } finally {
    localStorage.removeItem(key);
  }
}

const inFolder = (folder: string, values: Record<string, unknown> | undefined) => Object.fromEntries(Object.entries(values ?? {}).map(([key, value]) => [`${folder}/${key}`, value]));

export function importDeviceData() {
  const { favourites = [], recent = [], places = {} } = (take("realbooks.library.v2") ?? {}) as Partial<OldLibrary>;
  const { mode, ...layers } = take("realbooks.sheet.v1") ?? {};
  localStorage.setItem("realbooks.sheet.v1", JSON.stringify({ mode }));
  localStorage.removeItem("realbooks.auth.v1");
  document.cookie = "key=; Path=/; Max-Age=0";
  saved.write({
    ...inFolder("favourites", Object.fromEntries(favourites.map((slug, at) => [slug, at + 1]))),
    ...inFolder("places", Object.fromEntries(Object.entries(places).map(([slug, place]) => [slug, { ...place, opened: recent.includes(slug) ? recent.length - recent.indexOf(slug) : 0 }]))),
    ...inFolder("layers", layers),
    ...inFolder("band", take("realbooks.band.v1")),
    ...inFolder("practice", take("realbooks.practice.v1")),
    ...inFolder("random", take("realbooks.random.v1")),
  }, FIRST);
}
