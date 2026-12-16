import { ChatOpenAI } from '@langchain/openai';
import { z } from 'zod';
import type { LlmConfig } from './openai-compatible-answer.js';
import type { GreeterDeps } from '../../../workflows/greeter/greeter.graph.js';

const labelSchema = z.object({ label: z.string(), confidence: z.number().min(0).max(1) });

/** Structured label inference. All failures are downgraded to unknown by the kit. */
export function createClassifier(config: LlmConfig): GreeterDeps['classify'] {
  if (!config.baseUrl || !config.apiKey) return async () => ({ label: 'unknown', confidence: 0 });
  const model = new ChatOpenAI({ model: config.model, apiKey: config.apiKey,
    configuration: { baseURL: config.baseUrl }, timeout: 30_000, maxRetries: 1 });
  const structured = model.withStructuredOutput(labelSchema);
  return async (input, labels) => {
    try {
      const result = await structured.invoke([
        { role: 'system', content: `Classify this hospital request in Spanish. Return a label from: ${labels.join(', ')}. Return confidence from 0 to 1. Do not answer the patient.` },
        { role: 'user', content: input },
      ]);
      return labelSchema.parse(result);
    } catch { return { label: 'unknown', confidence: 0 }; }
  };
}
