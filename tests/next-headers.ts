// Stands in for next/headers in Node tests, which run outside a request:
// vi.mock("next/headers", () => import("@/tests/next-headers")). Tests put
// the request's cookies in requestCookies, and its headers in requestHeaders.
export const requestCookies = new Map<string, string>();
export const requestHeaders = new Headers();

export async function headers() {
  return requestHeaders;
}

export async function cookies() {
  return {
    get: (name: string) => (requestCookies.has(name) ? { name, value: requestCookies.get(name)! } : undefined),
  };
}

/** The path a Next redirect() threw towards, or undefined if it wasn't one. */
export function redirectedTo(error: unknown): string | undefined {
  const digest = (error as { digest?: string })?.digest;
  return digest?.startsWith("NEXT_REDIRECT") ? digest.split(";")[2] : undefined;
}

/** Runs `work` and passes if it called forbidden(), as requireStaff() does for a part someone can't open. */
export async function expectForbidden(work: () => Promise<unknown>): Promise<void> {
  const thrown = await work().then(
    () => undefined,
    (error: unknown) => error,
  );
  if ((thrown as { digest?: string } | undefined)?.digest !== "NEXT_HTTP_ERROR_FALLBACK;403")
    throw thrown instanceof Error ? thrown : new Error("expected forbidden()");
}

/** Runs `work` and passes if it called notFound(), as requireStaff() does for a part the organisation hasn't. */
export async function expectNotFound(work: () => Promise<unknown>): Promise<void> {
  const thrown = await work().then(
    () => undefined,
    (error: unknown) => error,
  );
  if ((thrown as { digest?: string } | undefined)?.digest !== "NEXT_HTTP_ERROR_FALLBACK;404")
    throw thrown instanceof Error ? thrown : new Error("expected notFound()");
}

/** Runs `work` and returns where it redirected to. Fails if it didn't. */
export async function expectRedirect(work: () => Promise<unknown>): Promise<string> {
  try {
    await work();
  } catch (error) {
    const to = redirectedTo(error);
    if (to) return to;
    throw error;
  }
  throw new Error("expected a redirect");
}
