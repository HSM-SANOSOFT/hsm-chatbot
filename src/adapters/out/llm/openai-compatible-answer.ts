import { ChatOpenAI } from '@langchain/openai';
import { Logger } from '@nestjs/common';
import type { SantiDeps } from '../../../engine/langgraph/santi.graph.js';

export const FALLBACK_ANSWER =
  'Disculpa, no entendí tu mensaje. Escribe "menú" para ver las opciones o "agente" para hablar con una persona.';

const SYSTEM_PROMPT = [
  'Eres Santi, el asistente virtual del Hospital Santamaría (Guayaquil, Ecuador).',
  'Responde en español, breve y cordial, en no más de 3 oraciones.',
  'No des diagnósticos ni indicaciones médicas; ante una urgencia, indica acudir a Emergencia o llamar al 911.',
  'Si no sabes algo, dilo y ofrece escribir "agente" para hablar con una persona.',
].join(' ');

export interface LlmConfig {
  baseUrl?: string;
  apiKey?: string;
  model: string;
}

/** Free-text answers through any OpenAI-compatible endpoint (OmniRoute at HSM). Never throws. */
export function createAnswer(config: LlmConfig): SantiDeps['answer'] {
  const logger = new Logger('LlmAnswer');
  if (!config.baseUrl || !config.apiKey) {
    logger.warn(
      'LLM_BASE_URL/LLM_API_KEY not set: free text gets the fallback answer',
    );
    return async () => FALLBACK_ANSWER;
  }
  const model = new ChatOpenAI({
    model: config.model,
    apiKey: config.apiKey,
    configuration: { baseURL: config.baseUrl },
    timeout: 30_000,
    maxRetries: 1,
  });
  return async (question) => {
    try {
      const res = await model.invoke([
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: question },
      ]);
      const text = typeof res.content === 'string' ? res.content.trim() : '';
      return text.length > 0 ? text : FALLBACK_ANSWER;
    } catch (error) {
      logger.error(`LLM call failed: ${(error as Error).message}`);
      return FALLBACK_ANSWER;
    }
  };
}
