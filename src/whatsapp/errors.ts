/** Renvoie `err.message` avec la cause sous-jacente (utile pour « fetch failed »). */
export function describeError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);
  const cause = (err as Error & { cause?: unknown }).cause;
  if (!cause) return err.message;
  const c = cause as { code?: string; message?: string };
  return `${err.message} (cause: ${[c.code, c.message ?? String(cause)].filter(Boolean).join(' ')})`;
}
