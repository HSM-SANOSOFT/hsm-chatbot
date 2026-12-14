import { mapChatwootWebhook, parseConversationId } from './chatwoot.mapper.js';

const base = {
  event: 'message_created',
  id: 991,
  content: 'Hola',
  message_type: 'incoming',
  created_at: '2026-12-14T21:00:00.000Z',
  account: { id: 1 },
  conversation: { id: 38277, status: 'pending' },
};

describe('mapChatwootWebhook', () => {
  it('maps an incoming message of a bot-owned conversation', () => {
    expect(mapChatwootWebhook(base)).toEqual({
      ok: true,
      message: {
        conversationId: 'chatwoot:1:38277',
        externalId: '991',
        text: 'Hola',
        receivedAt: '2026-12-14T21:00:00.000Z',
      },
    });
  });

  it('ignores conversation_* events that carry no conversation object', () => {
    expect(
      mapChatwootWebhook({ event: 'conversation_status_changed', id: 1 }),
    ).toEqual({
      ok: false,
      reason: 'not-a-message',
    });
  });

  it('ignores outgoing messages (the bot or an agent talking)', () => {
    expect(
      mapChatwootWebhook({ ...base, message_type: 'outgoing' }),
    ).toMatchObject({ ok: false });
  });

  it('ignores conversations a human agent already took', () => {
    expect(
      mapChatwootWebhook({ ...base, conversation: { id: 1, status: 'open' } }),
    ).toEqual({
      ok: false,
      reason: 'not-bot-owned',
    });
  });

  it('ignores empty content (stickers, attachments only)', () => {
    expect(mapChatwootWebhook({ ...base, content: '  ' })).toEqual({
      ok: false,
      reason: 'empty',
    });
  });

  it('round-trips conversation ids', () => {
    expect(parseConversationId('chatwoot:1:38277')).toEqual({
      accountId: 1,
      conversationNumber: 38277,
    });
    expect(() => parseConversationId('web:abc')).toThrow();
  });
});
