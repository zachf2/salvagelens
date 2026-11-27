'use client';

import { Chip, Table } from '@heroui/react';
import { useEffect, useState } from 'react';
import { z } from 'zod';

import { Panel } from '@/components/ui/panel';
import { createClient } from '@/lib/supabase/client';

const LeaderboardEntrySchema = z.object({
  key: z.string(),
  kind: z.enum(['org', 'user']),
  kg_diverted: z.coerce.number(),
  value_saved_usd: z.coerce.number(),
});

type LeaderboardEntry = z.infer<typeof LeaderboardEntrySchema>;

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
        const supabase = createClient();
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData.session) {
          if (!cancelled) {
            setError('Sign in to view the impact leaderboard.');
            setEntries([]);
          }
          return;
        }
        const { data, error: queryError } = await supabase.rpc('impact_leaderboard');
        if (queryError) {
          throw new Error(queryError.message);
        }
        const parsed = z.array(LeaderboardEntrySchema).parse(data ?? []);
        if (!cancelled) {
          setEntries(parsed);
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
    <Panel className="overflow-hidden p-0">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">
          Diverted impact
        </h2>
        <p className="mt-1 text-sm text-muted">
          Kilograms and value recovered through completed handoffs.
        </p>
      </div>

      {loading ? (
        <p className="px-5 py-8 text-sm text-muted">Loading…</p>
      ) : error ? (
        <p className="px-5 py-8 text-sm text-danger" role="alert">
          {error}
        </p>
      ) : entries.length === 0 ? (
        <p className="px-5 py-8 text-sm text-muted">
          No impact events yet. Complete a handoff to appear here.
        </p>
      ) : (
        <Table variant="secondary">
          <Table.ScrollContainer>
            <Table.Content aria-label="Impact leaderboard" className="min-w-[28rem]">
              <Table.Header>
                <Table.Column isRowHeader>Entity</Table.Column>
                <Table.Column>Kind</Table.Column>
                <Table.Column>kg</Table.Column>
                <Table.Column>USD</Table.Column>
              </Table.Header>
              <Table.Body>
                {entries.map((entry) => (
                  <Table.Row key={`${entry.kind}-${entry.key}`} id={`${entry.kind}-${entry.key}`}>
                    <Table.Cell>{entry.key}</Table.Cell>
                    <Table.Cell>
                      <Chip size="sm" variant="secondary">
                        {entry.kind}
                      </Chip>
                    </Table.Cell>
                    <Table.Cell>
                      <span className="tabular-nums">{entry.kg_diverted.toFixed(1)}</span>
                    </Table.Cell>
                    <Table.Cell>
                      <span className="tabular-nums">
                        ${entry.value_saved_usd.toFixed(2)}
                      </span>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>
        </Table>
      )}
    </Panel>
  );
}
