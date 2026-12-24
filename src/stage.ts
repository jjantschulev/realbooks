import type { IconName } from "./dom";
import type { Opened } from "./library";
import type { MenuItem, Popovers } from "./popover";

export type Tools = { leading: HTMLElement[]; trailing: HTMLElement[] };

export type Stage = {
  element: HTMLElement;
  footer?: HTMLElement;
  heading: () => { title: string; subtitle: string };
  display: () => { icon: IconName; items: MenuItem[] };
  versions?: () => MenuItem[];
  advance: (direction: 1 | -1) => boolean;
  editing?: () => Tools | undefined;
  type?: (event: KeyboardEvent) => void;
  destroy: () => void;
};

export type Frame = { refresh: () => void; popovers: Popovers; moved: (opened: Opened) => void; close: () => void };
export type MakeStage = (frame: Frame) => Stage;
