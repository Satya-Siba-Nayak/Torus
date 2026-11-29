'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Edit3,
  Mail,
  MapPin,
  Phone,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from 'lucide-react';
import {
  DEFAULT_PHONE_COUNTRY_CODE,
  parsePhoneParts,
  validateStructuredPhone,
} from '@torus/shared';
import { batchStrategyLabel } from '@/lib/plain-labels';
import { useShop } from '@/components/ShopProvider';
import { StructuredPhoneInput } from '@/components/StructuredPhoneInput';

const AUTO_DISMISS_MS = 3200;

export function ActionSpotlightModal() {
  const {
    activeSpotlight,
    setActiveSpotlight,
    busy,
    handleUndo,
    sendChatCommand,
    handleUpdateCustomer,
    handleDeleteCustomer,
  } = useShop();

  const [paused, setPaused] = useState(false);
  const [remainingMs, setRemainingMs] = useState(AUTO_DISMISS_MS);
  const [refineOpen, setRefineOpen] = useState(false);
  const [refineText, setRefineText] = useState('');

  // Editable form fields when a customer is added by voice
  const [custName, setCustName] = useState('');
  const [custCountryCode, setCustCountryCode] = useState(DEFAULT_PHONE_COUNTRY_CODE);
  const [custPhone, setCustPhone] = useState('');
  const [custPhoneError, setCustPhoneError] = useState<string | null>(null);
  const [custEmail, setCustEmail] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custGstin, setCustGstin] = useState('');
  const [custLimit, setCustLimit] = useState('3000');
  const [savingCust, setSavingCust] = useState(false);

  const lastTickRef = useRef<number>(Date.now());

  const isCustomerCreate =
    activeSpotlight?.intent === 'create_customer' && Boolean(activeSpotlight.createdCustomer);

  // Reset modal state whenever a new spotlight arrives
  useEffect(() => {
    if (!activeSpotlight) return;
    setRefineOpen(false);
    setRefineText('');
    setRemainingMs(AUTO_DISMISS_MS);
    lastTickRef.current = Date.now();

    if (activeSpotlight.intent === 'create_customer' && activeSpotlight.createdCustomer) {
      const c = activeSpotlight.createdCustomer;
      const phoneParts = parsePhoneParts(c.phone, c.phone_country_code, c.phone_number);
      setCustName(c.name || '');
      setCustCountryCode(phoneParts.countryCode);
      setCustPhone(phoneParts.localNumber);
      setCustPhoneError(null);
      setCustEmail(c.email || '');
      setCustAddress(c.address || '');
      setCustGstin(c.gstin || '');
      setCustLimit(String(c.credit_limit || 3000));
      setPaused(true); // Keep open so shopkeeper can fill phone / email / address / GSTIN / credit limit
    } else {
      setPaused(false);
    }
  }, [activeSpotlight]);

  // Smooth auto-dismiss countdown (pauses on hover, refine, or customer editing)
  useEffect(() => {
    if (!activeSpotlight || isCustomerCreate || paused || refineOpen) return;
    lastTickRef.current = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const dt = now - lastTickRef.current;
      lastTickRef.current = now;
      setRemainingMs((prev) => {
        const next = prev - dt;
        if (next <= 0) {
          window.clearInterval(id);
          setActiveSpotlight(null);
          return 0;
        }
        return next;
      });
    }, 50);
    return () => window.clearInterval(id);
  }, [activeSpotlight, isCustomerCreate, paused, refineOpen, setActiveSpotlight]);

  if (!activeSpotlight) return null;

  const card = activeSpotlight.confirmationCard;
  const createdCustomer = activeSpotlight.createdCustomer;
  const progressPct = Math.max(0, Math.min(100, (remainingMs / AUTO_DISMISS_MS) * 100));
  const hasAmber = Boolean(card?.confidenceFlags?.some((f) => f.severity === 'amber'));

  const onSaveCustomerDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createdCustomer || !custName.trim()) return;
    const phoneCheck = validateStructuredPhone(custCountryCode, custPhone, { required: false });
    if (!phoneCheck.ok) {
      setCustPhoneError(phoneCheck.error);
      return;
    }
    setCustPhoneError(null);
    setSavingCust(true);
    try {
      await handleUpdateCustomer(createdCustomer.id, {
        name: custName.trim(),
        phone: phoneCheck.phone,
        phone_country_code: phoneCheck.countryCode,
        phone_number: phoneCheck.localNumber,
        email: custEmail.trim(),
        address: custAddress.trim(),
        gstin: custGstin.trim().toUpperCase(),
        credit_limit: Math.max(500, Number(custLimit) || 3000),
      });
      setActiveSpotlight(null);
    } finally {
      setSavingCust(false);
    }
  };

  const onUndoAction = async () => {
    if (isCustomerCreate && createdCustomer) {
      setSavingCust(true);
      try {
        await handleDeleteCustomer(createdCustomer.id);
        setActiveSpotlight(null);
      } finally {
        setSavingCust(false);
      }
      return;
    }
    const txId = card?.transactionId ?? activeSpotlight.transaction?.id;
    setActiveSpotlight(null);
    await handleUndo(txId);
  };

  const onSubmitRefine = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = refineText.trim();
    if (!clean) return;
    const txId = card?.transactionId ?? activeSpotlight.transaction?.id;
    const canUndoFirst = Boolean(card?.canUndo && txId);
    setActiveSpotlight(null);
    // If refining a recorded sale/payment, undo it first so there's no double-billing, then execute refined command
    if (canUndoFirst && txId) {
      await handleUndo(txId);
    }
    await sendChatCommand(clean);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-md p-3 sm:p-4 overflow-y-auto"
      onClick={() => setActiveSpotlight(null)}
    >
      <div
        className="animate-spotlight-enter torus-card relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl"
        onClick={(e) => e.stopPropagation()}
        onMouseEnter={() => setPaused(true)}
        onTouchStart={() => setPaused(true)}
        onMouseLeave={() => {
          if (!isCustomerCreate && !refineOpen) setPaused(false);
        }}
      >
        {/* Auto-dismiss progress bar (for quick transaction popups) */}
        {!isCustomerCreate && (
          <div className="h-1 w-full bg-black/[0.06] dark:bg-white/[0.07]">
            <div
              className={`h-full transition-[width] duration-75 ${
                hasAmber ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}

        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-5 pb-4 border-b border-[var(--border-hairline)]">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                isCustomerCreate
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : hasAmber
                    ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                    : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {isCustomerCreate ? (
                <UserPlus className="h-5 w-5" />
              ) : hasAmber ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  {isCustomerCreate
                    ? 'New Customer Added'
                    : activeSpotlight.intent === 'undo'
                      ? 'Transaction Reverted'
                      : activeSpotlight.intent === 'restock'
                        ? 'Restock Orders Ready'
                        : 'Action Completed'}
                </span>
                {!isCustomerCreate && (
                  <span className="rounded-full bg-black/[0.05] dark:bg-white/[0.07] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                    {paused || refineOpen
                      ? 'Paused'
                      : `${(remainingMs / 1000).toFixed(1)}s`}
                  </span>
                )}
              </div>
              <h2 className="mt-0.5 text-lg font-semibold tracking-tight text-[var(--text-primary)] truncate">
                {activeSpotlight.headline}
              </h2>
              <p className="mt-0.5 text-xs text-[var(--text-muted)] line-clamp-2">
                “{activeSpotlight.transcript}”
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveSpotlight(null)}
            className="rounded-xl p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 space-y-4">
          {/* Customer Details Form when adding a customer by voice */}
          {isCustomerCreate && createdCustomer ? (
            <form onSubmit={onSaveCustomerDetails} className="space-y-3.5">
              <p className="text-xs text-[var(--text-secondary)]">
                Added <strong className="text-[var(--text-primary)]">{createdCustomer.name}</strong>{' '}
                to your CRM &amp; Khata list. Fill in any remaining details below or click Done to
                keep as-is.
              </p>

              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={custName}
                    onChange={(e) => setCustName(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3.5 py-2.5 text-sm font-medium text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <StructuredPhoneInput
                      countryCode={custCountryCode}
                      phoneNumber={custPhone}
                      onCountryCodeChange={(code) => {
                        setCustCountryCode(code);
                        setCustPhoneError(null);
                      }}
                      onPhoneNumberChange={(digits) => {
                        setCustPhone(digits);
                        setCustPhoneError(null);
                      }}
                      error={custPhoneError}
                      label={
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3 w-3" />
                          Phone Number
                        </span>
                      }
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                      <Mail className="h-3 w-3" />
                      Email ID
                    </label>
                    <input
                      type="email"
                      value={custEmail}
                      onChange={(e) => setCustEmail(e.target.value)}
                      placeholder="customer@email.com"
                      className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                      <Wallet className="h-3 w-3" />
                      Credit Limit (₹)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={custLimit}
                      onChange={(e) => setCustLimit(e.target.value)}
                      className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3.5 py-2 text-xs font-mono text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                      <Building2 className="h-3 w-3" />
                      Customer GSTIN (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      value={custGstin}
                      onChange={(e) => setCustGstin(e.target.value.toUpperCase())}
                      placeholder="27AABCU9603R1ZM"
                      className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3.5 py-2 text-xs font-mono uppercase text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                    <MapPin className="h-3 w-3" />
                    Address / Landmark
                  </label>
                  <input
                    type="text"
                    value={custAddress}
                    onChange={(e) => setCustAddress(e.target.value)}
                    placeholder="e.g. Flat 204, Shivaji Nagar"
                    className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3.5 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  disabled={savingCust || busy}
                  onClick={() => void onUndoAction()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Undo / Remove
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveSpotlight(null)}
                    className="rounded-xl border border-[var(--border-hairline)] px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    Skip
                  </button>
                  <button
                    type="submit"
                    disabled={savingCust || !custName.trim()}
                    className="torus-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-opacity cursor-pointer disabled:opacity-40"
                  >
                    <Check className="h-3.5 w-3.5" />
                    {savingCust ? 'Saving...' : 'Save Customer Details'}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <>
              {/* Summary & Itemized Receipt for Sales / Payments / Undo / Restock */}
              {card?.totalAmount !== undefined && (
                <div className="flex items-baseline justify-between rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-4 py-3.5">
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      {card.paymentMode || 'Transaction Total'}
                    </div>
                    <div className="mt-0.5 text-xs text-[var(--text-secondary)]">
                      {card.subtitle}
                    </div>
                  </div>
                  <div className="font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums shrink-0 pl-3">
                    ₹{card.totalAmount.toLocaleString('en-IN')}
                  </div>
                </div>
              )}

              {card?.items && card.items.length > 0 && (
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] divide-y divide-[var(--border-hairline)] max-h-44 overflow-y-auto">
                  {card.items.map((item, idx) => (
                    <div
                      key={`${item.sku_id}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                          {item.qty} {item.unit}
                        </span>
                        <span className="text-[var(--text-secondary)] truncate">
                          {item.sku_name}
                        </span>
                        {item.batch_deductions?.map((bd) => (
                          <span
                            key={bd.batch_id}
                            className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                              bd.strategy === 'NEWEST_OVERRIDE'
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                : 'bg-black/[0.05] dark:bg-white/[0.06] text-[var(--text-muted)]'
                            }`}
                          >
                            {batchStrategyLabel(bd.strategy)} · {bd.batch_code}
                          </span>
                        ))}
                      </div>
                      <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums shrink-0">
                        ₹{item.line_total}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {activeSpotlight.restockGroups && activeSpotlight.restockGroups.length > 0 && (
                <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 text-xs text-[var(--text-secondary)]">
                  Prepared {activeSpotlight.restockGroups.length} supplier order draft(s):{' '}
                  <span className="font-medium text-[var(--text-primary)]">
                    {activeSpotlight.restockGroups.map((g) => g.supplier_name).join(', ')}
                  </span>
                </div>
              )}

              {card?.confidenceFlags && card.confidenceFlags.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {card.confidenceFlags.map((flag, i) => (
                    <span
                      key={`${flag.field}-${i}`}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] ${
                        flag.severity === 'amber'
                          ? 'border border-amber-500/35 bg-amber-500/10 text-amber-700 dark:text-amber-200'
                          : 'border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      <span className="font-semibold">{flag.label}:</span> {flag.value}
                    </span>
                  ))}
                </div>
              )}

              {/* Inline Edit / Refine Panel */}
              {refineOpen && (
                <form
                  onSubmit={onSubmitRefine}
                  className="rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] p-3 space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                    <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                    <span>
                      Edit or refine this entry (will revert &amp; re-apply your corrected command):
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      autoFocus
                      value={refineText}
                      onChange={(e) => setRefineText(e.target.value)}
                      placeholder="e.g. Make it 3 Amul milk instead of 2 on UPI..."
                      className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={busy || !refineText.trim()}
                      className="torus-btn-primary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
                    >
                      <Send className="h-3 w-3" />
                      Apply
                    </button>
                  </div>
                </form>
              )}

              {/* Quick Actions Footer */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-hairline)]">
                <div className="flex items-center gap-2">
                  {card?.canUndo && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onUndoAction()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-300 hover:bg-rose-500/20 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Undo / Revert
                    </button>
                  )}

                  {activeSpotlight.intent !== 'undo' && (
                    <button
                      type="button"
                      onClick={() => {
                        setPaused(true);
                        setRefineOpen((v) => !v);
                        if (!refineText) setRefineText(activeSpotlight.transcript);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {refineOpen ? 'Cancel Edit' : 'Edit / Refine'}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setActiveSpotlight(null)}
                  className="torus-btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold transition-opacity cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  Done
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
