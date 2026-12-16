import { handoff } from './handoff.js';

describe('handoff', () => {
  it('provides a team and origin text for the graph without invoking a channel', () => {
    expect(handoff('general', 'Te comunico')).toEqual({
      outbox: [{ kind: 'text', text: 'Te comunico' }],
      handoffRequested: 'general',
    });
  });
});
