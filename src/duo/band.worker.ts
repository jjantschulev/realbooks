import { grooveNamed } from "../band/grooves.ts";
import { openBrain } from "./brain.ts";
import { compose } from "./compose.ts";
import type { Answer, Request } from "./composer.ts";
import { MODEL } from "./files.ts";

const fetched = async (path: string) => {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} did not load`);
  return response;
};
const answer = (message: Answer) => postMessage(message);
const breath = () => new Promise((resolve) => setTimeout(resolve));

const stopped = new Set<number>();
let work: Promise<unknown> = Promise.resolve();

const opened = fetched(MODEL).then((file) => file.arrayBuffer()).then(openBrain);
opened.then(() => answer({ ready: true }), (error: Error) => answer({ failed: error.message }));

async function play(id: number, { style, ...order }: Exclude<Request, { stop: number }>["order"]) {
  for (const chunk of compose({ ...order, style: { ...style, groove: grooveNamed(style.groove) } }, await opened)) {
    if (stopped.has(id)) break;
    answer({ id, chunk });
    await breath();
  }
}

addEventListener("message", ({ data }: MessageEvent<Request>) => {
  if ("stop" in data) stopped.add(data.stop);
  else work = work.then(() => (stopped.has(data.id) ? undefined : play(data.id, data.order))).catch(reportError).then(() => stopped.delete(data.id) || answer({ id: data.id, done: true }));
});
