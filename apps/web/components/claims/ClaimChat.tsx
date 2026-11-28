'use client';

import { Button, Input, Label, TextField } from '@heroui/react';
import { moderateClaimMessage } from '@salvagelens/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { Panel } from '@/components/ui/panel';
import { postPushClaimChat } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { createClient } from '@/lib/supabase/client';

const MessageRowSchema = z.object({
  id: z.string().uuid(),
  claim_id: z.string().uuid(),
  sender_id: z.string().uuid(),
  body: z.string(),
  created_at: z.string(),
});

type MessageRow = z.infer<typeof MessageRowSchema>;

type ClaimChatProps = {
  claimId: string;
  viewerId: string;
};

export function ClaimChat({ claimId, viewerId }: ClaimChatProps) {
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback(async () => {
    const supabase = createClient();
    const { data, error: queryError } = await supabase
      .from('claim_messages')
      .select('id, claim_id, sender_id, body, created_at')
      .eq('claim_id', claimId)
      .order('created_at', { ascending: true })
      .limit(200);

    if (queryError) {
      setError(queryError.message);
      return;
    }

    const rows: MessageRow[] = [];
    for (const row of data ?? []) {
      const parsed = MessageRowSchema.safeParse(row);
      if (parsed.success) {
        rows.push(parsed.data);
      }
    }
    setMessages(rows);
    setError(null);
  }, [claimId]);

  useEffect(() => {
    void load();
    const supabase = createClient();
    const channel = supabase
      .channel(`claim-chat-${claimId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'claim_messages',
          filter: `claim_id=eq.${claimId}`,
        },
        () => {
          void load();
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [claimId, load]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages.length]);

  async function send() {
    const moderated = moderateClaimMessage(draft);
    if (!moderated.ok) {
      setError(moderated.reason);
      return;
    }
    setBusy(true);
    setError(null);
    const supabase = createClient();
    const { error: rpcError } = await supabase.rpc('send_claim_message', {
      p_claim_id: claimId,
      p_body: moderated.body,
    });
    setBusy(false);
    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    const preview = moderated.body;
    setDraft('');
    await load();
    // Away-only push for the other participant (Nest gates on presence).
    void (async () => {
      try {
        const token = await getAccessToken();
        if (!token) {
          return;
        }
        await postPushClaimChat(token, {
          claim_id: claimId,
          preview,
        });
      } catch {
        // Non-blocking — Realtime toast still covers in-app.
      }
    })();
  }

  return (
    <Panel className="flex flex-col gap-3 p-3 sm:p-4">
      <h3 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
        Claim chat
      </h3>
      <p className="text-xs text-muted">
        Only you and the other party on this claim can see these messages.
      </p>
      <ul className="max-h-[min(16rem,40dvh)] space-y-2 overflow-y-auto overscroll-contain rounded-lg border border-border bg-surface p-3">
        {messages.length === 0 ? (
          <li className="text-sm text-muted">No messages yet.</li>
        ) : (
          messages.map((message) => {
            const mine = message.sender_id === viewerId;
            return (
              <li
                key={message.id}
                className={
                  mine
                    ? 'ml-4 break-words rounded-lg bg-accent/10 px-3 py-2 text-sm text-foreground sm:ml-6'
                    : 'mr-4 break-words rounded-lg border border-border px-3 py-2 text-sm text-foreground sm:mr-6'
                }
              >
                <p className="whitespace-pre-wrap">{message.body}</p>
                <p className="mt-1 text-[0.65rem] text-muted">
                  {new Date(message.created_at).toLocaleString()}
                </p>
              </li>
            );
          })
        )}
        <div ref={bottomRef} />
      </ul>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <TextField
          className="min-w-0 flex-1"
          value={draft}
          onChange={setDraft}
        >
          <Label className="sr-only">Message</Label>
          <Input
            placeholder="Write a message"
            maxLength={1000}
            enterKeyHint="send"
            autoComplete="off"
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                void send();
              }
            }}
          />
        </TextField>
        <Button
          className="min-h-11 w-full shrink-0 sm:w-auto"
          isPending={busy}
          isDisabled={draft.trim().length === 0}
          onPress={() => void send()}
        >
          Send
        </Button>
      </div>
      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </Panel>
  );
}
