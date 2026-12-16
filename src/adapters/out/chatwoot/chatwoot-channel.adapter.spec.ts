import { ChatwootChannel } from './chatwoot-channel.adapter.js';

describe('ChatwootChannel.handoff', () => {
  const config = {
    baseUrl: 'https://example.invalid',
    apiToken: 'test-token',
    teamIds: { general: 3 },
  };

  it('assigns the configured team before opening the conversation', async () => {
    const requests: Array<{ path: string; body: unknown }> = [];
    const fetchImpl = vi.fn(async (url: URL | RequestInfo, init?: RequestInit) => {
      requests.push({ path: new URL(url instanceof URL ? url.href : typeof url === 'string' ? url : url.url).pathname, body: JSON.parse(init?.body as string) });
      return { ok: true } as Response;
    }) as typeof fetch;
    await new ChatwootChannel(config, fetchImpl).handoff('chatwoot:2:9', 'general');
    expect(requests).toEqual([
      { path: '/api/v1/accounts/2/conversations/9/assignments', body: { team_id: 3 } },
      { path: '/api/v1/accounts/2/conversations/9/toggle_status', body: { status: 'open' } },
    ]);
  });

  it('does not open or assign when the team is missing', async () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch;
    await expect(new ChatwootChannel(config, fetchImpl).handoff('chatwoot:2:9', 'unknown')).rejects.toThrow(/team.*unknown/i);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('does not open when assignment fails', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 403 }) as Response) as typeof fetch;
    await expect(new ChatwootChannel(config, fetchImpl).handoff('chatwoot:2:9', 'general')).rejects.toThrow(/HTTP 403/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
