'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useShop } from '@/components/ShopProvider';
import { addStaffMember, fetchStaff, punchStaff, type StaffBoard } from '@/lib/api';

export default function StaffAddonPage() {
  const { showToast } = useShop();
  const [board, setBoard] = useState<StaffBoard | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('Counter');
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
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not record punch');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      <div>
        <Link href="/addons" className="text-[11px] uppercase tracking-[0.08em] text-zinc-500 hover:text-zinc-300">
          Marketplace
        </Link>
        <h1 className="mt-1 text-xl font-semibold tracking-[-0.02em] text-zinc-100">Employee Log</h1>
        <p className="mt-1 text-xs text-zinc-500">Who signed in, who signed out, and when.</p>
      </div>

      <form
        className="flex flex-col gap-2 rounded-2xl border border-white/[0.07] bg-[#121216] p-4 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          void addPerson();
        }}
      >
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Employee name"
          className="flex-1 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-zinc-100 outline-none"
        />
        <input
          value={role}
          onChange={(event) => setRole(event.target.value)}
          placeholder="Role"
          className="sm:w-40 rounded-lg border border-white/10 bg-black/20 px-3 py-2 text-sm text-zinc-100 outline-none"
        />
        <button
          type="submit"
          disabled={busy || !name.trim()}
          className="rounded-lg bg-zinc-100 px-3 py-2 text-xs font-semibold text-zinc-950 disabled:opacity-50 cursor-pointer"
        >
          Add employee
        </button>
      </form>

      <section className="rounded-2xl border border-white/[0.07] bg-[#121216] p-4">
        <ul className="divide-y divide-white/[0.05]">
          {(board?.employees ?? []).map((person) => (
            <li key={person.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-sm text-zinc-100">
                  {person.name}
                  <span className="ml-2 text-xs text-zinc-500">{person.role}</span>
                </div>
                <div className="mt-1 text-[11px] text-zinc-500">
                  {person.status === 'none'
                    ? 'No punches yet'
                    : `${person.status === 'in' ? 'Signed in' : 'Signed out'} · ${person.last_at}`}
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy || person.status === 'in'}
                  onClick={() => void punch(person.id, 'in')}
                  className="rounded-md bg-emerald-500/15 px-2.5 py-1 text-[11px] text-emerald-200 disabled:opacity-40 cursor-pointer"
                >
                  Sign in
                </button>
                <button
                  type="button"
                  disabled={busy || person.status !== 'in'}
                  onClick={() => void punch(person.id, 'out')}
                  className="rounded-md bg-white/5 px-2.5 py-1 text-[11px] text-zinc-300 disabled:opacity-40 cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl border border-white/[0.07] bg-[#121216] p-4">
        <h2 className="mb-3 text-sm font-medium text-zinc-200">Log</h2>
        <table className="w-full text-left text-xs">
          <thead className="text-[10px] uppercase tracking-wide text-zinc-500">
            <tr>
              <th className="pb-2 font-medium">When</th>
              <th className="pb-2 font-medium">Name</th>
              <th className="pb-2 font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {(board?.logs ?? []).map((log) => (
              <tr key={log.id} className="border-t border-white/[0.04] text-zinc-300">
                <td className="py-2 pr-3 font-mono text-[10px] text-zinc-500">{log.created_at}</td>
                <td className="py-2 pr-3">{log.name}</td>
                <td className="py-2">{log.action === 'in' ? 'Sign in' : 'Sign out'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
