import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';

import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
  );

  app.setGlobalPrefix('api/v1');
  app.enableCors({
    origin: true,
    credentials: true,
  });

  const portRaw = process.env.PORT;
  const port =
    portRaw !== undefined && portRaw.length > 0 ? Number(portRaw) : 3001;

  if (!Number.isFinite(port)) {
    throw new Error(`Invalid PORT: ${portRaw}`);
  }

  await app.listen(port, '0.0.0.0');
}

void bootstrap();
