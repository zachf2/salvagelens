'use client';

import { Button, Surface } from '@heroui/react';
import { VisionScanRequestSchema } from '@salvagelens/shared';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

import { getAccessToken } from '@/lib/session';
import { useScannerStore } from '@/stores/scanner-store';

/** Keep in sync with Nest vision frame cap (Gemini latency). */
const MAX_FRAMES = 2;

const ANALYZE_STEPS = [
  'Sending frames…',
  'Identifying chassis with Gemini…',
  'Checking hazard gate…',
  'Saving your device…',
] as const;

async function blobToBase64(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary);
}

export function LiveScannerDrawer() {
  const router = useRouter();
  const pathname = usePathname();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyzeStartedAt = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(true);
  const [statusIndex, setStatusIndex] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  const frames = useScannerStore((s) => s.frames);
  const uploading = useScannerStore((s) => s.uploading);
  const scanError = useScannerStore((s) => s.scanError);
  const setFrames = useScannerStore((s) => s.setFrames);
  const startScan = useScannerStore((s) => s.startScan);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const stopCamera = useCallback(() => {
    for (const track of streamRef.current?.getTracks() ?? []) {
      track.stop();
    }
    streamRef.current = null;
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera API unavailable — use file upload instead.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (cancelled) {
          for (const track of stream.getTracks()) {
            track.stop();
          }
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch {
        setCameraError('Camera permission denied — use file upload instead.');
      }
    }

    void startCamera();
    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (!uploading) {
      analyzeStartedAt.current = null;
      setStatusIndex(0);
      setElapsedSec(0);
      return;
    }

    analyzeStartedAt.current = Date.now();
    setStatusIndex(0);
    setElapsedSec(0);
    setDrawerOpen(true);

    const tick = window.setInterval(() => {
      const started = analyzeStartedAt.current;
      if (!started) {
        return;
      }
      const seconds = Math.floor((Date.now() - started) / 1000);
      setElapsedSec(seconds);
      setStatusIndex(Math.min(ANALYZE_STEPS.length - 1, Math.floor(seconds / 4)));
    }, 500);

    return () => {
      window.clearInterval(tick);
    };
  }, [uploading]);

  const captureFrame = useCallback(async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      setError('Camera is not ready yet.');
      return;
    }
    if (frames.length >= MAX_FRAMES) {
      setError(`Capture up to ${MAX_FRAMES} frames.`);
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('Could not capture frame.');
      return;
    }
    ctx.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.72),
    );
    if (!blob) {
      setError('Could not encode frame.');
      return;
    }
    const base64 = await blobToBase64(blob);
    setFrames([...frames, base64]);
    setError(null);
  }, [frames, setFrames]);

  const onFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = event.target.files;
      if (!files || files.length === 0) {
        return;
      }
      const next: string[] = [...frames];
      for (const file of Array.from(files)) {
        if (next.length >= MAX_FRAMES) {
          break;
        }
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
          setError('Use JPEG, PNG, or WebP images.');
          continue;
        }
        next.push(await blobToBase64(file));
      }
      setFrames(next);
      setError(null);
      event.target.value = '';
    },
    [frames, setFrames],
  );

  const submitScan = useCallback(async () => {
    setError(null);
    const token = await getAccessToken();
    if (!token) {
      router.push('/login?next=/scan');
      return;
    }
    if (frames.length === 0) {
      setError('Capture or upload at least one frame.');
      return;
    }

    const body = VisionScanRequestSchema.parse({
      frames_base64: frames,
      mime_type: 'image/jpeg',
    });

    // Store owns the request so leaving /scan is safe; toast fires on complete.
    const result = await startScan(token, body);
    if (!result) {
      return;
    }
    stopCamera();
    // Auto-open the new device only if the user is still on the scan page.
    if (mountedRef.current && pathname === '/scan') {
      router.push(`/devices/${result.device_id}`);
    }
  }, [frames, pathname, router, startScan, stopCamera]);

  const statusLabel = ANALYZE_STEPS[statusIndex] ?? ANALYZE_STEPS[0];

  return (
    <div className="relative h-full w-full overflow-hidden bg-zinc-950">
      <video
        ref={videoRef}
        className="absolute inset-0 h-full w-full object-cover"
        playsInline
        muted
        autoPlay
      />
      {/* Solid overlays only — no gradients */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-black/50" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-black/55" />

      {uploading ? (
        <div
          className="absolute inset-0 z-[5] flex items-center justify-center bg-black/45 p-4"
          role="status"
          aria-live="polite"
        >
          <Surface
            variant="default"
            className="w-full max-w-sm space-y-3 rounded-app border border-border bg-surface p-5 shadow-none"
          >
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted">
              Analyzing
            </p>
            <p className="text-lg font-semibold tracking-tight text-foreground">
              {statusLabel}
            </p>
            <p className="text-sm text-muted">
              Vision can take a bit. You can leave this page — we will toast
              when the device is ready.
            </p>
            <p className="text-sm tabular-nums text-foreground">
              {elapsedSec}s elapsed
            </p>
            <Button
              variant="secondary"
              className="min-h-11"
              onPress={() => router.push('/inventory')}
            >
              Leave scan
            </Button>
          </Surface>
        </div>
      ) : null}

      {drawerOpen ? (
        <div className="anim-drawer absolute inset-x-0 bottom-0 z-10 max-h-[85%] overflow-y-auto p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:bottom-6 md:left-1/2 md:max-h-none md:max-w-lg md:-translate-x-1/2 md:overflow-visible md:p-0">
          <Surface
            variant="default"
            className="space-y-4 rounded-app border border-border bg-surface p-4 shadow-none"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted">
                  Live scanner
                </p>
                <h1 className="mt-1 text-xl font-semibold tracking-tight text-foreground">
                  Frame the open chassis
                </h1>
              </div>
              <Button
                variant="ghost"
                className="min-h-11 shrink-0"
                onPress={() => setDrawerOpen(false)}
              >
                Hide
              </Button>
            </div>

            {cameraError ? (
              <p className="text-sm text-muted">{cameraError}</p>
            ) : null}

            <div className="flex flex-wrap gap-2">
              <Button
                className="min-h-11"
                onPress={() => void captureFrame()}
                isDisabled={uploading}
              >
                Capture frame ({frames.length}/{MAX_FRAMES})
              </Button>
              <label className="inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-border bg-surface-secondary px-4 text-sm font-medium text-foreground hover:bg-surface-tertiary">
                Upload photos
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  disabled={uploading}
                  onChange={(event) => void onFileChange(event)}
                />
              </label>
              <Button
                variant="secondary"
                className="min-h-11"
                onPress={() => setFrames([])}
                isDisabled={frames.length === 0 || uploading}
              >
                Clear
              </Button>
            </div>

            <Button
              fullWidth
              size="lg"
              className="min-h-12"
              onPress={() => void submitScan()}
              isDisabled={uploading || frames.length === 0}
              isPending={uploading}
            >
              {uploading ? 'Analyzing…' : 'Analyze salvage'}
            </Button>

            {error || scanError ? (
              <p className="text-sm text-danger" role="alert">
                {error ?? scanError}
              </p>
            ) : null}
          </Surface>
        </div>
      ) : (
        <div className="absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-1/2 z-10 -translate-x-1/2">
          <Button onPress={() => setDrawerOpen(true)}>Show controls</Button>
        </div>
      )}
    </div>
  );
}
