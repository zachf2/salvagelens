import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import {
  ClaimCompleteRequestSchema,
  ClaimCreateRequestSchema,
  type ClaimCompleteRequest,
  type ClaimCreateRequest,
  type ClaimDTO,
} from '@salvagelens/shared';
import { z } from 'zod';

import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/auth-user';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { ClaimsService } from './claims.service';

@Controller('claims')
@UseGuards(AuthGuard)
export class ClaimsController {
  constructor(private readonly claimsService: ClaimsService) {}

  @Post()
  async create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(ClaimCreateRequestSchema))
    body: ClaimCreateRequest,
  ): Promise<ClaimDTO> {
    return this.claimsService.create(user, body);
  }

  /** Demo: force-run expiry release without waiting for cron. */
  @Post('release-expired')
  async releaseExpired(): Promise<{ released: number }> {
    return this.claimsService.releaseExpired();
  }

  @Post(':id/approve')
  async approve(
    @CurrentUser() user: AuthUser,
    @Param('id', new ZodValidationPipe(z.string().uuid())) id: string,
  ): Promise<ClaimDTO> {
    return this.claimsService.approve(user, id);
  }

  @Post(':id/reject')
  async reject(
    @CurrentUser() user: AuthUser,
    @Param('id', new ZodValidationPipe(z.string().uuid())) id: string,
  ): Promise<{ ok: true }> {
    return this.claimsService.reject(user, id);
  }

  @Post(':id/complete')
  async complete(
    @CurrentUser() user: AuthUser,
    @Param('id', new ZodValidationPipe(z.string().uuid())) id: string,
    @Body(new ZodValidationPipe(ClaimCompleteRequestSchema))
    body: ClaimCompleteRequest,
  ): Promise<{ ok: true }> {
    return this.claimsService.complete(user, id, body);
  }
}
