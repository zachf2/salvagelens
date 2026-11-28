import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

import type { Env } from '../config/env.schema';

/** Pinned vision model — keep in sync with VisionService. */
const VISION_MODEL_ID = 'gemini-3.8-flash';

const requireFromHere = createRequire(__filename);

function readGoogleSdkVersion(): string | null {
  try {
    const pkgPath = requireFromHere.resolve('@ai-sdk/google/package.json');
    const raw = readFileSync(pkgPath, 'utf8');
    const parsed = JSON.parse(raw) as { version?: string };
    return typeof parsed.version === 'string' ? parsed.version : null;
  } catch {
    return null;
  }
}

@Controller('health')
export class HealthController {
  constructor(private readonly config: ConfigService<Env, true>) {}

  @Get()
  getHealth(): {
    status: 'ok';
    commit: string | null;
    google_sdk: string | null;
    vision_model: string;
    google_key_present: boolean;
  } {
    const key = this.config.get('GOOGLE_GENERATIVE_AI_API_KEY', {
      infer: true,
    });

    return {
      status: 'ok',
      commit: process.env.RAILWAY_GIT_COMMIT_SHA || null,
      google_sdk: readGoogleSdkVersion(),
      vision_model: VISION_MODEL_ID,
      google_key_present: typeof key === 'string' && key.length > 0,
    };
  }
}
