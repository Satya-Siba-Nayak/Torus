'use client';

import React, { useEffect, useState } from 'react';
import { KeyRound, ShieldCheck, Sparkles, X } from 'lucide-react';
import type { AiModeStatus, RuntimeAiSettings } from '@torus/shared';
import { loadStoredKeys, syncAiSettings } from '@/lib/api';

interface SettingsModalProps {
  open: boolean;
  aiStatus: AiModeStatus;
  onClose: () => void;
  onUpdated: (nextStatus: AiModeStatus) => void;
}

export function SettingsModal({ open, aiStatus, onClose, onUpdated }: SettingsModalProps) {
  const [sarvamApiKey, setSarvamApiKey] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [groqApiKey, setGroqApiKey] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      const saved = loadStoredKeys();
      setSarvamApiKey(saved.sarvamApiKey || '');
      setGeminiApiKey(saved.geminiApiKey || '');
      setGroqApiKey(saved.groqApiKey || '');
    }
  }, [open]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload: RuntimeAiSettings = {
        sarvamApiKey: sarvamApiKey.trim(),
        geminiApiKey: geminiApiKey.trim(),
        groqApiKey: groqApiKey.trim(),
      };
      const res = await syncAiSettings(payload);
      onUpdated(res.ai);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    try {
      setSarvamApiKey('');
      setGeminiApiKey('');
      setGroqApiKey('');
      const res = await syncAiSettings({ sarvamApiKey: '', geminiApiKey: '', groqApiKey: '' });
      onUpdated(res.ai);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-800 bg-[#111114] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-zinc-100">
              AI Provider Settings (Optional Live AI Keys)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-zinc-800 p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Active Pipeline Summary */}
        <div className="mt-4 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Active Mode</span>
            <span
              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                aiStatus.mode === 'live_ai'
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40'
                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/40'
              }`}
            >
              {aiStatus.mode === 'live_ai' ? 'LIVE AI MODE' : 'ZERO-KEY DEMO MODE'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 pt-1 font-mono text-[10px] text-zinc-400">
            <div>STT: <span className="text-zinc-200">{aiStatus.sttProvider}</span></div>
            <div>TTS: <span className="text-zinc-200">{aiStatus.ttsProvider}</span></div>
            <div>OCR: <span className="text-zinc-200">{aiStatus.ocrProvider}</span></div>
            <div>LLM: <span className="text-zinc-200">{aiStatus.llmProvider}</span></div>
          </div>
        </div>

        <form onSubmit={handleSave} className="mt-4 space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Sarvam AI API Key <span className="text-zinc-500">(Sarvam Dictate STT · Bulbul v4 Flash TTS · Extract OCR)</span>
            </label>
            <input
              type="password"
              value={sarvamApiKey}
              onChange={(e) => setSarvamApiKey(e.target.value)}
              placeholder="sk_sarvam_... (optional)"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Google Gemini API Key <span className="text-zinc-500">(gemini-3.8-flash MCP tool caller)</span>
            </label>
            <input
              type="password"
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              placeholder="AIza... (optional)"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Groq API Key <span className="text-zinc-500">(Automatic fallback tool caller)</span>
            </label>
            <input
              type="password"
              value={groqApiKey}
              onChange={(e) => setGroqApiKey(e.target.value)}
              placeholder="gsk_... (optional)"
              className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:border-emerald-500/60 focus:outline-none"
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-zinc-800/80 bg-zinc-950/50 p-2.5 text-[11px] text-zinc-400">
            <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              Leave blank to run 100% end-to-end in Zero-Key Demo Mode with real MCP servers &amp;
              SQLite mutations. Keys entered here stay in your browser &amp; are sent via request
              headers (never committed to disk).
            </span>
          </div>

          <div className="flex items-center justify-between pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleClear()}
              className="rounded-lg border border-zinc-700 px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-900 cursor-pointer"
            >
              Revert to Zero-Key Mode
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {saving ? 'Saving...' : 'Save & Apply'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
