import { Controller, Get, UseGuards } from '@nestjs/common';

import { AuthGuard } from '../auth/auth.guard';
import { ImpactService, type LeaderboardEntry } from './impact.service';

@Controller('impact')
@UseGuards(AuthGuard)
export class ImpactController {
  constructor(private readonly impactService: ImpactService) {}

  @Get('leaderboard')
  async leaderboard(): Promise<{ entries: LeaderboardEntry[] }> {
    return this.impactService.leaderboard();
  }
}
