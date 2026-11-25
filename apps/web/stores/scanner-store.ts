import type { DeviceScan } from '@salvagelens/shared';
import { create } from 'zustand';

export type ScannerState = {
  frames: string[];
  uploading: boolean;
  lastResult: DeviceScan | null;
  setFrames: (frames: string[]) => void;
  setUploading: (uploading: boolean) => void;
  setLastResult: (result: DeviceScan | null) => void;
  reset: () => void;
};

const initialState = {
  frames: [] as string[],
  uploading: false,
  lastResult: null as DeviceScan | null,
};

export const useScannerStore = create<ScannerState>((set) => ({
  ...initialState,
  setFrames: (frames) => set({ frames }),
  setUploading: (uploading) => set({ uploading }),
  setLastResult: (lastResult) => set({ lastResult }),
  reset: () => set(initialState),
}));
