import { loadEnv } from './env.js';

const required = {
  DATABASE_URL: 'postgres://u:p@db:5432/x',
  VALKEY_URL: 'redis://cache:6379',
};

describe('loadEnv', () => {
  it('treats variables left empty from .env.template as unset and applies defaults', () => {
    const env = loadEnv({
      ...required,
      NODE_ENV: '',
      APP_ROLE: '',
      PORT: '',
      AGGREGATION_MAX_MESSAGES: ' ',
      CHATWOOT_BASE_URL: '',
      LLM_BASE_URL: '',
      LLM_MODEL: '',
    });

    expect(env.NODE_ENV).toBe('development');
    expect(env.APP_ROLE).toBe('all');
    expect(env.PORT).toBe(3000);
    expect(env.AGGREGATION_MAX_MESSAGES).toBe(5);
    expect(env.CHATWOOT_BASE_URL).toBeUndefined();
    expect(env.LLM_BASE_URL).toBeUndefined();
  });

  it('still fails when a required variable is missing', () => {
    expect(() =>
      loadEnv({ VALKEY_URL: required.VALKEY_URL, DATABASE_URL: '' }),
    ).toThrow(/DATABASE_URL/);
  });
});
