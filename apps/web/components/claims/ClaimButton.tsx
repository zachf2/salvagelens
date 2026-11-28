'use client';

import { Button } from '@heroui/react';
import { useState } from 'react';

import { Dialog } from '@/components/ui/dialog';
import { postClaim } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { createClient } from '@/lib/supabase/client';
import { notifyClaimRequested } from '@/lib/toasts';

type ClaimButtonProps = {
  deviceId: string;
  donorId?: string;
  disabled?: boolean;
};

export function ClaimButton({
  deviceId,
  donorId,
  disabled = false,
}: ClaimButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [requested, setRequested] = useState(false);

  async function onClaim() {
    setError(null);
    const supabase = createClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const viewerId = sessionData.session?.user.id ?? null;
    if (donorId && viewerId && donorId === viewerId) {
      setError("You can't claim your own device.");
      return;
    }
    const token = await getAccessToken();
    if (!token) {
      setError('Sign in to request this device.');
      return;
    }
    setLoading(true);
    try {
      await postClaim(token, { device_id: deviceId });
      setRequested(true);
      setOpen(true);
      notifyClaimRequested();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Claim request failed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="space-y-2">
        <Button
          onPress={() => void onClaim()}
          isDisabled={disabled || loading || requested}
          isPending={loading}
          className="min-h-11 w-full sm:w-auto"
        >
          {requested
            ? 'Request sent'
            : loading
              ? 'Requesting…'
              : 'Request claim'}
        </Button>
        {error ? (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title="Claim requested"
        animateClassName="anim-claim-reveal"
      >
        <p className="text-sm text-muted">
          The owner must approve your request before handoff. You will get a
          notification when they decide. Check Claims for status.
        </p>
        <div className="mt-6 flex justify-end">
          <Button className="min-h-11 w-full sm:w-auto" onPress={() => setOpen(false)}>
            Got it
          </Button>
        </div>
      </Dialog>
    </>
  );
}
