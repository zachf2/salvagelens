import { Module } from '@nestjs/common';

import { EmbeddingsModule } from '../embeddings/embeddings.module';
import { IfixitModule } from '../ifixit/ifixit.module';
import { MatchingModule } from '../matching/matching.module';
import { VisionController } from './vision.controller';
import { VisionService } from './vision.service';

@Module({
  imports: [IfixitModule, EmbeddingsModule, MatchingModule],
  controllers: [VisionController],
  providers: [VisionService],
  exports: [VisionService],
})
export class VisionModule {}
