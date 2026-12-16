import { Logger } from '@nestjs/common';
import { LogChannel } from './log-channel.adapter.js';

describe('LogChannel', () => {
  it('logs metadata only, never message or menu content', async () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    try {
      const channel = new LogChannel();
      await channel.send('dev:1', { kind: 'text', text: 'private text' });
      await channel.send('dev:1', { kind: 'menu', text: 'private menu', options: [{ id: 'x', title: 'private title' }] });
      await channel.handoff('dev:1', 'general');
      const lines = log.mock.calls.map(([line]) => String(line));
      expect(lines).toHaveLength(3);
      expect(lines.every((line) => line.includes('dev:1'))).toBe(true);
      expect(lines.join(' ')).not.toMatch(/private text|private menu|private title/);
    } finally {
      log.mockRestore();
    }
  });
});
