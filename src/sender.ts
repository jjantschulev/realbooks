import { toast } from "./toast";

const DELAY = 500;
const RETRY = 8000;
const MOST = 50;

const senders: (() => Promise<void>)[] = [];

export function createSender<T>(next: () => T | undefined, send: (item: T) => Promise<unknown>) {
  let timer = 0;
  let sending: Promise<void> | undefined;

  async function sendAll() {
    try {
      for (let item = next(), sent = 0; item && sent < MOST; item = next(), sent++) await send(item);
    } catch (error) {
      console.error(error);
      toast("Your change is not saved yet. Check your connection.");
      soon(RETRY);
    }
  }

  function flush(): Promise<void> {
    clearTimeout(timer);
    return (sending ??= sendAll().finally(() => (sending = undefined)));
  }

  function soon(delay = DELAY) {
    clearTimeout(timer);
    timer = window.setTimeout(flush, delay);
  }

  senders.push(flush);
  return { flush, soon, settled: () => sending ?? Promise.resolve() };
}

export const sendEverything = () => Promise.all(senders.map((flush) => flush()));

window.addEventListener("online", sendEverything);
window.addEventListener("pagehide", sendEverything);
document.addEventListener("visibilitychange", sendEverything);
