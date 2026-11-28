'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  IndianRupee,
  Layers,
  PackageCheck,
  RefreshCw,
  Settings,
  Terminal,
  Truck,
} from 'lucide-react';
import type {
  AiModeStatus,
  McpTraceEvent,
  MorningBriefingPayload,
  RestockOrderGroup,
  VoiceCommandResponse,
} from '@torus/shared';
import { BillScannerPanel } from '@/components/BillScannerPanel';
import { GlassBoxDrawer } from '@/components/GlassBoxDrawer';
import { InventoryLedger } from '@/components/InventoryLedger';
import { MorningBriefingCard } from '@/components/MorningBriefingCard';
import { RestockPanel } from '@/components/RestockPanel';
import { SettingsModal } from '@/components/SettingsModal';
import { VoiceConsole } from '@/components/VoiceConsole';
import {
  fetchDashboard,
  fetchMorningBriefing,
  generateRestockOrders,
  resetDemoData,
  runVoiceCommand,
  speakText,
  subscribeTraceStream,
  undoTransaction,
  type DashboardData,
} from '@/lib/api';

type ActiveTab = 'counter' | 'ocr' | 'restock';

const DEFAULT_AI: AiModeStatus = {
  mode: 'zero_key_demo',
  hasSarvamKey: false,
  hasGeminiKey: false,
  hasGroqKey: false,
  sttProvider: 'Browser Web Speech API',
  ttsProvider: 'Browser SpeechSynthesis',
  ocrProvider: 'Zero-Key Demo Bill Parser',
  llmProvider: 'Deterministic Hinglish Parser',
};

export default function HomePage() {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('counter');
  const [busy, setBusy] = useState(false);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [restockLoading, setRestockLoading] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [lastResponse, setLastResponse] = useState<VoiceCommandResponse | null>(null);
  const [briefing, setBriefing] = useState<MorningBriefingPayload | null>(null);
  const [restockGroups, setRestockGroups] = useState<RestockOrderGroup[]>([]);

  const [traces, setTraces] = useState<McpTraceEvent[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3500);
  }, []);

  const refreshDashboard = useCallback(async () => {
    const data = await fetchDashboard();
    setDashboard(data);
    if (data.traces?.length) {
      setTraces((prev) => (prev.length === 0 ? data.traces : prev));
    }
  }, []);

  useEffect(() => {
    void refreshDashboard();
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, [refreshDashboard]);

  useEffect(() => {
    const unsub = subscribeTraceStream(
      (initTraces) => setTraces(initTraces),
      (trace) => {
        setTraces((prev) => {
          if (prev.some((t) => t.id === trace.id)) return prev;
          return [trace, ...prev].slice(0, 100);
        });
      },
      (connected) => setSseConnected(connected)
    );
    return unsub;
  }, []);

  const handleVoiceTranscript = async (transcript: string) => {
    setBusy(true);
    try {
      const res = await runVoiceCommand({ transcript });
      setLastResponse(res);
      if (res.briefing) {
        setBriefing(res.briefing);
        setActiveTab('counter');
        speakText(res.briefing.spoken_script, res.briefing.audio_base64);
      }
      if (res.restockGroups) {
        setRestockGroups(res.restockGroups);
        setActiveTab('restock');
      }
      await refreshDashboard();
    } catch (err) {
      showToast(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleVoiceAudio = async (audioBase64: string, mimeType: string) => {
    setBusy(true);
    try {
      const res = await runVoiceCommand({ audioBase64, mimeType });
      setLastResponse(res);
      if (res.briefing) {
        setBriefing(res.briefing);
        speakText(res.briefing.spoken_script, res.briefing.audio_base64);
      }
      if (res.restockGroups) {
        setRestockGroups(res.restockGroups);
        setActiveTab('restock');
      }
      await refreshDashboard();
    } catch (err) {
      showToast(`STT Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(false);
    }
  };

  const handleUndo = async (transactionId?: number) => {
    setBusy(true);
    try {
      const res = await undoTransaction(transactionId);
      showToast(res.summary);
      setLastResponse((prev) =>
        prev
          ? {
              ...prev,
              confirmationCard: {
                title: 'Rolled Back — Stock & Khata Restored',
                subtitle: res.summary,
                confidenceFlags: [],
                canUndo: false,
              },
            }
          : null
      );
      await refreshDashboard();
    } finally {
      setBusy(false);
    }
  };

  const handleRunBriefing = async (): Promise<MorningBriefingPayload | null> => {
    setBriefingLoading(true);
    try {
      const res = await fetchMorningBriefing();
      setBriefing(res.briefing);
      await refreshDashboard();
      return res.briefing;
    } catch (err) {
      showToast(`Briefing error: ${err instanceof Error ? err.message : String(err)}`);
      return null;
    } finally {
      setBriefingLoading(false);
    }
  };

  const handleGenerateRestock = async () => {
    setRestockLoading(true);
    try {
      const res = await generateRestockOrders();
      setRestockGroups(res.groups);
      showToast(res.summary);
      await refreshDashboard();
    } finally {
      setRestockLoading(false);
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await resetDemoData();
      setLastResponse(null);
      setBriefing(null);
      setRestockGroups([]);
      setTraces([]);
      await refreshDashboard();
      showToast('Demo data reset to fresh 20-SKU Kirana state.');
    } finally {
      setResetting(false);
    }
  };

  const aiStatus = dashboard?.ai ?? DEFAULT_AI;
  const skus = dashboard?.skus ?? [];

  const kpis = useMemo(() => {
    const expiringCount = skus.filter((s) => s.has_expiring_tomorrow).length;
    const lowStockCount = skus.filter((s) => s.is_low_stock).length;
    const deadStockCount = skus.filter((s) => s.is_dead_stock).length;
    const khataTotal = dashboard?.totalKhataOutstanding ?? 0;
    return { expiringCount, lowStockCount, deadStockCount, khataTotal };
  }, [skus, dashboard?.totalKhataOutstanding]);

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-50">
      {/* Top Minimalist Fintech Header */}
      <header className="sticky top-0 z-30 border-b border-zinc-800/80 bg-[#09090B]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <img src="/icons/icon.svg" alt="Torus KiranaOS" className="h-8 w-8 rounded-lg" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-bold tracking-tight text-zinc-50">Torus KiranaOS</h1>
                <span
                  className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${
                    aiStatus.mode === 'live_ai'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                      : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  }`}
                >
                  {aiStatus.mode === 'live_ai' ? 'LIVE AI' : 'ZERO-KEY DEMO'}
                </span>
              </div>
              <p className="hidden sm:block text-[11px] text-zinc-500">
                Voice-First Shop OS · 3 Decoupled MCP Servers (Streamable HTTP) · SQLite / D1
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-emerald-500/50 cursor-pointer"
            >
              <Terminal className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Glass Box MCP</span>
              <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300 tabular-nums">
                {traces.length}
              </span>
            </button>

            <button
              type="button"
              disabled={resetting}
              onClick={() => void handleResetDemo()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-zinc-100 cursor-pointer disabled:opacity-50"
              title="Reset Demo Data"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
              <span className="hidden md:inline">Reset Demo</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-zinc-100 cursor-pointer"
              title="AI Keys & Settings"
            >
              <Settings className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 pb-16">
        {toast && (
          <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200 flex items-center justify-between">
            <span>{toast}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="font-mono text-[10px] text-emerald-400 cursor-pointer"
            >
              DISMISS
            </button>
          </div>
        )}

        {/* Flagship Voice Counter Console */}
        <VoiceConsole
          aiStatus={aiStatus}
          busy={busy}
          lastResponse={lastResponse}
          onExecuteTranscript={handleVoiceTranscript}
          onExecuteAudio={handleVoiceAudio}
          onQuickUndo={handleUndo}
        />

        {/* Compact High-Contrast KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span>Expiring Tomorrow</span>
              <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-amber-300 tabular-nums">
              {kpis.expiringCount} <span className="text-xs font-normal text-zinc-500">SKUs</span>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span>Low Stock Alerts</span>
              <PackageCheck className="h-3.5 w-3.5 text-rose-400" />
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-rose-400 tabular-nums">
              {kpis.lowStockCount} <span className="text-xs font-normal text-zinc-500">SKUs</span>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span>30-Day Dead Stock</span>
              <Layers className="h-3.5 w-3.5 text-zinc-400" />
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-zinc-200 tabular-nums">
              {kpis.deadStockCount} <span className="text-xs font-normal text-zinc-500">SKUs</span>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800/90 bg-[#111114] px-4 py-3">
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span>Khata Outstanding</span>
              <IndianRupee className="h-3.5 w-3.5 text-violet-400" />
            </div>
            <div className="mt-1 font-mono text-xl font-bold text-violet-300 tabular-nums">
              ₹{kpis.khataTotal.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {/* Workspace Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-zinc-800/80 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab('counter')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'counter'
                ? 'bg-zinc-100 text-zinc-950'
                : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Counter, Briefing &amp; FEFO Ledger
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ocr')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'ocr'
                ? 'bg-zinc-100 text-zinc-950'
                : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            Supplier Bill OCR Scanner
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('restock');
              if (restockGroups.length === 0) void handleGenerateRestock();
            }}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              activeTab === 'restock'
                ? 'bg-zinc-100 text-zinc-950'
                : 'border border-zinc-800 bg-zinc-900/70 text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Truck className="h-3.5 w-3.5" />
            WhatsApp Restock Orders
          </button>
        </div>

        {activeTab === 'counter' && (
          <div className="space-y-5">
            <MorningBriefingCard
              briefing={briefing}
              loading={briefingLoading}
              onRunBriefing={handleRunBriefing}
              onTriggerRestock={() => {
                setActiveTab('restock');
                void handleGenerateRestock();
              }}
            />
            <InventoryLedger
              skus={skus}
              customers={dashboard?.customers ?? []}
              transactions={dashboard?.transactions ?? []}
              onUndoTransaction={handleUndo}
            />
          </div>
        )}

        {activeTab === 'ocr' && (
          <BillScannerPanel
            sampleBills={dashboard?.sampleBills ?? []}
            skus={skus}
            onCommitted={async (summary) => {
              showToast(summary);
              await refreshDashboard();
            }}
          />
        )}

        {activeTab === 'restock' && (
          <RestockPanel
            groups={restockGroups}
            loading={restockLoading}
            onGenerate={handleGenerateRestock}
          />
        )}
      </main>

      {/* Collapsible Glass Box MCP Trace Drawer */}
      <GlassBoxDrawer
        open={drawerOpen}
        connected={sseConnected}
        traces={traces}
        onClose={() => setDrawerOpen(false)}
      />

      {/* Optional Live AI Keys Settings Modal */}
      <SettingsModal
        open={settingsOpen}
        aiStatus={aiStatus}
        onClose={() => setSettingsOpen(false)}
        onUpdated={(nextAi) => {
          setDashboard((prev) => (prev ? { ...prev, ai: nextAi } : prev));
          showToast(
            nextAi.mode === 'live_ai'
              ? `Switched to Live AI Mode (${nextAi.llmProvider})`
              : 'Reverted to Zero-Key Demo Mode'
          );
        }}
      />
    </div>
  );
}
