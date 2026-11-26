'use client';

import { useEffect, useState } from 'react';

import { Island } from '@/components/ui/island';
import { getImpactLeaderboard, type LeaderboardEntry } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

export function ImpactLeaderboard() {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const token = await getAccessToken();
        if (!token) {
          if (!cancelled) {
            setError('Sign in to view the impact leaderboard.');
            setEntries([]);
          }
          return;
        }
        const result = await getImpactLeaderboard(token);
        if (!cancelled) {
          setEntries(result.entries);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Island className="overflow-hidden p-0">
      <div className="border-b border-island-border px-5 py-4">
        <h2 className="text-lg font-semibold tracking-tight text-ink">
          Diverted impact
        </h2>
        <p className="mt-1 text-sm text-ink-muted">
          Kilograms and value recovered through completed handoffs.
        </p>
      </div>

      {loading ? (
        <p className="px-5 py-8 text-sm text-ink-muted">Loading…</p>
      ) : error ? (
        <p className="px-5 py-8 text-sm text-hazard-lockout" role="alert">
          {error}
        </p>
      ) : entries.length === 0 ? (
        <p className="px-5 py-8 text-sm text-ink-muted">
          No impact events yet. Complete a handoff to appear here.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] border-collapse text-left">
            <thead>
              <tr className="text-xs uppercase tracking-[0.12em] text-ink-muted">
                <th className="px-5 py-3 font-medium">Entity</th>
                <th className="px-5 py-3 font-medium">Kind</th>
                <th className="px-5 py-3 font-medium">kg</th>
                <th className="px-5 py-3 font-medium">USD</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr
                  key={`${entry.kind}-${entry.key}`}
                  className="border-t border-island-border/80"
                >
                  <td className="px-5 py-4 text-sm text-ink">{entry.key}</td>
                  <td className="px-5 py-4">
                    <span className="tag-pill border border-island-border bg-white/5 text-ink-secondary">
                      {entry.kind}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-sm tabular-nums text-ink-secondary">
                    {entry.kg_diverted.toFixed(1)}
                  </td>
                  <td className="px-5 py-4 text-sm tabular-nums text-ink-secondary">
                    ${entry.value_saved_usd.toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Island>
  );
}
