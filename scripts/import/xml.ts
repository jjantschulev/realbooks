import { inflateRawSync } from "node:zlib";

export type Node = { name: string; attributes: Record<string, string>; children: Node[]; text: string };

const TOKEN = /<\?[^]*?\?>|<!--[^]*?-->|<![^>]*>|<(\/?)([\w:-]+)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
const ATTRIBUTE = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (text: string) => text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex, decimal, name) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : decimal ? String.fromCodePoint(Number(decimal)) : (ENTITIES[name] ?? whole)));

export function parseXml(source: string): Node {
  const root: Node = { name: "", attributes: {}, children: [], text: "" };
  const open = [root];
  for (const [, closes, name, attributes, isEmpty, text] of source.matchAll(TOKEN)) {
    if (text !== undefined) open.at(-1)!.text += plain(text);
    else if (closes) open.length > 1 && open.pop();
    else if (name) {
      const node: Node = { name, attributes: Object.fromEntries([...attributes.matchAll(ATTRIBUTE)].map(([, key, double, single]) => [key, plain(double ?? single)])), children: [], text: "" };
      open.at(-1)!.children.push(node);
      if (!isEmpty) open.push(node);
    }
  }
  return root;
}

export const all = (node: Node | undefined, name: string) => node?.children.filter((child) => child.name === name) ?? [];
export const at = (node: Node | undefined, ...path: string[]): Node | undefined => path.reduce<Node | undefined>((from, name) => from?.children.find((child) => child.name === name), node);
export const textAt = (node: Node | undefined, ...path: string[]) => at(node, ...path)?.text.trim();
export const numberAt = (node: Node | undefined, ...path: string[]) => {
  const text = textAt(node, ...path);
  return text ? Number(text) : undefined;
};
export const within = (node: Node, name: string): Node[] => node.children.flatMap((child) => [...(child.name === name ? [child] : []), ...within(child, name)]);

const DIRECTORY = 0x02014b50;
const END = 0x06054b50;

export function filesIn(zip: Buffer): { name: string; read: () => string }[] {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== END) end--;
  if (end < 0) throw new Error("not a zip file");
  const files: { name: string; read: () => string }[] = [];
  let place = zip.readUInt32LE(end + 16);
  while (zip.readUInt32LE(place) === DIRECTORY) {
    const [method, size, nameLength, extra, comment, start] = [zip.readUInt16LE(place + 10), zip.readUInt32LE(place + 20), zip.readUInt16LE(place + 28), zip.readUInt16LE(place + 30), zip.readUInt16LE(place + 32), zip.readUInt32LE(place + 42)];
    const name = zip.toString("utf8", place + 46, place + 46 + nameLength);
    files.push({ name, read: () => {
      const from = start + 30 + zip.readUInt16LE(start + 26) + zip.readUInt16LE(start + 28);
      const data = zip.subarray(from, from + size);
      return (method === 8 ? inflateRawSync(data) : data).toString("utf8");
    } });
    place += 46 + nameLength + extra + comment;
  }
  return files;
}
