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
      GATEWAY_URL: '',
      CHATWOOT_TEAM_IDS: '',
      LLM_BASE_URL: '',
      LLM_MODEL: '',
    });

    expect(env.NODE_ENV).toBe('development');
    expect(env.APP_ROLE).toBe('all');
    expect(env.PORT).toBe(3000);
    expect(env.AGGREGATION_MAX_MESSAGES).toBe(5);
    expect(env.CHATWOOT_BASE_URL).toBeUndefined();
    expect(env.LLM_BASE_URL).toBeUndefined();
    expect(env.GATEWAY_URL).toBeUndefined();
    expect(env.CHATWOOT_TEAM_IDS).toEqual({});
  });

  it('still fails when a required variable is missing', () => {
    expect(() =>
      loadEnv({ VALKEY_URL: required.VALKEY_URL, DATABASE_URL: '' }),
    ).toThrow(/DATABASE_URL/);
  });

  it('parses symbolic team ids as positive integers', () => {
    expect(loadEnv({ ...required, CHATWOOT_TEAM_IDS: '{"general":3,"ce":7}' }).CHATWOOT_TEAM_IDS)
      .toEqual({ general: 3, ce: 7 });
    expect(() => loadEnv({ ...required, CHATWOOT_TEAM_IDS: '{"general":0}' })).toThrow(/CHATWOOT_TEAM_IDS/);
    expect(() => loadEnv({ ...required, CHATWOOT_TEAM_IDS: '{broken' })).toThrow(/CHATWOOT_TEAM_IDS/);
  });

  it('configures independent business-team routes', () => {
    const routes = '{"general":"chatwoot","ventas":"sales"}';
    expect(loadEnv({ ...required, TEAM_HANDOFF_ROUTES: routes }).TEAM_HANDOFF_ROUTES).toEqual({ general: 'chatwoot', ventas: 'sales' });
    expect(() => loadEnv({ ...required, TEAM_HANDOFF_ROUTES: '{broken' })).toThrow(/TEAM_HANDOFF_ROUTES/);
  });
});
