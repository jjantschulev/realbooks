export const STYLES = [
  { id: "ballad", name: "Ballad" },
  { id: "swing", name: "Swing" },
  { id: "fast-swing", name: "Fast Swing" },
  { id: "jazz-waltz", name: "Jazz Waltz" },
  { id: "bossa-samba", name: "Bossa & Samba" },
  { id: "afro-cuban", name: "Afro-Cuban" },
  { id: "funk-soul", name: "Funk & Soul" },
  { id: "straight-8ths", name: "Straight 8ths" },
] as const;

export type Style = (typeof STYLES)[number];
export type Filter = Style | "blues";

export const styleById = (id: string) => STYLES.find((style) => style.id === id);
