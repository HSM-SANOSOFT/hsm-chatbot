import { GatewayHospitalApi } from './gateway-hospital-api.adapter.js';

describe('GatewayHospitalApi', () => {
  it('reads the authoritative array, trims labels and sorts by ORDEN', async () => {
    const fetchImpl = vi.fn(async () => ({ ok: true, json: async () => [
      { NOM_COR: 'Resultados ', ORDEN: 5, PALABRA: 'RESULTADOS' },
      { NOM_COR: 'Cotizaciones', ORDEN: 1, PALABRA: 'COTIZACIONES' },
    ] }) as Response) as typeof fetch;
    const api = new GatewayHospitalApi('https://example.invalid/api/', fetchImpl);
    expect(await api.getMainMenu()).toEqual([
      { title: 'Cotizaciones', order: 1, keyword: 'COTIZACIONES' },
      { title: 'Resultados', order: 5, keyword: 'RESULTADOS' },
    ]);
    expect(new URL(vi.mocked(fetchImpl).mock.calls[0]![0] as URL).pathname).toBe('/api/common/chatbotMenus/principal');
    expect(vi.mocked(fetchImpl).mock.calls[0]?.[1]).toMatchObject({ method: 'GET' });
  });

  it('rejects invalid or empty menu responses', async () => {
    for (const payload of [[], [{ NOM_COR: 'x', ORDEN: 1 }], { data: [] }]) {
      const api = new GatewayHospitalApi('https://example.invalid/', async () => ({ ok: true, json: async () => payload }) as Response);
      await expect(api.getMainMenu()).rejects.toThrow();
    }
  });

  it('rejects HTTP failure and bounds a stalled request', async () => {
    await expect(new GatewayHospitalApi('https://example.invalid/', async () => ({ ok: false, status: 503 }) as Response).getMainMenu()).rejects.toThrow();
    const fetchImpl = vi.fn(async (_url: URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('timed out')));
    })) as typeof fetch;
    await expect(new GatewayHospitalApi('https://example.invalid/', fetchImpl, 5).getMainMenu()).rejects.toThrow();
  });
});
