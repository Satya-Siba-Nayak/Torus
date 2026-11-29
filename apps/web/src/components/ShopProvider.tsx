'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
  seedAdminDatabase,
  speakText,
  subscribeTraceStream,
  undoTransaction,
  updateKhataCustomer,
  wipeAdminDatabase,
  type CommittedBatchInfo,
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

const SYNC_CHANNEL_NAME = 'torus-store-sync-v1';
const SYNC_STORAGE_KEY = 'torus_store_sync_ts';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  response?: VoiceCommandResponse;
  isError?: boolean;
}

export interface AddedStockPopupData {
  title: string;
  subtitle?: string;
  items: CommittedBatchInfo[];
}

export type ScannerDefaultAction = 'inventory' | 'assistant';
export type SettingsTab = 'shop' | 'voice' | 'ai' | 'database';

interface ShopContextValue {
  dashboard: DashboardData | null;
  loading: boolean;
  busy: boolean;
  lastSyncedAt: number | null;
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
  settingsTab: SettingsTab;
  openSettings: (tab?: SettingsTab) => void;
  scannerOpen: boolean;
  scannerDefaultAction: ScannerDefaultAction;
  openScanner: (defaultAction?: ScannerDefaultAction) => void;
  closeScanner: () => void;
  addedStockPopup: AddedStockPopupData | null;
  setAddedStockPopup: React.Dispatch<React.SetStateAction<AddedStockPopupData | null>>;
  activeSpotlight: VoiceCommandResponse | null;
  setActiveSpotlight: React.Dispatch<React.SetStateAction<VoiceCommandResponse | null>>;
  toast: string | null;
  showToast: (msg: string) => void;
  refreshDashboard: (options?: { broadcast?: boolean; silent?: boolean }) => Promise<void>;
  notifyStoreMutated: () => void;
  sendChatCommand: (transcript: string) => Promise<VoiceCommandResponse | null>;
  sendAudioCommand: (audioBase64: string, mimeType: string) => Promise<VoiceCommandResponse | null>;
  handleUndo: (transactionId?: number) => Promise<void>;
  handleUpdateCustomer: (
    id: number,
    patch: {
      name?: string;
      phone?: string;
      phone_country_code?: string;
      phone_number?: string;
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
  handleWipeDatabase: (options: { pin?: string; wipeShopProfile?: boolean }) => Promise<void>;
  handleSeedDatabase: (options: {
    pin?: string;
    mode: 'reset' | 'topup';
    preserveShopProfile?: boolean;
  }) => Promise<void>;
  updateAiStatus: (nextAi: AiModeStatus) => void;
}

const ShopContext = createContext<ShopContextValue | null>(null);

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function ShopProvider({ children }: { children: React.ReactNode }) {
  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [cachedShopProfile, setCachedShopProfile] = useState<ShopProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [restockLoading, setRestockLoading] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [restockGroups, setRestockGroups] = useState<RestockOrderGroup[]>([]);
  const messagesHydratedRef = useRef(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const rawProfile = window.localStorage.getItem('torus_shop_profile_v1');
      if (rawProfile) {
        const parsedProfile = JSON.parse(rawProfile) as Partial<ShopProfile>;
        if (parsedProfile && typeof parsedProfile.shopName === 'string') {
          setCachedShopProfile({
            ...DEFAULT_SHOP_PROFILE,
            ...parsedProfile,
          });
        }
      }
      const raw = window.localStorage.getItem('torus_chat_messages_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setMessages(parsed.slice(-40) as ChatMessage[]);
        }
      }
    } catch {
      // ignore corrupted storage
    } finally {
      messagesHydratedRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !messagesHydratedRef.current) return;
    try {
      if (messages.length === 0) {
        window.localStorage.removeItem('torus_chat_messages_v1');
      } else {
        window.localStorage.setItem('torus_chat_messages_v1', JSON.stringify(messages.slice(-40)));
      }
    } catch {
      // ignore quota errors
    }
  }, [messages]);

  const [traces, setTraces] = useState<McpTraceEvent[]>([]);
  const [sseConnected, setSseConnected] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('shop');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scannerDefaultAction, setScannerDefaultAction] =
    useState<ScannerDefaultAction>('inventory');
  const [addedStockPopup, setAddedStockPopup] = useState<AddedStockPopupData | null>(null);
  const [activeSpotlight, setActiveSpotlight] = useState<VoiceCommandResponse | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const syncChannelRef = useRef<BroadcastChannel | null>(null);
  const inFlightRefreshRef = useRef<Promise<void> | null>(null);

  const openSettings = useCallback((tab: SettingsTab = 'shop') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  const openScanner = useCallback((defaultAction: ScannerDefaultAction = 'inventory') => {
    setScannerDefaultAction(defaultAction);
    setScannerOpen(true);
  }, []);

  const closeScanner = useCallback(() => {
    setScannerOpen(false);
  }, []);

  const shouldShowSpotlight = (res: VoiceCommandResponse) =>
    res.intent === 'sale' ||
    res.intent === 'khata_payment' ||
    res.intent === 'undo' ||
    res.intent === 'create_customer' ||
    res.intent === 'restock' ||
    res.intent === 'add_stock' ||
    res.intent === 'create_supplier';

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3500);
  }, []);

  const notifyStoreMutated = useCallback(() => {
    if (typeof window === 'undefined') return;
    const payload = { type: 'store-mutated', ts: Date.now() };
    try {
      syncChannelRef.current?.postMessage(payload);
    } catch {
      // ignore closed channel
    }
    try {
      window.localStorage.setItem(SYNC_STORAGE_KEY, String(payload.ts));
    } catch {
      // ignore quota errors
    }
  }, []);

  const refreshDashboard = useCallback(
    async (options?: { broadcast?: boolean; silent?: boolean }) => {
      if (inFlightRefreshRef.current) {
        if (options?.broadcast) {
          // Wait for stale poll to finish, then run a fresh authoritative fetch + broadcast
          await inFlightRefreshRef.current;
        } else {
          return inFlightRefreshRef.current;
        }
      }

      const task = (async () => {
        const maxAttempts = options?.silent ? 1 : 3;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            const data = await fetchDashboard();
            setDashboard(data);
            if (data.shopProfile) {
              setCachedShopProfile(data.shopProfile);
              try {
                window.localStorage.setItem('torus_shop_profile_v1', JSON.stringify(data.shopProfile));
              } catch {
                // ignore storage quota errors
              }
            }
            setLastSyncedAt(Date.now());
            if (data.traces?.length) {
              setTraces((prev) => (prev.length === 0 ? data.traces : prev));
            }
            if (options?.broadcast) {
              notifyStoreMutated();
            }
            return;
          } catch (err) {
            if (attempt < maxAttempts) {
              await new Promise((r) => setTimeout(r, attempt * 500));
              continue;
            }
            console.error('Failed to fetch dashboard', err);
          } finally {
            if (attempt === maxAttempts || !options?.silent) {
              setLoading(false);
            }
          }
        }
      })().finally(() => {
        setLoading(false);
        inFlightRefreshRef.current = null;
      });

      inFlightRefreshRef.current = task;
      return task;
    },
    [notifyStoreMutated]
  );

  // Initial fetch + Service Worker registration + Multi-Tab & Phone↔Desktop Live Sync
  useEffect(() => {
    void refreshDashboard();

    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    // Cross-tab BroadcastChannel sync
    let channel: BroadcastChannel | null = null;
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      syncChannelRef.current = channel;
      channel.onmessage = (ev) => {
        if (ev.data?.type === 'store-mutated') {
          void refreshDashboard({ silent: true });
        }
      };
    }

    // Fallback storage event for cross-tab sync in older Safari/WebViews
    const onStorage = (e: StorageEvent) => {
      if (e.key === SYNC_STORAGE_KEY) {
        void refreshDashboard({ silent: true });
      }
    };

    // Instant refresh when switching back to a tab or desktop window after using phone
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshDashboard({ silent: true });
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    // Lightweight 12s live background sync while tab is visible (syncs phone <-> desktop!)
    const pollId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshDashboard({ silent: true });
      }
    }, 12000);

    return () => {
      window.clearInterval(pollId);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      if (channel) {
        channel.close();
        syncChannelRef.current = null;
      }
    };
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
        await refreshDashboard({ broadcast: true });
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
        await refreshDashboard({ broadcast: true });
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
        await refreshDashboard({ broadcast: true });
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
        phone_country_code?: string;
        phone_number?: string;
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
        await refreshDashboard({ broadcast: true });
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
        await refreshDashboard({ broadcast: true });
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
      setCachedShopProfile(res.shopProfile);
      try {
        window.localStorage.setItem('torus_shop_profile_v1', JSON.stringify(res.shopProfile));
      } catch {
        // ignore storage quota errors
      }
      notifyStoreMutated();
      showToast(`Saved store profile for ${res.shopProfile.shopName}`);
    },
    [notifyStoreMutated, showToast]
  );

  const handleGenerateRestock = useCallback(async () => {
    setRestockLoading(true);
    try {
      const res = await generateRestockOrders();
      setRestockGroups(res.groups);
      showToast(res.summary);
      await refreshDashboard({ broadcast: true });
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
      await refreshDashboard({ broadcast: true });
      showToast('Demo data reset to rich 30-SKU baseline.');
    } finally {
      setBusy(false);
    }
  }, [refreshDashboard, showToast]);

  const handleWipeDatabase = useCallback(
    async (options: { pin?: string; wipeShopProfile?: boolean }) => {
      setBusy(true);
      try {
        const res = await wipeAdminDatabase({
          pin: options.pin,
          confirm: 'CONFIRM',
          wipeShopProfile: options.wipeShopProfile,
        });
        setMessages([]);
        setRestockGroups([]);
        setTraces([]);
        await refreshDashboard({ broadcast: true });
        showToast(res.message || 'Database wiped clean.');
      } finally {
        setBusy(false);
      }
    },
    [refreshDashboard, showToast]
  );

  const handleSeedDatabase = useCallback(
    async (options: { pin?: string; mode: 'reset' | 'topup'; preserveShopProfile?: boolean }) => {
      setBusy(true);
      try {
        const res = await seedAdminDatabase({
          pin: options.pin,
          confirm: 'CONFIRM',
          mode: options.mode,
          preserveShopProfile: options.preserveShopProfile !== false,
        });
        if (options.mode === 'reset') {
          setMessages([]);
          setRestockGroups([]);
          setTraces([]);
        }
        await refreshDashboard({ broadcast: true });
        showToast(res.message || 'Rich showcase demo data loaded.');
      } finally {
        setBusy(false);
      }
    },
    [refreshDashboard, showToast]
  );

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
      lastSyncedAt,
      aiStatus: dashboard?.ai ?? DEFAULT_AI,
      shopProfile: dashboard?.shopProfile ?? cachedShopProfile ?? DEFAULT_SHOP_PROFILE,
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
      settingsTab,
      openSettings,
      scannerOpen,
      scannerDefaultAction,
      openScanner,
      closeScanner,
      addedStockPopup,
      setAddedStockPopup,
      activeSpotlight,
      setActiveSpotlight,
      toast,
      showToast,
      refreshDashboard,
      notifyStoreMutated,
      sendChatCommand,
      sendAudioCommand,
      handleUndo,
      handleUpdateCustomer,
      handleDeleteCustomer,
      handleSaveShopProfile,
      handleGenerateRestock,
      handleResetDemo,
      handleWipeDatabase,
      handleSeedDatabase,
      updateAiStatus,
    }),
    [
      dashboard,
      loading,
      busy,
      lastSyncedAt,
      traces,
      sseConnected,
      messages,
      clearMessages,
      restockGroups,
      restockLoading,
      drawerOpen,
      settingsOpen,
      settingsTab,
      openSettings,
      scannerOpen,
      scannerDefaultAction,
      openScanner,
      closeScanner,
      addedStockPopup,
      activeSpotlight,
      toast,
      showToast,
      refreshDashboard,
      notifyStoreMutated,
      sendChatCommand,
      sendAudioCommand,
      handleUndo,
      handleUpdateCustomer,
      handleDeleteCustomer,
      handleSaveShopProfile,
      handleGenerateRestock,
      handleResetDemo,
      handleWipeDatabase,
      handleSeedDatabase,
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
