import { Module } from '@nestjs/common';

import { PushModule } from '../push/push.module';
import { MatchingService } from './matching.service';

@Module({
  imports: [PushModule],
  providers: [MatchingService],
  exports: [MatchingService],
})
export class MatchingModule {}
