import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  PushSubscriptionSchema,
  type PushSubscription,
} from '@salvagelens/shared';

import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/auth-user';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { PushService } from './push.service';

@Controller('push')
@UseGuards(AuthGuard)
export class PushController {
  constructor(private readonly pushService: PushService) {}

  @Post('subscribe')
  async subscribe(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(PushSubscriptionSchema))
    body: PushSubscription,
  ): Promise<{ ok: true }> {
    await this.pushService.subscribe(user.id, body);
    return { ok: true };
  }
}
