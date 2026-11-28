import { Module } from '@nestjs/common';

import { MatchingModule } from '../matching/matching.module';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';

@Module({
  imports: [MatchingModule],
  controllers: [DevicesController],
  providers: [DevicesService],
})
export class DevicesModule {}
