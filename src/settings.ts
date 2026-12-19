import { createStore } from "./storage";

export const DISPLAY_MODES = ["fit", "fill", "spread"] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];

type Settings = { mode: DisplayMode };

const isSettings = (value: unknown): value is Settings =>
  typeof value === "object" && value !== null && DISPLAY_MODES.includes((value as Settings).mode);

export const settings = createStore<Settings>("settings", 1, { mode: "fit" }, isSettings);
