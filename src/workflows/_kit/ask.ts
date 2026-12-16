import type { z } from 'zod';

/** Validate one answer, tracking a bounded count across checkpointed turns. */
export function ask<T>(
  schema: z.ZodType<T>,
  text: string,
  attempts: number,
  maxAttempts: number,
): { value: T | null; attempts: number; retry: boolean } {
  const parsed = schema.safeParse(text);
  if (parsed.success) return { value: parsed.data, attempts, retry: false };
  const next = attempts + 1;
  return { value: null, attempts: next, retry: next < maxAttempts };
}
