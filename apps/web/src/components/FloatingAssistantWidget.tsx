'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import {
  ArrowUp,
  Camera,
  Maximize2,
  Mic,
  Sparkles,
  X,
} from 'lucide-react';
import { FluidVoiceCanvas } from '@/components/FluidVoiceCanvas';
import { useLanguage } from '@/components/LanguageProvider';
import { useShop } from '@/components/ShopProvider';
import {
  formatDurationClock,
  formatVoiceShortcutHint,
  useGlobalVoiceShortcut,
  useVoicePrefs,
} from '@/lib/voice-prefs';

export function FloatingAssistantWidget() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { aiStatus, busy, messages, sendChatCommand, sendAudioCommand, showToast, openScanner } =
    useShop();
  const [voicePrefs] = useVoicePrefs();
  const shortcutHint = formatVoiceShortcutHint(voicePrefs);
  const { speechLang } = useLanguage();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [speechPulse, setSpeechPulse] = useState(0);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<{ stop: () => void; abort?: () => void } | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const cancelledRef = useRef(false);
  const startingRef = useRef(false);
  const pendingStopRef = useRef(false);

  const isAssistantPage = pathname.replace(/\/+$/, '') === '/assistant';

  const cleanupAudio = useCallback(() => {
    setAnalyser(null);
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const stopVoice = useCallback(
    (cancel = false) => {
      cancelledRef.current = cancel;
      if (startingRef.current) {
        pendingStopRef.current = true;
      }
      setListening(false);
      cleanupAudio();
      try {
        if (cancel && recognitionRef.current?.abort) {
          recognitionRef.current.abort();
        } else {
          recognitionRef.current?.stop();
        }
      } catch {
        // ignore
      }
      recognitionRef.current = null;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current = null;
      }
      if (cancel) setInput('');
    },
    [cleanupAudio]
  );

  // Live 1-second timer + enforce max duration limit (5 min default)
  useEffect(() => {
    if (!listening) {
      setElapsedSec(0);
      return;
    }
    const id = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1;
        if (next >= voicePrefs.maxDurationSeconds) {
          showToast(`Reached ${Math.round(voicePrefs.maxDurationSeconds / 60)}-minute mic limit — sending voice command.`);
          stopVoice(false);
          return prev;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [listening, voicePrefs.maxDurationSeconds, showToast, stopVoice]);

  useEffect(() => {
    return () => {
      cleanupAudio();
    };
  }, [cleanupAudio]);

  const startVoice = useCallback(async () => {
    if (listening || startingRef.current || busy) return;
    cancelledRef.current = false;
    pendingStopRef.current = false;
    startingRef.current = true;
    setOpen(true);

    if (aiStatus.hasSarvamKey && typeof navigator !== 'undefined' && navigator.mediaDevices) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (pendingStopRef.current || cancelledRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          startingRef.current = false;
          pendingStopRef.current = false;
          setListening(false);
          return;
        }
        try {
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const src = ctx.createMediaStreamSource(stream);
            const node = ctx.createAnalyser();
            node.fftSize = 128;
            node.smoothingTimeConstant = 0.78;
            src.connect(node);
            audioCtxRef.current = ctx;
            setAnalyser(node);
          }
        } catch {
          // Canvas smoothly animates without analyser
        }

        const chunks: BlobPart[] = [];
        const rec = new MediaRecorder(stream);
        mediaRecorderRef.current = rec;
        rec.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunks.push(ev.data);
        };
        rec.onstop = () => {
          cleanupAudio();
          stream.getTracks().forEach((t) => t.stop());
          if (cancelledRef.current) return;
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
        startingRef.current = false;
        setListening(true);
        return;
      } catch {
        startingRef.current = false;
        showToast('Microphone access denied.');
        return;
      }
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) {
      startingRef.current = false;
      showToast('Voice recognition is unavailable in this browser — type your command below.');
      return;
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const rec = new (SpeechRec as any)();
      rec.lang = voicePrefs.speechLang || speechLang || 'hi-IN';
      rec.continuous = true;
      rec.interimResults = true;
      recognitionRef.current = rec;
      let finalText = '';
      let latestCombined = '';
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (ev: any) => {
        let interim = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const t = ev.results[i][0].transcript;
          if (ev.results[i].isFinal) finalText += ` ${t}`;
          else interim += t;
        }
        latestCombined = `${finalText} ${interim}`.trim();
        setInput(latestCombined);
        setSpeechPulse((p) => p + 1);
      };
      rec.onerror = () => {
        startingRef.current = false;
        setListening(false);
      };
      rec.onend = () => {
        startingRef.current = false;
        setListening(false);
        recognitionRef.current = null;
        const spoken = finalText.trim() || latestCombined.trim();
        if (!cancelledRef.current && spoken) {
          setInput('');
          void sendChatCommand(spoken);
        }
      };
      startingRef.current = false;
      setListening(true);
      rec.start();
    } catch {
      startingRef.current = false;
      setListening(false);
    }
  }, [listening, busy, aiStatus.hasSarvamKey, speechLang, voicePrefs.speechLang, cleanupAudio, sendAudioCommand, sendChatCommand, showToast]);

  // Global keyboard shortcut active on every non-assistant page
  useGlobalVoiceShortcut({
    enabled: !isAssistantPage,
    isListening: listening,
    busy: busy || transcribing,
    onStart: () => void startVoice(),
    onStop: () => stopVoice(false),
  });

  useEffect(() => {
    if (isAssistantPage && listening) {
      stopVoice(true);
    }
  }, [isAssistantPage, listening, stopVoice]);

  if (isAssistantPage) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || busy) return;
    const text = input.trim();
    setInput('');
    await sendChatCommand(text);
  };

  if (!open) {
    return (
      <div className="torus-card fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-4 sm:bottom-5 sm:right-5 z-40 flex items-center gap-2 rounded-full p-2 pl-4 sm:p-1.5 sm:pl-3.5 shadow-2xl backdrop-blur-md">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2 text-sm sm:text-xs font-semibold sm:font-medium text-[var(--text-primary)] cursor-pointer pr-1"
        >
          <Sparkles className="h-4 w-4 sm:h-3.5 sm:w-3.5 text-emerald-500" />
          <span>Ask Torus</span>
          <kbd
            data-no-translate="true"
            className="hidden md:inline rounded-md border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-muted)]"
          >
            {voicePrefs.shortcut.label}
          </kbd>
        </button>
        <button
          type="button"
          onClick={() => openScanner('assistant')}
          title="Scan a bill or product"
          aria-label="Scan with camera"
          className="flex h-9 w-9 sm:h-7 sm:w-7 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-emerald-500 transition-colors cursor-pointer"
        >
          <Camera className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void startVoice()}
          title={`Speak (${shortcutHint})`}
          aria-label="Tap to speak to Torus"
          className="flex h-10 w-10 sm:h-7 sm:w-7 items-center justify-center rounded-full bg-emerald-500 sm:bg-[var(--accent-solid)] text-white sm:text-[var(--accent-contrast)] shadow-md sm:shadow-none transition-transform hover:scale-105 active:scale-95 cursor-pointer"
        >
          <Mic className="h-5 w-5 sm:h-3.5 sm:w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => router.push('/assistant')}
          title="Expand Assistant"
          className="hidden sm:flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <Maximize2 className="h-3 w-3" />
        </button>
      </div>
    );
  }

  const recentMsgs = messages.slice(-4);
  const maxClock = formatDurationClock(voicePrefs.maxDurationSeconds);

  return (
    <div className="torus-card fixed bottom-5 right-5 z-40 w-[370px] max-w-[calc(100vw-2rem)] rounded-2xl shadow-2xl overflow-hidden flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
          <span className="text-xs font-semibold text-[var(--text-primary)]">Ask Torus</span>
          <kbd
            data-no-translate="true"
            className="hidden md:inline rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-muted)]"
          >
            {voicePrefs.shortcut.label}
          </kbd>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              router.push('/assistant');
            }}
            title="Expand full Assistant"
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (listening) stopVoice(true);
              setOpen(false);
            }}
            title="Minimize"
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Mini Chat History */}
      <div className="p-3 space-y-2.5 max-h-60 overflow-y-auto bg-[var(--bg-surface)]">
        {recentMsgs.length === 0 ? (
          <div className="space-y-2 py-1.5">
            <p className="text-xs text-[var(--text-secondary)]">
              Speak or type to bill items, add customers, check stock, or run your daily briefing.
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
                  className="rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] cursor-pointer"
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
                  ? 'ml-8 rounded-2xl rounded-br-sm bg-[var(--accent-solid)] text-[var(--accent-contrast)] px-3 py-2'
                  : 'mr-4 rounded-2xl bg-[var(--bg-elevated)] border border-[var(--border-hairline)] px-3 py-2 text-[var(--text-primary)]'
              }`}
            >
              {m.text}
            </div>
          ))
        )}
      </div>

      {/* Native In-Place Morphing Composer Bar */}
      <div className="border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-2">
        {listening ? (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-[var(--bg-surface)] px-2.5 py-1.5 transition-all">
            <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500 animate-pulse" />
            <div className="flex-1 min-w-0">
              <FluidVoiceCanvas
                mode="listening"
                analyser={analyser}
                speechPulse={speechPulse}
                barCount={18}
                height={22}
              />
              {input && (
                <div className="truncate text-[10px] text-[var(--text-secondary)] mt-0.5">
                  {input}
                </div>
              )}
            </div>
            <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums shrink-0">
              {formatDurationClock(elapsedSec)}/{maxClock}
            </span>
            <button
              type="button"
              onClick={() => stopVoice(true)}
              title="Cancel"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-rose-500 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => stopVoice(false)}
              title="Finish & Send"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-white hover:bg-emerald-600 cursor-pointer"
            >
              <ArrowUp className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : transcribing || busy ? (
          <div className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5">
            <div className="w-16 shrink-0">
              <FluidVoiceCanvas
                mode={transcribing ? 'transcribing' : 'processing'}
                barCount={10}
                height={22}
              />
            </div>
            <span className="text-[11px] font-medium text-[var(--text-secondary)] truncate">
              {transcribing ? 'Transcribing voice...' : 'Running MCP tools...'}
            </span>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2 py-1"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Message or tap mic to speak..."
              className="flex-1 bg-transparent px-1.5 py-1.5 sm:py-1 text-sm sm:text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none min-w-0"
            />
            <button
              type="button"
              onClick={() => void startVoice()}
              title={`Speak (${shortcutHint})`}
              className="flex h-9 w-9 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 sm:bg-transparent text-emerald-600 dark:text-emerald-400 sm:text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Mic className="h-4.5 w-4.5 sm:h-3.5 sm:w-3.5" />
            </button>
            <button
              type="submit"
              disabled={!input.trim()}
              className="torus-btn-primary flex h-9 w-9 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-lg disabled:opacity-30 cursor-pointer"
            >
              <ArrowUp className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
