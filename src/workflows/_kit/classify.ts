/** Only explicitly allowed, sufficiently confident labels can route a conversation. */
export async function classify(
  input: string,
  labels: readonly string[],
  infer: (
    input: string,
    labels: readonly string[],
  ) => Promise<{ label: string; confidence: number }>,
  threshold: number,
): Promise<string | 'unknown'> {
  try {
    const result = await infer(input, labels);
    if (
      result &&
      labels.includes(result.label) &&
      Number.isFinite(result.confidence) &&
      result.confidence >= threshold &&
      result.confidence <= 1
    )
      return result.label;
  } catch {
    // An unavailable classifier must never block a menu.
  }
  return 'unknown';
}
