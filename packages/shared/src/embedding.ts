/**
 * Gemini embedding output dimensions (`gemini-embedding-001` with
 * `outputDimensionality: 768`). Default 768; confirm with
 * `scripts/probe-embed-dims.mjs`. Migrations must use
 * `extensions.vector(EMBEDDING_DIMS)` only (no soft “N”).
 */
export const EMBEDDING_DIMS = 768;
