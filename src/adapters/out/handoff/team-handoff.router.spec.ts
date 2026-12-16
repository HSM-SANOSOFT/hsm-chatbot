import { TeamHandoffRouter } from './team-handoff.router.js';

describe('TeamHandoffRouter', () => {
  it('routes different business teams to different adapters', async () => {
    const calls: string[] = [];
    const router = new TeamHandoffRouter({ ventas: 'sales', general: 'chat' }, {
      sales: { handoff: async () => { calls.push('sales'); } },
      chat: { handoff: async () => { calls.push('chat'); } },
    });
    await router.handoff('c', 'ventas');
    await router.handoff('c', 'general');
    expect(calls).toEqual(['sales', 'chat']);
  });

  it('fails closed for an unmapped team or missing adapter', async () => {
    const router = new TeamHandoffRouter({ general: 'missing' }, {});
    await expect(router.handoff('c', 'soporte')).rejects.toThrow();
    await expect(router.handoff('c', 'general')).rejects.toThrow();
  });
});
