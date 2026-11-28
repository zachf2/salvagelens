import 'reflect-metadata';

import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Module,
} from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { DeviceScan, VisionScanResponse } from '@salvagelens/shared';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { AuthGuard } from '../src/auth/auth.guard';
import { AuthModule } from '../src/auth/auth.module';
import { EmbeddingsModule } from '../src/embeddings/embeddings.module';
import { EmbeddingsService } from '../src/embeddings/embeddings.service';
import { IfixitModule } from '../src/ifixit/ifixit.module';
import { IfixitService } from '../src/ifixit/ifixit.service';
import { PushModule } from '../src/push/push.module';
import { SupabaseModule } from '../src/supabase/supabase.module';
import { SupabaseService } from '../src/supabase/supabase.service';
import { VisionController } from '../src/vision/vision.controller';
import { VisionService } from '../src/vision/vision.service';
import fixture from './fixtures/router-scan-request.json';

vi.mock('ai', () => ({
  generateObject: vi.fn(async () => {
    const object: DeviceScan = {
      brand: 'TP-Link',
      model: 'Archer C7',
      open_chassis_components: ['PCB', 'antennas', 'wall-wart PSU'],
      has_persistent_storage: true,
      estimated_weight_kg: 0.6,
      salvageable_parts: [
        {
          kind: 'PCB',
          label: 'Wi-Fi router main PCB board',
          salvage_probability: 0.85,
          estimated_value_usd: 12,
        },
        {
          kind: 'PSU',
          label: '12V wall wart PSU power supply',
          salvage_probability: 0.9,
          estimated_value_usd: 4,
        },
      ],
      hazard_tier: 'SAFE_LOW_VOLTAGE',
      teardown_steps: [
        'Unplug power',
        'Remove case screws',
        'Lift PCB',
        'Detach antennas',
      ],
      ifixit_guide_url: null,
      estimated_total_value_usd: 16,
    };
    return { object };
  }),
}));

@Injectable()
class TestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      user?: { id: string; accessToken: string };
    }>();
    req.user = {
      id: 'dddddddd-dddd-dddd-dddd-dddddddddddd',
      accessToken: 'test-access-token',
    };
    return true;
  }
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [
        () => ({
          SUPABASE_URL: 'https://example.supabase.co',
          SUPABASE_SECRET_KEY: 'sb_secret_test',
          GOOGLE_GENERATIVE_AI_API_KEY: 'test-gemini-key',
          VAPID_PUBLIC_KEY: 'test-vapid-public',
          VAPID_PRIVATE_KEY: 'test-vapid-private',
          VAPID_SUBJECT: 'mailto:test@example.com',
          PORT: 3001,
        }),
      ],
    }),
    AuthModule,
    SupabaseModule,
    IfixitModule,
    EmbeddingsModule,
    PushModule,
  ],
  controllers: [VisionController],
  providers: [VisionService],
})
class VisionE2eModule {}

describe('Vision scan e2e (Gemini mocked)', () => {
  let app: NestFastifyApplication;
  const deviceId = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';

  beforeAll(async () => {
    const embedding = Array.from({ length: 768 }, () => 0.01);

    const moduleRef = await Test.createTestingModule({
      imports: [VisionE2eModule],
    })
      .overrideGuard(AuthGuard)
      .useClass(TestAuthGuard)
      .overrideProvider(SupabaseService)
      .useValue({
        admin: {
          from: (table: string) => {
            if (table === 'devices') {
              return {
                insert: () => ({
                  select: () => ({
                    single: async () => ({
                      data: { id: deviceId },
                      error: null,
                    }),
                  }),
                }),
              };
            }
            if (table === 'inferred_parts') {
              return {
                insert: async () => ({ error: null }),
              };
            }
            // Away-push presence / subscriptions (best-effort after scan).
            if (table === 'user_presence' || table === 'push_subscriptions') {
              return {
                select: () => ({
                  eq: () => ({
                    eq: () => ({
                      gte: () => ({
                        limit: async () => ({ data: [], error: null }),
                      }),
                    }),
                    limit: async () => ({ data: [], error: null }),
                  }),
                }),
              };
            }
            throw new Error(`unexpected table ${table}`);
          },
        },
        asUser: () => ({
          rpc: async () => ({ data: null, error: null }),
        }),
        onModuleInit: () => undefined,
      })
      .overrideProvider(EmbeddingsService)
      .useValue({
        embedText: async () => embedding,
      })
      .overrideProvider(IfixitService)
      .useValue({
        findGuideUrl: async () => null,
      })
      .compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
    );
    app.setGlobalPrefix('api/v1');
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /api/v1/vision/scan returns gated DeviceScan + device_id', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/vision/scan',
      headers: {
        authorization: 'Bearer test',
        'content-type': 'application/json',
      },
      payload: fixture,
    });

    expect([200, 201]).toContain(res.statusCode);
    const body = JSON.parse(res.body) as VisionScanResponse;
    expect(body.device_id).toBe(deviceId);
    expect(body.hazard_tier).toBe('SAFE_LOW_VOLTAGE');
    expect(body.teardown_steps.length).toBeGreaterThan(0);
    expect(body.brand).toBe('TP-Link');
  });
});
