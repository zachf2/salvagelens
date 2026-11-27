import { create } from 'zustand';

export type ClaimState = {
  claimId: string | null;
  handoffPin: string | null;
  setClaim: (claimId: string, handoffPin: string | null) => void;
  clear: () => void;
};

export const useClaimStore = create<ClaimState>((set) => ({
  claimId: null,
  handoffPin: null,
  setClaim: (claimId, handoffPin) => set({ claimId, handoffPin }),
  clear: () => set({ claimId: null, handoffPin: null }),
}));
