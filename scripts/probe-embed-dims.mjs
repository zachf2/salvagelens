#!/usr/bin/env node
/**
 * Probe Gemini embedding output dimensions (gemini-embedding-001 @ 768).
 *
 * Usage:
 *   GOOGLE_GENERATIVE_AI_API_KEY=... node scripts/probe-embed-dims.mjs
 *
 * If the key is missing, prints the Phase 1 default (768) and exits 0 without
 * calling the API. Phase 2 migrations should use the confirmed dim.
 *
 * Confirm that the printed value matches EMBEDDING_DIMS in
 * packages/shared/src/embedding.ts (default 768).
 */

const DEFAULT_DIMS = 768;
const MODEL = 'gemini-embedding-001';

const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;

if (!apiKey) {
  console.log(
    JSON.stringify({
      skipped: true,
      reason: 'GOOGLE_GENERATIVE_AI_API_KEY not set',
      embedding_dims: DEFAULT_DIMS,
      model: MODEL,
      hint: 'Set GOOGLE_GENERATIVE_AI_API_KEY to probe the live API.',
    }),
  );
  process.exit(0);
}

const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:embedContent?key=${encodeURIComponent(apiKey)}`;

const res = await fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    model: `models/${MODEL}`,
    content: { parts: [{ text: 'salvage stepper motor NEMA PSU' }] },
    outputDimensionality: DEFAULT_DIMS,
  }),
});

if (!res.ok) {
  const body = await res.text();
  console.error(`Gemini embed failed (${res.status}): ${body}`);
  process.exit(1);
}

const json = await res.json();
const values = json?.embedding?.values;

if (!Array.isArray(values)) {
  console.error('Unexpected response shape; expected embedding.values array.');
  console.error(JSON.stringify(json, null, 2));
  process.exit(1);
}

console.log(
  JSON.stringify({
    skipped: false,
    embedding_dims: values.length,
    model: MODEL,
    matches_default: values.length === DEFAULT_DIMS,
  }),
);
