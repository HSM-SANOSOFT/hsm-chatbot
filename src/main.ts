import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { loadEnv } from './config/env.js';

async function bootstrap() {
  const env = loadEnv();
  const logger = new Logger('Bootstrap');

  if (env.APP_ROLE === 'worker') {
    // No HTTP server: only the queue worker runs.
    const app = await NestFactory.createApplicationContext(
      AppModule.forRoot(env),
    );
    app.enableShutdownHooks();
    logger.log('role=worker');
    return;
  }

  const app = await NestFactory.create(AppModule.forRoot(env));
  app.enableShutdownHooks();
  await app.listen(env.PORT, '0.0.0.0');
  logger.log(`role=${env.APP_ROLE} listening on :${env.PORT}`);
}

await bootstrap();
