import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';

import type { Env } from '../config/env.schema';

const SearchHitSchema = z.object({
  dataType: z.string().optional(),
  url: z.string().optional(),
  guideid: z.union([z.number(), z.string()]).optional(),
});

const SearchResponseSchema = z.object({
  results: z.array(SearchHitSchema).optional(),
});

@Injectable()
export class IfixitService {
  private readonly logger = new Logger(IfixitService.name);
  private static readonly TIMEOUT_MS = 4_000;

  constructor(private readonly config: ConfigService<Env, true>) {}

  /**
   * Search iFixit 2.0; returns a guide URL or null on any failure / missing key.
   */
  async findGuideUrl(query: string): Promise<string | null> {
    const apiKey = this.config.get('IFIXIT_API_KEY', { infer: true });
    if (apiKey === undefined || apiKey.length === 0) {
      return null;
    }

    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(),
      IfixitService.TIMEOUT_MS,
    );

    try {
      const encoded = encodeURIComponent(query);
      const res = await fetch(
        `https://www.ifixit.com/api/2.0/search/${encoded}`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${apiKey}`,
            Accept: 'application/json',
          },
          signal: controller.signal,
        },
      );

      if (!res.ok) {
        this.logger.warn(`iFixit search HTTP ${res.status}`);
        return null;
      }

      const json: unknown = await res.json();
      const parsed = SearchResponseSchema.safeParse(json);
      if (!parsed.success || !parsed.data.results?.length) {
        return null;
      }

      for (const hit of parsed.data.results) {
        if (hit.dataType === 'guide' || hit.guideid !== undefined) {
          if (typeof hit.url === 'string' && hit.url.startsWith('http')) {
            return hit.url;
          }
          if (hit.guideid !== undefined) {
            return `https://www.ifixit.com/Guide/${hit.guideid}`;
          }
        }
      }

      const first = parsed.data.results[0];
      if (first && typeof first.url === 'string' && first.url.startsWith('http')) {
        return first.url;
      }
      return null;
    } catch (err) {
      this.logger.warn(
        `iFixit search failed: ${err instanceof Error ? err.message : 'unknown'}`,
      );
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
}
