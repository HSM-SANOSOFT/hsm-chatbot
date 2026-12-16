import { z } from 'zod';
import type { MainMenuItem } from '../../../domain/message.js';
import type { HospitalApiPort } from '../../../ports/index.js';

const row = z.object({ NOM_COR: z.string().trim().min(1), ORDEN: z.number().int(), PALABRA: z.string().trim().min(1) });
const menu = z.array(row).min(1);

/** Hospital gateway HTTP boundary; fallback belongs to the workflow definition. */
export class GatewayHospitalApi implements HospitalApiPort {
  constructor(private readonly baseUrl: string, private readonly fetchImpl: typeof fetch = fetch, private readonly timeoutMs = 5_000) {}

  async getMainMenu(): Promise<MainMenuItem[]> {
    const response = await this.fetchImpl(new URL('common/chatbotMenus/principal', this.baseUrl), {
      method: 'GET', signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new Error(`Gateway menu failed: HTTP ${response.status}`);
    const rows = menu.parse(await response.json());
    return rows.map((entry) => ({ title: entry.NOM_COR, order: entry.ORDEN, keyword: entry.PALABRA }))
      .sort((a, b) => a.order - b.order);
  }
}
