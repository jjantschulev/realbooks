export type Hands = "sticks" | "brushes";
export type KitSound = "jazz" | "brushes" | "sizzle" | "seventies";
export type Kit = { id: KitSound; name: string; hands: Hands };

export const KITS: Kit[] = [
  { id: "jazz", name: "Jazz", hands: "sticks" },
  { id: "brushes", name: "Brushes", hands: "brushes" },
  { id: "sizzle", name: "Sizzle", hands: "sticks" },
  { id: "seventies", name: "70s", hands: "sticks" },
];
