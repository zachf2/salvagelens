import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';

import { AuthModule } from './auth/auth.module';
import { ClaimsModule } from './claims/claims.module';
import { DevicesModule } from './devices/devices.module';
import { EnvSchema } from './config/env.schema';
import { HealthModule } from './health/health.module';
import { IfixitModule } from './ifixit/ifixit.module';
import { ImpactModule } from './impact/impact.module';
import { MatchingModule } from './matching/matching.module';
import { PushModule } from './push/push.module';
import { SupabaseModule } from './supabase/supabase.module';
import { VisionModule } from './vision/vision.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: (raw) => EnvSchema.parse(raw),
    }),
    ScheduleModule.forRoot(),
    AuthModule,
    SupabaseModule,
    HealthModule,
    VisionModule,
    IfixitModule,
    MatchingModule,
    ClaimsModule,
    DevicesModule,
    PushModule,
    ImpactModule,
  ],
})
export class AppModule {}
