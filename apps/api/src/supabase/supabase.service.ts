import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createClient,
  type SupabaseClient,
} from '@supabase/supabase-js';

import type { Env } from '../config/env.schema';

/**
 * Hosted Supabase clients.
 * - `admin`: secret key (`sb_secret_…`) for service writes / matching / cron.
 * - `asUser`: secret key + caller JWT so `auth.uid()` works in security-definer RPCs.
 */
@Injectable()
export class SupabaseService implements OnModuleInit {
  private adminClient!: SupabaseClient;

  constructor(private readonly config: ConfigService<Env, true>) {}

  onModuleInit(): void {
    const url = this.config.get('SUPABASE_URL', { infer: true });
    const secret = this.config.get('SUPABASE_SECRET_KEY', { infer: true });
    this.adminClient = createClient(url, secret, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  get admin(): SupabaseClient {
    return this.adminClient;
  }

  asUser(accessToken: string): SupabaseClient {
    const url = this.config.get('SUPABASE_URL', { infer: true });
    const secret = this.config.get('SUPABASE_SECRET_KEY', { infer: true });
    return createClient(url, secret, {
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
}
