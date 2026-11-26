import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EMBEDDING_DIMS } from '@salvagelens/shared';
import { z } from 'zod';

import type { Env } from '../config/env.schema';

const EmbedResponseSchema = z.object({
  embedding: z.object({
    values: z.array(z.number()).length(EMBEDDING_DIMS),
  }),
});

/** Gemini `gemini-embedding-001` with outputDimensionality = EMBEDDING_DIMS. */
@Injectable()
export class EmbeddingsService {
  private readonly logger = new Logger(EmbeddingsService.name);
  private static readonly MODEL = 'gemini-embedding-001';

  constructor(private readonly config: ConfigService<Env, true>) {}

  async embedText(text: string): Promise<number[]> {
    const apiKey = this.config.get('GOOGLE_GENERATIVE_AI_API_KEY', {
      infer: true,
    });
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${EmbeddingsService.MODEL}:embedContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: `models/${EmbeddingsService.MODEL}`,
        content: { parts: [{ text }] },
        outputDimensionality: EMBEDDING_DIMS,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      this.logger.error(`Embedding failed: ${res.status} ${body}`);
      throw new Error(`Gemini embedding failed (${res.status})`);
    }

    const json: unknown = await res.json();
    const parsed = EmbedResponseSchema.safeParse(json);
    if (!parsed.success) {
      throw new Error(
        `Gemini embedding response dims mismatch (expected ${EMBEDDING_DIMS})`,
      );
    }
    return parsed.data.embedding.values;
  }
}
