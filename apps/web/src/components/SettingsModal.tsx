'use client';

import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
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
  const [openrouterApiKey, setOpenrouterApiKey] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [groqApiKey, setGroqApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      const saved = loadStoredKeys();
      setSarvamApiKey(saved.sarvamApiKey || '');
      setOpenrouterApiKey(saved.openrouterApiKey || '');
      setGeminiApiKey(saved.geminiApiKey || '');
      setGroqApiKey(saved.groqApiKey || '');
    }
  }, [open]);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const saved = loadStoredKeys();
      const payload: RuntimeAiSettings = {
        ...saved,
        sarvamApiKey: sarvamApiKey.trim(),
        openrouterApiKey: openrouterApiKey.trim(),
        geminiApiKey: geminiApiKey.trim(),
        groqApiKey: groqApiKey.trim(),
      };
      const res = await syncAiSettings(payload);
      onUpdated(res.ai);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save API keys.');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      setSarvamApiKey('');
      setOpenrouterApiKey('');
      setGeminiApiKey('');
      setGroqApiKey('');
      const res = await syncAiSettings({
        sarvamApiKey: '',
        openrouterApiKey: '',
        geminiApiKey: '',
        groqApiKey: '',
        preferredProvider: 'auto',
      });
      onUpdated(res.ai);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reset settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-md rounded-xl border border-white/[0.09] bg-[#121216] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">AI Provider Settings</h2>
            <p className="text-[11px] text-zinc-500">
              Optional keys — leave empty for Zero-Key Demo Mode
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 pt-4">
          <div className="rounded-lg border border-white/[0.06] bg-[#0C0C0F] p-3 text-[11px] space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Active Pipeline</span>
              <span className="font-mono text-zinc-200">
                {aiStatus.mode === 'live_ai' ? 'Live AI Mode' : 'Zero-Key Demo Mode'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-y-1 gap-x-3 pt-1 font-mono text-[10px] text-zinc-500">
              <div>
                STT: <span className="text-zinc-300">{aiStatus.sttProvider}</span>
              </div>
              <div>
                TTS: <span className="text-zinc-300">{aiStatus.ttsProvider}</span>
              </div>
              <div>
                OCR: <span className="text-zinc-300">{aiStatus.ocrProvider}</span>
              </div>
              <div>
                LLM: <span className="text-zinc-300">{aiStatus.llmProvider}</span>
              </div>
            </div>
          </div>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-3.5">
          {errorMsg && (
            <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Sarvam AI Key{' '}
              <span className="text-zinc-500 font-normal">(Dictate STT · Bulbul v4 · Extract)</span>
            </label>
            <input
              type="password"
              value={sarvamApiKey}
              onChange={(e) => setSarvamApiKey(e.target.value)}
              placeholder="sk_sarvam_..."
              className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:border-white/[0.2] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              OpenRouter API Key{' '}
              <span className="text-zinc-500 font-normal">
                (Free MCP models: openrouter/free · Nemotron 3.5 · Gemma 4)
              </span>
            </label>
            <input
              type="password"
              value={openrouterApiKey}
              onChange={(e) => setOpenrouterApiKey(e.target.value)}
              placeholder="sk-or-v1-..."
              className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:border-white/[0.2] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Gemini API Key{' '}
              <span className="text-zinc-500 font-normal">(gemini-3.8-flash)</span>
            </label>
            <input
              type="password"
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              placeholder="AIza..."
              className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:border-white/[0.2] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Groq API Key <span className="text-zinc-500 font-normal">(fallback tool-caller)</span>
            </label>
            <input
              type="password"
              value={groqApiKey}
              onChange={(e) => setGroqApiKey(e.target.value)}
              placeholder="gsk_..."
              className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] px-3 py-2 text-xs font-mono text-zinc-100 placeholder-zinc-600 focus:border-white/[0.2] focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-white/[0.06]">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleClear()}
              className="text-xs text-zinc-400 hover:text-zinc-200 cursor-pointer"
            >
              Reset to Demo Mode
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Keys'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
