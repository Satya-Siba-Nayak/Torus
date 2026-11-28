'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Mic,
  MicOff,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import type { AiModeStatus, VoiceCommandResponse } from '@torus/shared';
import { speakText } from '@/lib/api';

const PRESET_COMMANDS = [
  {
    title: 'Self-correction + Fresh override',
    hint: 'teen nahi do · aaj wala · darjan',
    command:
      'Sharma ji ko teen nahi do aaj wala Amul doodh aur ek darjan ande khate mein likh do',
  },
  {
    title: 'Colloquial Indian units',
    hint: '2 paav · 1 patta · cash',
    command: '2 paav basmati chawal aur 1 patta Clinic Plus shampoo cash',
  },
  {
    title: 'Rollback last entry',
    hint: 'atomic undo',
    command: 'Last entry undo kar do',
  },
  {
    title: 'Morning Galla briefing',
    hint: 'expiry + dead stock',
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
        setSpeechHint('Recording via Sarvam Dictate — tap mic again to transcribe');
        return;
      } catch {
        setSpeechHint('Microphone permission denied — type below or select a preset.');
        return;
      }
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setSpeechHint('Web Speech API unavailable in this browser — type Hinglish or use a preset.');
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
        setSpeechHint('Could not capture audio — try again or use a preset below.');
      };

      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
        if (finalTranscript.trim()) {
          void onExecuteTranscript(finalTranscript.trim());
        }
      };

      setListening(true);
      setSpeechHint('Listening (hi-IN) — speak your Hinglish billing command');
      rec.start();
    } catch {
      setListening(false);
      setSpeechHint('Voice capture unavailable — type below or click a preset.');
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
  const hasAmber = Boolean(card?.confidenceFlags.some((f) => f.severity === 'amber'));

  return (
    <div className="space-y-4">
      {/* Command Surface */}
      <div className="rounded-xl border border-white/[0.08] bg-[#121216] p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={startVoiceCapture}
            disabled={busy}
            aria-label={listening ? 'Stop listening' : 'Start voice command'}
            className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full border transition-all cursor-pointer ${
              listening
                ? 'border-emerald-400 bg-emerald-500 text-zinc-950'
                : 'border-white/[0.12] bg-[#19191F] text-zinc-100 hover:border-emerald-500/70 hover:text-emerald-300'
            }`}
          >
            {listening && (
              <span className="animate-pulse-subtle absolute inset-0 rounded-full border border-emerald-400" />
            )}
            {listening ? (
              <MicOff className="h-4.5 w-4.5" strokeWidth={2} />
            ) : (
              <Mic className="h-4.5 w-4.5" strokeWidth={1.75} />
            )}
          </button>

          <form onSubmit={handleSubmit} className="flex flex-1 items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder='Speak or type Hinglish: "Sharma ji ko teen nahi do aaj wala Amul doodh khate mein"'
              className="w-full rounded-lg border border-white/[0.07] bg-[#0B0B0E] px-3.5 py-2.5 text-[13px] text-zinc-100 placeholder-zinc-500 focus:border-white/[0.2] focus:outline-none transition-colors"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="inline-flex h-[40px] shrink-0 items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors disabled:opacity-40 cursor-pointer"
            >
              <span>{busy ? 'Running' : 'Run'}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>

        {speechHint && (
          <div className="mt-2.5 flex items-center gap-2 pl-14 text-xs text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
            {speechHint}
          </div>
        )}

        {/* 4 Preset Hinglish Commands */}
        <div className="mt-4 pt-3.5 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2">
          {PRESET_COMMANDS.map((preset) => (
            <button
              key={preset.command}
              type="button"
              disabled={busy}
              onClick={() => {
                setInput(preset.command);
                void onExecuteTranscript(preset.command);
              }}
              className="group rounded-lg border border-white/[0.06] bg-[#16161B] px-3 py-2 text-left transition-colors hover:border-white/[0.14] hover:bg-[#1B1B22] disabled:opacity-50 cursor-pointer"
              title={preset.command}
            >
              <div className="text-xs font-medium text-zinc-200 group-hover:text-white truncate">
                {preset.title}
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-zinc-500 truncate">
                {preset.hint}
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* 1-Second Visual Confirmation Card */}
      {lastResponse && card && (
        <div
          key={cardKey}
          className="relative overflow-hidden rounded-xl border border-white/[0.09] bg-[#121216]"
        >
          <div className="h-[2px] w-full bg-white/[0.04]">
            <div
              className={`animate-confirm-progress h-full ${
                hasAmber ? 'bg-amber-400' : 'bg-emerald-400'
              }`}
            />
          </div>

          <div className="p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {hasAmber ? (
                    <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                  ) : (
                    <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                  )}
                  <h3 className="text-sm font-semibold text-zinc-100 tabular-nums">{card.title}</h3>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {lastResponse.providerUsed}
                  </span>
                </div>
                <p className="text-xs text-zinc-400">{card.subtitle}</p>
                <p className="font-mono text-[11px] text-zinc-500">
                  &ldquo;{lastResponse.transcript}&rdquo;
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => speakText(lastResponse.spokenReply)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#17171C] px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-[#1E1E25] cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  Speak
                </button>
                {card.canUndo && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onQuickUndo(card.transactionId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Undo
                  </button>
                )}
              </div>
            </div>

            {/* Line Items Table */}
            {card.items && card.items.length > 0 && (
              <div className="rounded-lg border border-white/[0.06] bg-[#0D0D10] divide-y divide-white/[0.05]">
                {card.items.map((item, idx) => (
                  <div
                    key={`${item.sku_id}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-zinc-300 tabular-nums">
                        {item.qty} {item.unit}
                      </span>
                      <span className="text-zinc-200 font-medium">{item.sku_name}</span>
                      {item.batch_deductions?.map((bd) => (
                        <span
                          key={bd.batch_id}
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                            bd.strategy === 'NEWEST_OVERRIDE'
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-white/[0.05] text-zinc-400'
                          }`}
                        >
                          {bd.strategy === 'NEWEST_OVERRIDE' ? 'NEWEST' : 'FEFO'} · {bd.batch_code}
                        </span>
                      ))}
                    </div>
                    <span className="font-mono text-zinc-100 tabular-nums">₹{item.line_total}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Amber Review Callouts */}
            {card.confidenceFlags.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {card.confidenceFlags.map((flag, i) => (
                  <div
                    key={`${flag.field}-${i}`}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] ${
                      flag.severity === 'amber'
                        ? 'border border-amber-500/35 bg-amber-500/10 text-amber-200'
                        : 'border border-white/[0.07] bg-white/[0.03] text-zinc-400'
                    }`}
                  >
                    <span className="font-medium">{flag.label}:</span>
                    <span>{flag.value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
