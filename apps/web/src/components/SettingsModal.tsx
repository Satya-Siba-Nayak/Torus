'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Database,
  KeyRound,
  Keyboard,
  Loader2,
  Lock,
  Mic,
  RefreshCw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { AiModeStatus, RuntimeAiSettings, ShopProfile } from '@torus/shared';
import { useShop, type SettingsTab } from '@/components/ShopProvider';
import { loadStoredKeys, syncAiSettings } from '@/lib/api';
import { useLocalUserName } from '@/lib/user-prefs';
import {
  VOICE_LANGUAGE_OPTIONS,
  VOICE_SHORTCUT_PRESETS,
  buildShortcutFromKeyEvent,
  formatKeyCodeLabel,
  isModifierCode,
  useVoicePrefs,
  type VoiceTriggerMode,
} from '@/lib/voice-prefs';

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTab;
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

const TRIGGER_MODES: Array<{ id: VoiceTriggerMode; title: string; desc: string }> = [
  {
    id: 'push_to_talk',
    title: 'Hold to Talk',
    desc: 'Press and hold your shortcut while speaking; release to send.',
  },
  {
    id: 'toggle',
    title: 'Single Press',
    desc: 'Tap shortcut once to start talking, tap again to finish & send.',
  },
  {
    id: 'double_tap',
    title: 'Double-Tap',
    desc: 'Tap shortcut twice quickly to start hands-free dictation; tap once to stop.',
  },
];

export function SettingsModal({
  open,
  initialTab = 'shop',
  aiStatus,
  onClose,
  onUpdated,
}: SettingsModalProps) {
  const {
    dashboard,
    shopProfile,
    handleSaveShopProfile,
    handleWipeDatabase,
    handleSeedDatabase,
    showToast,
  } = useShop();
  const [voicePrefs, setVoicePrefs] = useVoicePrefs();
  const [localUserName, setLocalUserName] = useLocalUserName();
  const [ownerDraft, setOwnerDraft] = useState('');
  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [recordingKey, setRecordingKey] = useState(false);
  const [heldModifierLabel, setHeldModifierLabel] = useState<string | null>(null);

  // Database Admin PIN state
  const [adminPin, setAdminPin] = useState('');
  const [keepShopProfile, setKeepShopProfile] = useState(true);
  const [confirmAction, setConfirmAction] = useState<'wipe' | 'seed_reset' | 'seed_topup' | null>(
    null
  );
  const [dbBusy, setDbBusy] = useState(false);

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
  const wasOpenRef = useRef(false);

  // Only initialize tabs & form drafts on the false -> true open transition,
  // so 12s background dashboard refreshes never snap the tab back to "Shop"
  // or wipe fields/PINs the user is actively typing.
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setErrorMsg(null);
      setRecordingKey(false);
      setConfirmAction(null);
      setAdminPin('');
      setTab(initialTab);
      setOwnerDraft(localUserName);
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
    } else if (!open && wasOpenRef.current) {
      setRecordingKey(false);
      setHeldModifierLabel(null);
      document.body.removeAttribute('data-recording-shortcut');
    }
    wasOpenRef.current = open;
  }, [open, initialTab, shopProfile, localUserName]);

  // Interactive shortcut key recorder (supports combos like Right Alt + Space AND solo modifiers like Right Alt)
  useEffect(() => {
    if (!open || !recordingKey) {
      document.body.removeAttribute('data-recording-shortcut');
      setHeldModifierLabel(null);
      return;
    }
    document.body.setAttribute('data-recording-shortcut', '1');
    const heldCodes = new Set<string>();
    let pendingModifierEvent: KeyboardEvent | null = null;

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRecordingKey(false);
        return;
      }
      if (e.code) heldCodes.add(e.code);

      if (isModifierCode(e.code)) {
        pendingModifierEvent = e;
        setHeldModifierLabel(formatKeyCodeLabel(e.code));
        return;
      }

      const nextBinding = buildShortcutFromKeyEvent(e, heldCodes);
      setVoicePrefs({ ...voicePrefs, shortcut: nextBinding });
      setRecordingKey(false);
      showToast(`Voice shortcut bound to ${nextBinding.label}`);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code) heldCodes.delete(e.code);
      if (pendingModifierEvent && isModifierCode(e.code)) {
        const nextBinding = buildShortcutFromKeyEvent(pendingModifierEvent);
        pendingModifierEvent = null;
        setVoicePrefs({ ...voicePrefs, shortcut: nextBinding });
        setRecordingKey(false);
        showToast(`Voice shortcut bound to ${nextBinding.label}`);
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    return () => {
      document.body.removeAttribute('data-recording-shortcut');
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('keyup', onKeyUp, true);
    };
  }, [open, recordingKey, voicePrefs, setVoicePrefs, showToast]);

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
      setLocalUserName(ownerDraft);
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

  const runAdminDbAction = async (action: 'wipe' | 'seed_reset' | 'seed_topup') => {
    if (dashboard?.adminPinConfigured && !adminPin.trim()) {
      setErrorMsg('Enter your Admin PIN (ADMIN_RESET_PIN) to run this database action.');
      return;
    }
    setDbBusy(true);
    setErrorMsg(null);
    try {
      if (action === 'wipe') {
        await handleWipeDatabase({
          pin: adminPin.trim() || undefined,
          wipeShopProfile: !keepShopProfile,
        });
      } else if (action === 'seed_reset') {
        await handleSeedDatabase({
          pin: adminPin.trim() || undefined,
          mode: 'reset',
          preserveShopProfile: keepShopProfile,
        });
      } else {
        await handleSeedDatabase({
          pin: adminPin.trim() || undefined,
          mode: 'topup',
          preserveShopProfile: true,
        });
      }
      setConfirmAction(null);
      setAdminPin('');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Database operation failed.');
    } finally {
      setDbBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="torus-card w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">Store &amp; System Settings</h2>
            <p className="text-[11px] text-[var(--text-muted)]">
              Shop identity, voice mic shortcuts, AI keys, and PIN-protected database controls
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

        {/* 4-Tab Settings Bar */}
        <div className="px-5 pt-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-0.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5">
            <button
              type="button"
              onClick={() => {
                setTab('shop');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] sm:text-xs font-medium transition-all cursor-pointer ${
                tab === 'shop'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Building2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Shop</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('voice');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] sm:text-xs font-medium transition-all cursor-pointer ${
                tab === 'voice'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Mic className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Voice</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('ai');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] sm:text-xs font-medium transition-all cursor-pointer ${
                tab === 'ai'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">AI Keys</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('database');
                setErrorMsg(null);
                setConfirmAction(null);
              }}
              className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] sm:text-xs font-medium transition-all cursor-pointer ${
                tab === 'database'
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Database className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Database</span>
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

            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 space-y-1.5">
              <label className="block text-xs font-medium text-[var(--text-primary)]">
                Your Name{' '}
                <span className="font-normal text-[var(--text-muted)]">
                  (this device only — personalizes greetings &amp; AI replies)
                </span>
              </label>
              <input
                type="text"
                value={ownerDraft}
                onChange={(e) => setOwnerDraft(e.target.value)}
                placeholder="e.g. Satya"
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Shop / Store Name
                </label>
                <input
                  type="text"
                  required
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="e.g. Shree Ganesh Store"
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
                Updates app header (“by Torus”) &amp; PDF GST invoices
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
        ) : tab === 'voice' ? (
          <div className="p-5 space-y-4">
            {/* Mobile-only friendly note (keyboard shortcuts hidden on touch phones) */}
            <div className="md:hidden rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3 text-xs text-[var(--text-secondary)]">
              On mobile, tap the large Ask Torus mic button anytime to speak. Desktop keyboard shortcuts automatically hide on phones.
            </div>

            {/* Activation Mode (Desktop keyboards) */}
            <div className="hidden md:block space-y-2">
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Microphone Activation Mode
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {TRIGGER_MODES.map((mode) => {
                  const selected = voicePrefs.triggerMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => setVoicePrefs({ ...voicePrefs, triggerMode: mode.id })}
                      className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                        selected
                          ? 'border-emerald-500/50 bg-emerald-500/[0.08]'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        {mode.title}
                      </div>
                      <div className="mt-1 text-[10px] leading-snug text-[var(--text-muted)]">
                        {mode.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Shortcut Key Binding (Desktop keyboards) */}
            <div className="hidden md:block space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-[var(--text-primary)]">
                  Keyboard Shortcut
                </label>
                <span className="font-mono text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  Active:{' '}
                  <span data-no-translate="true">{voicePrefs.shortcut.label}</span>
                </span>
              </div>

              <button
                type="button"
                onClick={() => setRecordingKey((r) => !r)}
                className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-all cursor-pointer ${
                  recordingKey
                    ? 'border-emerald-500 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'border-[var(--border-hairline)] bg-[var(--bg-input)] text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Keyboard className="h-4 w-4" />
                  {recordingKey
                    ? heldModifierLabel
                      ? `Holding ${heldModifierLabel} — press Space/key for combo, or release for solo`
                      : 'Press any key or combo now (e.g. Right Alt + Space, Esc to cancel)...'
                    : 'Click to record custom shortcut key'}
                </span>
                <kbd
                  data-no-translate="true"
                  className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px]"
                >
                  {voicePrefs.shortcut.label}
                </kbd>
              </button>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {VOICE_SHORTCUT_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setVoicePrefs({ ...voicePrefs, shortcut: preset });
                      showToast(`Voice shortcut set to ${preset.label}`);
                    }}
                    className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                      voicePrefs.shortcut.label === preset.label
                        ? 'torus-btn-primary border-transparent'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span data-no-translate="true">{preset.label}</span>
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-[var(--text-muted)]">
                Tip: Unmodified keys like Space automatically pause while you are typing inside a text field.
              </p>
            </div>

            {/* Voice Recognition Language (Mobile & Desktop) */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 py-3">
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Voice Recognition Language
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Language used for browser speech-to-text (default: Hindi / Hinglish)
                </div>
              </div>
              <select
                value={voicePrefs.speechLang}
                onChange={(e) => {
                  const nextLang = e.target.value;
                  setVoicePrefs({ ...voicePrefs, speechLang: nextLang });
                  const label =
                    VOICE_LANGUAGE_OPTIONS.find((l) => l.code === nextLang)?.label || nextLang;
                  showToast(`Voice language set to ${label}`);
                }}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] cursor-pointer"
              >
                {VOICE_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Max Talking Duration (5 min default) */}
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 py-3">
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  Max Mic Recording Limit
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Automatically stops &amp; sends when limit is reached (default 5 minutes)
                </div>
              </div>
              <select
                value={voicePrefs.maxDurationSeconds}
                onChange={(e) =>
                  setVoicePrefs({
                    ...voicePrefs,
                    maxDurationSeconds: Number(e.target.value),
                  })
                }
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] cursor-pointer"
              >
                <option value={60}>1 min</option>
                <option value={180}>3 min</option>
                <option value={300}>5 min (Default)</option>
                <option value={600}>10 min</option>
              </select>
            </div>

            <div className="flex justify-end pt-2 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={onClose}
                className="torus-btn-primary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        ) : tab === 'ai' ? (
          <div className="p-5 space-y-4">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-[11px] space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-muted)]">Active Pipeline</span>
                <span className="font-mono font-medium text-[var(--text-primary)]">
                  {aiStatus.managedByServer
                    ? 'Managed Server Key Pool'
                    : aiStatus.mode === 'live_ai'
                      ? 'Live AI Mode'
                      : 'Zero-Key Demo Mode'}
                </span>
              </div>
              {aiStatus.keyPoolCounts && (
                <div className="flex flex-wrap gap-1.5 pt-1 font-mono text-[10px]">
                  <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                    Gemini: {aiStatus.keyPoolCounts.gemini} key(s)
                  </span>
                  <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                    OpenRouter: {aiStatus.keyPoolCounts.openrouter} key(s)
                  </span>
                  <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                    Groq: {aiStatus.keyPoolCounts.groq} key(s)
                  </span>
                  <span className="rounded bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-secondary)]">
                    Sarvam: {aiStatus.keyPoolCounts.sarvam} key(s)
                  </span>
                </div>
              )}
              <div className="grid grid-cols-2 gap-y-1 gap-x-3 pt-1 font-mono text-[10px] text-[var(--text-muted)]">
                <div>
                  Voice in: <span className="text-[var(--text-primary)]">{aiStatus.sttProvider}</span>
                </div>
                <div>
                  Voice out: <span className="text-[var(--text-primary)]">{aiStatus.ttsProvider}</span>
                </div>
                <div>
                  Bill reading: <span className="text-[var(--text-primary)]">{aiStatus.ocrProvider}</span>
                </div>
                <div>
                  Chat model: <span className="text-[var(--text-primary)]">{aiStatus.llmProvider}</span>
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
                  <span className="text-[var(--text-muted)] font-normal">(voice in · voice out · bill reading)</span>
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
                  Clear Local Keys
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
        ) : (
          <div className="p-5 space-y-4">
            {/* Live DB Status & PIN Protection Indicator */}
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-[var(--text-primary)]">Store Database State</span>
                <span
                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    dashboard?.storeState === 'wiped'
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                  }`}
                >
                  {dashboard?.storeState === 'wiped'
                    ? 'Empty Store'
                    : `${dashboard?.skus.length ?? 0} products · ${dashboard?.customers.length ?? 0} customers`}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>PIN Protection</span>
                <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[var(--text-secondary)]">
                  <Lock className="h-3 w-3 text-emerald-500" />
                  {dashboard?.adminPinConfigured
                    ? 'ADMIN_RESET_PIN Active'
                    : 'Set ADMIN_RESET_PIN in Cloudflare Secrets'}
                </span>
              </div>
            </div>

            {/* Admin PIN Input */}
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                Admin PIN {dashboard?.adminPinConfigured ? '(Required)' : '(Optional in local dev)'}
              </label>
              <input
                type="password"
                value={adminPin}
                onChange={(e) => {
                  setAdminPin(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder="Enter ADMIN_RESET_PIN..."
                className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>

            {/* Keep Store Profile Checkbox */}
            <label className="flex items-center gap-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
              <input
                type="checkbox"
                checked={keepShopProfile}
                onChange={(e) => setKeepShopProfile(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-500 cursor-pointer"
              />
              <span>
                Preserve Store Profile (<strong>{shopProfile.shopName}</strong> &amp; GSTIN)
              </span>
            </label>

            {/* 3 Clear Database Actions */}
            <div className="space-y-2.5">
              {/* Action 1: Add Rich Showcase Data (Non-Destructive) */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      Add Rich Showcase Data (Keep Existing)
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      Adds extra products (0%–40% GST), B2B customers, 6 suppliers &amp; 14-day sales without deleting anything you created.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={dbBusy}
                    onClick={() =>
                      confirmAction === 'seed_topup'
                        ? void runAdminDbAction('seed_topup')
                        : setConfirmAction('seed_topup')
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-600 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {dbBusy && confirmAction === 'seed_topup' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="h-3.5 w-3.5" />
                    )}
                    {confirmAction === 'seed_topup' ? 'Confirm Top-Up' : 'Top-Up Data'}
                  </button>
                </div>
              </div>

              {/* Action 2: Reset & Seed Rich Demo Data */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      Repopulate Clean Showcase Demo
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      Clears the shop and loads a sample of 30 products, 10 customers, and 14 days of sales.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={dbBusy}
                    onClick={() =>
                      confirmAction === 'seed_reset'
                        ? void runAdminDbAction('seed_reset')
                        : setConfirmAction('seed_reset')
                    }
                    className="torus-btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {dbBusy && confirmAction === 'seed_reset' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5" />
                    )}
                    {confirmAction === 'seed_reset' ? 'Confirm Seed' : 'Load Demo Data'}
                  </button>
                </div>
              </div>

              {/* Action 3: Wipe Entire Database (Start Empty) */}
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/[0.06] p-3.5 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-rose-600 dark:text-rose-300">
                      Wipe Database (Start Empty)
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      Clears all products, batches, customers, sales, invoices, deals &amp; suppliers to zero so you can start completely fresh.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={dbBusy}
                    onClick={() =>
                      confirmAction === 'wipe'
                        ? void runAdminDbAction('wipe')
                        : setConfirmAction('wipe')
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-rose-600 cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {dbBusy && confirmAction === 'wipe' ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" />
                    )}
                    {confirmAction === 'wipe' ? 'Yes, Wipe All' : 'Wipe Database'}
                  </button>
                </div>
              </div>
            </div>

            {confirmAction && (
              <div className="flex items-center justify-between rounded-lg bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
                <span>
                  Click the highlighted button again to confirm — affects the shared live store.
                </span>
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="font-semibold underline cursor-pointer ml-2 shrink-0"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
