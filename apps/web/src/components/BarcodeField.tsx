'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Camera, ScanBarcode } from 'lucide-react';
import { useBarcodeUiCopy } from '@/lib/barcode-i18n';

export function BarcodeField({
  value,
  onChange,
  onUnavailable,
}: {
  value: string;
  onChange: (next: string) => void;
  onUnavailable?: (message: string) => void;
}) {
  const copy = useBarcodeUiCopy();
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stop = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setScanning(false);
  };

  useEffect(() => () => stop(), []);

  const startScan = async () => {
    const Detector = (
      window as Window & {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (source: CanvasImageSource) => Promise<Array<{ rawValue?: string }>>;
        };
      }
    ).BarcodeDetector;
    if (!navigator.mediaDevices?.getUserMedia || !Detector) {
      onUnavailable?.(copy.cameraUnavailable);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      streamRef.current = stream;
      setScanning(true);
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }
      const detector = new Detector({ formats: ['ean_13', 'ean_8', 'code_128', 'qr_code', 'upc_a'] });
      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const valueFound = codes.find((code) => code.rawValue)?.rawValue;
          if (valueFound) {
            onChange(valueFound);
            stop();
            return;
          }
        } catch {
          // keep scanning
        }
        if (streamRef.current) window.setTimeout(() => void tick(), 280);
      };
      window.setTimeout(() => void tick(), 300);
    } catch {
      stop();
      onUnavailable?.(copy.cameraUnavailable);
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-xs font-medium text-[var(--text-secondary)]">{copy.barcode}</label>
      <button
        type="button"
        onClick={() => void startScan()}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 text-left text-xs text-[var(--text-primary)] cursor-pointer"
      >
        <span className="inline-flex items-center gap-2">
          <ScanBarcode className="h-3.5 w-3.5" />
          {copy.scanBarcode}
        </span>
        <Camera className="h-3.5 w-3.5 text-[var(--text-muted)]" />
      </button>
      {scanning && (
        <div className="overflow-hidden rounded-lg border border-[var(--border-hairline)] bg-black">
          <video ref={videoRef} className="h-36 w-full object-cover" muted playsInline />
          <div className="px-2 py-1 text-[10px] text-zinc-200">{copy.scanning}</div>
        </div>
      )}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={copy.typeBarcode}
        inputMode="numeric"
        className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
      />
    </div>
  );
}
