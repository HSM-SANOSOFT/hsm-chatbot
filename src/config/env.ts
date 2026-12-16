import { z } from 'zod';

/**
 * Environment contract. Parsed once at startup; the app refuses to boot on bad config.
 * Secrets come from the environment (or a `.env` file in development); never commit them.
 */
const EnvSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  /** `api` serves HTTP (webhooks, health). `worker` runs queue jobs. `all` does both (dev). */
  APP_ROLE: z.enum(['api', 'worker', 'all']).default('all'),
  PORT: z.coerce.number().int().positive().default(3000),

  DATABASE_URL: z.string().url(),
  VALKEY_URL: z.string().url(),

  /** Aggregation rule: run a turn after N buffered messages or after this much silence. */
  AGGREGATION_MAX_MESSAGES: z.coerce.number().int().positive().default(5),
  AGGREGATION_SILENCE_MS: z.coerce.number().int().nonnegative().default(30_000),

  CHATWOOT_BASE_URL: z.string().url().optional(),
  CHATWOOT_API_TOKEN: z.string().min(1).optional(),
  CHATWOOT_TEAM_IDS: z
    .string()
    .transform((value, context) => {
      try {
        return JSON.parse(value) as unknown;
      } catch {
        context.addIssue({ code: 'custom', message: 'must be a JSON object' });
        return z.NEVER;
      }
    })
    .pipe(z.record(z.string().min(1), z.number().int().positive()))
    .default({}),
  GATEWAY_URL: z.string().url().optional(),
  TEAM_HANDOFF_ROUTES: z.string().transform((value, context) => {
    try { return JSON.parse(value) as unknown; }
    catch { context.addIssue({ code: 'custom', message: 'must be a JSON object' }); return z.NEVER; }
  }).pipe(z.record(z.string().min(1), z.string().min(1))).default({}),
  /** Shared secret in the Agent Bot webhook URL: POST /webhooks/chatwoot/<secret>. */
  CHATWOOT_WEBHOOK_SECRET: z.string().min(16).optional(),

  /** OpenAI-compatible endpoint (OmniRoute). If unset, the bot answers free text with a fallback. */
  LLM_BASE_URL: z.string().url().optional(),
  LLM_API_KEY: z.string().min(1).optional(),
  LLM_MODEL: z.string().min(1).default('codex/gpt-6-luna-low'),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // A variable copied empty from .env.template counts as unset, so its default applies.
  const defined = Object.fromEntries(
    Object.entries(source).filter(
      ([, value]) => value !== undefined && value.trim() !== '',
    ),
  );
  const parsed = EnvSchema.safeParse(defined);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.')}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment: ${issues}`);
  }
  return parsed.data;
}
