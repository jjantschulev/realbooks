import { openKernel, type Kernel } from "./kernel.ts";

export type Table = { rows: number; width: number; data: Float32Array };
export type Players = Record<string, { bass: number; drums: number; roots: number[] }>;
export type Sizes = { width: number; heads: number; horizon: number; counts: { over: number; blocks: number }; combos: number[]; grooves: string[]; players: Players };
export type Weights = Sizes & { kernel: Kernel; table: (name: string) => Table };

const WORKBENCH = 1 << 16;

export function readWeights(file: ArrayBuffer): Weights {
  const length = new DataView(file).getUint32(0, true);
  const { tables, ...sizes } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, length))) as Sizes & { tables: [string, number, number][] };
  const scales = new Float32Array(file, 4 + length, tables.reduce((sum, [, rows]) => sum + rows, 0));
  const cells = new Int8Array(file, 4 + length + scales.byteLength);
  const kernel = openKernel(cells.length + 4 * tables.length + 2 * (sizes.counts.blocks + 2) * sizes.horizon * sizes.width + WORKBENCH);
  const read = new Map<string, Table>();
  let [row, cell] = [0, 0];
  for (const [name, rows, width] of tables) {
    const data = kernel.floats(rows * width);
    for (let at = 0; at < data.length; at++) data[at] = cells[cell + at] * scales[row + Math.floor(at / width)];
    read.set(name, { rows, width, data });
    [row, cell] = [row + rows, cell + data.length];
  }
  return { ...sizes, kernel, table: (name) => read.get(name)! };
}
