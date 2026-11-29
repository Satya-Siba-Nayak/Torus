'use client';

import React, { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, Loader2, Mail, Send, X } from 'lucide-react';
import { isValidEmailAddress } from '@torus/shared';
import {
  sendInvoiceEmail,
  sendSalesOrderEmail,
  sendTransactionEmail,
  type EmailDispatchResult,
} from '@/lib/api';

export interface EmailSendTarget {
  kind: 'invoice' | 'sales_order' | 'transaction';
  id: number;
  docLabel: string;
  customerName: string;
  recipientEmail: string;
  amount: number;
  summary?: string;
}

export function SendEmailButton({
  recipientEmail,
  customerName,
  onClick,
  size = 'xs',
  label = 'Send to Email',
  variant = 'surface',
}: {
  recipientEmail?: string | null;
  customerName?: string | null;
  onClick: () => void;
  size?: 'xs' | 'sm';
  label?: string;
  variant?: 'surface' | 'light';
}) {
  const hasEmail = isValidEmailAddress(recipientEmail);
  const paddingCls = size === 'sm' ? 'px-3 py-1.5 text-xs' : 'px-2.5 py-1 text-[11px]';
  const missingTitle = customerName
    ? `Add an email address on ${customerName}'s customer profile to send via email`
    : 'No customer email address on file';

  const activeThemeCls =
    variant === 'light'
      ? 'border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-100'
      : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]';

  const disabledThemeCls =
    variant === 'light'
      ? 'border-zinc-200 bg-zinc-100 text-zinc-400'
      : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-muted)]';

  return (
    <button
      type="button"
      disabled={!hasEmail}
      aria-disabled={!hasEmail}
      onClick={() => {
        if (hasEmail) onClick();
      }}
      title={hasEmail ? `Send to ${recipientEmail}` : missingTitle}
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium transition-colors ${paddingCls} ${
        hasEmail ? `${activeThemeCls} cursor-pointer` : `${disabledThemeCls} opacity-55 cursor-not-allowed`
      }`}
    >
      <Mail className="h-3 w-3 shrink-0" />
      <span>{label}</span>
    </button>
  );
}

export function SendEmailModal({
  target,
  onClose,
  onSent,
}: {
  target: EmailSendTarget | null;
  onClose: () => void;
  onSent?: (res: EmailDispatchResult) => void;
}) {
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EmailDispatchResult | null>(null);

  useEffect(() => {
    if (!target) return;
    setEmail(target.recipientEmail || '');
    setError(null);
    setResult(null);
    setSending(false);
  }, [target]);

  if (!target) return null;

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!isValidEmailAddress(cleanEmail)) {
      setError('Enter a valid recipient email address.');
      return;
    }

    setSending(true);
    setError(null);
    try {
      let res: EmailDispatchResult;
      if (target.kind === 'invoice') {
        res = await sendInvoiceEmail(target.id, cleanEmail);
      } else if (target.kind === 'sales_order') {
        res = await sendSalesOrderEmail(target.id, cleanEmail);
      } else {
        res = await sendTransactionEmail(target.id, cleanEmail);
      }
      setResult(res);
      onSent?.(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send email.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Mail className="h-4 w-4 text-emerald-500" />
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Send {target.docLabel} via Email
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close email dialog"
            className="rounded-md p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleDispatch} className="p-5 space-y-4">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 text-xs space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono font-semibold text-[var(--text-primary)]">
                {target.docLabel}
              </span>
              <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                ₹{target.amount.toLocaleString('en-IN')}
              </span>
            </div>
            <div className="text-[var(--text-secondary)]">
              Customer: <strong className="text-[var(--text-primary)]">{target.customerName}</strong>
            </div>
            {target.summary && (
              <div className="text-[11px] text-[var(--text-muted)] line-clamp-2">{target.summary}</div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
              Recipient Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setError(null);
              }}
              placeholder="customer@email.com"
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}

          {result && (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{result.summary}</span>
              </div>
              <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-2.5 font-mono text-[10px] text-[var(--text-secondary)]">
                {result.body}
              </pre>
              <a
                href={result.mailto_url}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
              >
                <ExternalLink className="h-3 w-3" />
                Open prefilled draft in Mail App
              </a>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs text-[var(--text-secondary)] cursor-pointer"
            >
              {result ? 'Done' : 'Cancel'}
            </button>
            {!result && (
              <button
                type="submit"
                disabled={sending}
                className="inline-flex items-center gap-1.5 rounded-lg torus-btn-primary px-3.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {sending ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    Send Email
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
