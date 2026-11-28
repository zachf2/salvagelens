import type {
  VisionScanRequest,
  VisionScanResponse,
} from '@salvagelens/shared';
import { create } from 'zustand';

import { postVisionScan } from '@/lib/api';
import { isAppVisible } from '@/lib/presence';
import { notifyScanFailed, notifyScanFinished } from '@/lib/toasts';

export type ScannerState = {
  frames: string[];
  uploading: boolean;
  lastResult: VisionScanResponse | null;
  scanError: string | null;
  /** Monotonic id so late completions ignore superseded runs. */
  scanGeneration: number;
  setFrames: (frames: string[]) => void;
  setUploading: (uploading: boolean) => void;
  setLastResult: (result: VisionScanResponse | null) => void;
  /**
   * Fire-and-forget vision scan. Survives leaving `/scan` — toast on complete.
   * Returns the result when this generation still owns the run; otherwise null.
   */
  startScan: (
    accessToken: string,
    body: VisionScanRequest,
  ) => Promise<VisionScanResponse | null>;
  reset: () => void;
};

const initialState = {
  frames: [] as string[],
  uploading: false,
  lastResult: null as VisionScanResponse | null,
  scanError: null as string | null,
  scanGeneration: 0,
};

export const useScannerStore = create<ScannerState>((set, get) => ({
  ...initialState,
  setFrames: (frames) => set({ frames }),
  setUploading: (uploading) => set({ uploading }),
  setLastResult: (lastResult) => set({ lastResult }),
  startScan: async (accessToken, body) => {
    if (get().uploading) {
      return null;
    }
    const generation = get().scanGeneration + 1;
    set({
      uploading: true,
      scanError: null,
      scanGeneration: generation,
    });

    try {
      const result = await postVisionScan(accessToken, body);
      if (get().scanGeneration !== generation) {
        return null;
      }
      set({
        lastResult: result,
        uploading: false,
        frames: [],
        scanError: null,
      });
      // Visible → toast; away → Nest scan_finished push (presence-gated).
      if (isAppVisible()) {
        notifyScanFinished({
          deviceId: result.device_id,
          brand: result.brand,
          model: result.model,
        });
      }
      return result;
    } catch (err) {
      if (get().scanGeneration !== generation) {
        return null;
      }
      const message = err instanceof Error ? err.message : 'Scan failed';
      set({ uploading: false, scanError: message });
      // Failures stay in-app (no push kind); toast when visible.
      if (isAppVisible()) {
        notifyScanFailed(message);
      }
      return null;
    }
  },
  reset: () => set({ ...initialState, scanGeneration: get().scanGeneration }),
}));
