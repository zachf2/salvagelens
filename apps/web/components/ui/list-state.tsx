'use client';

import { Panel } from '@/components/ui/panel';

type ListStateProps = {
  online: boolean;
  error?: string | null;
  loading?: boolean;
  empty?: boolean;
  emptyMessage?: string;
  offlineMessage?: string;
};

export function ListState({
  online,
  error,
  loading,
  empty,
  emptyMessage = 'Nothing here yet.',
  offlineMessage = 'You appear offline. Showing what we have; reconnect to refresh.',
}: ListStateProps) {
  if (!online) {
    return (
      <Panel className="p-4 text-sm text-warning" role="status">
        {offlineMessage}
      </Panel>
    );
  }
  if (error) {
    return (
      <Panel className="p-4 text-sm text-danger" role="alert">
        {error}
      </Panel>
    );
  }
  if (loading) {
    return <Panel className="p-4 text-sm text-muted">Loading…</Panel>;
  }
  if (empty) {
    return <p className="text-sm text-muted">{emptyMessage}</p>;
  }
  return null;
}
