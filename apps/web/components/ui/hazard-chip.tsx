'use client';

import { Chip } from '@heroui/react';
import type { HazardTier } from '@salvagelens/shared';

import { HAZARD_CHIP_COLOR, HAZARD_LABEL } from '@/lib/hazard';

type HazardChipProps = {
  tier: HazardTier;
};

export function HazardChip({ tier }: HazardChipProps) {
  return (
    <Chip color={HAZARD_CHIP_COLOR[tier]} variant="soft" size="sm">
      {HAZARD_LABEL[tier]}
    </Chip>
  );
}
