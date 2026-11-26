import { Module } from '@nestjs/common';

import { IfixitService } from './ifixit.service';

@Module({
  providers: [IfixitService],
  exports: [IfixitService],
})
export class IfixitModule {}
