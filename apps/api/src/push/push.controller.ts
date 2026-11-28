import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ClaimChatNotifySchema,
  PresenceHeartbeatSchema,
  PushSubscriptionSchema,
  type ClaimChatNotify,
  type PresenceHeartbeat,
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

  /** Focus / visibility heartbeat — skips away-only push while present. */
  @Post('presence')
  async presence(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(PresenceHeartbeatSchema))
    body: PresenceHeartbeat,
  ): Promise<{ ok: true }> {
    await this.pushService.upsertPresence(user.id, body.client_id, body.visible);
    return { ok: true };
  }

  /** After send_claim_message RPC — push the other party if they are away. */
  @Post('claim-chat')
  async claimChat(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(ClaimChatNotifySchema))
    body: ClaimChatNotify,
  ): Promise<{ ok: true }> {
    await this.pushService.notifyClaimChat({
      senderId: user.id,
      claimId: body.claim_id,
      preview: body.preview,
      messageId: body.message_id,
    });
    return { ok: true };
  }
}
