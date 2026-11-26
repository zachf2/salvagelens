import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  VisionScanRequestSchema,
  type VisionScanRequest,
  type VisionScanResponse,
} from '@salvagelens/shared';

import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/auth-user';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { VisionService } from './vision.service';

@Controller('vision')
@UseGuards(AuthGuard)
export class VisionController {
  constructor(private readonly visionService: VisionService) {}

  @Post('scan')
  async scan(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(VisionScanRequestSchema))
    body: VisionScanRequest,
  ): Promise<VisionScanResponse> {
    return this.visionService.scan(user, body);
  }
}
