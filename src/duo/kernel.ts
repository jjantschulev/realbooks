const CODE = "AGFzbQEAAAABCgFgBn9/f39/fwACEAEEYmFuZAZtZW1vcnkCAAEDAwIAAAcQAgRkb3RzAAAFYmxlbmQAAQqUAwL4AQIEewN/IAFBAnQhASAEIANBAnRqIQwDQP0MAAAAAAAAAAAAAAAAAAAAACEGIAYhByAGIQggBiEJIAAhCiAEIQsDQCAGIAr9AAQAIAv9AAQA/eYB/eQBIQYgByAK/QAEECAL/QAEEP3mAf3kASEHIAggCv0ABCAgC/0ABCD95gH95AEhCCAJIAr9AAQwIAv9AAQw/eYB/eQBIQkgCkHAAGohCiALQcAAaiILIAxJDQALIAYgB/3kASAIIAn95AH95AEhBiAFIAb9HwAgBv0fAZIgBv0fAiAG/R8DkpI4AgAgBUEEaiEFIAAgAWohACACQQFrIgINAAsLlwECAXsDfyABQQJ0IQEgBSADQQJ0aiEJIAVBACADQQJ0/AsAA0AgBP0JAgAhBiAAIQcgBSEIA0AgCCAI/QAEACAH/QAEACAG/eYB/eQB/QsEACAIIAj9AAQQIAf9AAQQIAb95gH95AH9CwQQIAdBIGohByAIQSBqIgggCUkNAAsgBEEEaiEEIAAgAWohACACQQFrIgINAAsL";
const PAGE = 65536;
const LANE = 16;

type Work = (matrix: number, stride: number, rows: number, width: number, vector: number, out: number) => void;
export type Kernel = {
  floats: (count: number) => Float32Array;
  dots: (matrix: Float32Array, stride: number, vector: Float32Array, out: Float32Array) => void;
  blend: (matrix: Float32Array, stride: number, shares: Float32Array, count: number, out: Float32Array) => void;
};

export function openKernel(room: number): Kernel {
  const memory = new WebAssembly.Memory({ initial: Math.ceil((room * 4) / PAGE) + 1 });
  const code = Uint8Array.from(atob(CODE), (letter) => letter.charCodeAt(0));
  const { dots, blend } = new WebAssembly.Instance(new WebAssembly.Module(code), { band: { memory } }).exports as Record<"dots" | "blend", Work>;
  let free = LANE;
  return {
    floats: (count) => {
      const view = new Float32Array(memory.buffer, free, count);
      free += Math.ceil((count * 4) / LANE) * LANE;
      return view;
    },
    dots: (matrix, stride, vector, out) => dots(matrix.byteOffset, stride, out.length, vector.length, vector.byteOffset, out.byteOffset),
    blend: (matrix, stride, shares, count, out) => blend(matrix.byteOffset, stride, count, out.length, shares.byteOffset, out.byteOffset),
  };
}
