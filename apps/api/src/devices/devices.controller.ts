import { Controller, Param, Post, UseGuards } from '@nestjs/common';
import { z } from 'zod';

import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthUser } from '../auth/auth-user';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { DevicesService } from './devices.service';

@Controller('devices')
@UseGuards(AuthGuard)
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Post(':id/publish')
  async publish(
    @CurrentUser() user: AuthUser,
    @Param('id', new ZodValidationPipe(z.string().uuid())) id: string,
  ): Promise<{ ok: true; device_id: string }> {
    return this.devicesService.publish(user, id);
  }
}
