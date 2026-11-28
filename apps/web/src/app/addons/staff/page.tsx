'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Clock3, LogIn, LogOut, Search, UserPlus, Users } from 'lucide-react';
import { useShop } from '@/components/ShopProvider';
import { addStaffMember, fetchStaff, punchStaff, type StaffBoard } from '@/lib/api';

const STAFF_ROLES = ['Counter', 'Billing', 'Stock', 'Delivery', 'Manager'];

export default function StaffAddonPage() {
  const { showToast } = useShop();
  const [board, setBoard] = useState<StaffBoard | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('Counter');
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setBoard(await fetchStaff());
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load employee log');
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const addPerson = async () => {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const next = await addStaffMember(name.trim(), role.trim() || 'Staff');
      setBoard(next);
      setName('');
      showToast(`Added ${name.trim()} (${role}) to staff roster.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not add employee');
    } finally {
      setBusy(false);
    }
  };

  const punch = async (id: number, action: 'in' | 'out') => {
    setBusy(true);
    try {
      setBoard(await punchStaff(id, action));
      showToast(action === 'in' ? 'Recorded Sign In' : 'Recorded Sign Out');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not record punch');
    } finally {
      setBusy(false);
    }
  };

  const employees = useMemo(() => board?.employees ?? [], [board?.employees]);
  const logs = useMemo(() => board?.logs ?? [], [board?.logs]);

  const onShiftCount = employees.filter((e) => e.status === 'in').length;
  const offShiftCount = employees.length - onShiftCount;

  const filteredEmployees = useMemo(() => {
    if (!search.trim()) return employees;
    const q = search.toLowerCase();
    return employees.filter(
      (e) => e.name.toLowerCase().includes(q) || e.role.toLowerCase().includes(q)
    );
  }, [employees, search]);

  return (
    <div className="space-y-6 pb-16">
      <div>
        <Link
          href="/addons"
          className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
        >
          ← Marketplace
        </Link>
        <h1 className="mt-1 text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
          Employee Shift &amp; Punch Log
        </h1>
        <p className="mt-1 text-xs text-[var(--text-secondary)]">
          Live staff headcount, role roster, and timestamped sign-in / sign-out records.
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="torus-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Total Staff</span>
            <Users className="h-3.5 w-3.5" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {employees.length}
          </div>
        </div>
        <div className="torus-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>On Shift Now</span>
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {onShiftCount}
          </div>
        </div>
        <div className="torus-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Off Shift</span>
            <LogOut className="h-3.5 w-3.5" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {offShiftCount}
          </div>
        </div>
        <div className="torus-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
            <span>Logged Punches</span>
            <Clock3 className="h-3.5 w-3.5" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {logs.length}
          </div>
        </div>
      </div>

      {/* Add Staff Member Bar */}
      <form
        className="torus-card flex flex-col gap-2.5 rounded-2xl p-4 sm:flex-row sm:items-center"
        onSubmit={(event) => {
          event.preventDefault();
          void addPerson();
        }}
      >
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Add employee name (e.g. Vikram Patil)"
          className="flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3.5 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
        />
        <select
          value={role}
          onChange={(event) => setRole(event.target.value)}
          className="sm:w-40 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
        >
          {STAFF_ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={busy || !name.trim()}
          className="torus-btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-40 cursor-pointer"
        >
          <UserPlus className="h-3.5 w-3.5" />
          Add Employee
        </button>
      </form>

      {/* Roster + Search */}
      <section className="torus-card rounded-2xl overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--border-hairline)]">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">Staff Roster</h2>
          <div className="relative sm:w-56">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or role..."
              className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] outline-none"
            />
          </div>
        </div>

        <ul className="divide-y divide-[var(--border-hairline)]">
          {filteredEmployees.map((person) => {
            const active = person.status === 'in';
            return (
              <li
                key={person.id}
                className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-xs font-bold text-[var(--text-primary)]">
                    {person.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {person.name}
                      </span>
                      <span className="rounded-md bg-[var(--bg-elevated)] border border-[var(--border-hairline)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                        {person.role}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          active
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-black/[0.05] dark:bg-white/[0.06] text-[var(--text-muted)]'
                        }`}
                      >
                        {active && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />}
                        {active ? 'On Shift' : 'Signed Out'}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                      {person.status === 'none'
                        ? 'No punches yet'
                        : `Last ${person.status === 'in' ? 'sign-in' : 'sign-out'}: ${person.last_at}`}
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={busy || active}
                    onClick={() => void punch(person.id, 'in')}
                    className="inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300 disabled:opacity-35 cursor-pointer"
                  >
                    <LogIn className="h-3.5 w-3.5" />
                    Sign In
                  </button>
                  <button
                    type="button"
                    disabled={busy || !active}
                    onClick={() => void punch(person.id, 'out')}
                    className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] disabled:opacity-35 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign Out
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* Punch Log */}
      <section className="torus-card rounded-2xl p-5">
        <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
          Recent Attendance Punches
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
              <tr>
                <th className="pb-2 font-medium">Timestamp</th>
                <th className="pb-2 font-medium">Employee</th>
                <th className="pb-2 font-medium">Role</th>
                <th className="pb-2 font-medium">Action</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr
                  key={log.id}
                  className="border-t border-[var(--border-hairline)] text-[var(--text-secondary)]"
                >
                  <td className="py-2 pr-3 font-mono text-[10px] text-[var(--text-muted)]">
                    {log.created_at}
                  </td>
                  <td className="py-2 pr-3 font-medium text-[var(--text-primary)]">{log.name}</td>
                  <td className="py-2 pr-3">{log.role}</td>
                  <td className="py-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        log.action === 'in'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-black/[0.05] dark:bg-white/[0.06] text-[var(--text-muted)]'
                      }`}
                    >
                      {log.action === 'in' ? 'Sign In' : 'Sign Out'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
