'use client';

import { ArrowRightIcon } from '@heroicons/react/24/outline';
import { Button, Chip, Input, Label, TextArea, TextField } from '@heroui/react';
import {
  DeviceContentUpdateSchema,
  SalvagePartKindSchema,
  type DeviceContentUpdate,
  type DeviceScan,
  type SalvagePartKind,
  type SalvageablePart,
} from '@salvagelens/shared';
import Link from 'next/link';
import { useState } from 'react';

import { Panel } from '@/components/ui/panel';
import { updateDeviceContent } from '@/lib/api';
import { getAccessToken } from '@/lib/session';

const PART_KINDS = SalvagePartKindSchema.options;

type PartDraft = {
  key: string;
  kind: SalvagePartKind;
  label: string;
  salvage_probability: number;
  value: string;
};

type DeviceDetailsProps = {
  deviceId: string;
  scan: DeviceScan;
  isOwner: boolean;
  onSaved: (scan: DeviceScan) => void;
};

function draftsFromParts(parts: SalvageablePart[]): PartDraft[] {
  return parts.map((part, index) => ({
    key: `${index}-${part.kind}-${part.label}`,
    kind: part.kind,
    label: part.label,
    salvage_probability: part.salvage_probability,
    value: String(part.estimated_value_usd),
  }));
}

function errorMessage(err: unknown): string {
  if (!(err instanceof Error) || err.message.length === 0) {
    return 'Could not save changes';
  }
  try {
    const parsed: unknown = JSON.parse(err.message);
    if (
      parsed &&
      typeof parsed === 'object' &&
      'message' in parsed &&
      typeof parsed.message === 'string'
    ) {
      return parsed.message;
    }
  } catch {
    // Response body was already plain text.
  }
  return err.message;
}

export function DeviceDetails({
  deviceId,
  scan,
  isOwner,
  onSaved,
}: DeviceDetailsProps) {
  const isLockout = scan.hazard_tier === 'HIGH_VOLTAGE_LOCKOUT';
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [brand, setBrand] = useState(scan.brand);
  const [model, setModel] = useState(scan.model);
  const [weight, setWeight] = useState(String(scan.estimated_weight_kg));
  const [value, setValue] = useState(String(scan.estimated_total_value_usd));
  const [steps, setSteps] = useState(scan.teardown_steps.join('\n'));
  const [parts, setParts] = useState<PartDraft[]>(() =>
    draftsFromParts(scan.salvageable_parts),
  );

  function beginEdit() {
    setBrand(scan.brand);
    setModel(scan.model);
    setWeight(String(scan.estimated_weight_kg));
    setValue(String(scan.estimated_total_value_usd));
    setSteps(scan.teardown_steps.join('\n'));
    setParts(draftsFromParts(scan.salvageable_parts));
    setError(null);
    setEditing(true);
  }

  function updatePart(key: string, patch: Partial<PartDraft>) {
    setParts((current) =>
      current.map((part) => (part.key === key ? { ...part, ...patch } : part)),
    );
  }

  async function save() {
    const weightKg = Number(weight);
    const valueUsd = Number(value);
    const teardownSteps = isLockout
      ? []
      : steps
          .split('\n')
          .map((step) => step.trim())
          .filter((step) => step.length > 0);
    const salvageableParts = parts.map((part) => ({
      kind: part.kind,
      label: part.label.trim(),
      salvage_probability: part.salvage_probability,
      estimated_value_usd: Number(part.value),
    }));

    if (!Number.isFinite(weightKg) || !Number.isFinite(valueUsd)) {
      setError('Weight and value need to be numbers.');
      return;
    }
    if (salvageableParts.some((part) => !Number.isFinite(part.estimated_value_usd))) {
      setError('Each part value needs to be a number.');
      return;
    }

    const parsed = DeviceContentUpdateSchema.safeParse({
      brand,
      model,
      estimated_weight_kg: weightKg,
      estimated_total_value_usd: valueUsd,
      teardown_steps: teardownSteps,
      salvageable_parts: salvageableParts,
    } satisfies DeviceContentUpdate);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check the fields and try again.');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const token = await getAccessToken();
      if (!token) {
        throw new Error('Sign in required');
      }
      const saved = await updateDeviceContent(token, deviceId, parsed.data);
      onSaved(saved.scan);
      setEditing(false);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          {editing ? (
            <div className="grid w-full gap-3 sm:grid-cols-2">
              <TextField
                variant="secondary"
                fullWidth
                value={brand}
                onChange={setBrand}
                isRequired
              >
                <Label>Brand</Label>
                <Input />
              </TextField>
              <TextField
                variant="secondary"
                fullWidth
                value={model}
                onChange={setModel}
                isRequired
              >
                <Label>Model</Label>
                <Input />
              </TextField>
            </div>
          ) : (
            <h1 className="text-2xl font-semibold tracking-tight break-words text-foreground sm:text-3xl">
              {scan.brand} {scan.model}
            </h1>
          )}
          {isOwner && !editing ? (
            <Button size="sm" variant="secondary" onPress={beginEdit}>
              Edit
            </Button>
          ) : null}
        </div>
      </div>

      <section className="space-y-3" aria-labelledby="key-figures">
        <h2
          id="key-figures"
          className="text-sm font-semibold uppercase tracking-[0.12em] text-muted"
        >
          Key figures
        </h2>
        {editing ? (
          <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
            <TextField
              variant="secondary"
              fullWidth
              type="number"
              value={weight}
              onChange={setWeight}
              isRequired
            >
              <Label>Weight (kg)</Label>
              <Input inputMode="decimal" min={0} step="0.1" />
            </TextField>
            <TextField
              variant="secondary"
              fullWidth
              type="number"
              value={value}
              onChange={setValue}
              isRequired
            >
              <Label>Estimated value (USD)</Label>
              <Input inputMode="decimal" min={0} step="0.01" />
            </TextField>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
            <Panel className="p-4">
              <p className="text-xs text-muted">Weight</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground">
                {scan.estimated_weight_kg.toFixed(1)}
                <span className="ml-1 text-sm font-medium text-muted">kg</span>
              </p>
            </Panel>
            <Panel className="p-4">
              <p className="text-xs text-muted">Estimated value</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums tracking-tight text-foreground">
                ${scan.estimated_total_value_usd.toFixed(2)}
              </p>
            </Panel>
          </div>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="salvageable-parts">
        <h2
          id="salvageable-parts"
          className="text-sm font-semibold uppercase tracking-[0.12em] text-muted"
        >
          Salvageable parts
        </h2>
        {editing ? (
          <div className="space-y-3">
            {parts.length === 0 ? (
              <p className="text-sm text-muted">No DIY-safe parts listed.</p>
            ) : (
              <ul className="space-y-3">
                {parts.map((part) => (
                  <li
                    key={part.key}
                    className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-[9rem_minmax(0,1fr)_7rem_auto]"
                  >
                    <label className="block text-sm">
                      <span className="mb-1 block text-xs text-muted">Kind</span>
                      <select
                        className="min-h-11 w-full rounded-lg border border-border bg-surface px-2 text-sm text-foreground"
                        value={part.kind}
                        onChange={(event) => {
                          const kind = SalvagePartKindSchema.safeParse(
                            event.target.value,
                          );
                          if (kind.success) {
                            updatePart(part.key, { kind: kind.data });
                          }
                        }}
                      >
                        {PART_KINDS.map((kind) => (
                          <option key={kind} value={kind}>
                            {kind}
                          </option>
                        ))}
                      </select>
                    </label>
                    <TextField
                      variant="secondary"
                      fullWidth
                      value={part.label}
                      onChange={(label) => updatePart(part.key, { label })}
                      aria-label="Part label"
                    >
                      <Label>Label</Label>
                      <Input />
                    </TextField>
                    <TextField
                      variant="secondary"
                      fullWidth
                      type="number"
                      value={part.value}
                      onChange={(next) => updatePart(part.key, { value: next })}
                      aria-label="Part value"
                    >
                      <Label>Value</Label>
                      <Input inputMode="decimal" min={0} step="0.01" />
                    </TextField>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="self-end"
                      onPress={() =>
                        setParts((current) =>
                          current.filter((item) => item.key !== part.key),
                        )
                      }
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            <Button
              size="sm"
              variant="secondary"
              onPress={() =>
                setParts((current) => [
                  ...current,
                  {
                    key: `new-${current.length}-${Date.now()}`,
                    kind: 'OTHER',
                    label: '',
                    salvage_probability: 0.5,
                    value: '0',
                  },
                ])
              }
            >
              Add part
            </Button>
          </div>
        ) : scan.salvageable_parts.length === 0 ? (
          <p className="text-sm text-muted">No DIY-safe parts listed.</p>
        ) : (
          <ul className="space-y-3">
            {scan.salvageable_parts.map((part) => (
              <li
                key={`${part.kind}-${part.label}`}
                className="grid grid-cols-1 items-stretch gap-3 min-[420px]:grid-cols-[minmax(0,1fr)_minmax(7.5rem,10rem)]"
              >
                <Panel className="flex min-w-0 flex-wrap items-center gap-3 p-4">
                  <Chip size="sm" variant="secondary" className="shrink-0">
                    {part.kind}
                  </Chip>
                  <p className="min-w-0 break-words text-sm font-medium text-foreground">
                    {part.label}
                  </p>
                </Panel>
                <Panel className="p-4">
                  <p className="text-xs text-muted">Estimated value</p>
                  <p className="mt-1 text-xl font-semibold tabular-nums tracking-tight text-foreground min-[420px]:text-2xl">
                    ${part.estimated_value_usd.toFixed(2)}
                  </p>
                </Panel>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing && !isLockout ? (
        <TextField
          variant="secondary"
          fullWidth
          value={steps}
          onChange={setSteps}
        >
          <Label>Teardown steps</Label>
          <TextArea rows={6} placeholder="One step per line" />
        </TextField>
      ) : null}

      {!editing && isLockout ? (
        <Panel className="space-y-3 p-5">
          <p className="text-sm text-muted">
            Teardown steps are withheld for this device. Use depot routing instead.
          </p>
        </Panel>
      ) : null}

      {!editing && !isLockout && scan.teardown_steps.length === 0 ? (
        <p className="text-sm text-muted">No teardown steps returned.</p>
      ) : null}

      {!editing && !isLockout && scan.teardown_steps.length > 0 ? (
        <Panel className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-muted">
              Teardown steps
            </h2>
            <p className="mt-2 text-sm text-muted">
              {scan.teardown_steps.length}{' '}
              {scan.teardown_steps.length === 1 ? 'step' : 'steps'}
            </p>
          </div>
          <Link
            href={`/devices/${deviceId}/steps`}
            className="inline-flex items-center gap-2 text-sm font-medium text-accent"
          >
            View steps
            <ArrowRightIcon className="h-4 w-4" aria-hidden />
          </Link>
        </Panel>
      ) : null}

      {editing ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button isPending={busy} onPress={() => void save()}>
            Save
          </Button>
          <Button
            variant="ghost"
            isDisabled={busy}
            onPress={() => {
              setEditing(false);
              setError(null);
            }}
          >
            Cancel
          </Button>
          {error ? (
            <p className="w-full text-sm text-danger" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
