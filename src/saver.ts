import { toast } from "./toast";

const DELAY = 500;
const RETRY = 8000;

export function createSaver<T>(send: (value: T) => Promise<unknown>) {
  let timer = 0;
  let waiting: { value: T } | undefined;

  async function flush() {
    clearTimeout(timer);
    const sent = waiting;
    if (!sent) return;
    waiting = undefined;
    try {
      await send(sent.value);
    } catch (error) {
      console.error(error);
      waiting ??= sent;
      toast("Your change is not saved yet. Check your connection.");
      timer = window.setTimeout(flush, RETRY);
    }
  }

  return {
    flush,
    put(value: T) {
      waiting = { value };
      clearTimeout(timer);
      timer = window.setTimeout(flush, DELAY);
    },
    drop() {
      clearTimeout(timer);
      waiting = undefined;
    },
  };
}
