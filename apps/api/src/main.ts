import './load-env';
import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { env } from './env';
import { configureApp } from './setup';

async function bootstrap() {
  const config = env();
  const app = configureApp(await NestFactory.create(AppModule, { bufferLogs: false }));
  await app.listen(config.PORT);
  new Logger('Bootstrap').log(`API listening on port ${config.PORT} (prefix /api)`);
}

void bootstrap();
