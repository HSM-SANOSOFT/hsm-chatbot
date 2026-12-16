import { classify } from './classify.js';

describe('classify', () => {
  const labels = ['CITAS', 'RECETAS'] as const;

  it('accepts an allowed label at the confidence threshold', async () => {
    expect(await classify('cita', labels, async () => ({ label: 'CITAS', confidence: 0.8 }), 0.8)).toBe('CITAS');
  });

  it.each([
    { label: 'CITAS', confidence: 0.79 },
    { label: 'OTHER', confidence: 1 },
    { label: 'CITAS', confidence: Number.NaN },
    { label: 'CITAS', confidence: 2 },
    null,
  ])('rejects uncertain or invalid inference %s', async (result) => {
    expect(await classify('cita', labels, async () => result as { label: string; confidence: number }, 0.8)).toBe('unknown');
  });

  it('returns unknown on inference failure', async () => {
    expect(await classify('cita', labels, async () => { throw new Error('offline'); }, 0.8)).toBe('unknown');
  });
});
