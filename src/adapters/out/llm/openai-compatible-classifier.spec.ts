import { createClassifier } from './openai-compatible-classifier.js';

describe('classifier adapter', () => {
  it('returns unknown if credentials are not configured', async () => {
    const infer = createClassifier({ model: 'test' });
    expect(await infer('hola', ['SALUDO'])).toEqual({ label: 'unknown', confidence: 0 });
  });
});
