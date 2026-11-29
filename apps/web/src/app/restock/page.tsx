'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Loader2,
  Mail,
  PackagePlus,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { isValidEmailAddress, type RestockOrderGroup, type Supplier } from '@torus/shared';
import { useLanguage } from '@/components/LanguageProvider';
import { PageSkeleton } from '@/components/PageSkeleton';
import { useShop } from '@/components/ShopProvider';
import {
  createManualRestockOrder,
  createSupplier,
  deleteSupplier,
  updateSupplier,
} from '@/lib/api';
import { translateUiPhrase } from '@/lib/i18n';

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
    shopProfile,
    restockGroups,
    restockLoading,
    handleGenerateRestock,
    refreshDashboard,
    showToast,
  } = useShop();
  const { lang } = useLanguage();
  const suppliers = dashboard?.suppliers ?? [];
  const skus = dashboard?.skus ?? [];
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  // Create Supplier modal state
  const [addOpen, setAddOpen] = useState(false);
  const [supName, setSupName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phone, setPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supEmailError, setSupEmailError] = useState<string | null>(null);
  const [category, setCategory] = useState(SUPPLIER_CATEGORIES[0]);
  const [leadTime, setLeadTime] = useState('1');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Edit Supplier modal state
  const [editSup, setEditSup] = useState<Supplier | null>(null);
  const [editSupName, setEditSupName] = useState('');
  const [editContactName, setEditContactName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editEmailError, setEditEmailError] = useState<string | null>(null);
  const [editCategory, setEditCategory] = useState(SUPPLIER_CATEGORIES[0]);
  const [editLeadTime, setEditLeadTime] = useState('1');
  const [savingEdit, setSavingEdit] = useState(false);

  // Manual Restock Order modal & drafts state
  const [manualDrafts, setManualDrafts] = useState<RestockOrderGroup[]>([]);
  const [manualOpen, setManualOpen] = useState(false);
  const [manualSupplierId, setManualSupplierId] = useState<number>(0);
  const [manualSearch, setManualSearch] = useState('');
  const [manualQtyBySku, setManualQtyBySku] = useState<Record<number, string>>({});
  const [manualNotes, setManualNotes] = useState('');
  const [savingManual, setSavingManual] = useState(false);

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
        s.whatsapp_phone.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q)
    );
  }, [suppliers, search]);

  const allDrafts = useMemo(
    () => [...manualDrafts, ...restockGroups],
    [manualDrafts, restockGroups]
  );

  const manualCandidateSkus = useMemo(() => {
    const q = manualSearch.trim().toLowerCase();
    const list = q
      ? skus.filter(
          (s) => s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q)
        )
      : skus;
    return [...list].sort((a, b) => {
      const aMatch = a.supplier_id === manualSupplierId ? 0 : 1;
      const bMatch = b.supplier_id === manualSupplierId ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.name.localeCompare(b.name);
    });
  }, [skus, manualSearch, manualSupplierId]);

  const manualSelectedItems = useMemo(() => {
    return Object.entries(manualQtyBySku)
      .map(([idStr, qtyStr]) => ({
        sku_id: Number(idStr),
        order_qty: Number(qtyStr),
      }))
      .filter((item) => item.sku_id > 0 && Number.isFinite(item.order_qty) && item.order_qty > 0);
  }, [manualQtyBySku]);

  const manualEstimatedTotal = useMemo(() => {
    const skuMap = new Map(skus.map((s) => [s.id, s]));
    return manualSelectedItems.reduce((sum, item) => {
      const sku = skuMap.get(item.sku_id);
      return sum + (sku ? item.order_qty * sku.cost_price : 0);
    }, 0);
  }, [manualSelectedItems, skus]);

  const copyMsg = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    const cleanEmail = supEmail.trim();
    if (cleanEmail && !isValidEmailAddress(cleanEmail)) {
      setSupEmailError('Enter a valid email address or leave blank.');
      return;
    }
    setSupEmailError(null);
    setSaving(true);
    try {
      const res = await createSupplier({
        name: supName.trim(),
        contact_name: contactName.trim() || 'Sales Desk',
        whatsapp_phone: phone.trim() || '+91 98200 00000',
        ...(cleanEmail ? { email: cleanEmail } : {}),
        category: category.trim() || 'General Wholesale',
        lead_time_days: Math.max(1, Number(leadTime) || 1),
      });
      setAddOpen(false);
      setSupName('');
      setContactName('');
      setPhone('');
      setSupEmail('');
      setSupEmailError(null);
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

  const openEditSupplier = (s: Supplier) => {
    setEditSup(s);
    setEditSupName(s.name);
    setEditContactName(s.contact_name);
    setEditPhone(s.whatsapp_phone);
    setEditEmail(s.email || '');
    setEditEmailError(null);
    setEditCategory(s.category || SUPPLIER_CATEGORIES[0]);
    setEditLeadTime(String(s.lead_time_days || 1));
  };

  const handleSaveEditSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editSup || !editSupName.trim()) return;
    const cleanEmail = editEmail.trim();
    if (cleanEmail && !isValidEmailAddress(cleanEmail)) {
      setEditEmailError('Enter a valid email address or leave blank.');
      return;
    }
    setEditEmailError(null);
    setSavingEdit(true);
    try {
      const res = await updateSupplier(editSup.id, {
        name: editSupName.trim(),
        contact_name: editContactName.trim() || 'Sales Desk',
        whatsapp_phone: editPhone.trim(),
        email: cleanEmail,
        category: editCategory.trim() || 'General Wholesale',
        lead_time_days: Math.max(1, Number(editLeadTime) || 1),
      });
      setEditSup(null);
      showToast(`Updated supplier ${res.supplier.name}.`);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update supplier');
    } finally {
      setSavingEdit(false);
    }
  };

  const openManualRestockModal = () => {
    const defaultSupId = suppliers[0]?.id ?? 0;
    setManualSupplierId(defaultSupId);
    setManualSearch('');
    setManualNotes('');
    const prefilled: Record<number, string> = {};
    for (const s of skus) {
      if (s.supplier_id === defaultSupId && s.is_low_stock) {
        prefilled[s.id] = String(Math.max(1, s.reorder_qty || 10));
      }
    }
    setManualQtyBySku(prefilled);
    setManualOpen(true);
  };

  const handleCreateManualOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualSupplierId || manualSelectedItems.length === 0) return;
    setSavingManual(true);
    try {
      const res = await createManualRestockOrder({
        supplier_id: manualSupplierId,
        items: manualSelectedItems,
        notes: manualNotes.trim() || undefined,
        shop_name: shopProfile.shopName,
      });
      setManualDrafts((prev) => [res.group, ...prev]);
      setManualOpen(false);
      showToast(res.summary);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create manual restock order');
    } finally {
      setSavingManual(false);
    }
  };

  const handleDeleteSupplier = async (id: number, name: string) => {
    setDeletingId(id);
    try {
      await deleteSupplier(id);
      showToast(`Removed supplier ${name}`);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Cannot delete a supplier that still has products');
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
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Suppliers &amp; Restock
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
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
            {translateUiPhrase('Add Supplier', lang)}
          </button>
          <button
            type="button"
            disabled={suppliers.length === 0 || skus.length === 0}
            onClick={openManualRestockModal}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-50"
          >
            <PackagePlus className="h-3.5 w-3.5 text-emerald-500" />
            {translateUiPhrase('Manual Restock Orders', lang)}
          </button>
          <button
            type="button"
            disabled={restockLoading}
            onClick={() => void handleGenerateRestock()}
            className="inline-flex items-center gap-1.5 rounded-lg torus-btn-primary px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
          >
            {restockLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            {translateUiPhrase('Automatic Regenerate Orders', lang)}
          </button>
        </div>
      </div>

      {/* Purchase Order Drafts */}
      <div className="space-y-4">
        <h2 className="text-[13px] font-medium text-[var(--text-secondary)]">
          Restock Order Drafts ({allDrafts.length})
        </h2>

        {allDrafts.length === 0 ? (
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
            {restockLoading
              ? 'Looking for products that are low, supplier by supplier...'
              : 'All items are above reorder thresholds. Use Manual Restock Orders to draft an order anytime.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {allDrafts.map((grp, draftIdx) => {
              const matchedSup = suppliers.find((s) => s.id === grp.supplier_id);
              const email = (grp.supplier_email || matchedSup?.email || '').trim();
              const draftKey = `${grp.is_manual ? 'm' : 'a'}-${grp.supplier_id}-${draftIdx}`;
              return (
                <div
                  key={draftKey}
                  className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] flex flex-col justify-between overflow-hidden"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-[var(--border-hairline)]">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-semibold text-[var(--text-primary)]">{grp.supplier_name}</h3>
                          {grp.is_manual && (
                            <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                              Manual
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                          {grp.contact_name} · {grp.whatsapp_phone}
                          {email ? ` · ${email}` : ''}
                        </p>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-sm font-semibold text-[var(--text-primary)]">
                          ~₹{grp.estimated_total.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">{grp.items.length} items</div>
                      </div>
                    </div>

                    {/* Line Items */}
                    <div className="divide-y divide-[var(--border-hairline)] px-4 py-1">
                      {grp.items.map((item) => (
                        <div
                          key={item.sku_id}
                          className="flex items-center justify-between py-2 text-xs"
                        >
                          <div className="min-w-0 pr-3">
                            <div className="truncate text-[var(--text-primary)]">{item.sku_name}</div>
                            <div className="font-mono text-[10px] text-[var(--text-muted)]">
                              Stock {item.current_stock} / min {item.reorder_point} {item.base_unit}
                            </div>
                          </div>
                          <div className="shrink-0 font-mono text-[var(--text-primary)] tabular-nums">
                            +{item.order_qty} {item.base_unit}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Draft Message */}
                    <div className="px-4 py-3 border-t border-[var(--border-hairline)]">
                      <pre className="whitespace-pre-wrap rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] p-3 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {grp.whatsapp_message}
                      </pre>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 px-4 py-3 border-t border-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                    <button
                      type="button"
                      onClick={() => void copyMsg(draftKey, grp.whatsapp_message)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                    >
                      {copiedId === draftKey ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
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
                      className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg torus-btn-primary px-3 py-2 text-xs font-semibold"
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
      <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-hairline)]">
          <h2 className="text-[13px] font-medium text-[var(--text-primary)]">
            Supplier Directory ({filteredSuppliers.length})
          </h2>
          <div className="relative sm:w-60">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search suppliers..."
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text-muted)]">
                <th className="py-2.5 pl-4 pr-3">Distributor</th>
                <th className="py-2.5 px-3">Contact Person</th>
                <th className="py-2.5 px-3">Contact Number</th>
                <th className="py-2.5 px-3">Email</th>
                <th className="py-2.5 px-3 text-right">Lead Time</th>
                <th className="py-2.5 pl-3 pr-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {filteredSuppliers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[var(--text-muted)]">
                    No suppliers found. Click &ldquo;Add Supplier&rdquo; above to add a wholesale distributor.
                  </td>
                </tr>
              ) : (
                filteredSuppliers.map((s) => {
                const email = (s.email || '').trim();
                return (
                  <tr key={s.id} className="hover:opacity-90/[0.02]">
                    <td className="py-3 pl-4 pr-3">
                      <div className="font-medium text-[var(--text-primary)]">{s.name}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">{s.category}</div>
                    </td>
                    <td className="py-3 px-3 text-[var(--text-secondary)]">{s.contact_name}</td>
                    <td className="py-3 px-3 font-mono text-[var(--text-secondary)]">
                      <a
                        href={`tel:${s.whatsapp_phone}`}
                        className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)]"
                      >
                        <Phone className="h-3 w-3 text-[var(--text-muted)]" />
                        {s.whatsapp_phone}
                      </a>
                    </td>
                    <td className="py-3 px-3 font-mono text-[var(--text-secondary)]">
                      {email ? (
                        <a href={`mailto:${email}`} className="hover:text-[var(--text-primary)]">
                          {email}
                        </a>
                      ) : (
                        <span className="text-[var(--text-muted)]">—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-[var(--text-secondary)] tabular-nums">
                      {s.lead_time_days}d
                    </td>
                    <td className="py-3 pl-3 pr-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEditSupplier(s)}
                          title={translateUiPhrase('Edit Supplier', lang)}
                          aria-label={translateUiPhrase('Edit Supplier', lang)}
                          className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === s.id}
                          onClick={() => void handleDeleteSupplier(s.id, s.name)}
                          title="Delete supplier"
                          aria-label="Delete supplier"
                          className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-rose-500/10 hover:text-rose-700 dark:text-rose-400 cursor-pointer disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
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
            className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">Add Wholesale Supplier</h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Saved via restock_mcp for purchase orders &amp; inventory assignment
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-md p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  Supplier / Distributor Name *
                </label>
                <input
                  type="text"
                  required
                  value={supName}
                  onChange={(e) => setSupName(e.target.value)}
                  placeholder="e.g. Metro Cash & Carry Pune"
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)] focus:outline-none focus:border-[var(--border-strong)]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="e.g. Suresh Patil"
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Phone / WhatsApp</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98200 12345"
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 font-mono text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  {translateUiPhrase('Email Address (Optional)', lang)}
                </label>
                <input
                  type="email"
                  value={supEmail}
                  onChange={(e) => {
                    setSupEmail(e.target.value);
                    if (supEmailError) setSupEmailError(null);
                  }}
                  placeholder="orders@distributor.in"
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 font-mono text-[var(--text-primary)] focus:outline-none"
                />
                {supEmailError && (
                  <p className="mt-1 text-[11px] text-rose-700 dark:text-rose-400">{supEmailError}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-2.5 py-2 text-[var(--text-primary)]"
                  >
                    {SUPPLIER_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Lead Time (Days)</label>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={leadTime}
                    onChange={(e) => setLeadTime(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 font-mono text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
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

      {/* Edit Supplier Modal */}
      {editSup && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs overflow-y-auto"
          onClick={() => setEditSup(null)}
        >
          <form
            onSubmit={handleSaveEditSupplier}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {translateUiPhrase('Edit Supplier', lang)}
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Update distributor details and optional email address
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditSup(null)}
                className="rounded-md p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  Supplier / Distributor Name *
                </label>
                <input
                  type="text"
                  required
                  value={editSupName}
                  onChange={(e) => setEditSupName(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={editContactName}
                    onChange={(e) => setEditContactName(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Phone / WhatsApp</label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 font-mono text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  {translateUiPhrase('Email Address (Optional)', lang)}
                </label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => {
                    setEditEmail(e.target.value);
                    if (editEmailError) setEditEmailError(null);
                  }}
                  placeholder="orders@distributor.in"
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 font-mono text-[var(--text-primary)] focus:outline-none"
                />
                {editEmailError && (
                  <p className="mt-1 text-[11px] text-rose-700 dark:text-rose-400">{editEmailError}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Category</label>
                  <select
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-2.5 py-2 text-[var(--text-primary)]"
                  >
                    {!SUPPLIER_CATEGORIES.includes(editCategory) && editCategory && (
                      <option value={editCategory}>{editCategory}</option>
                    )}
                    {SUPPLIER_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--text-secondary)] mb-1">Lead Time (Days)</label>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    value={editLeadTime}
                    onChange={(e) => setEditLeadTime(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 font-mono text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setEditSup(null)}
                className="rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit || !editSupName.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg torus-btn-primary px-4 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Manual Restock Order Modal */}
      {manualOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-xs overflow-y-auto"
          onClick={() => setManualOpen(false)}
        >
          <form
            onSubmit={handleCreateManualOrder}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[92vh] flex flex-col rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  {translateUiPhrase('Create Manual Restock Order', lang)}
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Pick a distributor and set custom quantities for any product
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="rounded-md p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs overflow-y-auto pr-0.5">
              <div>
                <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  {translateUiPhrase('Supplier', lang)} *
                </label>
                <select
                  value={manualSupplierId}
                  onChange={(e) => setManualSupplierId(Number(e.target.value))}
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)]"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} {s.email ? `(${s.email})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  {translateUiPhrase('Select Products & Quantities', lang)}
                </label>
                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                  <input
                    type="text"
                    value={manualSearch}
                    onChange={(e) => setManualSearch(e.target.value)}
                    placeholder="Filter products..."
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
                <div className="max-h-56 overflow-y-auto rounded-xl border border-[var(--border-hairline)] divide-y divide-[var(--border-hairline)] bg-[var(--bg-elevated)]">
                  {manualCandidateSkus.map((sku) => {
                    const qtyVal = manualQtyBySku[sku.id] ?? '';
                    const isSupMatch = sku.supplier_id === manualSupplierId;
                    return (
                      <div key={sku.id} className="flex items-center justify-between gap-3 px-3 py-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-medium text-[var(--text-primary)]">{sku.name}</span>
                            {isSupMatch && (
                              <span className="shrink-0 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[9px] font-medium text-emerald-700 dark:text-emerald-300">
                                Linked
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[10px] text-[var(--text-muted)]">
                            Stock {sku.total_stock} {sku.base_unit} · ₹{sku.cost_price}/{sku.base_unit}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <input
                            type="number"
                            min={0}
                            step="any"
                            placeholder="0"
                            aria-label={`Order quantity for ${sku.name}`}
                            value={qtyVal}
                            onChange={(e) => {
                              const v = e.target.value;
                              setManualQtyBySku((prev) => {
                                const next = { ...prev };
                                if (!v || Number(v) <= 0) {
                                  delete next[sku.id];
                                } else {
                                  next[sku.id] = v;
                                }
                                return next;
                              });
                            }}
                            className="w-20 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2 py-1 text-right font-mono text-xs text-[var(--text-primary)] focus:outline-none"
                          />
                          <span className="text-[10px] text-[var(--text-muted)] w-10 truncate">
                            {sku.base_unit}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                  {translateUiPhrase('Order Notes (Optional)', lang)}
                </label>
                <input
                  type="text"
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="e.g. Morning priority delivery before 8 AM"
                  className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-input)] px-3 py-2 text-[var(--text-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)] shrink-0">
              <div className="font-mono text-xs text-[var(--text-secondary)]">
                {manualSelectedItems.length} items · ~₹{Math.round(manualEstimatedTotal).toLocaleString('en-IN')}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setManualOpen(false)}
                  className="rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingManual || !manualSupplierId || manualSelectedItems.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-600 cursor-pointer disabled:opacity-50"
                >
                  {savingManual ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PackagePlus className="h-3.5 w-3.5" />
                  )}
                  {translateUiPhrase('Create Restock Draft', lang)}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
