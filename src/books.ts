export type Book = { id: string; source: string; name: string; pages: number };

export const BOOKS: Book[] = [
  { id: "real-book-1", source: "RealBk1", name: "Real Book 1", pages: 498 },
  { id: "real-book-2", source: "RealBk2", name: "Real Book 2", pages: 414 },
  { id: "real-book-3", source: "RealBk3", name: "Real Book 3", pages: 360 },
  { id: "new-real-book-1", source: "NewReal1", name: "New Real Book 1", pages: 438 },
  { id: "new-real-book-2", source: "NewReal2", name: "New Real Book 2", pages: 484 },
  { id: "new-real-book-3", source: "NewReal3", name: "New Real Book 3", pages: 437 },
  { id: "colorado", source: "Colorado", name: "Colorado", pages: 280 },
  { id: "evans", source: "EvansBk", name: "Evans", pages: 102 },
  { id: "jazz-fakebook", source: "JazzFake", name: "Jazz Fakebook", pages: 449 },
  { id: "jazz-ltd", source: "JazzLTD", name: "Jazz LTD", pages: 394 },
  { id: "library", source: "Library", name: "Library", pages: 212 },
];

const PAGE_VERSION = 2;

export const pagePath = (book: Book, page: number) => `/pages/${book.id}/${page}.png?v=${PAGE_VERSION}`;
