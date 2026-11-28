import { describe, expect, it } from 'vitest';

import { moderateClaimMessage } from './chat-moderation.js';

describe('moderateClaimMessage', () => {
  it('accepts a normal message', () => {
    const result = moderateClaimMessage('  Meetup at Science North  ');
    expect(result).toEqual({ ok: true, body: 'Meetup at Science North' });
  });

  it('rejects empty / whitespace', () => {
    expect(moderateClaimMessage('').ok).toBe(false);
    expect(moderateClaimMessage('   ').ok).toBe(false);
  });

  it('rejects over-long bodies', () => {
    const result = moderateClaimMessage('x'.repeat(1001));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toMatch(/too long/i);
    }
  });

  it('blocks blocked words', () => {
    const result = moderateClaimMessage('what the fuck');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toMatch(/blocked/i);
    }
  });
});
