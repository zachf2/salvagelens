import { toast } from '@heroui/react';

export type ToastAction = {
  label: string;
  href?: string;
  onPress?: () => void;
};

function resolveActionPress(action?: ToastAction): (() => void) | undefined {
  if (!action) {
    return undefined;
  }
  if (action.onPress) {
    return action.onPress;
  }
  if (action.href) {
    return () => {
      window.location.assign(action.href!);
    };
  }
  return undefined;
}

type NotifyOptions = {
  description?: string;
  timeout?: number;
  action?: ToastAction;
};

function withAction(
  options: NotifyOptions,
): {
  description?: string;
  timeout?: number;
  actionProps?: { children: string; onPress: () => void };
} {
  const onPress = resolveActionPress(options.action);
  return {
    description: options.description,
    timeout: options.timeout ?? 6000,
    actionProps:
      options.action && onPress
        ? { children: options.action.label, onPress }
        : undefined,
  };
}

/** Scan / vision recognition finished — deep-link to the new device. */
export function notifyScanFinished(input: {
  deviceId: string;
  brand: string;
  model: string;
  action?: ToastAction;
}): string {
  const label = `${input.brand} ${input.model}`.trim() || 'Device';
  return toast.success('Scan finished', {
    ...withAction({
      description: `${label} is in your inventory.`,
      timeout: 10_000,
      action: input.action ?? {
        label: 'View device',
        href: `/devices/${input.deviceId}`,
      },
    }),
  });
}

export function notifyScanFailed(message: string): string {
  return toast.danger('Scan failed', {
    description: message,
    timeout: 8000,
  });
}

export function notifyClaimChatMessage(input: {
  preview: string;
  deviceId?: string;
  claimId: string;
  action?: ToastAction;
}): string {
  const preview =
    input.preview.length > 120
      ? `${input.preview.slice(0, 117)}…`
      : input.preview;
  return toast.info('New claim message', {
    ...withAction({
      description: preview,
      timeout: 8000,
      action: input.action ?? {
        label: 'Open chat',
        href: input.deviceId
          ? `/claims?device=${encodeURIComponent(input.deviceId)}`
          : '/claims',
      },
    }),
  });
}

export function notifyHandoffComplete(input?: {
  action?: ToastAction;
}): string {
  return toast.success('Handoff complete', {
    ...withAction({
      description: 'The claim is archived off live feeds.',
      timeout: 7000,
      action: input?.action ?? { label: 'Impact', href: '/impact' },
    }),
  });
}

export function notifyDropoffComplete(input?: {
  action?: ToastAction;
}): string {
  return toast.success('Drop-off recorded', {
    ...withAction({
      description: 'Lockout marked complete and archived.',
      timeout: 7000,
      action: input?.action ?? { label: 'Inventory', href: '/inventory' },
    }),
  });
}

export function notifyDepotRouted(input?: { action?: ToastAction }): string {
  return toast.info('Routed to depot', {
    ...withAction({
      description: 'Take this lockout to a certified Sudbury drop-off.',
      timeout: 7000,
      action: input?.action ?? { label: 'Depots', href: '/depots' },
    }),
  });
}

export function notifyClaimRequested(input?: {
  action?: ToastAction;
}): string {
  return toast.success('Claim requested', {
    ...withAction({
      description: 'Waiting for the owner to approve.',
      timeout: 6000,
      action: input?.action ?? { label: 'Claims', href: '/claims' },
    }),
  });
}

export function notifyClaimOnYours(input: {
  label: string;
  deviceId: string;
  action?: ToastAction;
}): string {
  return toast.info('Claim request on your device', {
    ...withAction({
      description: `${input.label} needs your approval.`,
      timeout: 9000,
      action: input.action ?? {
        label: 'Review',
        href: `/claims?device=${encodeURIComponent(input.deviceId)}`,
      },
    }),
  });
}

export function notifyClaimApproved(input: {
  deviceId: string;
  action?: ToastAction;
}): string {
  return toast.success('Claim approved', {
    ...withAction({
      description: 'Meet for handoff with the PIN the owner shares.',
      timeout: 9000,
      action: input.action ?? {
        label: 'Open claim',
        href: `/claims?device=${encodeURIComponent(input.deviceId)}`,
      },
    }),
  });
}

export function notifyClaimRejected(input: {
  deviceId: string;
  action?: ToastAction;
}): string {
  return toast.warning('Claim rejected', {
    ...withAction({
      description: 'The owner declined this request.',
      timeout: 8000,
      action: input.action ?? {
        label: 'Claims',
        href: `/claims?device=${encodeURIComponent(input.deviceId)}`,
      },
    }),
  });
}

export function notifyDeviceListed(): string {
  return toast.success('Listed in catalog', {
    description: 'Wishlist matches will notify interested harvesters.',
    timeout: 5000,
  });
}

export function notifyDeviceUnlisted(): string {
  return toast.info('Unlisted', {
    description: 'Back in your inventory — not shown in the catalog.',
    timeout: 5000,
  });
}
