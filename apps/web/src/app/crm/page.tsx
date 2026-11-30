'use client';

import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Copy,
  Edit3,
  IndianRupee,
  Kanban,
  Mail,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_PHONE_COUNTRY_CODE,
  isCustomerInactiveOver3Months,
  isValidEmailAddress,
  parsePhoneParts,
  validateStructuredPhone,
  type CrmDeal,
  type KhataCustomer,
} from '@torus/shared';
import { useLanguage } from '@/components/LanguageProvider';
import { PageSkeleton } from '@/components/PageSkeleton';
import { SendEmailButton, SendEmailModal, type EmailSendTarget } from '@/components/SendEmailModal';
import { useShop } from '@/components/ShopProvider';
import { StructuredPhoneInput } from '@/components/StructuredPhoneInput';
import {
  archiveInactiveCustomers,
  createCrmDeal,
  createKhataCustomer,
  recordKhataPayment,
  updateCrmDealStage,
  updateKhataCustomer,
  type PaymentMethod,
} from '@/lib/api';
import { orderStatusLabel } from '@/lib/plain-labels';
import { translateUiPhrase } from '@/lib/i18n';

const DEAL_STAGES: Array<{ id: CrmDeal['stage']; label: string }> = [
  { id: 'new', label: 'New Lead' },
  { id: 'qualified', label: 'Qualified' },
  { id: 'proposal', label: 'Proposal' },
  { id: 'won', label: 'Won' },
];

function formatCustomerPhone(c: KhataCustomer): string {
  const parts = parsePhoneParts(c.phone, c.phone_country_code, c.phone_number);
  if (!parts.localNumber) return c.phone || 'No phone';
  return `${parts.countryCode} ${parts.localNumber}`;
}

export default function CustomersPage() {
  const { dashboard, loading, refreshDashboard, showToast, handleUndo } = useShop();
  const { lang } = useLanguage();
  const customers = dashboard?.customers ?? [];
  const transactions = dashboard?.transactions ?? [];
  const invoices = dashboard?.invoices ?? [];
  const salesOrders = dashboard?.salesOrders ?? [];
  const deals = dashboard?.deals ?? [];

  const [crmView, setCrmView] = useState<'customers' | 'pipeline'>('customers');
  const [archiveFilter, setArchiveFilter] = useState<'active' | 'archived' | 'all'>('active');
  const [archivingInactive, setArchivingInactive] = useState(false);
  const [togglingArchive, setTogglingArchive] = useState(false);
  const [detailTab, setDetailTab] = useState<'invoices' | 'orders' | 'activity'>('invoices');
  const [emailTarget, setEmailTarget] = useState<EmailSendTarget | null>(null);
  const [dealModalOpen, setDealModalOpen] = useState(false);
  const [dealTitle, setDealTitle] = useState('');
  const [dealCustomer, setDealCustomer] = useState('');
  const [dealRev, setDealRev] = useState('5000');
  const [dealPriority, setDealPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [creatingDeal, setCreatingDeal] = useState(false);

  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI');
  const [payBusy, setPayBusy] = useState(false);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCountryCode, setNewCountryCode] = useState(DEFAULT_PHONE_COUNTRY_CODE);
  const [newPhone, setNewPhone] = useState('');
  const [newPhoneError, setNewPhoneError] = useState<string | null>(null);
  const [newEmail, setNewEmail] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newGstin, setNewGstin] = useState('');
  const [newLimit, setNewLimit] = useState('3000');
  const [creating, setCreating] = useState(false);

  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCountryCode, setEditCountryCode] = useState(DEFAULT_PHONE_COUNTRY_CODE);
  const [editPhone, setEditPhone] = useState('');
  const [editPhoneError, setEditPhoneError] = useState<string | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editGstin, setEditGstin] = useState('');
  const [editLimit, setEditLimit] = useState('3000');
  const [savingEdit, setSavingEdit] = useState(false);

  const activeCustomers = useMemo(() => customers.filter((c) => !c.archived), [customers]);
  const archivedCustomers = useMemo(() => customers.filter((c) => Boolean(c.archived)), [customers]);

  const statusFilteredCustomers = useMemo(() => {
    if (archiveFilter === 'active') return activeCustomers;
    if (archiveFilter === 'archived') return archivedCustomers;
    return customers;
  }, [archiveFilter, activeCustomers, archivedCustomers, customers]);

  const filteredCustomers = useMemo(() => {
    if (!search.trim()) return statusFilteredCustomers;
    const q = search.toLowerCase();
    return statusFilteredCustomers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.gstin || '').toLowerCase().includes(q) ||
        c.aliases.some((a) => a.toLowerCase().includes(q))
    );
  }, [statusFilteredCustomers, search]);

  const activeCustomer = useMemo(() => {
    if (selectedId) {
      const hit = statusFilteredCustomers.find((c) => c.id === selectedId);
      if (hit) return hit;
    }
    return filteredCustomers[0] ?? statusFilteredCustomers[0] ?? null;
  }, [statusFilteredCustomers, filteredCustomers, selectedId]);

  const customerTxs = useMemo(() => {
    if (!activeCustomer) return [];
    return transactions.filter((t) => t.customer_id === activeCustomer.id);
  }, [transactions, activeCustomer]);

  const customerInvoices = useMemo(() => {
    if (!activeCustomer) return [];
    return invoices.filter(
      (inv) =>
        inv.customer_id === activeCustomer.id ||
        inv.customer_name.toLowerCase() === activeCustomer.name.toLowerCase()
    );
  }, [invoices, activeCustomer]);

  const customerOrders = useMemo(() => {
    if (!activeCustomer) return [];
    return salesOrders.filter(
      (ord) =>
        ord.customer_id === activeCustomer.id ||
        ord.customer_name.toLowerCase() === activeCustomer.name.toLowerCase()
    );
  }, [salesOrders, activeCustomer]);

  const totals = useMemo(() => {
    const outstanding = customers.reduce((s, c) => s + c.khata_balance, 0);
    const totalLimit = customers.reduce((s, c) => s + c.credit_limit, 0);
    const usedPct = totalLimit > 0 ? Math.round((outstanding / totalLimit) * 100) : 0;
    return { outstanding, totalLimit, usedPct };
  }, [customers]);

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) return;

    setPayBusy(true);
    try {
      const res = await recordKhataPayment({
        customer_name: activeCustomer.name,
        amount: amt,
        payment_method: payMethod,
        note: payNote.trim() || `Paid via ${payMethod}`,
      });
      setPayAmount('');
      setPayNote('');
      showToast(res.summary);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    } finally {
      setPayBusy(false);
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const phoneCheck = validateStructuredPhone(newCountryCode, newPhone, { required: true });
    if (!phoneCheck.ok) {
      setNewPhoneError(phoneCheck.error);
      return;
    }
    setNewPhoneError(null);
    setCreating(true);
    try {
      const res = await createKhataCustomer({
        name: newName.trim(),
        phone: phoneCheck.phone,
        phone_country_code: phoneCheck.countryCode,
        phone_number: phoneCheck.localNumber,
        email: newEmail.trim(),
        address: newAddress.trim(),
        gstin: newGstin.trim().toUpperCase(),
        credit_limit: Number(newLimit) || 3000,
      });
      setSelectedId(res.customer.id);
      setNewName('');
      setNewCountryCode(DEFAULT_PHONE_COUNTRY_CODE);
      setNewPhone('');
      setNewPhoneError(null);
      setNewEmail('');
      setNewAddress('');
      setNewGstin('');
      setNewLimit('3000');
      setAddModalOpen(false);
      showToast(`Added ${res.customer.name} to Customers.`);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(false);
    }
  };

  const openEditCustomer = () => {
    if (!activeCustomer) return;
    const phoneParts = parsePhoneParts(
      activeCustomer.phone,
      activeCustomer.phone_country_code,
      activeCustomer.phone_number
    );
    setEditName(activeCustomer.name);
    setEditCountryCode(phoneParts.countryCode);
    setEditPhone(phoneParts.localNumber);
    setEditPhoneError(null);
    setEditEmail(activeCustomer.email || '');
    setEditAddress(activeCustomer.address || '');
    setEditGstin(activeCustomer.gstin || '');
    setEditLimit(String(activeCustomer.credit_limit || 3000));
    setEditModalOpen(true);
  };

  const handleSaveEditCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCustomer || !editName.trim()) return;
    const phoneCheck = validateStructuredPhone(editCountryCode, editPhone, { required: true });
    if (!phoneCheck.ok) {
      setEditPhoneError(phoneCheck.error);
      return;
    }
    setEditPhoneError(null);
    setSavingEdit(true);
    try {
      const res = await updateKhataCustomer(activeCustomer.id, {
        name: editName.trim(),
        phone: phoneCheck.phone,
        phone_country_code: phoneCheck.countryCode,
        phone_number: phoneCheck.localNumber,
        email: editEmail.trim(),
        address: editAddress.trim(),
        gstin: editGstin.trim().toUpperCase(),
        credit_limit: Math.max(0, Number(editLimit) || 0),
      });
      setEditModalOpen(false);
      showToast(res.summary || `Updated ${res.customer.name}`);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleArchiveInactive = async () => {
    setArchivingInactive(true);
    try {
      const res = await archiveInactiveCustomers();
      showToast(res.summary);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    } finally {
      setArchivingInactive(false);
    }
  };

  const handleToggleCustomerArchive = async (customer: KhataCustomer, archived: boolean) => {
    setTogglingArchive(true);
    try {
      const res = await updateKhataCustomer(customer.id, { archived });
      showToast(
        archived
          ? `${customer.name} archived`
          : `${customer.name} restored to active customers`
      );
      if (!archived) setArchiveFilter('active');
      await refreshDashboard({ broadcast: true });
      if (res.customer) setSelectedId(res.customer.id);
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
    } finally {
      setTogglingArchive(false);
    }
  };

  const handleMoveDeal = async (deal: CrmDeal, dir: -1 | 1) => {
    const idx = DEAL_STAGES.findIndex((s) => s.id === deal.stage);
    const next = DEAL_STAGES[idx + dir];
    if (!next) return;
    try {
      await updateCrmDealStage(deal.id, next.id);
      showToast(`Moved "${deal.title}" → ${next.label}`);
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to move deal');
    }
  };

  const handleCreateDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dealTitle.trim()) return;
    setCreatingDeal(true);
    try {
      await createCrmDeal({
        title: dealTitle.trim(),
        customer_name: dealCustomer.trim() || customers[0]?.name || 'New Lead',
        stage: 'new',
        expected_revenue: Number(dealRev) || 0,
        priority: dealPriority,
      });
      setDealModalOpen(false);
      setDealTitle('');
      setDealCustomer('');
      setDealRev('5000');
      showToast('Added opportunity to CRM pipeline.');
      await refreshDashboard({ broadcast: true });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create deal');
    } finally {
      setCreatingDeal(false);
    }
  };

  const copyPhone = async (phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 1500);
    } catch {
      // ignore
    }
  };

  if (loading && !dashboard) {
    return <PageSkeleton titleWidth="w-52" cards={3} rows={6} />;
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">
            Customers &amp; Credit
          </h1>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Manage regular customer accounts, contact details, and balance payments
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setCrmView('customers')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                crmView === 'customers' ? 'bg-[var(--bg-active-nav)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Customers
            </button>
            <button
              type="button"
              onClick={() => setCrmView('pipeline')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                crmView === 'pipeline' ? 'bg-[var(--bg-active-nav)] text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" />
              Deals Pipeline ({deals.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => (crmView === 'pipeline' ? setDealModalOpen(true) : setAddModalOpen(true))}
            className="inline-flex items-center gap-1.5 rounded-lg torus-btn-primary px-3 py-1.5 text-xs font-semibold  transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            {crmView === 'pipeline' ? 'New Deal' : 'Add Customer'}
          </button>
        </div>
      </div>

      {crmView === 'pipeline' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {DEAL_STAGES.map((stage, sIdx) => {
            const stageDeals = deals.filter((d) => d.stage === stage.id);
            const stageValue = stageDeals.reduce((s, d) => s + d.expected_revenue, 0);
            return (
              <div
                key={stage.id}
                className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden"
              >
                <div className="flex items-center justify-between px-3.5 py-3 border-b border-[var(--border-hairline)]">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">
                    {stage.label}{' '}
                    <span className="font-mono text-[var(--text-muted)]">({stageDeals.length})</span>
                  </span>
                  <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                    ₹{stageValue.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="p-2.5 space-y-2.5 min-h-[220px]">
                  {stageDeals.map((deal) => (
                    <div
                      key={deal.id}
                      className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 space-y-2"
                    >
                      <div className="text-xs font-medium text-[var(--text-primary)] leading-snug">
                        {deal.title}
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">{deal.customer_name}</div>
                      <div className="flex items-center justify-between font-mono text-xs tabular-nums">
                        <span className="text-[var(--text-primary)] font-semibold">
                          ₹{deal.expected_revenue.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)]">{deal.probability}%</span>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-[var(--border-hairline)]">
                        <span
                          className={`font-mono text-[10px] uppercase ${
                            deal.priority === 'high'
                              ? 'text-amber-700 dark:text-amber-300'
                              : deal.priority === 'medium'
                                ? 'text-[var(--text-secondary)]'
                                : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {deal.priority}
                        </span>
                        <div className="flex items-center gap-1">
                          {sIdx > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleMoveDeal(deal, -1)}
                              className="rounded p-1 text-[var(--text-secondary)] hover:opacity-90/[0.08] hover:text-[var(--text-primary)] cursor-pointer"
                              title="Move back"
                            >
                              <ArrowLeft className="h-3 w-3" />
                            </button>
                          )}
                          {sIdx < DEAL_STAGES.length - 1 && (
                            <button
                              type="button"
                              onClick={() => void handleMoveDeal(deal, 1)}
                              className="rounded p-1 text-[var(--text-secondary)] hover:opacity-90/[0.08] hover:text-emerald-700 dark:text-emerald-300 cursor-pointer"
                              title="Advance stage"
                            >
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)]">
        <div className="p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Khata Receivables</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
            ₹{totals.outstanding.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Customer Accounts</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
            {activeCustomers.length}{' '}
            <span className="text-xs font-normal text-[var(--text-muted)]">
              {translateUiPhrase('Active', lang)} · {archivedCustomers.length} {translateUiPhrase('Archived', lang)}
            </span>
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Credit Used</div>
          <div className="mt-1 font-mono text-lg font-semibold text-[var(--text-primary)] tabular-nums">
            {totals.usedPct}%{' '}
            <span className="text-xs font-normal text-[var(--text-muted)]">
              of ₹{totals.totalLimit.toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      {/* Master-Detail CRM Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Directory */}
        <div className="lg:col-span-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="p-3 border-b border-[var(--border-hairline)] space-y-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer, address, phone..."
                className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5"
                role="tablist"
                aria-label="Customer status filter"
              >
                {(
                  [
                    { id: 'active' as const, label: translateUiPhrase('Active', lang), count: activeCustomers.length },
                    { id: 'archived' as const, label: translateUiPhrase('Archived', lang), count: archivedCustomers.length },
                    { id: 'all' as const, label: 'All', count: customers.length },
                  ]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={archiveFilter === tab.id}
                    onClick={() => setArchiveFilter(tab.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      archiveFilter === tab.id
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={archivingInactive}
                onClick={() => void handleArchiveInactive()}
                title={translateUiPhrase('Inactive >3 months · ₹0 balance', lang)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] disabled:opacity-50 cursor-pointer"
              >
                <Archive className="h-3 w-3" />
                <span>{translateUiPhrase('Archive Inactive', lang)}</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-[var(--border-hairline)] max-h-[560px] overflow-y-auto">
            {filteredCustomers.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                {archiveFilter === 'archived'
                  ? translateUiPhrase('No archived customers yet.', lang)
                  : 'No customers match your filter.'}
              </div>
            ) : (
              filteredCustomers.map((c) => {
              const selected = activeCustomer?.id === c.id;
              const util = Math.min(
                100,
                Math.round((c.khata_balance / Math.max(1, c.credit_limit)) * 100)
              );
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full px-4 py-3.5 text-left transition-colors cursor-pointer ${
                    selected ? 'bg-[var(--bg-hover)]' : 'hover:opacity-90/[0.025]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-semibold text-[var(--text-primary)]">{c.name}</span>
                        {c.archived && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                            {translateUiPhrase('Archived', lang)}
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)] truncate">{c.address}</div>
                    </div>
                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <div className="text-xs font-semibold text-[var(--text-primary)]">
                        ₹{c.khata_balance.toLocaleString('en-IN')}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        / ₹{c.credit_limit.toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                  <div className="mt-2 h-1 w-full rounded-full bg-[var(--bg-hover)] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${util > 75 ? 'bg-amber-400' : 'bg-zinc-400'}`}
                      style={{ width: `${util}%` }}
                    />
                  </div>
                </button>
              );
            }))}
          </div>
        </div>

        {/* Right Customer Detail Panel */}
        <div className="lg:col-span-7 space-y-5">
          {!activeCustomer ? (
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center text-xs text-[var(--text-muted)]">
              Select a customer from the directory to inspect their account.
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold text-[var(--text-primary)]">{activeCustomer.name}</h2>
                      {activeCustomer.archived && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                          <Archive className="h-3 w-3" />
                          {translateUiPhrase('Archived', lang)}
                        </span>
                      )}
                    </div>
                    {activeCustomer.archived && (
                      <div className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                        {isCustomerInactiveOver3Months(activeCustomer.last_transaction_at, null)
                          ? translateUiPhrase('Inactive >3 months · ₹0 balance', lang)
                          : translateUiPhrase('Closed by the shop', lang)}
                      </div>
                    )}
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1.5 font-mono">
                        <Phone className="h-3 w-3 text-[var(--text-muted)]" />
                        {formatCustomerPhone(activeCustomer)}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Mail className="h-3 w-3 text-[var(--text-muted)]" />
                        {activeCustomer.email ? (
                          <span>{activeCustomer.email}</span>
                        ) : (
                          <button
                            type="button"
                            onClick={openEditCustomer}
                            className="text-[var(--text-muted)] hover:text-[var(--text-primary)] underline decoration-dotted cursor-pointer"
                          >
                            Add email
                          </button>
                        )}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3 w-3 text-[var(--text-muted)]" />
                        {activeCustomer.address || 'No address'}
                      </span>
                      {activeCustomer.gstin && (
                        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-700 dark:text-emerald-400">
                          <Building2 className="h-3 w-3" />
                          GSTIN: {activeCustomer.gstin}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {activeCustomer.archived ? (
                      <button
                        type="button"
                        disabled={togglingArchive}
                        onClick={() => void handleToggleCustomerArchive(activeCustomer, false)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-50 cursor-pointer"
                      >
                        <ArchiveRestore className="h-3.5 w-3.5" />
                        {translateUiPhrase('Unarchive', lang)}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={togglingArchive}
                        title={
                          activeCustomer.khata_balance > 0
                            ? translateUiPhrase('Settle the balance before closing this account', lang)
                            : translateUiPhrase('Close this account. They can be brought back later.', lang)
                        }
                        onClick={() => {
                          if (activeCustomer.khata_balance > 0) {
                            showToast(
                              `Clear ₹${activeCustomer.khata_balance.toLocaleString('en-IN')} on ${activeCustomer.name} before closing the account`
                            );
                            return;
                          }
                          void handleToggleCustomerArchive(activeCustomer, true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-50 cursor-pointer"
                      >
                        <Archive className="h-3.5 w-3.5" />
                        {translateUiPhrase('Close account', lang)}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={openEditCustomer}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void copyPhone(activeCustomer.phone)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                    >
                      {copiedPhone ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                          Copy
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Balance Strip */}
                <div className="grid grid-cols-3 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] divide-x divide-[var(--border-hairline)]">
                  <div className="p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      Balance Due
                    </div>
                    <div className="mt-1 font-mono text-base font-semibold text-[var(--text-primary)] tabular-nums">
                      ₹{activeCustomer.khata_balance.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      Credit Limit
                    </div>
                    <div className="mt-1 font-mono text-base font-medium text-[var(--text-secondary)] tabular-nums">
                      ₹{activeCustomer.credit_limit.toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div className="p-3">
                    <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                      Available
                    </div>
                    <div className="mt-1 font-mono text-base font-medium text-emerald-700 dark:text-emerald-400 tabular-nums">
                      ₹
                      {Math.max(
                        0,
                        activeCustomer.credit_limit - activeCustomer.khata_balance
                      ).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                {/* Record Payment Form */}
                <form
                  onSubmit={handleRecordPayment}
                  className="pt-3 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                >
                  <div className="relative sm:w-36">
                    <IndianRupee className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="number"
                      min={1}
                      step="any"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder="Amount"
                      className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] pl-8 pr-3 py-2 font-mono text-xs text-[var(--text-primary)] placeholder-zinc-600 focus:border-[var(--border-strong)] focus:outline-none"
                    />
                  </div>
                  <select
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                    aria-label="Payment method"
                    className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-2.5 py-2 text-xs text-[var(--text-primary)] focus:outline-none cursor-pointer shrink-0"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Cash">Cash</option>
                    <option value="Card">Card</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                  <input
                    type="text"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder="Payment note (optional)"
                    className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder-zinc-600 focus:border-[var(--border-strong)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={payBusy || !payAmount}
                    className="rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-40 cursor-pointer shrink-0"
                  >
                    {payBusy ? 'Recording...' : 'Record Payment'}
                  </button>
                </form>
              </div>

              {/* Customer Invoices, Sales Orders & Activity */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] overflow-hidden">
                <div className="px-4 py-2.5 border-b border-[var(--border-hairline)] flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-0.5">
                    {[
                      { id: 'invoices' as const, label: `Invoices (${customerInvoices.length})` },
                      { id: 'orders' as const, label: `Orders (${customerOrders.length})` },
                      { id: 'activity' as const, label: `Account Activity (${customerTxs.length})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setDetailTab(tab.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                          detailTab === tab.id
                            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  {!isValidEmailAddress(activeCustomer.email) && (
                    <button
                      type="button"
                      onClick={openEditCustomer}
                      className="text-[11px] text-amber-700 dark:text-amber-300 hover:underline cursor-pointer"
                    >
                      + Add customer email to enable Send to Email
                    </button>
                  )}
                </div>

                {detailTab === 'invoices' ? (
                  customerInvoices.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                      No GST invoices for {activeCustomer.name}.
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--border-hairline)]">
                      {customerInvoices.map((inv) => (
                        <div
                          key={inv.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-[var(--text-primary)]">
                                {inv.invoice_number}
                              </span>
                              <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                                {inv.status}
                              </span>
                            </div>
                            <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                              Due {inv.due_date} · {inv.items.length} item(s)
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                              ₹{inv.total_amount.toLocaleString('en-IN')}
                            </span>
                            <SendEmailButton
                              recipientEmail={activeCustomer.email}
                              customerName={activeCustomer.name}
                              onClick={() =>
                                setEmailTarget({
                                  kind: 'invoice',
                                  id: inv.id,
                                  docLabel: inv.invoice_number,
                                  customerName: activeCustomer.name,
                                  recipientEmail: activeCustomer.email,
                                  amount: inv.total_amount,
                                  summary: `${inv.items.length} item(s) · Due ${inv.due_date}`,
                                })
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : detailTab === 'orders' ? (
                  customerOrders.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                      No sales orders for {activeCustomer.name}.
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--border-hairline)]">
                      {customerOrders.map((ord) => (
                        <div
                          key={ord.id}
                          className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-[var(--text-primary)]">
                                {ord.order_number}
                              </span>
                              <span className="font-mono text-[10px] uppercase text-[var(--text-muted)]">
                                {orderStatusLabel(ord.status)}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-[var(--text-secondary)] truncate">
                              {ord.items.map((it) => `${it.qty}× ${it.sku_name}`).join(', ')}
                            </div>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                              ₹{ord.total_amount.toLocaleString('en-IN')}
                            </span>
                            <SendEmailButton
                              recipientEmail={activeCustomer.email}
                              customerName={activeCustomer.name}
                              onClick={() =>
                                setEmailTarget({
                                  kind: 'sales_order',
                                  id: ord.id,
                                  docLabel: ord.order_number,
                                  customerName: activeCustomer.name,
                                  recipientEmail: activeCustomer.email,
                                  amount: ord.total_amount,
                                  summary: ord.items
                                    .map((it) => `${it.qty} ${it.unit} × ${it.sku_name}`)
                                    .join(', '),
                                })
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : customerTxs.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[var(--text-muted)]">
                    No recent entries for {activeCustomer.name}.
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-hairline)]">
                    {customerTxs.map((tx) => (
                      <div
                        key={tx.id}
                        className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs ${
                          tx.undone ? 'opacity-45' : ''
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-mono text-[10px] uppercase ${
                                tx.tx_type === 'khata_payment'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {tx.tx_type === 'khata_payment' ? 'Payment' : 'Credit Sale'}
                            </span>
                            <span className="font-mono text-[10px] text-zinc-600">
                              {tx.created_at}
                            </span>
                          </div>
                          <p className={`mt-0.5 text-[var(--text-primary)] ${tx.undone ? 'line-through' : ''}`}>
                            {tx.summary}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums">
                          <span
                            className={
                              tx.tx_type === 'khata_payment'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-[var(--text-primary)]'
                            }
                          >
                            {tx.tx_type === 'khata_payment' ? '-' : '+'}₹{tx.total_amount}
                          </span>
                          {!tx.undone && tx.tx_type.startsWith('sale_') && (
                            <SendEmailButton
                              recipientEmail={activeCustomer.email}
                              customerName={activeCustomer.name}
                              onClick={() =>
                                setEmailTarget({
                                  kind: 'transaction',
                                  id: tx.id,
                                  docLabel: `Sale #${tx.id}`,
                                  customerName: activeCustomer.name,
                                  recipientEmail: activeCustomer.email,
                                  amount: tx.total_amount,
                                  summary: tx.summary,
                                })
                              }
                            />
                          )}
                          {!tx.undone && (
                            <button
                              type="button"
                              onClick={() => void handleUndo(tx.id)}
                              className="rounded-md p-1 text-[var(--text-muted)] hover:opacity-90/[0.06] hover:text-rose-700 dark:text-rose-300 cursor-pointer"
                              title="Undo entry"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
        </>
      )}

      {/* New CRM Deal Modal */}
      {dealModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-[2px] overflow-y-auto">
          <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">New Opportunity</h2>
              <button
                type="button"
                onClick={() => setDealModalOpen(false)}
                className="rounded-md p-1 text-[var(--text-secondary)] hover:opacity-90/[0.06] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateDeal} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Opportunity Title</label>
                <input
                  type="text"
                  required
                  value={dealTitle}
                  onChange={(e) => setDealTitle(e.target.value)}
                  placeholder="e.g. Monthly Apartment Bulk Supply"
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Customer / Account</label>
                <input
                  type="text"
                  value={dealCustomer}
                  onChange={(e) => setDealCustomer(e.target.value)}
                  placeholder="e.g. Sharma ji"
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Expected Revenue (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={dealRev}
                    onChange={(e) => setDealRev(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Priority</label>
                  <select
                    value={dealPriority}
                    onChange={(e) => setDealPriority(e.target.value as 'low' | 'medium' | 'high')}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => setDealModalOpen(false)}
                  className="rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs text-[var(--text-secondary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingDeal}
                  className="rounded-lg torus-btn-primary px-3.5 py-1.5 text-xs font-semibold  cursor-pointer"
                >
                  {creatingDeal ? 'Adding...' : 'Add Deal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Customer Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">New Customer Account</h2>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="rounded-md p-1 text-[var(--text-secondary)] hover:opacity-90/[0.06] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleAddCustomer} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Rajesh Verma"
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder-zinc-600 focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <StructuredPhoneInput
                    id="new-customer-phone"
                    label="Contact Number"
                    required
                    countryCode={newCountryCode}
                    phoneNumber={newPhone}
                    onCountryCodeChange={(code) => {
                      setNewCountryCode(code);
                      setNewPhoneError(null);
                    }}
                    onPhoneNumberChange={(digits) => {
                      setNewPhone(digits);
                      setNewPhoneError(null);
                    }}
                    error={newPhoneError}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Email ID
                  </label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="rajesh@email.com"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder-zinc-600 focus:border-[var(--border-strong)] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Address</label>
                <input
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Flat 405, Block C"
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder-zinc-600 focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Credit Limit (₹)
                  </label>
                  <input
                    type="number"
                    min={500}
                    value={newLimit}
                    onChange={(e) => setNewLimit(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Customer GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={15}
                    value={newGstin}
                    onChange={(e) => setNewGstin(e.target.value.toUpperCase())}
                    placeholder="27AABCU9603R1ZM"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs font-mono uppercase text-[var(--text-primary)] placeholder-zinc-600 focus:border-[var(--border-strong)] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:opacity-90/[0.04] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="rounded-lg torus-btn-primary px-3.5 py-1.5 text-xs font-semibold  cursor-pointer disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Customer Modal */}
      {editModalOpen && activeCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] shadow-2xl">
            <div className="flex items-center justify-between border-b border-[var(--border-hairline)] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">Edit Customer Details</h2>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="rounded-md p-1 text-[var(--text-secondary)] hover:opacity-90/[0.06] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEditCustomer} className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <StructuredPhoneInput
                    id="edit-customer-phone"
                    label="Phone"
                    required
                    countryCode={editCountryCode}
                    phoneNumber={editPhone}
                    onCountryCodeChange={(code) => {
                      setEditCountryCode(code);
                      setEditPhoneError(null);
                    }}
                    onPhoneNumberChange={(digits) => {
                      setEditPhone(digits);
                      setEditPhoneError(null);
                    }}
                    error={editPhoneError}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Email ID</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="customer@email.com"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Address</label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Credit Limit (₹)</label>
                  <input
                    type="number"
                    min={500}
                    value={editLimit}
                    onChange={(e) => setEditLimit(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs font-mono text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">GSTIN (Optional)</label>
                  <input
                    type="text"
                    maxLength={15}
                    value={editGstin}
                    onChange={(e) => setEditGstin(e.target.value.toUpperCase())}
                    placeholder="27AABCU9603R1ZM"
                    className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs font-mono uppercase text-[var(--text-primary)] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-hairline)]">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="rounded-lg border border-[var(--border-hairline)] px-3 py-1.5 text-xs text-[var(--text-secondary)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-lg torus-btn-primary px-3.5 py-1.5 text-xs font-semibold  cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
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
