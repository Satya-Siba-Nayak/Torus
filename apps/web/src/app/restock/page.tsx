'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Loader2,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { useShop } from '@/components/ShopProvider';
import { createSupplier, deleteSupplier } from '@/lib/api';

function supplierEmail(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 18);
  return `orders@${slug || 'supplier'}.in`;
}

const SUPPLIER_CATEGORIES = [
  'Dairy & Bakery',
  'Staples & Grains',
  'Snacks & Beverages',
  'Personal & Home Care',
  'Packaged Foods',
  'General Wholesale',
];

export default function SuppliersRestockPage() {
  const {
    dashboard,
    loading,
    restockGroups,
    restockLoading,
    handleGenerateRestock,
    refreshDashboard,
    showToast,
  } = useShop();
  const suppliers = dashboard?.suppliers ?? [];
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [search, setSearch] = useState('');

  // Manual Add Supplier modal state
  const [addOpen, setAddOpen] = useState(false);
  const [supName, setSupName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [category, setCategory] = useState(SUPPLIER_CATEGORIES[0]);
  const [leadTime, setLeadTime] = useState('1');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    if (restockGroups.length === 0 && !restockLoading) {
      void handleGenerateRestock();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredSuppliers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.contact_name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.whatsapp_phone.toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const copyMsg = async (supplierId: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(supplierId);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    setSaving(true);
    try {
      const res = await createSupplier({
        name: supName.trim(),
        contact_name: contactName.trim() || 'Sales Desk',
        whatsapp_phone: phone.trim() || '+91 98200 00000',
        category: category.trim() || 'General Wholesale',
        lead_time_days: Math.max(1, Number(leadTime) || 1),
      });
      setAddOpen(false);
      setSupName('');
      setContactName('');
      setPhone('');
      setLeadTime('1');
      showToast(
        res.already_existed
          ? `${res.supplier.name} is already in your supplier directory.`
          : `Added supplier ${res.supplier.name} via restock_mcp.`
      );
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to add supplier');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSupplier = async (id: number, name: string) => {
    setDeletingId(id);
    try {
      await deleteSupplier(id);
      showToast(`Removed supplier ${name}`);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cannot delete supplier linked to SKUs');
    } finally {
      setDeletingId(null);
    }
  };

  if (loading && !dashboard) {
    return <PageSkeleton titleWidth="w-52" cards={2} rows={6} />;
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-zinc-100">
            Suppliers &amp; Restock
          </h1>
          <p className="mt-1 text-xs text-zinc-500">
            Supplier-grouped purchase order drafts and wholesale distributor directory
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-600 transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Supplier
          </button>
          <button
            type="button"
            disabled={restockLoading}
            onClick={() => void handleGenerateRestock()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-white transition-colors cursor-pointer disabled:opacity-50"
          >
            {restockLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Regenerate Orders
          </button>
        </div>
      </div>

      {/* Purchase Order Drafts */}
      <div className="space-y-4">
        <h2 className="text-[13px] font-medium text-zinc-300">
          Restock Order Drafts ({restockGroups.length})
        </h2>

        {restockGroups.length === 0 ? (
          <div className="rounded-xl border border-white/[0.07] bg-[#121216] p-8 text-center text-xs text-zinc-500">
            {restockLoading
              ? 'Scanning low-stock SKUs across suppliers...'
              : 'All items are above reorder thresholds. No restock orders required right now.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {restockGroups.map((grp) => {
              const email = supplierEmail(grp.supplier_name);
              return (
                <div
                  key={grp.supplier_id}
                  className="rounded-xl border border-white/[0.07] bg-[#121216] flex flex-col justify-between overflow-hidden"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-white/[0.06]">
                      <div>
                        <h3 className="text-sm font-semibold text-zinc-100">{grp.supplier_name}</h3>
                        <p className="mt-0.5 font-mono text-[11px] text-zinc-500">
                          {grp.contact_name} · {grp.whatsapp_phone}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-sm font-semibold text-zinc-100">
                          ~₹{grp.estimated_total.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[10px] text-zinc-500">{grp.items.length} items</div>
                      </div>
                    </div>

                    {/* Line Items */}
                    <div className="divide-y divide-white/[0.05] px-4 py-1">
                      {grp.items.map((item) => (
                        <div
                          key={item.sku_id}
                          className="flex items-center justify-between py-2 text-xs"
                        >
                          <div className="min-w-0 pr-3">
                            <div className="truncate text-zinc-200">{item.sku_name}</div>
                            <div className="font-mono text-[10px] text-zinc-500">
                              Stock {item.current_stock} / min {item.reorder_point} {item.base_unit}
                            </div>
                          </div>
                          <div className="shrink-0 font-mono text-zinc-100 tabular-nums">
                            +{item.order_qty} {item.base_unit}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Draft Message */}
                    <div className="px-4 py-3 border-t border-white/[0.06]">
                      <pre className="whitespace-pre-wrap rounded-lg border border-white/[0.06] bg-[#0B0B0E] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                        {grp.whatsapp_message}
                      </pre>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 px-4 py-3 border-t border-white/[0.06] bg-[#0F0F13]">
                    <button
                      type="button"
                      onClick={() => void copyMsg(grp.supplier_id, grp.whatsapp_message)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#16161C] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-[#1C1C24] cursor-pointer"
                    >
                      {copiedId === grp.supplier_id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          Copy Order
                        </>
                      )}
                    </button>
                    <a
                      href={`mailto:${email}?subject=${encodeURIComponent(`Restock Order — ${grp.supplier_name}`)}&body=${encodeURIComponent(grp.whatsapp_message)}`}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-950 hover:bg-white"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      Email Order
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Wholesale Supplier Directory */}
      <div className="rounded-xl border border-white/[0.07] bg-[#121216] overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-b border-white/[0.06]">
          <h2 className="text-[13px] font-medium text-zinc-200">
            Supplier Directory ({filteredSuppliers.length})
          </h2>
          <div className="relative sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search suppliers..."
              className="w-full rounded-lg border border-white/[0.08] bg-[#0B0B0E] pl-8 pr-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.06] text-[11px] font-medium uppercase tracking-[0.06em] text-zinc-500">
                <th className="py-2.5 pl-4 pr-3">Distributor</th>
                <th className="py-2.5 px-3">Contact Person</th>
                <th className="py-2.5 px-3">Contact Number</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3 text-right">Lead Time</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-zinc-500">
                    No suppliers found. Click &ldquo;Add Supplier&rdquo; above to add a wholesale distributor.
                  </td>
                </tr>
              ) : (
                filteredSuppliers.map((s) => {
                const email = supplierEmail(s.name);
                return (
                  <tr key={s.id} className="hover:bg-white/[0.02]">
                    <td className="py-3 pl-4 pr-3">
                      <div className="font-medium text-zinc-100">{s.name}</div>
                      <div className="text-[11px] text-zinc-500">{s.category}</div>
                    </td>
                    <td className="py-3 px-3 text-zinc-300">{s.contact_name}</td>
                    <td className="py-3 px-3 font-mono text-zinc-300">
                      <a
                        href={`tel:${s.whatsapp_phone}`}
                        className="inline-flex items-center gap-1.5 hover:text-zinc-100"
                      >
                        <Phone className="h-3 w-3 text-zinc-500" />
                        {s.whatsapp_phone}
                      </a>
                    </td>
                    <td className="py-3 px-3 font-mono text-zinc-400">
                      <a href={`mailto:${email}`} className="hover:text-zinc-200">
                        {email}
                      </a>
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-zinc-300 tabular-nums">
                      {s.lead_time_days}d
                    </td>
                    <td className="py-3 pl-3 pr-4 text-right">
                      <button
                        type="button"
                        disabled={deletingId === s.id}
                        onClick={() => void handleDeleteSupplier(s.id, s.name)}
                        title="Delete supplier"
                        className="rounded-md p-1.5 text-zinc-500 hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Supplier Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setAddOpen(false)}
        >
          <form
            onSubmit={handleAddSupplier}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/[0.1] bg-[#121216] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-zinc-100">Add Wholesale Supplier</h2>
                <p className="text-[11px] text-zinc-500">
                  Saved via restock_mcp for purchase orders &amp; inventory assignment
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-md p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Supplier / Distributor Name *
                </label>
                <input
                  type="text"
                  required
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="e.g. Metro Cash & Carry Pune"
                  className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3 py-2 text-zinc-100 focus:outline-none focus:border-white/[0.25]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="e.g. Suresh Patil"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3 py-2 text-zinc-100 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Phone / WhatsApp</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98200 12345"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3 py-2 font-mono text-zinc-100 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-2.5 py-2 text-zinc-100"
                  >
                    {SUPPLIER_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Lead Time (Days)</label>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={leadTime}
                    onChange={(e) => setLeadTime(e.target.value)}
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0B0B0E] px-3 py-2 font-mono text-zinc-100 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg border border-white/[0.08] px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !supName.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Save Supplier
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
