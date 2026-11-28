'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  Wand2,
} from 'lucide-react';
import type { AiModeStatus, VoiceCommandResponse } from '@torus/shared';
import { speakText } from '@/lib/api';

const PRESET_CHIPS = [
  {
    label: 'FEFO Override + Self-Correction + Khata',
    badge: 'aaj wala + darjan',
    command:
      'Sharma ji ko teen nahi do aaj wala Amul doodh aur ek darjan ande khate mein likh do',
  },
  {
    label: 'Colloquial Units (Paav + Patta)',
    badge: 'paav · patta',
    command: '2 paav basmati chawal aur 1 patta Clinic Plus shampoo cash',
  },
  {
    label: 'Spoken Atomic Rollback',
    badge: 'undo',
    command: 'Last entry undo kar do',
  },
  {
    label: 'Morning Galla Briefing',
    badge: 'briefing + TTS',
    command: 'Aaj kya dhyan rakhna hai?',
  },
];

interface VoiceConsoleProps {
  aiStatus: AiModeStatus;
  busy: boolean;
  lastResponse: VoiceCommandResponse | null;
  onExecuteTranscript: (transcript: string) => Promise<void>;
  onExecuteAudio: (audioBase64: string, mimeType: string) => Promise<void>;
  onQuickUndo: (transactionId?: number) => Promise<void>;
}

export function VoiceConsole({
  aiStatus,
  busy,
  lastResponse,
  onExecuteTranscript,
  onExecuteAudio,
  onQuickUndo,
}: VoiceConsoleProps) {
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [speechHint, setSpeechHint] = useState<string | null>(null);
  const [cardKey, setCardKey] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    if (lastResponse?.traceId) {
      setCardKey((k) => k + 1);
    }
  }, [lastResponse?.traceId]);

  const stopListening = () => {
    setListening(false);
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
  };

  const startVoiceCapture = async () => {
    if (listening) {
      stopListening();
      return;
    }
    setSpeechHint(null);

    // Live AI Mode with Sarvam key -> capture audio and send to Sarvam Dictate STT
    if (aiStatus.hasSarvamKey && typeof navigator !== 'undefined' && navigator.mediaDevices) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const chunks: BlobPart[] = [];
        const recorder = new MediaRecorder(stream);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        recorder.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          const reader = new FileReader();
          reader.onloadend = async () => {
            const dataUrl = String(reader.result || '');
            const base64 = dataUrl.split(',')[1] || '';
            if (base64) {
              await onExecuteAudio(base64, blob.type || 'audio/webm');
            }
          };
          reader.readAsDataURL(blob);
        };

        recorder.start();
        setListening(true);
        setSpeechHint('Recording for Sarvam Dictate STT — tap mic again to send...');
        return;
      } catch {
        setSpeechHint('Microphone permission denied — type below or tap a Hinglish preset chip.');
        return;
      }
    }

    // Zero-Key Demo Mode -> Browser Web Speech API (hi-IN / en-IN)
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechHint('Web Speech API unavailable in this browser — use a Hinglish preset chip or type below.');
      return;
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rec = new (SpeechRec as any)();
      rec.lang = 'hi-IN';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      recognitionRef.current = rec;

      let finalTranscript = '';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (event: any) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const t = event.results[i][0].transcript;
          if (event.results[i].isFinal) finalTranscript += t;
          else interim += t;
        }
        setInput((finalTranscript || interim).trim());
      };

      rec.onerror = () => {
        setListening(false);
        setSpeechHint('Could not hear voice clearly — try again or click a preset chip.');
      };

      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
        if (finalTranscript.trim()) {
          void onExecuteTranscript(finalTranscript.trim());
        }
      };

      setListening(true);
      setSpeechHint('Listening (Web Speech hi-IN) — speak Hinglish naturally...');
      rec.start();
    } catch {
      setListening(false);
      setSpeechHint('Voice capture unavailable — use preset chips or type Hinglish below.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || busy) return;
    const text = input.trim();
    setInput('');
    await onExecuteTranscript(text);
  };

  const card = lastResponse?.confirmationCard;

  return (
    <section className="rounded-2xl border border-zinc-800/90 bg-[#111114] p-4 sm:p-5 shadow-xl shadow-black/40">
      <div className="flex flex-col gap-4">
        {/* Top Row: Voice Orb + Input */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
          <button
            type="button"
            onClick={startVoiceCapture}
            disabled={busy}
            aria-label={listening ? 'Stop voice capture' : 'Start Hinglish voice command'}
            className={`relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border transition-all cursor-pointer ${
              listening
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300 shadow-lg shadow-emerald-500/20'
                : 'border-zinc-700 bg-zinc-900 text-zinc-100 hover:border-emerald-500/70 hover:text-emerald-300'
            }`}
          >
            {listening && (
              <span className="animate-pulse-ring absolute inset-0 rounded-2xl border-2 border-emerald-400" />
            )}
            {listening ? <MicOff className="h-6 w-6" /> : <Mic className="h-6 w-6" />}
          </button>

          <form onSubmit={handleSubmit} className="flex flex-1 items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder='Speak or type Hinglish... e.g. "Sharma ji ko teen nahi do aaj wala Amul doodh khate mein"'
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950/90 px-4 py-3.5 text-sm text-zinc-100 placeholder-zinc-500 focus:border-emerald-500/70 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="inline-flex h-[48px] items-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">{busy ? 'Running...' : 'Execute'}</span>
            </button>
          </form>
        </div>

        {speechHint && (
          <div className="flex items-center gap-2 text-xs text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
            {speechHint}
          </div>
        )}

        {/* 4 Clickable Hinglish Voice-Command Preset Chips */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500 mr-1">
            <Sparkles className="h-3.5 w-3.5 text-amber-400" />
            Try Hinglish Voice Presets:
          </span>
          {PRESET_CHIPS.map((chip) => (
            <button
              key={chip.command}
              type="button"
              disabled={busy}
              onClick={() => {
                setInput(chip.command);
                void onExecuteTranscript(chip.command);
              }}
              className="group inline-flex items-center gap-2 rounded-lg border border-zinc-800 bg-zinc-900/80 px-3 py-1.5 text-left text-xs text-zinc-300 transition hover:border-emerald-500/50 hover:bg-zinc-900 hover:text-zinc-50 disabled:opacity-50 cursor-pointer"
              title={chip.command}
            >
              <span className="font-medium">{chip.label}</span>
              <span className="rounded bg-zinc-800 px-1.5 py-0.5 font-mono text-[10px] text-amber-300 group-hover:bg-emerald-500/15 group-hover:text-emerald-300">
                {chip.badge}
              </span>
            </button>
          ))}
        </div>

        {/* 1-Second Visual Confirmation Card with Amber Ambiguity / Override Highlights */}
        {lastResponse && card && (
          <div
            key={cardKey}
            className={`relative overflow-hidden rounded-xl border p-4 transition-all ${
              card.confidenceFlags.some((f) => f.severity === 'amber')
                ? 'border-amber-500/50 bg-amber-950/15'
                : 'border-emerald-500/40 bg-emerald-950/15'
            }`}
          >
            {/* 1-second commit pulse bar */}
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-zinc-800">
              <div
                className={`animate-confirm-bar h-full ${
                  card.confidenceFlags.some((f) => f.severity === 'amber')
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
                }`}
              />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  {card.confidenceFlags.some((f) => f.severity === 'amber') ? (
                    <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                  )}
                  <h3 className="text-sm font-semibold text-zinc-50 tabular-nums">{card.title}</h3>
                  <span className="rounded-md border border-zinc-700/80 bg-zinc-900 px-2 py-0.5 font-mono text-[10px] text-zinc-400">
                    {lastResponse.providerUsed}
                  </span>
                </div>

                <p className="text-xs text-zinc-300">{card.subtitle}</p>
                <p className="font-mono text-[11px] text-zinc-500">
                  Heard: &ldquo;{lastResponse.transcript}&rdquo;
                </p>

                {card.selfCorrectionApplied && (
                  <div className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-300">
                    <Wand2 className="h-3.5 w-3.5" />
                    {card.selfCorrectionApplied}
                  </div>
                )}

                {card.fefoNote && (
                  <p className="font-mono text-[11px] text-emerald-300/90">
                    Batch Allocation: {card.fefoNote}
                  </p>
                )}

                {/* Line item pills */}
                {card.items && card.items.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {card.items.map((item, i) => (
                      <div
                        key={`${item.sku_id}-${i}`}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs tabular-nums ${
                          item.prefer_newest_batch
                            ? 'border-amber-500/50 bg-amber-500/10 text-amber-100'
                            : 'border-zinc-800 bg-zinc-900/90 text-zinc-200'
                        }`}
                      >
                        <span className="font-semibold">{item.qty} {item.unit}</span>{' '}
                        <span>{item.sku_name}</span>{' '}
                        <span className="font-mono text-emerald-400">₹{item.line_total}</span>
                        {item.batch_deductions?.map((bd) => (
                          <span
                            key={bd.batch_id}
                            className={`ml-1.5 rounded px-1.5 py-0.5 font-mono text-[10px] ${
                              bd.strategy === 'NEWEST_OVERRIDE'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-zinc-800 text-zinc-400'
                            }`}
                          >
                            {bd.strategy === 'NEWEST_OVERRIDE' ? 'NEWEST' : 'FEFO'}:{bd.batch_code}
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                )}

                {/* Amber Review Flags */}
                {card.confidenceFlags.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1.5">
                    {card.confidenceFlags.map((flag, idx) => (
                      <div
                        key={`${flag.field}-${idx}`}
                        className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] ${
                          flag.severity === 'amber'
                            ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                            : 'border-zinc-700 bg-zinc-900 text-zinc-300'
                        }`}
                      >
                        <span className="font-semibold">{flag.label}:</span>
                        <span>{flag.value}</span>
                        <span className="font-mono text-[10px] opacity-75">
                          ({Math.round(flag.confidence * 100)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Action buttons: Speak Reply + 1-Tap Undo */}
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => speakText(lastResponse.spokenReply)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-500 hover:text-zinc-100 cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Speak
                </button>
                {card.canUndo && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onQuickUndo(card.transactionId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/50 bg-rose-500/15 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-500/25 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Undo Entry
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
