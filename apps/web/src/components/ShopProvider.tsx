'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type {
  AiModeStatus,
  McpTraceEvent,
  MorningBriefingPayload,
  RestockOrderGroup,
  VoiceCommandResponse,
} from '@torus/shared';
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

interface ShopContextValue {
  dashboard: DashboardData | null;
  loading: boolean;
  busy: boolean;
  aiStatus: AiModeStatus;
  traces: McpTraceEvent[];
  sseConnected: boolean;
  lastVoiceResponse: VoiceCommandResponse | null;
  briefing: MorningBriefingPayload | null;
  briefingLoading: boolean;
  restockGroups: RestockOrderGroup[];
  restockLoading: boolean;
  drawerOpen: boolean;
  setDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  settingsOpen: boolean;
  setSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  toast: string | null;
  showToast: (msg: string) => void;
  refreshDashboard: () => Promise<void>;
  executeVoiceTranscript: (transcript: string) => Promise<VoiceCommandResponse | null>;
  executeVoiceAudio: (audioBase64: string, mimeType: string) => Promise<VoiceCommandResponse | null>;
  handleUndo: (transactionId?: number) => Promise<void>;
  handleRunBriefing: () => Promise<MorningBriefingPayload | null>;
  handleGenerateRestock: () => Promise<RestockOrderGroup[]>;
  handleResetDemo: () => Promise<void>;
  updateAiStatus: (nextAi: AiModeStatus) => void;
}

const ShopContext = createContext<ShopContextValue | null>(null);

export function ShopProvider({ children }: { children: React.ReactNode }) {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [restockLoading, setRestockLoading] = useState(false);

  const [lastVoiceResponse, setLastVoiceResponse] = useState<VoiceCommandResponse | null>(null);
  const [briefing, setBriefing] = useState<MorningBriefingPayload | null>(null);
  const [restockGroups, setRestockGroups] = useState<RestockOrderGroup[]>([]);

  const [traces, setTraces] = useState<McpTraceEvent[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3600);
  }, []);

  const refreshDashboard = useCallback(async () => {
    try {
      const data = await fetchDashboard();
      setDashboard(data);
      if (data.traces?.length) {
        setTraces((prev) => (prev.length === 0 ? data.traces : prev));
      }
    } catch (err) {
      console.error('Failed to fetch dashboard', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshDashboard();
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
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

  const executeVoiceTranscript = useCallback(
    async (transcript: string): Promise<VoiceCommandResponse | null> => {
      setBusy(true);
      try {
        const res = await runVoiceCommand({ transcript });
        setLastVoiceResponse(res);
        if (res.briefing) {
          setBriefing(res.briefing);
          speakText(res.briefing.spoken_script, res.briefing.audio_base64);
        }
        if (res.restockGroups) {
          setRestockGroups(res.restockGroups);
        }
        await refreshDashboard();
        return res;
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [refreshDashboard, showToast]
  );

  const executeVoiceAudio = useCallback(
    async (audioBase64: string, mimeType: string): Promise<VoiceCommandResponse | null> => {
      setBusy(true);
      try {
        const res = await runVoiceCommand({ audioBase64, mimeType });
        setLastVoiceResponse(res);
        if (res.briefing) {
          setBriefing(res.briefing);
          speakText(res.briefing.spoken_script, res.briefing.audio_base64);
        }
        if (res.restockGroups) {
          setRestockGroups(res.restockGroups);
        }
        await refreshDashboard();
        return res;
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [refreshDashboard, showToast]
  );

  const handleUndo = useCallback(
    async (transactionId?: number) => {
      setBusy(true);
      try {
        const res = await undoTransaction(transactionId);
        showToast(res.summary);
        setLastVoiceResponse((prev) =>
          prev
            ? {
                ...prev,
                confirmationCard: {
                  title: 'Entry Rolled Back',
                  subtitle: res.summary,
                  confidenceFlags: [],
                  canUndo: false,
                },
              }
            : null
        );
        await refreshDashboard();
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [refreshDashboard, showToast]
  );

  const handleRunBriefing = useCallback(async () => {
    setBriefingLoading(true);
    try {
      const res = await fetchMorningBriefing();
      setBriefing(res.briefing);
      await refreshDashboard();
      return res.briefing;
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setBriefingLoading(false);
    }
  }, [refreshDashboard, showToast]);

  const handleGenerateRestock = useCallback(async () => {
    setRestockLoading(true);
    try {
      const res = await generateRestockOrders();
      setRestockGroups(res.groups);
      showToast(res.summary);
      await refreshDashboard();
      return res.groups;
    } catch (err) {
      showToast(err instanceof Error ? err.message : String(err));
      return [];
    } finally {
      setRestockLoading(false);
    }
  }, [refreshDashboard, showToast]);

  const handleResetDemo = useCallback(async () => {
    setBusy(true);
    try {
      await resetDemoData();
      setLastVoiceResponse(null);
      setBriefing(null);
      setRestockGroups([]);
      setTraces([]);
      await refreshDashboard();
      showToast('Demo data reset to clean 20-SKU Kirana baseline.');
    } finally {
      setBusy(false);
    }
  }, [refreshDashboard, showToast]);

  const updateAiStatus = useCallback(
    (nextAi: AiModeStatus) => {
      setDashboard((prev) => (prev ? { ...prev, ai: nextAi } : prev));
      showToast(
        nextAi.mode === 'live_ai'
          ? `Live AI Mode enabled (${nextAi.llmProvider})`
          : 'Switched to Zero-Key Demo Mode'
      );
    },
    [showToast]
  );

  const value = useMemo<ShopContextValue>(
    () => ({
      dashboard,
      loading,
      busy,
      aiStatus: dashboard?.ai ?? DEFAULT_AI,
      traces,
      sseConnected,
      lastVoiceResponse,
      briefing,
      briefingLoading,
      restockGroups,
      restockLoading,
      drawerOpen,
      setDrawerOpen,
      settingsOpen,
      setSettingsOpen,
      toast,
      showToast,
      refreshDashboard,
      executeVoiceTranscript,
      executeVoiceAudio,
      handleUndo,
      handleRunBriefing,
      handleGenerateRestock,
      handleResetDemo,
      updateAiStatus,
    }),
    [
      dashboard,
      loading,
      busy,
      traces,
      sseConnected,
      lastVoiceResponse,
      briefing,
      briefingLoading,
      restockGroups,
      restockLoading,
      drawerOpen,
      settingsOpen,
      toast,
      showToast,
      refreshDashboard,
      executeVoiceTranscript,
      executeVoiceAudio,
      handleUndo,
      handleRunBriefing,
      handleGenerateRestock,
      handleResetDemo,
      updateAiStatus,
    ]
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  const ctx = useContext(ShopContext);
  if (!ctx) throw new Error('useShop must be used inside ShopProvider');
  return ctx;
}
