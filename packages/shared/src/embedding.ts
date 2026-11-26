/**
 * Gemini `text-embedding-004` output dimensions.
 * Default 768; Phase 2 `scripts/probe-embed-dims.mjs` may confirm against the live API.
 * Migrations must use `extensions.vector(EMBEDDING_DIMS)` only (no soft “N”).
 */
export const EMBEDDING_DIMS = 768;
