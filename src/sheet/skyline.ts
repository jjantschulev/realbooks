import type { Box } from "./shapes.ts";

const STEP = 0.25;

export class Skyline {
  private readonly tops: number[];
  private readonly bottoms: number[];

  constructor(width: number, top: number, bottom: number) {
    const cells = Math.ceil(width / STEP) + 1;
    this.tops = new Array(cells).fill(top);
    this.bottoms = new Array(cells).fill(bottom);
  }

  private range(left: number, right: number): [number, number] {
    const last = this.tops.length - 1;
    return [Math.min(last, Math.max(0, Math.floor(left / STEP))), Math.min(last, Math.max(0, Math.ceil(right / STEP)))];
  }

  add({ left, top, right, bottom }: Box) {
    const [from, to] = this.range(left, right);
    for (let cell = from; cell <= to; cell++) {
      this.tops[cell] = Math.min(this.tops[cell], top);
      this.bottoms[cell] = Math.max(this.bottoms[cell], bottom);
    }
  }

  above(left: number, right: number) {
    const [from, to] = this.range(left, right);
    return Math.min(...this.tops.slice(from, to + 1));
  }

  below(left: number, right: number) {
    const [from, to] = this.range(left, right);
    return Math.max(...this.bottoms.slice(from, to + 1));
  }

  drop(under: Skyline, aside: number) {
    return Math.max(...under.tops.map((top, cell) => this.below(cell * STEP - aside, cell * STEP + aside) - top));
  }
}
