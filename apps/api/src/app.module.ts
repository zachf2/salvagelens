import { Module } from '@nestjs/common';

import { ClaimsModule } from './claims/claims.module';
import { HealthModule } from './health/health.module';
import { IfixitModule } from './ifixit/ifixit.module';
import { MatchingModule } from './matching/matching.module';
import { PushModule } from './push/push.module';
import { VisionModule } from './vision/vision.module';

@Module({
  imports: [
    HealthModule,
    VisionModule,
    IfixitModule,
    MatchingModule,
    ClaimsModule,
    PushModule,
  ],
})
export class AppModule {}
