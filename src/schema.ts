export type Schema<T> = (value: unknown) => T;

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

export const when = <T>(isValid: (value: unknown) => value is T, fallback: T): Schema<T> => (value) => (isValid(value) ? value : fallback);

export const flag = (fallback: boolean) => when((value): value is boolean => typeof value === "boolean", fallback);

export const oneOf = <T>(options: readonly T[], fallback: T) => when((value): value is T => options.includes(value as T), fallback);

export const level = (fallback: number) => when((value): value is number => typeof value === "number" && value >= 0 && value <= 1, fallback);

export const strings = when((value): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string"), []);

export const group = <T extends object>(fields: { [Field in keyof T]: Schema<T[Field]> }): Schema<T> => (value) =>
  Object.fromEntries(Object.entries<Schema<unknown>>(fields).map(([field, read]) => [field, read(isRecord(value) ? value[field] : undefined)])) as T;
