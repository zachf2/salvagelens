import { Module } from '@nestjs/common';

import { EmbeddingsModule } from '../embeddings/embeddings.module';
import { MatchingModule } from '../matching/matching.module';
import { DevicesController } from './devices.controller';
import { DevicesService } from './devices.service';

@Module({
  imports: [MatchingModule, EmbeddingsModule],
  controllers: [DevicesController],
  providers: [DevicesService],
})
export class DevicesModule {}
