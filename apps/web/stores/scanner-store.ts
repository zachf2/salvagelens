import type { VisionScanResponse } from '@salvagelens/shared';
import { create } from 'zustand';

export type ScannerState = {
  frames: string[];
  uploading: boolean;
  lastResult: VisionScanResponse | null;
  setFrames: (frames: string[]) => void;
  setUploading: (uploading: boolean) => void;
  setLastResult: (result: VisionScanResponse | null) => void;
  reset: () => void;
};

const initialState = {
  frames: [] as string[],
  uploading: false,
  lastResult: null as VisionScanResponse | null,
};

export const useScannerStore = create<ScannerState>((set) => ({
  ...initialState,
  setFrames: (frames) => set({ frames }),
  setUploading: (uploading) => set({ uploading }),
  setLastResult: (lastResult) => set({ lastResult }),
  reset: () => set(initialState),
}));
