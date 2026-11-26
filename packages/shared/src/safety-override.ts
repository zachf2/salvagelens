import type { HazardTier } from './hazard.js';

export type HazardOverrideInput = {
  brand: string;
  model: string;
  /** Open-chassis / component names (joined for matching). */
  components: string | readonly string[];
  /** Part labels or free-text labels (joined for matching). */
  labels: string | readonly string[];
};

function flatten(value: string | readonly string[]): string {
  if (typeof value === 'string') {
    return value;
  }
  return value.join(' ');
}

/**
 * Keyword patterns that force HIGH_VOLTAGE_LOCKOUT regardless of the LLM tier.
 * Matching is case-insensitive against brand + model + components + labels.
 */
const LOCKOUT_PATTERNS: RegExp[] = [
  /\bcrt\b/i,
  /\bmicrowave\b/i,
  /\blaser[\s-]?printer\b.*\bfuser\b|\bfuser\b.*\blaser[\s-]?printer\b/i,
  /\bups\b.*\blead[\s-]?acid\b|\blead[\s-]?acid\b.*\bups\b/i,
  /\bswollen\b.*\b(?:lipo|li[\s-]?po|battery|batteries)\b|\b(?:lipo|li[\s-]?po|battery|batteries)\b.*\bswollen\b/i,
];

/**
 * Returns `HIGH_VOLTAGE_LOCKOUT` when brand/model/components/labels match a
 * hard lockout keyword; otherwise `null` (keep the model-assigned tier).
 *
 * Nest pipeline order: `overrideHazardFromText` → apply tier → `applyHazardGate`.
 */
export function overrideHazardFromText(
  input: HazardOverrideInput,
): Extract<HazardTier, 'HIGH_VOLTAGE_LOCKOUT'> | null {
  const haystack = [
    input.brand,
    input.model,
    flatten(input.components),
    flatten(input.labels),
  ]
    .join(' ')
    .toLowerCase();

  for (const pattern of LOCKOUT_PATTERNS) {
    if (pattern.test(haystack)) {
      return 'HIGH_VOLTAGE_LOCKOUT';
    }
  }

  return null;
}
