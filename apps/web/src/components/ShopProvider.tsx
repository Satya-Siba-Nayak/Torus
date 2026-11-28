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
  RestockOrderGroup,
  ShopProfile,
  VoiceCommandResponse,
} from '@torus/shared';
import {
  deleteKhataCustomer,
  fetchDashboard,
  generateRestockOrders,
  resetDemoData,
  runVoiceCommand,
  saveShopProfile,
  speakText,
  subscribeTraceStream,
  undoTransaction,
  updateKhataCustomer,
  type DashboardData,
} from '@/lib/api';

const DEFAULT_SHOP_PROFILE: ShopProfile = {
  shopName: 'Torus Retail Mart',
  gstin: '',
  address: '',
  phone: '',
  email: '',
  stateName: 'Maharashtra (27)',
};

const DEFAULT_AI: AiModeStatus = {
  mode: 'zero_key_demo',
  hasSarvamKey: false,
  hasGeminiKey: false,
  hasGroqKey: false,
  hasOpenRouterKey: false,
  sttProvider: 'Browser Web Speech API',
  ttsProvider: 'Browser SpeechSynthesis',
  ocrProvider: 'Demo Bill Parser',
  llmProvider: 'Built-in Fast Engine',
};

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  response?: VoiceCommandResponse;
  isError?: boolean;
}

interface ShopContextValue {
  dashboard: DashboardData | null;
  loading: boolean;
  busy: boolean;
  aiStatus: AiModeStatus;
  shopProfile: ShopProfile;
  traces: McpTraceEvent[];
  sseConnected: boolean;
  messages: ChatMessage[];
  clearMessages: () => void;
  restockGroups: RestockOrderGroup[];
  restockLoading: boolean;
  drawerOpen: boolean;
  setDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  settingsOpen: boolean;
  setSettingsOpen: React.Dispatch<React.SetStateAction<boolean>>;
  activeSpotlight: VoiceCommandResponse | null;
  setActiveSpotlight: React.Dispatch<React.SetStateAction<VoiceCommandResponse | null>>;
  toast: string | null;
  showToast: (msg: string) => void;
  refreshDashboard: () => Promise<void>;
  sendChatCommand: (transcript: string) => Promise<VoiceCommandResponse | null>;
  sendAudioCommand: (audioBase64: string, mimeType: string) => Promise<VoiceCommandResponse | null>;
  handleUndo: (transactionId?: number) => Promise<void>;
  handleUpdateCustomer: (
    id: number,
    patch: {
      name?: string;
      phone?: string;
      email?: string;
      address?: string;
      gstin?: string;
      credit_limit?: number;
    }
  ) => Promise<void>;
  handleDeleteCustomer: (id: number) => Promise<void>;
  handleSaveShopProfile: (profile: ShopProfile) => Promise<void>;
  handleGenerateRestock: () => Promise<RestockOrderGroup[]>;
  handleResetDemo: () => Promise<void>;
  updateAiStatus: (nextAi: AiModeStatus) => void;
}

const ShopContext = createContext<ShopContextValue | null>(null);

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ShopProvider({ children }: { children: React.ReactNode }) {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [restockLoading, setRestockLoading] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [restockGroups, setRestockGroups] = useState<RestockOrderGroup[]>([]);

  const [traces, setTraces] = useState<McpTraceEvent[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeSpotlight, setActiveSpotlight] = useState<VoiceCommandResponse | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const shouldShowSpotlight = (res: VoiceCommandResponse) =>
    res.intent === 'sale' ||
    res.intent === 'khata_payment' ||
    res.intent === 'undo' ||
    res.intent === 'create_customer' ||
    res.intent === 'restock';

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3500);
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

  const clearMessages = useCallback(() => {
    setMessages([]);
  }, []);

  const sendChatCommand = useCallback(
    async (transcript: string): Promise<VoiceCommandResponse | null> => {
      const clean = transcript.trim();
      if (!clean) return null;

      const userMsg: ChatMessage = {
        id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: clean,
        timestamp: nowTimeLabel(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setBusy(true);

      try {
        const res = await runVoiceCommand({ transcript: clean });
        if (res.restockGroups) {
          setRestockGroups(res.restockGroups);
        }
        if (res.briefing) {
          speakText(res.briefing.spoken_script, res.briefing.audio_base64);
        }
        const assistantMsg: ChatMessage = {
          id: `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          role: 'assistant',
          text: res.spokenReply,
          timestamp: nowTimeLabel(),
          response: res,
        };
        setMessages((prev) => [...prev, assistantMsg]);
        if (shouldShowSpotlight(res)) {
          setActiveSpotlight(res);
        }
        await refreshDashboard();
        return res;
      } catch (err) {
        const errText = err instanceof Error ? err.message : String(err);
        setMessages((prev) => [
          ...prev,
          {
            id: `e_${Date.now()}`,
            role: 'assistant',
            text: `Could not complete that request: ${errText}`,
            timestamp: nowTimeLabel(),
            isError: true,
          },
        ]);
        return null;
      } finally {
        setBusy(false);
      }
    },
    [refreshDashboard]
  );

  const sendAudioCommand = useCallback(
    async (audioBase64: string, mimeType: string): Promise<VoiceCommandResponse | null> => {
      setBusy(true);
      try {
        const res = await runVoiceCommand({ audioBase64, mimeType });
        if (res.restockGroups) {
          setRestockGroups(res.restockGroups);
        }
        if (res.briefing) {
          speakText(res.briefing.spoken_script, res.briefing.audio_base64);
        }
        setMessages((prev) => [
          ...prev,
          {
            id: `u_${Date.now()}_v`,
            role: 'user',
            text: res.transcript,
            timestamp: nowTimeLabel(),
          },
          {
            id: `a_${Date.now()}_v`,
            role: 'assistant',
            text: res.spokenReply,
            timestamp: nowTimeLabel(),
            response: res,
          },
        ]);
        if (shouldShowSpotlight(res)) {
          setActiveSpotlight(res);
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
        setMessages((prev) => [
          ...prev,
          {
            id: `a_undo_${Date.now()}`,
            role: 'assistant',
            text: res.summary,
            timestamp: nowTimeLabel(),
          },
        ]);
        await refreshDashboard();
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [refreshDashboard, showToast]
  );

  const handleUpdateCustomer = useCallback(
    async (
      id: number,
      patch: {
        name?: string;
        phone?: string;
        email?: string;
        address?: string;
        gstin?: string;
        credit_limit?: number;
      }
    ) => {
      setBusy(true);
      try {
        const res = await updateKhataCustomer(id, patch);
        showToast(res.summary || `Updated ${res.customer.name}`);
        await refreshDashboard();
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [refreshDashboard, showToast]
  );

  const handleDeleteCustomer = useCallback(
    async (id: number) => {
      setBusy(true);
      try {
        const res = await deleteKhataCustomer(id);
        showToast(res.summary || 'Customer removed');
        await refreshDashboard();
      } catch (err) {
        showToast(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
    },
    [refreshDashboard, showToast]
  );

  const handleSaveShopProfile = useCallback(
    async (profile: ShopProfile) => {
      const res = await saveShopProfile(profile);
      setDashboard((prev) => (prev ? { ...prev, shopProfile: res.shopProfile } : prev));
      showToast(`Saved store profile for ${res.shopProfile.shopName}`);
    },
    [showToast]
  );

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
      setMessages([]);
      setRestockGroups([]);
      setTraces([]);
      await refreshDashboard();
      showToast('Demo data reset to fresh 20-SKU baseline.');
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
      shopProfile: dashboard?.shopProfile ?? DEFAULT_SHOP_PROFILE,
      traces,
      sseConnected,
      messages,
      clearMessages,
      restockGroups,
      restockLoading,
      drawerOpen,
      setDrawerOpen,
      settingsOpen,
      setSettingsOpen,
      activeSpotlight,
      setActiveSpotlight,
      toast,
      showToast,
      refreshDashboard,
      sendChatCommand,
      sendAudioCommand,
      handleUndo,
      handleUpdateCustomer,
      handleDeleteCustomer,
      handleSaveShopProfile,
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
      messages,
      clearMessages,
      restockGroups,
      restockLoading,
      drawerOpen,
      settingsOpen,
      activeSpotlight,
      toast,
      showToast,
      refreshDashboard,
      sendChatCommand,
      sendAudioCommand,
      handleUndo,
      handleUpdateCustomer,
      handleDeleteCustomer,
      handleSaveShopProfile,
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
