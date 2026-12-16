import {
  Controller,
  Get,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { Pool } from 'pg';
import { REDIS } from '../../../app.tokens.js';
import { PG_POOL } from '../../../infrastructure.js';

@Controller('health')
export class HealthController {
  constructor(
    @Inject(REDIS) private readonly redis: Redis,
    @Inject(PG_POOL) private readonly pool: Pool,
  ) {}

  @Get()
  async check(): Promise<{ status: 'ok'; valkey: 'up'; postgres: 'up' }> {
    try {
      await Promise.all([this.redis.ping(), this.pool.query('select 1')]);
    } catch (error) {
      throw new ServiceUnavailableException((error as Error).message);
    }
    return { status: 'ok', valkey: 'up', postgres: 'up' };
  }
}
