export const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(body, { status, headers: { "cache-control": "no-store", ...headers } });

export const refuse = (status: number, error: string) => reply({ error }, status);

export const done = (headers: Record<string, string> = {}) => new Response(null, { status: 204, headers });

export async function readJson<T>(request: Request, largest: number): Promise<T | undefined> {
  const text = await request.text();
  if (text.length > largest) return undefined;
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null ? (value as T) : undefined;
  } catch {
    return undefined;
  }
}
