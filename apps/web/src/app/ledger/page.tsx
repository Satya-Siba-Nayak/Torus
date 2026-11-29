'use client';

import React, { useMemo, useState } from 'react';
import {
  Banknote,
  Building2,
  CreditCard,
  RotateCcw,
  Search,
  Smartphone,
  Wallet,
} from 'lucide-react';
import type { TransactionRecord } from '@torus/shared';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SendEmailButton, SendEmailModal, type EmailSendTarget } from '@/components/SendEmailModal';
import { useShop } from '@/components/ShopProvider';

type TxFilter = 'all' | 'sale_cash' | 'sale_upi' | 'sale_khata' | 'khata_payment';
type StatusFilter = 'all' | 'active' | 'reverted';

function resolvePaymentBadge(tx: TransactionRecord): {
  label: string;
  sublabel?: string;
  tone: string;
  Icon: React.ComponentType<{ className?: string }>;
} {
  const combined = `${tx.summary || ''} ${tx.transcript || ''}`.toLowerCase();
  const explicitCard = /\b(card|debit|credit card|pos)\b/.test(combined);
  const explicitBank = /\b(bank|neft|rtgs|imps|transfer)\b/.test(combined);
  const explicitUpi = /\b(upi|gpay|phonepe|paytm|qr)\b/.test(combined);
  const explicitCash = /\b(cash|nagad)\b/.test(combined);

  if (tx.tx_type === 'sale_cash') {
    return {
      label: 'Cash',
      sublabel: 'Counter Sale',
      tone: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
      Icon: Banknote,
    };
  }
  if (tx.tx_type === 'sale_upi') {
    if (explicitCard) {
      return {
        label: 'Card',
        sublabel: 'Card machine',
        tone: 'border-violet-500/30 bg-violet-500/12 text-violet-700 dark:text-violet-300',
        Icon: CreditCard,
      };
    }
    if (explicitBank) {
      return {
        label: 'Bank Transfer',
        sublabel: 'NEFT / IMPS',
        tone: 'border-teal-500/30 bg-teal-500/12 text-teal-300',
        Icon: Building2,
      };
    }
    return {
      label: 'UPI',
      sublabel: 'Instant QR',
      tone: 'border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300',
      Icon: Smartphone,
    };
  }
  if (tx.tx_type === 'sale_khata') {
    return {
      label: 'Khata (Credit)',
      sublabel: 'On Account',
      tone: 'border-amber-500/30 bg-amber-500/12 text-amber-700 dark:text-amber-300',
      Icon: Wallet,
    };
  }
  // khata_payment — detect how the customer settled their balance
  if (explicitCard) {
    return {
      label: 'Card',
      sublabel: 'Due Settled',
      tone: 'border-violet-500/30 bg-violet-500/12 text-violet-700 dark:text-violet-300',
      Icon: CreditCard,
    };
  }
  if (explicitBank) {
    return {
      label: 'Bank Transfer',
      sublabel: 'Due Settled',
      tone: 'border-teal-500/30 bg-teal-500/12 text-teal-300',
      Icon: Building2,
    };
  }
  if (explicitUpi) {
    return {
      label: 'UPI',
      sublabel: 'Due Settled',
      tone: 'border-sky-500/30 bg-sky-500/12 text-sky-700 dark:text-sky-300',
      Icon: Smartphone,
    };
  }
  if (explicitCash) {
    return {
      label: 'Cash',
      sublabel: 'Due Settled',
      tone: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
      Icon: Banknote,
    };
  }
  return {
    label: 'Cash / UPI',
    sublabel: 'Due Settled',
    tone: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300',
    Icon: Banknote,
  };
}

export default function TransactionsPage() {
  const { dashboard, loading, handleUndo, showToast } = useShop();
  const transactions = dashboard?.transactions ?? [];
  const customers = dashboard?.customers ?? [];
  const [filter, setFilter] = useState<TxFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [emailTarget, setEmailTarget] = useState<EmailSendTarget | null>(null);

  const findCustomerForTx = (tx: TransactionRecord) =>
    (tx.customer_id ? customers.find((c) => c.id === tx.customer_id) : null) ||
    (tx.customer_name
      ? customers.find((c) => c.name.toLowerCase() === tx.customer_name?.toLowerCase())
      : null) ||
    null;

  // Exclude bill_ingest stock receipts — those live under Inventory > Stock Receipts
  const salesAndPayments = useMemo(
    () => transactions.filter((tx) => tx.tx_type !== 'bill_ingest'),
    [transactions]
  );

  const paymentTotals = useMemo(() => {
    const active = salesAndPayments.filter((t) => !t.undone);
    return {
      cash: active.filter((t) => t.tx_type === 'sale_cash').reduce((s, t) => s + t.total_amount, 0),
      upi: active.filter((t) => t.tx_type === 'sale_upi').reduce((s, t) => s + t.total_amount, 0),
      credit: active
        .filter((t) => t.tx_type === 'sale_khata')
        .reduce((s, t) => s + t.total_amount, 0),
      payments: active
        .filter((t) => t.tx_type === 'khata_payment')
        .reduce((s, t) => s + t.total_amount, 0),
    };
  }, [salesAndPayments]);

  const filtered = useMemo(() => {
    return salesAndPayments.filter((tx) => {
      if (filter !== 'all' && tx.tx_type !== filter) return false;
      if (statusFilter === 'active' && tx.undone) return false;
      if (statusFilter === 'reverted' && !tx.undone) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const badge = resolvePaymentBadge(tx);
        return (
          tx.summary.toLowerCase().includes(q) ||
          (tx.transcript || '').toLowerCase().includes(q) ||
          (tx.customer_name || '').toLowerCase().includes(q) ||
          badge.label.toLowerCase().includes(q) ||
          String(tx.id).includes(q)
        );
      }
      return true;
    });
  }, [salesAndPayments, filter, statusFilter, search]);

  if (loading && !dashboard) {
    return <PageSkeleton titleWidth="w-44" cards={4} rows={7} />;
  }

  return (
    <div className="space-y-6 pb-16">
      <div>
        <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">Transactions</h1>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Complete sales &amp; settlement history with payment mode breakdown and 1-click rollback
        </p>
      </div>

      {/* Payment Breakdown Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-hairline)]">
        <div className="p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Banknote className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
            Cash Sales
          </div>
          <div className="mt-1 font-mono text-lg font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            ₹{Math.round(paymentTotals.cash).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Smartphone className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" />
            UPI / Digital
          </div>
          <div className="mt-1 font-mono text-lg font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
            ₹{Math.round(paymentTotals.upi).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <Wallet className="h-3.5 w-3.5 text-amber-700 dark:text-amber-400" />
            Khata (Credit) Billed
          </div>
          <div className="mt-1 font-mono text-lg font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
            ₹{Math.round(paymentTotals.credit).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <CreditCard className="h-3.5 w-3.5 text-violet-700 dark:text-violet-400" />
            Khata Settlements
          </div>
          <div className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
            ₹{Math.round(paymentTotals.payments).toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
            {[
              { id: 'all', label: `All (${salesAndPayments.length})` },
              { id: 'sale_cash', label: 'Cash' },
              { id: 'sale_upi', label: 'UPI / Card' },
              { id: 'sale_khata', label: 'Khata (Credit)' },
              { id: 'khata_payment', label: 'Settlements' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id as TxFilter)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[var(--bg-active-nav)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] focus:outline-none cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active Only</option>
            <option value="reverted">Reverted Only</option>
          </select>
        </div>

        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search customer, mode, item..."
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
          />
        </div>
      </div>

      {/* Table / Mobile Cards */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
        {/* Mobile Stacked Cards */}
        <div className="md:hidden divide-y divide-[var(--border-hairline)]">
          {filtered.length === 0 ? (
            <div className="py-8 px-4 text-center text-xs text-[var(--text-muted)]">
              No matching transactions found.
            </div>
          ) : (
            filtered.map((tx) => {
              const badge = resolvePaymentBadge(tx);
              const BadgeIcon = badge.Icon;
              return (
                <div
                  key={tx.id}
                  className={`p-3.5 space-y-2 text-xs ${tx.undone ? 'opacity-50' : ''}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[11px] text-[var(--text-secondary)]">#{tx.id}</span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium ${badge.tone}`}
                      >
                        <BadgeIcon className="h-3 w-3" />
                        {badge.label}
                      </span>
                    </div>
                    <div className="font-mono font-semibold text-[var(--text-primary)] tabular-nums shrink-0">
                      ₹{tx.total_amount.toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div className={`text-[var(--text-primary)] leading-snug ${tx.undone ? 'line-through' : ''}`}>
                    {tx.summary}
                  </div>
                  {tx.transcript && (
                    <div className="font-mono text-[10px] text-[var(--text-muted)] truncate">
                      &ldquo;{tx.transcript}&rdquo;
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="text-[11px] text-[var(--text-secondary)] truncate">
                      {tx.customer_name || <span className="text-[var(--text-muted)]">Walk-in</span>}
                      <span className="ml-1.5 font-mono text-[10px] text-zinc-600">
                        · {tx.created_at}
                      </span>
                    </div>
                    {tx.undone ? (
                      <span className="font-mono text-[10px] text-rose-700 dark:text-rose-400 shrink-0">REVERTED</span>
                    ) : (
                      <div className="flex items-center gap-1.5 shrink-0">
                        {tx.tx_type.startsWith('sale_') && (
                          <SendEmailButton
                            recipientEmail={findCustomerForTx(tx)?.email}
                            customerName={findCustomerForTx(tx)?.name ?? tx.customer_name}
                            onClick={() => {
                              const cust = findCustomerForTx(tx);
                              setEmailTarget({
                                kind: 'transaction',
                                id: tx.id,
                                docLabel: `Sale #${tx.id}`,
                                customerName: cust?.name ?? tx.customer_name ?? 'Customer',
                                recipientEmail: cust?.email || '',
                                amount: tx.total_amount,
                                summary: tx.summary,
                              });
                            }}
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => void handleUndo(tx.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-rose-700 dark:text-rose-300 cursor-pointer shrink-0"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Undo
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
                <th className="py-3 pl-4 pr-3">ID</th>
                <th className="py-3 px-3">Paid Via</th>
                <th className="py-3 px-3">Details</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3 text-right">Amount</th>
                <th className="py-3 pl-3 pr-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[var(--text-muted)]">
                    No matching transactions found.
                  </td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const badge = resolvePaymentBadge(tx);
                  const BadgeIcon = badge.Icon;
                  return (
                    <tr key={tx.id} className={tx.undone ? 'opacity-45' : 'hover:opacity-90/[0.02]'}>
                      <td className="py-3 pl-4 pr-3 align-top font-mono text-[var(--text-secondary)]">
                        #{tx.id}
                      </td>

                      <td className="py-3 px-3 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.tone}`}
                        >
                          <BadgeIcon className="h-3 w-3" />
                          {badge.label}
                        </span>
                        {badge.sublabel && (
                          <div className="mt-0.5 pl-1 text-[10px] text-[var(--text-muted)]">
                            {badge.sublabel}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 align-top max-w-md">
                        <div className={`text-[var(--text-primary)] ${tx.undone ? 'line-through' : ''}`}>
                          {tx.summary}
                        </div>
                        {tx.transcript && (
                          <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)] truncate">
                            &ldquo;{tx.transcript}&rdquo;
                          </div>
                        )}
                        <div className="mt-0.5 font-mono text-[10px] text-zinc-600">
                          {tx.created_at}
                        </div>
                      </td>

                      <td className="py-3 px-3 align-top text-[var(--text-secondary)]">
                        {tx.customer_name || <span className="text-[var(--text-muted)]">Walk-in</span>}
                      </td>

                      <td className="py-3 px-3 align-top text-right font-mono font-medium text-[var(--text-primary)] tabular-nums">
                        ₹{tx.total_amount.toLocaleString('en-IN')}
                      </td>

                      <td className="py-3 pl-3 pr-4 align-top text-right">
                        {tx.undone ? (
                          <span className="font-mono text-[10px] text-rose-700 dark:text-rose-400">REVERTED</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5 justify-end">
                            {tx.tx_type.startsWith('sale_') && (
                              <SendEmailButton
                                recipientEmail={findCustomerForTx(tx)?.email}
                                customerName={findCustomerForTx(tx)?.name ?? tx.customer_name}
                                onClick={() => {
                                  const cust = findCustomerForTx(tx);
                                  setEmailTarget({
                                    kind: 'transaction',
                                    id: tx.id,
                                    docLabel: `Sale #${tx.id}`,
                                    customerName: cust?.name ?? tx.customer_name ?? 'Customer',
                                    recipientEmail: cust?.email || '',
                                    amount: tx.total_amount,
                                    summary: tx.summary,
                                  });
                                }}
                              />
                            )}
                            <button
                              type="button"
                              onClick={() => void handleUndo(tx.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:border-rose-500/40 hover:text-rose-700 dark:text-rose-300 cursor-pointer"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Undo
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
      <SendEmailModal
        target={emailTarget}
        onClose={() => setEmailTarget(null)}
        onSent={(res) => showToast(res.summary)}
      />
    </div>
  );
}
