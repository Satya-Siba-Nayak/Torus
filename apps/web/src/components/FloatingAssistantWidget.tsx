'use client';

import React, { useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowUp,
  Maximize2,
  Mic,
  MicOff,
  Sparkles,
  X,
} from 'lucide-react';
import { useShop } from '@/components/ShopProvider';
import { VoiceWaveIndicator } from '@/components/VoiceWaveIndicator';

export function FloatingAssistantWidget() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { aiStatus, busy, messages, sendChatCommand, sendAudioCommand } = useShop();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  // Hide on the dedicated /assistant page
  if (pathname.replace(/\/+$/, '') === '/assistant') {
    return null;
  }

  const stopVoice = () => {
    setListening(false);
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    recognitionRef.current = null;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
    }
  };

  const toggleVoice = async () => {
    if (listening) {
      stopVoice();
      return;
    }
    if (!open) setOpen(true);

    if (aiStatus.hasSarvamKey && typeof navigator !== 'undefined' && navigator.mediaDevices) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const chunks: BlobPart[] = [];
        const rec = new MediaRecorder(stream);
        mediaRecorderRef.current = rec;
        rec.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        rec.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
          if (blob.size < 500) return;
          setTranscribing(true);
          const reader = new FileReader();
          reader.onloadend = async () => {
            const b64 = String(reader.result || '').split(',')[1] || '';
            try {
              if (b64) await sendAudioCommand(b64, blob.type || 'audio/webm');
            } finally {
              setTranscribing(false);
            }
          };
          reader.readAsDataURL(blob);
        };
        rec.start(250);
        setListening(true);
        return;
      } catch {
        return;
      }
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) return;

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rec = new (SpeechRec as any)();
      rec.lang = 'hi-IN';
      rec.interimResults = true;
      recognitionRef.current = rec;
      let finalText = '';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (ev: any) => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const t = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) finalText += t;
          else interim += t;
        }
        setInput((finalText || interim).trim());
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => {
        setListening(false);
        recognitionRef.current = null;
        if (finalText.trim()) {
          const spoken = finalText.trim();
          setInput('');
          void sendChatCommand(spoken);
        }
      };
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || busy) return;
    const text = input.trim();
    setInput('');
    await sendChatCommand(text);
  };

  if (!open) {
    return (
      <div className="fixed bottom-5 right-5 z-40 flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-[#141419]/95 p-1.5 pl-3.5 shadow-2xl shadow-black/70 backdrop-blur-md">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 text-xs font-medium text-zinc-200 hover:text-white cursor-pointer pr-1"
        >
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
          <span>Ask Torus</span>
        </button>
        <button
          type="button"
          onClick={() => void toggleVoice()}
          title="Dictate command"
          className="flex h-7 w-7 items-center justify-center rounded-full bg-white/[0.08] text-zinc-200 hover:bg-emerald-500 hover:text-zinc-950 transition-colors cursor-pointer"
        >
          <Mic className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => router.push('/assistant')}
          title="Expand Assistant"
          className="flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-100 transition-colors cursor-pointer"
        >
          <Maximize2 className="h-3 w-3" />
        </button>
      </div>
    );
  }

  const recentMsgs = messages.slice(-4);

  return (
    <div className="fixed bottom-5 right-5 z-40 w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl border border-white/[0.11] bg-[#121216] shadow-2xl shadow-black/80 overflow-hidden flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-white/[0.06] bg-[#15151B]">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
          <span className="text-xs font-semibold text-zinc-100">Ask Torus</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              router.push('/assistant');
            }}
            title="Expand full Assistant"
            className="rounded-md p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setOpen(false)}
            title="Minimize"
            className="rounded-md p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Mini Chat History */}
      <div className="p-3 space-y-2.5 max-h-60 overflow-y-auto">
        {recentMsgs.length === 0 ? (
          <div className="space-y-2 py-2">
            <p className="text-xs text-zinc-400">
              Dictate a sale, check stock, or run your daily briefing without leaving this page.
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Daily Briefing', prompt: 'Aaj kya dhyan rakhna hai?' },
                { label: 'Check Milk Stock', prompt: 'Amul doodh kitna bacha hai?' },
                { label: 'Undo Last Entry', prompt: 'Last entry undo kar do' },
              ].map((p) => (
                <button
                  key={p.label}
                  type="button"
                  disabled={busy}
                  onClick={() => void sendChatCommand(p.prompt)}
                  className="rounded-full border border-white/[0.08] bg-[#17171D] px-2.5 py-1 text-[11px] text-zinc-300 hover:border-white/[0.18] hover:text-white cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          recentMsgs.map((m) => (
            <div
              key={m.id}
              className={`text-xs leading-relaxed ${
                m.role === 'user'
                  ? 'ml-8 rounded-xl rounded-br-sm bg-white/[0.08] px-3 py-2 text-zinc-100'
                  : 'mr-4 rounded-xl bg-[#0C0C0F] border border-white/[0.06] px-3 py-2 text-zinc-300'
              }`}
            >
              {m.text}
            </div>
          ))
        )}
        {listening && (
          <VoiceWaveIndicator
            mode="listening"
            liveTranscript={input}
            compact
            onStop={stopVoice}
          />
        )}
        {transcribing && <VoiceWaveIndicator mode="transcribing" compact />}
        {busy && !transcribing && <VoiceWaveIndicator mode="processing" compact />}
      </div>

      {/* Mini Input */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-1.5 border-t border-white/[0.06] bg-[#0E0E11] p-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Message or tap mic..."
          className="flex-1 bg-transparent px-2 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none min-w-0"
        />
        <button
          type="button"
          onClick={() => void toggleVoice()}
          disabled={busy}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors cursor-pointer ${
            listening
              ? 'bg-emerald-500 text-zinc-950'
              : 'text-zinc-400 hover:bg-white/[0.07] hover:text-zinc-100'
          }`}
        >
          {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
        </button>
        <button
          type="submit"
          disabled={busy || !input.trim()}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-zinc-100 text-zinc-950 hover:bg-white disabled:opacity-30 cursor-pointer"
        >
          <ArrowUp className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
