import { z } from 'zod';
import { ask } from './ask.js';

describe('ask', () => {
  const schema = z.string().trim().min(2);

  it('returns the validated value without retrying', () => {
    expect(ask(schema, '  sí  ', 0, 3)).toEqual({ value: 'sí', attempts: 0, retry: false });
  });

  it('increments attempts for invalid input and stops at the cap', () => {
    expect(ask(schema, 'x', 0, 3)).toEqual({ value: null, attempts: 1, retry: true });
    expect(ask(schema, '', 2, 3)).toEqual({ value: null, attempts: 3, retry: false });
  });
});
