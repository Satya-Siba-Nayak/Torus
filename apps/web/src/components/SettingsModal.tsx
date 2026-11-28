'use client';

import React, { useEffect, useState } from 'react';
import { Building2, KeyRound, X } from 'lucide-react';
import type { AiModeStatus, RuntimeAiSettings, ShopProfile } from '@torus/shared';
import { useShop } from '@/components/ShopProvider';
import { loadStoredKeys, syncAiSettings } from '@/lib/api';

interface SettingsModalProps {
  open: boolean;
  aiStatus: AiModeStatus;
  onClose: () => void;
  onUpdated: (nextStatus: AiModeStatus) => void;
}

const INDIAN_STATES = [
  'Andhra Pradesh (37)',
  'Assam (18)',
  'Bihar (10)',
  'Chhattisgarh (22)',
  'Delhi (07)',
  'Goa (30)',
  'Gujarat (24)',
  'Haryana (06)',
  'Jharkhand (20)',
  'Karnataka (29)',
  'Kerala (32)',
  'Madhya Pradesh (23)',
  'Maharashtra (27)',
  'Odisha (21)',
  'Punjab (03)',
  'Rajasthan (08)',
  'Tamil Nadu (33)',
  'Telangana (36)',
  'Uttar Pradesh (09)',
  'Uttarakhand (05)',
  'West Bengal (19)',
];

export function SettingsModal({ open, aiStatus, onClose, onUpdated }: SettingsModalProps) {
  const { shopProfile, handleSaveShopProfile } = useShop();
  const [tab, setTab] = useState<'shop' | 'ai'>('shop');

  // Shop & GST Profile fields
  const [shopName, setShopName] = useState('');
  const [gstin, setGstin] = useState('');
  const [shopAddress, setShopAddress] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [shopEmail, setShopEmail] = useState('');
  const [stateName, setStateName] = useState('Maharashtra (27)');

  // AI provider keys
  const [sarvamApiKey, setSarvamApiKey] = useState('');
  const [openrouterApiKey, setOpenrouterApiKey] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [groqApiKey, setGroqApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      setShopName(shopProfile.shopName || 'Torus Retail Mart');
      setGstin(shopProfile.gstin || '');
      setShopAddress(shopProfile.address || '');
      setShopPhone(shopProfile.phone || '');
      setShopEmail(shopProfile.email || '');
      setStateName(shopProfile.stateName || 'Maharashtra (27)');

      const saved = loadStoredKeys();
      setSarvamApiKey(saved.sarvamApiKey || '');
      setOpenrouterApiKey(saved.openrouterApiKey || '');
      setGeminiApiKey(saved.geminiApiKey || '');
      setGroqApiKey(saved.groqApiKey || '');
    }
  }, [open, shopProfile]);

  if (!open) return null;

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanGstin = gstin.trim().toUpperCase();
    if (cleanGstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(cleanGstin)) {
      setErrorMsg('GSTIN must be 15 characters (e.g. 27AABCT1234F1Z5), or leave blank if unregistered.');
      return;
    }
    setSaving(true);
    setErrorMsg(null);
    try {
      const next: ShopProfile = {
        shopName: shopName.trim() || 'Torus Retail Mart',
        gstin: cleanGstin,
        address: shopAddress.trim(),
        phone: shopPhone.trim(),
        email: shopEmail.trim(),
        stateName,
      };
      await handleSaveShopProfile(next);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save store profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveKeys = async (e: React.FormEvent) => {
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

  const handleClearKeys = async () => {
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
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="torus-card w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Store &amp; System Settings</h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Configure your GST Tax Invoice identity and optional AI provider keys
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Settings Tab Bar */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5">
            <button
              type="button"
              onClick={() => {
                setTab('shop');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-all cursor-pointer ${
                tab === 'shop'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Shop &amp; GST Profile
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('ai');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-all cursor-pointer ${
                tab === 'ai'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              AI &amp; Voice Keys
            </button>
          </div>
        </div>

        {tab === 'shop' ? (
          <form onSubmit={handleSaveShop} className="p-5 space-y-3.5">
            {errorMsg && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Shop / Business Name
                </label>
                <input
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g. Shree Ganesh Supermart"
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Shop GSTIN (15-digit)
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="27AABCT1234F1Z5"
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 font-mono text-xs uppercase text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  State / Place of Supply
                </label>
                <select
                  value={stateName}
                  onChange={(e) => setStateName(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
                >
                  {INDIAN_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Shop Phone
                </label>
                <input
                  type="tel"
                  value={shopPhone}
                  onChange={(e) => setShopPhone(e.target.value)}
                  placeholder="+91 98200 12345"
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Shop Email (for Tax Invoices)
              </label>
              <input
                type="email"
                value={shopEmail}
                onChange={(e) => setShopEmail(e.target.value)}
                placeholder="billing@yourstore.in"
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Shop Address (printed on PDF GST Bills)
              </label>
              <textarea
                rows={2}
                value={shopAddress}
                onChange={(e) => setShopAddress(e.target.value)}
                placeholder="Shop 12, FC Road, Shivaji Nagar, Pune - 411004"
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none resize-none"
              />
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-[var(--border-hairline)]">
              <span className="text-[11px] text-[var(--text-muted)]">
                Appears on every printable GST Tax Invoice PDF
              </span>
              <button
                type="submit"
                disabled={saving}
                className="torus-btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save Store Profile'}
              </button>
            </div>
          </form>
        ) : (
          <div className="p-5 space-y-4">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">Active Pipeline</span>
                <span className="font-mono font-medium text-[var(--text-primary)]">
                  {aiStatus.mode === 'live_ai' ? 'Live AI Mode' : 'Zero-Key Demo Mode'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-y-1 gap-x-3 pt-1 font-mono text-[10px] text-[var(--text-muted)]">
                <div>
                  STT: <span className="text-[var(--text-primary)]">{aiStatus.sttProvider}</span>
                </div>
                <div>
                  TTS: <span className="text-[var(--text-primary)]">{aiStatus.ttsProvider}</span>
                </div>
                <div>
                  OCR: <span className="text-[var(--text-primary)]">{aiStatus.ocrProvider}</span>
                </div>
                <div>
                  LLM: <span className="text-[var(--text-primary)]">{aiStatus.llmProvider}</span>
                </div>
              </div>
            </div>

            <form onSubmit={handleSaveKeys} className="space-y-3">
              {errorMsg && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300">
                  {errorMsg}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Sarvam AI Key{' '}
                  <span className="text-[var(--text-muted)] font-normal">(STT · TTS · OCR)</span>
                </label>
                <input
                  type="password"
                  value={sarvamApiKey}
                  onChange={(e) => setSarvamApiKey(e.target.value)}
                  placeholder="sk_sarvam_..."
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  OpenRouter API Key{' '}
                  <span className="text-[var(--text-muted)] font-normal">
                    (Free MCP: openrouter/free · Nemotron 3.5 · Gemma 4)
                  </span>
                </label>
                <input
                  type="password"
                  value={openrouterApiKey}
                  onChange={(e) => setOpenrouterApiKey(e.target.value)}
                  placeholder="sk-or-v1-..."
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Gemini API Key
                  </label>
                  <input
                    type="password"
                    value={geminiApiKey}
                    onChange={(e) => setGeminiApiKey(e.target.value)}
                    placeholder="AIza..."
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Groq API Key
                  </label>
                  <input
                    type="password"
                    value={groqApiKey}
                    onChange={(e) => setGroqApiKey(e.target.value)}
                    placeholder="gsk_..."
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleClearKeys()}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Reset to Demo Mode
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="torus-btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Keys'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
