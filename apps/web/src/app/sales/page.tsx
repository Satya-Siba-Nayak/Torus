'use client';

import React, { useMemo, useState } from 'react';
import { Check, FileText, Plus, Search, Trash2, X } from 'lucide-react';
import { extractInclusiveGst, roundMoney, type SalesOrderRecord } from '@torus/shared';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SendEmailButton, SendEmailModal, type EmailSendTarget } from '@/components/SendEmailModal';
import { useShop } from '@/components/ShopProvider';
import { confirmSalesOrder, createSalesOrder, invoiceSalesOrder } from '@/lib/api';
import { orderStatusLabel } from '@/lib/plain-labels';

type OrderFilter = 'all' | 'quotation' | 'confirmed' | 'invoiced';
type OrderSort = 'newest' | 'highest' | 'lowest';

export default function SalesOrdersPage() {
  const { dashboard, loading, refreshDashboard, showToast } = useShop();
  const orders = dashboard?.salesOrders ?? [];
  const skus = dashboard?.skus ?? [];
  const customers = dashboard?.customers ?? [];

  const [filter, setFilter] = useState<OrderFilter>('all');
  const [customerFilter, setCustomerFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<OrderSort>('newest');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [emailTarget, setEmailTarget] = useState<EmailSendTarget | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const findCustomerForOrder = (ord: SalesOrderRecord) =>
    customers.find((c) => c.id === ord.customer_id) ||
    customers.find((c) => c.name.toLowerCase() === ord.customer_name.toLowerCase()) ||
    null;

  const [customerId, setCustomerId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<Array<{ sku_id: number; qty: number }>>([{ sku_id: 1, qty: 2 }]);
  const [creating, setCreating] = useState(false);

  const customerOptions = useMemo(() => {
    const names = new Set<string>();
    for (const o of orders) {
      if (o.customer_name) names.add(o.customer_name);
    }
    return Array.from(names).sort();
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = orders.filter((o) => {
      if (filter !== 'all' && o.status !== filter) return false;
      if (customerFilter !== 'all' && o.customer_name !== customerFilter) return false;
      if (q) {
        const hitOrder = o.order_number.toLowerCase().includes(q);
        const hitCust = o.customer_name.toLowerCase().includes(q);
        const hitItem = o.items.some((i) => i.sku_name.toLowerCase().includes(q));
        if (!hitOrder && !hitCust && !hitItem) return false;
      }
      return true;
    });
    if (sortBy === 'highest') return [...list].sort((a, b) => b.total_amount - a.total_amount);
    if (sortBy === 'lowest') return [...list].sort((a, b) => a.total_amount - b.total_amount);
    return list;
  }, [orders, filter, customerFilter, search, sortBy]);

  const stats = useMemo(() => {
    const quotes = orders.filter((o) => o.status === 'quotation').length;
    const confirmed = orders.filter((o) => o.status === 'confirmed').length;
    const invoiced = orders.filter((o) => o.status === 'invoiced').length;
    const value = orders.reduce((s, o) => s + o.total_amount, 0);
    return { quotes, confirmed, invoiced, value };
  }, [orders]);

  const draftTotals = useMemo(() => {
    let taxable = 0;
    let tax = 0;
    let total = 0;
    for (const l of lines) {
      const sku = skus.find((s) => s.id === l.sku_id);
      if (!sku) continue;
      const lineGross = roundMoney(sku.selling_price * l.qty);
      const split = extractInclusiveGst(lineGross, sku.gst_rate);
      taxable = roundMoney(taxable + split.taxableValue);
      tax = roundMoney(tax + split.cgstAmount + split.sgstAmount);
      total = roundMoney(total + lineGross);
    }
    return { subtotal: taxable, tax, total };
  }, [lines, skus]);

  const handleConfirm = async (id: number) => {
    setBusyId(id);
    try {
      const res = await confirmSalesOrder(id);
      showToast(res.summary);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to confirm order');
    } finally {
      setBusyId(null);
    }
  };

  const handleInvoice = async (id: number) => {
    setBusyId(id);
    try {
      const res = await invoiceSalesOrder(id);
      showToast(res.summary);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create invoice');
    } finally {
      setBusyId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.length === 0) return;
    setCreating(true);
    try {
      const cust = customers.find((c) => String(c.id) === customerId);
      const res = await createSalesOrder({
        customer_id: cust?.id ?? null,
        customer_name: cust?.name ?? 'Walk-in Customer',
        items: lines,
        notes: notes.trim() || undefined,
      });
      setModalOpen(false);
      setNotes('');
      setLines([{ sku_id: skus[0]?.id ?? 1, qty: 2 }]);
      showToast(`Quote ${res.order_number} saved (₹${res.total_amount})`);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not save the quote');
    } finally {
      setCreating(false);
    }
  };

  if (loading && !dashboard) {
    return <PageSkeleton titleWidth="w-56" cards={4} rows={6} />;
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Sales &amp; quotes
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Make a quote, confirm the order so the oldest stock sells first, then make a GST bill.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (skus.length === 0) {
              showToast('Add a product in Inventory or load Demo Data first.');
              return;
            }
            setLines([{ sku_id: skus[0].id, qty: 2 }]);
            setModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg torus-btn-primary px-3 py-1.5 text-xs font-semibold  cursor-pointer self-start sm:self-auto"
        >
          <Plus className="h-3.5 w-3.5" />
          New quote
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-hairline)]">
        <div className="p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Total sales</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
            ₹{Math.round(stats.value).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Quotes</div>
          <div className="mt-1 font-mono text-lg font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
            {stats.quotes}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Confirmed Orders</div>
          <div className="mt-1 font-mono text-lg font-semibold text-sky-700 dark:text-sky-300 tabular-nums">
            {stats.confirmed}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Billed</div>
          <div className="mt-1 font-mono text-lg font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {stats.invoiced}
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
            {[
              { id: 'all', label: `All (${orders.length})` },
              { id: 'quotation', label: `Quotes (${stats.quotes})` },
              { id: 'confirmed', label: `Confirmed (${stats.confirmed})` },
              { id: 'invoiced', label: `Billed (${stats.invoiced})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id as OrderFilter)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  filter === t.id ? 'bg-[var(--bg-active-nav)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <select
            value={customerFilter}
            onChange={(e) => setCustomerFilter(e.target.value)}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] focus:outline-none cursor-pointer"
          >
            <option value="all">All Customers</option>
            {customerOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as OrderSort)}
            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)] focus:outline-none cursor-pointer"
          >
            <option value="newest">Sort: Newest</option>
            <option value="highest">Sort: Highest Value</option>
            <option value="lowest">Sort: Lowest Value</option>
          </select>
        </div>

        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer, or product..."
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
          />
        </div>
      </div>

      {/* Orders Table / Mobile Cards */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
        {/* Mobile Stacked Cards */}
        <div className="md:hidden divide-y divide-[var(--border-hairline)]">
          {filtered.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-[var(--text-muted)]">
              No matching orders. Make a new quote, or change the filters.
            </div>
          ) : (
            filtered.map((ord) => (
              <div key={ord.id} className="p-3.5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono font-semibold text-[var(--text-primary)]">{ord.order_number}</div>
                    <div className="text-[11px] font-medium text-[var(--text-secondary)] mt-0.5">{ord.customer_name}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">{ord.created_at}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                      ₹{ord.total_amount.toLocaleString('en-IN')}
                    </div>
                    <span
                      className={`mt-0.5 inline-flex items-center gap-1.5 text-[11px] capitalize ${
                        ord.status === 'invoiced'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : ord.status === 'confirmed'
                            ? 'text-sky-700 dark:text-sky-300'
                            : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          ord.status === 'invoiced'
                            ? 'bg-emerald-400'
                            : ord.status === 'confirmed'
                              ? 'bg-sky-400'
                              : 'bg-amber-400'
                        }`}
                      />
                      {orderStatusLabel(ord.status)}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg bg-white/[0.025] px-2.5 py-2 space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                  {ord.items.map((it, i) => (
                    <div key={i}>
                      {it.qty} {it.unit} × {it.sku_name}
                    </div>
                  ))}
                  <div className="pt-1 mt-1 border-t border-[var(--border-hairline)] font-mono text-[10px] text-[var(--text-muted)]">
                    Taxable ₹{ord.subtotal.toLocaleString('en-IN')} + ₹{ord.tax_amount} GST
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <SendEmailButton
                    recipientEmail={findCustomerForOrder(ord)?.email}
                    customerName={findCustomerForOrder(ord)?.name ?? ord.customer_name}
                    onClick={() => {
                      const cust = findCustomerForOrder(ord);
                      setEmailTarget({
                        kind: 'sales_order',
                        id: ord.id,
                        docLabel: ord.order_number,
                        customerName: cust?.name ?? ord.customer_name,
                        recipientEmail: cust?.email || '',
                        amount: ord.total_amount,
                        summary: ord.items.map((it) => `${it.qty} ${it.unit} × ${it.sku_name}`).join(', '),
                      });
                    }}
                  />
                  {ord.status === 'quotation' && (
                    <button
                      type="button"
                      disabled={busyId === ord.id}
                      onClick={() => void handleConfirm(ord.id)}
                      className="inline-flex items-center gap-1 rounded-md torus-btn-primary px-3 py-1.5 text-[11px] font-semibold  cursor-pointer disabled:opacity-40"
                    >
                      <Check className="h-3 w-3" />
                      Confirm Order
                    </button>
                  )}
                  {ord.status === 'confirmed' && (
                    <button
                      type="button"
                      disabled={busyId === ord.id}
                      onClick={() => void handleInvoice(ord.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-40"
                    >
                      <FileText className="h-3 w-3" />
                      Create Invoice
                    </button>
                  )}
                  {ord.status === 'invoiced' && (
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">Billed</span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
                <th className="py-3 pl-4 pr-3">Order #</th>
                <th className="py-3 px-3">Customer &amp; Items</th>
                <th className="py-3 px-3 text-right">Subtotal / GST</th>
                <th className="py-3 px-3 text-right">Total</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 pl-3 pr-4 text-right">Workflow</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-[var(--text-muted)]">
                    No matching orders. Make a new quote, or change the filters.
                  </td>
                </tr>
              ) : (
                filtered.map((ord) => (
                <tr key={ord.id} className="hover:opacity-90/[0.02]">
                  <td className="py-3 pl-4 pr-3 font-mono font-medium text-[var(--text-primary)] align-top">
                    {ord.order_number}
                    <div className="text-[10px] text-[var(--text-muted)] font-normal">{ord.created_at}</div>
                  </td>
                  <td className="py-3 px-3 align-top">
                    <div className="font-medium text-[var(--text-primary)]">{ord.customer_name}</div>
                    <div className="mt-1 space-y-0.5 text-[11px] text-[var(--text-secondary)]">
                      {ord.items.map((it, i) => (
                        <div key={i}>
                          {it.qty} {it.unit} × {it.sku_name}
                        </div>
                      ))}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-[var(--text-secondary)] tabular-nums align-top">
                    <div>₹{ord.subtotal.toLocaleString('en-IN')}</div>
                    <div className="text-[10px] text-[var(--text-muted)]">+₹{ord.tax_amount} GST</div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-semibold text-[var(--text-primary)] tabular-nums align-top">
                    ₹{ord.total_amount.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-3 align-top">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] capitalize ${
                        ord.status === 'invoiced'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : ord.status === 'confirmed'
                            ? 'text-sky-700 dark:text-sky-300'
                            : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          ord.status === 'invoiced'
                            ? 'bg-emerald-400'
                            : ord.status === 'confirmed'
                              ? 'bg-sky-400'
                              : 'bg-amber-400'
                        }`}
                      />
                      {orderStatusLabel(ord.status)}
                    </span>
                  </td>
                  <td className="py-3 pl-3 pr-4 text-right align-top">
                    <div className="inline-flex items-center gap-1.5 justify-end">
                      <SendEmailButton
                        recipientEmail={findCustomerForOrder(ord)?.email}
                        customerName={findCustomerForOrder(ord)?.name ?? ord.customer_name}
                        onClick={() => {
                          const cust = findCustomerForOrder(ord);
                          setEmailTarget({
                            kind: 'sales_order',
                            id: ord.id,
                            docLabel: ord.order_number,
                            customerName: cust?.name ?? ord.customer_name,
                            recipientEmail: cust?.email || '',
                            amount: ord.total_amount,
                            summary: ord.items
                              .map((it) => `${it.qty} ${it.unit} × ${it.sku_name}`)
                              .join(', '),
                          });
                        }}
                      />
                      {ord.status === 'quotation' && (
                        <button
                          type="button"
                          disabled={busyId === ord.id}
                          onClick={() => void handleConfirm(ord.id)}
                          className="inline-flex items-center gap-1 rounded-md torus-btn-primary px-2.5 py-1 text-[11px] font-semibold  cursor-pointer disabled:opacity-40"
                        >
                          <Check className="h-3 w-3" />
                          Confirm Order
                        </button>
                      )}
                      {ord.status === 'confirmed' && (
                        <button
                          type="button"
                          disabled={busyId === ord.id}
                          onClick={() => void handleInvoice(ord.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-40"
                        >
                          <FileText className="h-3 w-3" />
                          Create Invoice
                        </button>
                      )}
                      {ord.status === 'invoiced' && (
                        <span className="font-mono text-[10px] text-[var(--text-muted)]">Billed</span>
                      )}
                    </div>
                  </td>
                </tr>
              ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* New Quotation Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-[2px] overflow-y-auto">
          <div className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">New quote</h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-md p-1 text-[var(--text-secondary)] hover:opacity-90/[0.06] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Customer</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.address})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">Order Lines</label>
                  <button
                    type="button"
                    onClick={() => setLines((p) => [...p, { sku_id: skus[0]?.id ?? 1, qty: 1 }])}
                    className="text-[11px] text-emerald-700 dark:text-emerald-400 hover:text-emerald-700 dark:text-emerald-300 cursor-pointer"
                  >
                    + Add Line
                  </button>
                </div>
                {lines.map((l, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={l.sku_id}
                      onChange={(e) =>
                        setLines((p) =>
                          p.map((x, i) => (i === idx ? { ...x, sku_id: Number(e.target.value) } : x))
                        )
                      }
                      className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                    >
                      {skus.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} (₹{s.selling_price}/{s.base_unit})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={l.qty}
                      onChange={(e) =>
                        setLines((p) =>
                          p.map((x, i) => (i === idx ? { ...x, qty: Math.max(1, Number(e.target.value)) } : x))
                        )
                      }
                      className="w-20 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 py-2 font-mono text-xs text-[var(--text-primary)]"
                    />
                    {lines.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLines((p) => p.filter((_, i) => i !== idx))}
                        className="p-1.5 text-[var(--text-muted)] hover:text-rose-700 dark:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-3 flex justify-between text-xs font-mono tabular-nums">
                <span className="text-[var(--text-secondary)]">
                  Taxable ₹{draftTotals.subtotal} + GST (Incl.) ₹{draftTotals.tax}
                </span>
                <span className="font-semibold text-[var(--text-primary)]">Total ₹{draftTotals.total}</span>
              </div>

              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery notes (optional)"
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder-zinc-600"
              />

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs text-[var(--text-secondary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg torus-btn-primary px-3.5 py-1.5 text-xs font-semibold  cursor-pointer disabled:opacity-50"
                >
                  {creating ? 'Saving...' : 'Save quote'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <SendEmailModal
        target={emailTarget}
        onClose={() => setEmailTarget(null)}
        onSent={(res) => showToast(res.summary)}
      />
    </div>
  );
}
