export const BASSES = { acoustic: "Acoustic", electric: "Electric" } as const;
export type BassSound = keyof typeof BASSES;
