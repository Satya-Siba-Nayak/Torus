'use client';

import React, { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Plus,
  Printer,
  Search,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import {
  amountToIndianWords,
  extractInclusiveGst,
  resolveGstForProduct,
  roundMoney,
  type InvoiceRecord,
  type SalesOrderLine,
} from '@torus/shared';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SendEmailButton, SendEmailModal, type EmailSendTarget } from '@/components/SendEmailModal';
import { useShop } from '@/components/ShopProvider';
import { createDirectInvoice, payInvoice, type PaymentMethod } from '@/lib/api';

type InvFilter = 'all' | 'posted' | 'paid' | 'overdue';

interface EnrichedInvoiceLine extends SalesOrderLine {
  hsn_code: string;
  gst_rate: number;
  taxable_value: number;
  cgst_amount: number;
  sgst_amount: number;
}

export default function InvoicingPage() {
  const { dashboard, loading, shopProfile, setSettingsOpen, refreshDashboard, showToast } =
    useShop();
  const invoices = dashboard?.invoices ?? [];
  const skus = dashboard?.skus ?? [];
  const customers = dashboard?.customers ?? [];

  const [filter, setFilter] = useState<InvFilter>('all');
  const [search, setSearch] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI');
  const [payingId, setPayingId] = useState<number | null>(null);
  const [emailTarget, setEmailTarget] = useState<EmailSendTarget | null>(null);
  const [previewInvSnapshot, setPreviewInv] = useState<InvoiceRecord | null>(null);

  const findCustomerForInvoice = (inv: InvoiceRecord) =>
    customers.find((c) => c.id === inv.customer_id) ||
    customers.find((c) => c.name.toLowerCase() === inv.customer_name.toLowerCase()) ||
    null;
  const previewInv = useMemo(
    () =>
      previewInvSnapshot
        ? invoices.find((i) => i.id === previewInvSnapshot.id) ?? previewInvSnapshot
        : null,
    [invoices, previewInvSnapshot]
  );

  // Create New GST Invoice modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [custId, setCustId] = useState<string>('');
  const [walkInName, setWalkInName] = useState('Walk-in Customer');
  const [draftLines, setDraftLines] = useState<Array<{ sku_id: number; qty: number }>>([
    { sku_id: 1, qty: 1 },
  ]);
  const [creatingInv, setCreatingInv] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((i) => {
      if (filter !== 'all' && i.status !== filter) return false;
      if (q) {
        return (
          i.invoice_number.toLowerCase().includes(q) ||
          i.customer_name.toLowerCase().includes(q) ||
          i.items.some((it) => it.sku_name.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [invoices, filter, search]);

  const stats = useMemo(() => {
    const total = invoices.reduce((s, i) => s + i.total_amount, 0);
    const paid = invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + i.total_amount, 0);
    const unpaid = invoices
      .filter((i) => i.status !== 'paid')
      .reduce((s, i) => s + (i.total_amount - i.amount_paid), 0);
    const overdue = invoices.filter((i) => i.status === 'overdue').length;
    return { total, paid, unpaid, overdue };
  }, [invoices]);

  // Live MRP-inclusive GST calculation for the New Invoice draft modal
  const draftSummary = useMemo(() => {
    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let gross = 0;
    const rows = draftLines
      .map((line) => {
        const sku = skus.find((s) => s.id === line.sku_id);
        if (!sku) return null;
        const qty = Math.max(1, Number(line.qty) || 1);
        const lineGross = roundMoney(qty * sku.selling_price);
        const split = extractInclusiveGst(lineGross, sku.gst_rate);
        taxable = roundMoney(taxable + split.taxableValue);
        cgst = roundMoney(cgst + split.cgstAmount);
        sgst = roundMoney(sgst + split.sgstAmount);
        gross = roundMoney(gross + lineGross);
        return { sku, qty, lineGross, split };
      })
      .filter(Boolean);
    return { rows, taxable, cgst, sgst, gross };
  }, [draftLines, skus]);

  // Enrich any invoice's line items with exact MRP-inclusive HSN & GST slabs (even older seeded ones)
  const previewDetails = useMemo(() => {
    if (!previewInv) return null;
    const customer =
      customers.find((c) => c.id === previewInv.customer_id) ||
      customers.find((c) => c.name.toLowerCase() === previewInv.customer_name.toLowerCase()) ||
      null;

    const lines: EnrichedInvoiceLine[] = previewInv.items.map((it) => {
      const sku = skus.find((s) => s.id === it.sku_id);
      const fallbackRule = resolveGstForProduct(sku?.category || 'Staples', it.sku_name);
      const gstRate =
        it.gst_rate !== undefined && it.gst_rate !== null
          ? Number(it.gst_rate)
          : sku
            ? sku.gst_rate
            : fallbackRule.gst_rate;
      const hsnCode = it.hsn_code || sku?.hsn_code || fallbackRule.hsn_code;
      const split = extractInclusiveGst(it.line_total, gstRate);
      return {
        ...it,
        hsn_code: hsnCode,
        gst_rate: gstRate,
        taxable_value: it.taxable_value ?? split.taxableValue,
        cgst_amount: it.cgst_amount ?? split.cgstAmount,
        sgst_amount: it.sgst_amount ?? split.sgstAmount,
      };
    });

    const totalTaxable = roundMoney(lines.reduce((s, l) => s + l.taxable_value, 0));
    const totalCgst = roundMoney(lines.reduce((s, l) => s + l.cgst_amount, 0));
    const totalSgst = roundMoney(lines.reduce((s, l) => s + l.sgst_amount, 0));
    const grandTotal = roundMoney(lines.reduce((s, l) => s + l.line_total, 0));

    // Group slab-wise GST summary (0%, 5%, 18%, 40%)
    const slabMap = new Map<
      number,
      { rate: number; taxable: number; cgst: number; sgst: number; total: number }
    >();
    for (const l of lines) {
      const cur = slabMap.get(l.gst_rate) ?? {
        rate: l.gst_rate,
        taxable: 0,
        cgst: 0,
        sgst: 0,
        total: 0,
      };
      cur.taxable = roundMoney(cur.taxable + l.taxable_value);
      cur.cgst = roundMoney(cur.cgst + l.cgst_amount);
      cur.sgst = roundMoney(cur.sgst + l.sgst_amount);
      cur.total = roundMoney(cur.total + l.line_total);
      slabMap.set(l.gst_rate, cur);
    }

    return {
      customer,
      lines,
      totalTaxable,
      totalCgst,
      totalSgst,
      grandTotal,
      slabs: Array.from(slabMap.values()).sort((a, b) => a.rate - b.rate),
    };
  }, [previewInv, customers, skus]);

  const handleMarkPaid = async (id: number) => {
    setPayingId(id);
    try {
      const res = await payInvoice(id, payMethod);
      showToast(res.summary);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to mark invoice paid');
    } finally {
      setPayingId(null);
    }
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draftLines.length === 0) return;
    setCreatingInv(true);
    try {
      const chosenCust = custId ? customers.find((c) => c.id === Number(custId)) : null;
      const res = await createDirectInvoice({
        customer_id: chosenCust?.id ?? null,
        customer_name: chosenCust?.name ?? (walkInName.trim() || 'Walk-in Customer'),
        items: draftLines,
      });
      setCreateOpen(false);
      showToast(res.summary);
      await refreshDashboard({ broadcast: true });
      // Immediately open the newly created GST invoice for PDF printing
      setPreviewInv({
        id: res.id,
        invoice_number: res.invoice_number,
        sales_order_id: null,
        customer_id: chosenCust?.id ?? null,
        customer_name: chosenCust?.name ?? (walkInName.trim() || 'Walk-in Customer'),
        status: 'posted',
        items: draftSummary.rows.map((r) => ({
          sku_id: r!.sku.id,
          sku_name: r!.sku.name,
          qty: r!.qty,
          unit: r!.sku.base_unit,
          unit_price: r!.sku.selling_price,
          line_total: r!.lineGross,
          hsn_code: r!.sku.hsn_code,
          gst_rate: r!.sku.gst_rate,
          taxable_value: r!.split.taxableValue,
          cgst_amount: r!.split.cgstAmount,
          sgst_amount: r!.split.sgstAmount,
        })),
        subtotal: res.subtotal,
        cgst_amount: res.cgst_amount,
        sgst_amount: res.sgst_amount,
        total_amount: res.total_amount,
        amount_paid: 0,
        due_date: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        paid_at: null,
        created_at: new Date().toISOString().slice(0, 19).replace('T', ' '),
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create GST invoice');
    } finally {
      setCreatingInv(false);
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
            Invoicing &amp; GST Tax Bills
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            MRP-inclusive Indian GST 2.0 billing (0% / 5% / 18% / 40%), HSN breakdown, and printable
            A4 PDF tax invoices
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
          >
            <Building2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            {shopProfile.gstin ? `GSTIN: ${shopProfile.gstin}` : 'Set Shop GSTIN'}
          </button>
          <button
            type="button"
            onClick={() => {
              if (skus.length === 0) {
                showToast('Add a product in Inventory or load Demo Data first.');
                return;
              }
              setDraftLines([{ sku_id: skus[0].id, qty: 1 }]);
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg torus-btn-primary px-3 py-1.5 text-xs font-semibold  cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            New GST Invoice
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-hairline)]">
        <div className="p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Total Invoiced</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
            ₹{Math.round(stats.total).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Collected (Paid)</div>
          <div className="mt-1 font-mono text-lg font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            ₹{Math.round(stats.paid).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Open Balance</div>
          <div className="mt-1 font-mono text-lg font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
            ₹{Math.round(stats.unpaid).toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Overdue Invoices</div>
          <div className="mt-1 font-mono text-lg font-semibold text-rose-700 dark:text-rose-400 tabular-nums">
            {stats.overdue}
          </div>
        </div>
      </div>

      {/* Filter, Payment Mode & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1">
            {[
              { id: 'all', label: `All (${invoices.length})` },
              { id: 'posted', label: 'Posted' },
              { id: 'paid', label: 'Paid' },
              { id: 'overdue', label: 'Overdue' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id as InvFilter)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                  filter === t.id ? 'bg-[var(--bg-active-nav)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-secondary)]">
            <span>Mark Paid via:</span>
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              className="bg-transparent font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
            >
              <option value="UPI" className="bg-[var(--bg-surface)]">UPI</option>
              <option value="Cash" className="bg-[var(--bg-surface)]">Cash</option>
              <option value="Card" className="bg-[var(--bg-surface)]">Card</option>
              <option value="Bank Transfer" className="bg-[var(--bg-surface)]">Bank Transfer</option>
            </select>
          </div>
        </div>

        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search invoice #, customer..."
            className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
          />
        </div>
      </div>

      {/* Invoices Table / Mobile Cards */}
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
        {/* Mobile Stacked Cards */}
        <div className="md:hidden divide-y divide-[var(--border-hairline)]">
          {filtered.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-[var(--text-muted)]">
              No matching GST invoices found. Create a new invoice or adjust your filters.
            </div>
          ) : (
            filtered.map((inv) => (
              <div key={inv.id} className="p-3.5 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono font-semibold text-[var(--text-primary)]">{inv.invoice_number}</div>
                    <div className="text-[var(--text-primary)] mt-0.5">{inv.customer_name}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)] mt-0.5">
                      Due {inv.due_date} · GST ₹{(inv.cgst_amount + inv.sgst_amount).toFixed(2)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                      ₹{inv.total_amount.toLocaleString('en-IN')}
                    </div>
                    <span
                      className={`mt-0.5 inline-flex items-center gap-1.5 text-[11px] capitalize ${
                        inv.status === 'paid'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : inv.status === 'overdue'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          inv.status === 'paid'
                            ? 'bg-emerald-400'
                            : inv.status === 'overdue'
                              ? 'bg-rose-400'
                              : 'bg-amber-400'
                        }`}
                      />
                      {inv.status}
                    </span>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPreviewInv(inv)}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2.5 py-1.5 text-[11px] text-[var(--text-secondary)] hover:opacity-90/[0.06] cursor-pointer"
                  >
                    <Printer className="h-3 w-3" />
                    GST PDF
                  </button>
                  <SendEmailButton
                    recipientEmail={findCustomerForInvoice(inv)?.email}
                    customerName={findCustomerForInvoice(inv)?.name ?? inv.customer_name}
                    onClick={() => {
                      const cust = findCustomerForInvoice(inv);
                      setEmailTarget({
                        kind: 'invoice',
                        id: inv.id,
                        docLabel: inv.invoice_number,
                        customerName: cust?.name ?? inv.customer_name,
                        recipientEmail: cust?.email || '',
                        amount: inv.total_amount,
                        summary: `Due ${inv.due_date} · ${inv.items.length} item(s)`,
                      });
                    }}
                  />
                  {inv.status !== 'paid' && (
                    <button
                      type="button"
                      disabled={payingId === inv.id}
                      onClick={() => void handleMarkPaid(inv.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-40"
                    >
                      <CheckCircle2 className="h-3 w-3" />
                      Mark Paid
                    </button>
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
                <th className="py-3 pl-4 pr-3">Invoice #</th>
                <th className="py-3 px-3">Customer</th>
                <th className="py-3 px-3">Due Date</th>
                <th className="py-3 px-3 text-right">Tax (CGST+SGST)</th>
                <th className="py-3 px-3 text-right">Total (MRP Incl.)</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 pl-3 pr-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-[var(--text-muted)]">
                    No matching GST invoices found. Create a new invoice or adjust your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((inv) => (
                <tr key={inv.id} className="hover:opacity-90/[0.02]">
                  <td className="py-3 pl-4 pr-3 font-mono font-medium text-[var(--text-primary)]">
                    {inv.invoice_number}
                  </td>
                  <td className="py-3 px-3 text-[var(--text-primary)]">{inv.customer_name}</td>
                  <td className="py-3 px-3 font-mono text-[var(--text-secondary)]">{inv.due_date}</td>
                  <td className="py-3 px-3 text-right font-mono text-[var(--text-secondary)] tabular-nums">
                    ₹{(inv.cgst_amount + inv.sgst_amount).toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                    ₹{inv.total_amount.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`inline-flex items-center gap-1.5 text-[11px] capitalize ${
                        inv.status === 'paid'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : inv.status === 'overdue'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          inv.status === 'paid'
                            ? 'bg-emerald-400'
                            : inv.status === 'overdue'
                              ? 'bg-rose-400'
                              : 'bg-amber-400'
                        }`}
                      />
                      {inv.status}
                    </span>
                  </td>
                  <td className="py-3 pl-3 pr-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setPreviewInv(inv)}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border-hairline)] px-2.5 py-1 text-[11px] text-[var(--text-secondary)] hover:opacity-90/[0.06] cursor-pointer"
                      >
                        <Printer className="h-3 w-3" />
                        GST PDF
                      </button>
                      <SendEmailButton
                        recipientEmail={findCustomerForInvoice(inv)?.email}
                        customerName={findCustomerForInvoice(inv)?.name ?? inv.customer_name}
                        onClick={() => {
                          const cust = findCustomerForInvoice(inv);
                          setEmailTarget({
                            kind: 'invoice',
                            id: inv.id,
                            docLabel: inv.invoice_number,
                            customerName: cust?.name ?? inv.customer_name,
                            recipientEmail: cust?.email || '',
                            amount: inv.total_amount,
                            summary: `Due ${inv.due_date} · ${inv.items.length} item(s)`,
                          });
                        }}
                      />
                      {inv.status !== 'paid' && (
                        <button
                          type="button"
                          disabled={payingId === inv.id}
                          onClick={() => void handleMarkPaid(inv.id)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400 cursor-pointer disabled:opacity-40"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Mark Paid
                        </button>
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

      {/* Create Direct GST Invoice Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-[2px] overflow-y-auto">
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Create GST Tax Invoice</h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Category GST (0% / 5% / 18% / 40%) is automatically extracted from each product&apos;s MRP
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-md p-1 text-[var(--text-secondary)] hover:opacity-90/[0.06] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateInvoice} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Select Customer
                  </label>
                  <select
                    value={custId}
                    onChange={(e) => setCustId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  >
                    <option value="">Walk-in Customer</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.email ? `(${c.email})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                {!custId && (
                  <div>
                    <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                      Walk-in Customer Name
                    </label>
                    <input
                      type="text"
                      value={walkInName}
                      onChange={(e) => setWalkInName(e.target.value)}
                      className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">Line Items</label>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftLines((prev) => [...prev, { sku_id: skus[0]?.id ?? 1, qty: 1 }])
                    }
                    className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    + Add Product
                  </button>
                </div>

                <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {draftLines.map((line, idx) => {
                    const sku = skus.find((s) => s.id === line.sku_id);
                    return (
                      <div key={idx} className="flex items-center gap-2">
                        <select
                          value={line.sku_id}
                          onChange={(e) =>
                            setDraftLines((prev) =>
                              prev.map((l, i) =>
                                i === idx ? { ...l, sku_id: Number(e.target.value) } : l
                              )
                            )
                          }
                          className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
                        >
                          {skus.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name} — ₹{s.selling_price} ({s.gst_rate}% GST)
                            </option>
                          ))}
                        </select>
                        <input
                          type="number"
                          min={1}
                          value={line.qty}
                          onChange={(e) =>
                            setDraftLines((prev) =>
                              prev.map((l, i) =>
                                i === idx ? { ...l, qty: Math.max(1, Number(e.target.value)) } : l
                              )
                            )
                          }
                          className="w-16 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 py-2 text-center font-mono text-xs text-[var(--text-primary)]"
                        />
                        <span className="w-16 text-right font-mono text-xs text-[var(--text-primary)] tabular-nums">
                          ₹{sku ? roundMoney(sku.selling_price * line.qty) : 0}
                        </span>
                        {draftLines.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftLines((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="rounded p-1 text-[var(--text-muted)] hover:text-rose-700 dark:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Live MRP-Inclusive Tax Totals */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] p-3.5 space-y-1 text-xs font-mono tabular-nums">
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Taxable Value (Excl. GST)</span>
                  <span>₹{draftSummary.taxable.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Included CGST</span>
                  <span>₹{draftSummary.cgst.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[var(--text-secondary)]">
                  <span>Included SGST</span>
                  <span>₹{draftSummary.sgst.toFixed(2)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[var(--border-hairline)] text-sm font-bold text-[var(--text-primary)]">
                  <span>Grand Total (MRP Incl. of All Taxes)</span>
                  <span>₹{draftSummary.gross.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs text-[var(--text-secondary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingInv}
                  className="rounded-lg torus-btn-primary px-4 py-1.5 text-xs font-semibold  cursor-pointer disabled:opacity-50"
                >
                  {creatingInv ? 'Generating...' : 'Generate & View GST Bill'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Compliant Printable Indian GST Tax Invoice Modal (A4 PDF Ready) */}
      {previewInv && previewDetails && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px] overflow-y-auto"
          onClick={() => setPreviewInv(null)}
        >
          <div
            className="w-full max-w-3xl rounded-2xl border border-[var(--border-strong)] bg-white text-zinc-900 shadow-2xl overflow-hidden my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Non-printable Action Bar */}
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-5 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-zinc-900">
                  GST Tax Invoice · {previewInv.invoice_number}
                </span>
                {!shopProfile.gstin && (
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewInv(null);
                      setSettingsOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100 cursor-pointer"
                  >
                    <Settings className="h-3 w-3" />
                    Add Shop GSTIN
                  </button>
                )}
              </div>
              <div className="flex items-center gap-2">
                <SendEmailButton
                  size="sm"
                  variant="light"
                  recipientEmail={previewDetails.customer?.email}
                  customerName={previewDetails.customer?.name ?? previewInv.customer_name}
                  onClick={() =>
                    setEmailTarget({
                      kind: 'invoice',
                      id: previewInv.id,
                      docLabel: previewInv.invoice_number,
                      customerName: previewDetails.customer?.name ?? previewInv.customer_name,
                      recipientEmail: previewDetails.customer?.email || '',
                      amount: previewInv.total_amount,
                      summary: `Due ${previewInv.due_date} · ${previewInv.items.length} item(s)`,
                    })
                  }
                />
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-zinc-800 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewInv(null)}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-zinc-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Printable A4 GST Tax Invoice Document */}
            <div
              id="printable-gst-invoice"
              className="p-6 sm:p-8 bg-white text-zinc-900 space-y-5 text-xs max-h-[82vh] overflow-y-auto"
            >
              {/* Top Seller & Invoice Meta Header */}
              <div className="flex flex-col sm:flex-row justify-between gap-4 pb-4 border-b-2 border-zinc-900">
                <div className="space-y-1">
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] text-zinc-500">
                    TAX INVOICE (MRP INCLUSIVE OF GST)
                  </div>
                  <div className="text-xl font-bold tracking-tight text-zinc-950">
                    {shopProfile.shopName || 'Torus Retail Mart'}
                  </div>
                  {shopProfile.address && (
                    <div className="text-[11px] text-zinc-600 max-w-sm">{shopProfile.address}</div>
                  )}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-700 pt-0.5">
                    <span>
                      <strong>GSTIN:</strong>{' '}
                      <span className="font-mono">
                        {shopProfile.gstin || 'Unregistered / Not Set'}
                      </span>
                    </span>
                    <span>
                      <strong>State:</strong> {shopProfile.stateName || 'Maharashtra (27)'}
                    </span>
                  </div>
                  {(shopProfile.phone || shopProfile.email) && (
                    <div className="text-[11px] text-zinc-600">
                      {shopProfile.phone ? `Ph: ${shopProfile.phone}` : ''}
                      {shopProfile.phone && shopProfile.email ? ' · ' : ''}
                      {shopProfile.email ? `Email: ${shopProfile.email}` : ''}
                    </div>
                  )}
                </div>

                <div className="sm:text-right font-mono space-y-1 shrink-0">
                  <div className="text-sm font-bold text-zinc-950">{previewInv.invoice_number}</div>
                  <div className="text-[11px] text-zinc-600">
                    Invoice Date: {previewInv.created_at.slice(0, 10)}
                  </div>
                  <div className="text-[11px] text-zinc-600">Due Date: {previewInv.due_date}</div>
                  <div className="pt-1">
                    <span
                      className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase ${
                        previewInv.status === 'paid'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {previewInv.status}
                    </span>
                  </div>
                </div>
              </div>

              {/* Buyer / Customer Details Box */}
              <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    Billed To (Customer)
                  </div>
                  <div className="mt-1 text-sm font-bold text-zinc-950">
                    {previewInv.customer_name}
                  </div>
                  {previewDetails.customer?.address && (
                    <div className="text-[11px] text-zinc-600 mt-0.5">
                      {previewDetails.customer.address}
                    </div>
                  )}
                </div>
                <div className="sm:text-right text-[11px] text-zinc-700 space-y-0.5">
                  {previewDetails.customer?.phone && (
                    <div className="font-mono">Ph: {previewDetails.customer.phone}</div>
                  )}
                  {previewDetails.customer?.email && (
                    <div>Email: {previewDetails.customer.email}</div>
                  )}
                  {previewDetails.customer?.gstin && (
                    <div className="font-mono font-semibold text-zinc-900">
                      Buyer GSTIN: {previewDetails.customer.gstin}
                    </div>
                  )}
                </div>
              </div>

              {/* Itemized GST Table */}
              <div className="overflow-x-auto rounded-xl border border-zinc-200">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-zinc-100 border-b border-zinc-200 text-[10px] font-semibold uppercase text-zinc-600">
                      <th className="py-2 pl-3 pr-2">#</th>
                      <th className="py-2 px-2">Product</th>
                      <th className="py-2 px-2">HSN</th>
                      <th className="py-2 px-2 text-right">Qty</th>
                      <th className="py-2 px-2 text-right">MRP</th>
                      <th className="py-2 px-2 text-right">Taxable</th>
                      <th className="py-2 px-2 text-right">GST</th>
                      <th className="py-2 px-2 text-right">CGST</th>
                      <th className="py-2 px-2 text-right">SGST</th>
                      <th className="py-2 pl-2 pr-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 font-mono tabular-nums">
                    {previewDetails.lines.map((line, idx) => (
                      <tr key={idx}>
                        <td className="py-2 pl-3 pr-2 text-zinc-500">{idx + 1}</td>
                        <td className="py-2 px-2 font-sans font-medium text-zinc-900">
                          {line.sku_name}
                        </td>
                        <td className="py-2 px-2 text-zinc-600">{line.hsn_code}</td>
                        <td className="py-2 px-2 text-right text-zinc-700">
                          {line.qty} {line.unit}
                        </td>
                        <td className="py-2 px-2 text-right text-zinc-700">
                          ₹{line.unit_price.toFixed(2)}
                        </td>
                        <td className="py-2 px-2 text-right text-zinc-800">
                          ₹{line.taxable_value.toFixed(2)}
                        </td>
                        <td className="py-2 px-2 text-right text-zinc-700">{line.gst_rate}%</td>
                        <td className="py-2 px-2 text-right text-zinc-600">
                          ₹{line.cgst_amount.toFixed(2)}
                        </td>
                        <td className="py-2 px-2 text-right text-zinc-600">
                          ₹{line.sgst_amount.toFixed(2)}
                        </td>
                        <td className="py-2 pl-2 pr-3 text-right font-semibold text-zinc-950">
                          ₹{line.line_total.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Slab-wise Tax Summary & Grand Total */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                <div className="sm:col-span-7 rounded-xl border border-zinc-200 p-3 space-y-2">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                    GST Slab Summary (Included in MRP)
                  </div>
                  <table className="w-full text-[11px] font-mono tabular-nums">
                    <thead>
                      <tr className="text-[10px] text-zinc-500 border-b border-zinc-200">
                        <th className="py-1 text-left">Slab</th>
                        <th className="py-1 text-right">Taxable</th>
                        <th className="py-1 text-right">CGST</th>
                        <th className="py-1 text-right">SGST</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-100">
                      {previewDetails.slabs.map((slab) => (
                        <tr key={slab.rate}>
                          <td className="py-1 font-semibold">{slab.rate}% GST</td>
                          <td className="py-1 text-right">₹{slab.taxable.toFixed(2)}</td>
                          <td className="py-1 text-right">₹{slab.cgst.toFixed(2)}</td>
                          <td className="py-1 text-right">₹{slab.sgst.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="pt-1 border-t border-zinc-200 text-[11px] text-zinc-600">
                    <strong>Amount in Words:</strong>{' '}
                    {amountToIndianWords(previewDetails.grandTotal)}
                  </div>
                </div>

                <div className="sm:col-span-5 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-1.5 font-mono tabular-nums">
                  <div className="flex justify-between text-zinc-600">
                    <span>Taxable Subtotal</span>
                    <span>₹{previewDetails.totalTaxable.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-600">
                    <span>Total CGST</span>
                    <span>₹{previewDetails.totalCgst.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-600">
                    <span>Total SGST</span>
                    <span>₹{previewDetails.totalSgst.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-zinc-300 text-base font-bold text-zinc-950">
                    <span>Grand Total</span>
                    <span>₹{previewDetails.grandTotal.toFixed(2)}</span>
                  </div>
                  <div className="text-[10px] text-zinc-500 text-right font-sans">
                    All prices are MRP inclusive of applicable GST.
                  </div>
                </div>
              </div>

              {/* Footer / Signatory */}
              <div className="flex items-end justify-between pt-4 border-t border-zinc-200 text-[10px] text-zinc-500">
                <div>
                  <div>Generated by Torus Retail OS · CBIC GST 2.0 Compliant</div>
                  <div>Subject to local jurisdiction. E.&amp;O.E.</div>
                </div>
                <div className="text-right">
                  <div className="font-semibold text-zinc-800">
                    For {shopProfile.shopName || 'Torus Retail Mart'}
                  </div>
                  <div className="mt-5 border-t border-zinc-400 pt-1">Authorized Signatory</div>
                </div>
              </div>
            </div>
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
