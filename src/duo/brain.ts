import type { Brain } from "./compose.ts";
import { createNet } from "./net.ts";
import { createTouch } from "./touch.ts";
import { readWeights } from "./weights.ts";

export function openBrain(model: ArrayBuffer): Brain {
  const weights = readWeights(model);
  return { net: createNet(weights), strikes: createTouch(weights) };
}
