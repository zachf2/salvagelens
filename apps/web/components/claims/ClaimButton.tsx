'use client';

import { useState } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { postClaim } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { useClaimStore } from '@/stores/claim-store';

type ClaimButtonProps = {
  deviceId: string;
  disabled?: boolean;
};

export function ClaimButton({ deviceId, disabled = false }: ClaimButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const setClaim = useClaimStore((s) => s.setClaim);
  const clear = useClaimStore((s) => s.clear);
  const claimId = useClaimStore((s) => s.claimId);
  const handoffPin = useClaimStore((s) => s.handoffPin);

  async function onClaim() {
    setError(null);
    const token = await getAccessToken();
    if (!token) {
      setError('Sign in to claim this device.');
      return;
    }
    setLoading(true);
    try {
      const claim = await postClaim(token, { device_id: deviceId });
      setClaim(claim.id, claim.handoff_pin);
      setOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Claim failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="space-y-2">
        <Button
          onClick={() => void onClaim()}
          disabled={disabled || loading}
          className="w-full sm:w-auto"
        >
          {loading ? 'Claiming…' : 'Claim device'}
        </Button>
        {error ? (
          <p className="text-sm text-hazard-lockout" role="alert">
            {error}
          </p>
        ) : null}
        {claimId && handoffPin && !open ? (
          <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
            Show handoff PIN
          </Button>
        ) : null}
      </div>

      <Dialog
        open={open && Boolean(handoffPin)}
        onClose={() => setOpen(false)}
        title="Handoff PIN"
        animateClassName="anim-claim-reveal"
      >
        <p className="text-sm text-ink-secondary">
          Share this one-time PIN with the donor at pickup. It will not be shown
          again after you leave this session.
        </p>
        <p
          className="anim-pin-pop mt-6 text-center font-semibold tracking-[0.35em] text-4xl text-ink"
          aria-live="polite"
        >
          {handoffPin}
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              clear();
              setOpen(false);
            }}
          >
            Dismiss
          </Button>
          <Button onClick={() => setOpen(false)}>Keep PIN</Button>
        </div>
      </Dialog>
    </>
  );
}
