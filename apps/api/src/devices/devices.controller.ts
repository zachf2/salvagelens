import { Body, Controller, Param, Post, UseGuards } from '@nestjs/common';
import {
  DeviceContentUpdateSchema,
  DevicePublishRequestSchema,
  type DeviceContentUpdate,
  type DevicePublishRequest,
  type DeviceScan,
} from '@salvagelens/shared';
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
    @Body(new ZodValidationPipe(DevicePublishRequestSchema))
    body: DevicePublishRequest,
  ): Promise<{ ok: true; device_id: string }> {
    return this.devicesService.publish(user, id, body);
  }

  @Post(':id/content')
  async updateContent(
    @CurrentUser() user: AuthUser,
    @Param('id', new ZodValidationPipe(z.string().uuid())) id: string,
    @Body(new ZodValidationPipe(DeviceContentUpdateSchema))
    body: DeviceContentUpdate,
  ): Promise<{ ok: true; scan: DeviceScan }> {
    return this.devicesService.updateContent(user, id, body);
  }
}
