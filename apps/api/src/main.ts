import 'reflect-metadata';

import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';

import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  // Vision scans POST multi-frame JPEG base64; default Fastify bodyLimit is 1MB.
  // requestTimeout 0 = no app-level cut (Railway edge still ~5 min idle / 15 min).
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({
      bodyLimit: 12 * 1024 * 1024,
      requestTimeout: 0,
    }),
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
