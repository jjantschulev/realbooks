import type { Chunk, Order } from "./compose.ts";
import script from "./band.worker.ts?worker&url";

type Sent = Omit<Order, "style"> & { style: Omit<Order["style"], "groove"> & { groove: string } };
export type Request = { id: number; order: Sent } | { stop: number };
export type Answer = { ready: true } | { failed: string } | { id: number; chunk: Chunk } | { id: number; done: true };
export type Listener = { chunk: (chunk: Chunk) => void; done: () => void };

export const BAND_SCRIPT = script;

export function createComposer() {
  const worker = new Worker(script, { type: "module" });
  const listeners = new Map<number, Listener>();
  let count = 0;
  const send = (request: Request) => worker.postMessage(request);

  const ready = new Promise<void>((resolve, reject) => {
    worker.onerror = () => reject(new Error("The band did not load"));
    worker.onmessage = ({ data }: MessageEvent<Answer>) => {
      if ("ready" in data) return resolve();
      if ("failed" in data) return reject(new Error(data.failed));
      const listener = listeners.get(data.id);
      if ("chunk" in data) return listener?.chunk(data.chunk);
      listeners.delete(data.id);
      listener?.done();
    };
  });

  function compose({ style, ...order }: Order, listener: Listener): () => void {
    const id = ++count;
    listeners.set(id, listener);
    send({ id, order: { ...order, style: { ...style, groove: style.groove.id } } });
    return () => listeners.delete(id) && send({ stop: id });
  }

  return { ready, compose, close: () => worker.terminate() };
}

export type Composer = ReturnType<typeof createComposer>;
