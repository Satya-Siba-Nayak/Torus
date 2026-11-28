'use client';

import React, { useEffect, useRef } from 'react';

interface FluidVoiceCanvasProps {
  mode: 'listening' | 'transcribing' | 'processing';
  analyser?: AnalyserNode | null;
  speechPulse?: number;
  barCount?: number;
  height?: number;
  className?: string;
}

/**
 * Zero-re-render 60fps HTML5 Canvas fluid voice visualizer designed to live
 * natively inside the composer pill without causing React re-renders or layout shifts.
 */
export function FluidVoiceCanvas({
  mode,
  analyser = null,
  speechPulse = 0,
  barCount = 24,
  height = 28,
  className = '',
}: FluidVoiceCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pulseRef = useRef(0);
  const lastSpeechRef = useRef(speechPulse);

  useEffect(() => {
    if (speechPulse !== lastSpeechRef.current) {
      lastSpeechRef.current = speechPulse;
      pulseRef.current = 1;
    }
  }, [speechPulse]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const smoothed = new Float32Array(barCount).fill(0.16);
    const freqData = analyser ? new Uint8Array(analyser.frequencyBinCount) : null;

    let rafId = 0;
    let startTs = performance.now();

    const draw = (now: number) => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(80, Math.round(rect.width));
      const cssH = height;

      if (canvas.width !== Math.round(cssW * dpr) || canvas.height !== Math.round(cssH * dpr)) {
        canvas.width = Math.round(cssW * dpr);
        canvas.height = Math.round(cssH * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const t = (now - startTs) / 1000;
      const isDark = document.documentElement.classList.contains('dark');
      const accentRgb = mode === 'listening' ? '16, 185, 129' : isDark ? '228, 228, 231' : '24, 24, 27';

      if (analyser && freqData && mode === 'listening') {
        analyser.getByteFrequencyData(freqData);
      }

      // Decay speech pulse smoothly for Web Speech API mode
      pulseRef.current *= 0.92;

      const gap = 3;
      const barW = Math.max(2.2, Math.min(3.5, (cssW - gap * (barCount - 1)) / barCount));
      const totalW = barCount * barW + (barCount - 1) * gap;
      const offsetX = Math.max(0, (cssW - totalW) / 2);
      const midY = cssH / 2;

      for (let i = 0; i < barCount; i++) {
        const normPos = i / Math.max(1, barCount - 1);
        // Bell envelope so center bars breathe higher than outer edges
        const envelope = 0.35 + 0.65 * Math.sin(normPos * Math.PI);

        let target = 0.16;
        if (mode === 'listening') {
          if (analyser && freqData) {
            const bin = Math.min(freqData.length - 1, Math.floor((i / barCount) * 26) + 1);
            const rawVal = freqData[bin] / 255;
            const idleRipple = 0.12 + 0.08 * Math.sin(t * 4.2 + i * 0.55);
            target = Math.min(1, Math.max(idleRipple, rawVal * 1.35 * envelope));
          } else {
            // Smooth multi-harmonic wave boosted when interim transcript arrives
            const boost = 0.32 + pulseRef.current * 0.62;
            const wave =
              0.5 +
              0.3 * Math.sin(t * 6.5 + i * 0.65) +
              0.2 * Math.cos(t * 9.8 - i * 0.42);
            target = Math.max(0.14, Math.min(1, wave * boost * envelope));
          }
        } else {
          // Flowing shimmer wave for transcribing / processing
          const phase = t * 5.2 - i * 0.45;
          target = (0.22 + 0.58 * (0.5 + 0.5 * Math.sin(phase))) * envelope;
        }

        // Exponential spring smoothing (buttery fluid motion)
        const lerp = target > smoothed[i] ? 0.32 : 0.14;
        smoothed[i] += (target - smoothed[i]) * lerp;

        const barH = Math.max(4, smoothed[i] * (cssH - 4));
        const x = offsetX + i * (barW + gap);
        const y = midY - barH / 2;
        const alpha = 0.38 + smoothed[i] * 0.62;

        ctx.fillStyle = `rgba(${accentRgb}, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        const r = barW / 2;
        ctx.roundRect(x, y, barW, barH, r);
        ctx.fill();
      }

      rafId = requestAnimationFrame(draw);
    };

    startTs = performance.now();
    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [mode, analyser, barCount, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height: `${height}px` }}
      className={`block w-full select-none ${className}`}
      aria-hidden="true"
    />
  );
}
