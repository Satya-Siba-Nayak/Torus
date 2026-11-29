import { detectDeviceUiLanguage, type UiLanguage } from '@torus/shared';

export type McpUiLang = UiLanguage;

export const MCP_UI_LANG_STORAGE_KEY = 'torus_ui_lang_v1';
export const MCP_UI_LANG_EVENT = 'torus-ui-lang-changed';

export interface McpTraceLabels {
  windowTitle: string;
  liveBadge: string;
  idleBadge: string;
  closeWindow: string;
  tabTrace: string;
  tabTopology: string;
  // Trace view
  allServers: string;
  totalCalls: string;
  avgLatency: string;
  errorsLabel: string;
  expandAll: string;
  collapseAll: string;
  emptyTraceTitle: string;
  emptyTraceBody: string;
  emptyFilterTitle: string;
  emptyFilterBody: string;
  clearFilter: string;
  viewTopologyCta: string;
  pingDemoCta: string;
  requestSection: string;
  responseSection: string;
  argumentsLabel: string;
  outcomeLabel: string;
  dbDiffLabel: string;
  traceIdLabel: string;
  modeLabel: string;
  statusOk: string;
  statusError: string;
  copyJson: string;
  copiedJson: string;
  noArguments: string;
  // Topology view
  topologySubtitle: string;
  refreshTopology: string;
  openFullTopology: string;
  loadingTopology: string;
  topologyErrorTitle: string;
  retryLabel: string;
  layerOrchestrator: string;
  orchestratorTitle: string;
  runtimeLabel: string;
  aiProviderLabel: string;
  sseLabel: string;
  sseConnected: string;
  sseIdle: string;
  tracesRecorded: string;
  transportFlowLabel: string;
  layerServers: string;
  statusOnline: string;
  statusOffline: string;
  endpointLabel: string;
  transportLabel: string;
  callsLabel: string;
  toolsLabel: string;
  workspacesLabel: string;
  pingServer: string;
  pingingServer: string;
  filterTraces: string;
  layerDatabase: string;
  sharedDatabase: string;
  rowsUnit: string;
  serverNames: {
    inventory_mcp: string;
    billing_khata_mcp: string;
    restock_mcp: string;
  };
  serverShort: {
    inventory_mcp: string;
    billing_khata_mcp: string;
    restock_mcp: string;
  };
  workspaces: Record<string, string>;
}

export const MCP_TRACE_TRANSLATIONS: Record<McpUiLang, McpTraceLabels> = {
  en: {
    windowTitle: 'MCP Trace',
    liveBadge: 'SSE LIVE',
    idleBadge: 'IDLE',
    closeWindow: 'Close MCP Trace window',
    tabTrace: 'MCP Trace',
    tabTopology: 'MCP Topology',
    allServers: 'All',
    totalCalls: 'Calls',
    avgLatency: 'Avg',
    errorsLabel: 'Errors',
    expandAll: 'Expand all',
    collapseAll: 'Collapse all',
    emptyTraceTitle: 'No MCP trace events yet',
    emptyTraceBody:
      'Run a voice command, scan a bill, generate a restock plan, or ping an MCP server to inspect live JSON-RPC calls and database diffs.',
    emptyFilterTitle: 'No traces for this server',
    emptyFilterBody: 'No recent tool calls have been recorded for the selected MCP server.',
    clearFilter: 'Show all servers',
    viewTopologyCta: 'Inspect Topology',
    pingDemoCta: 'Ping Inventory MCP',
    requestSection: 'Request',
    responseSection: 'Response',
    argumentsLabel: 'Arguments',
    outcomeLabel: 'Outcome',
    dbDiffLabel: 'Database Diff',
    traceIdLabel: 'Trace ID',
    modeLabel: 'Mode',
    statusOk: 'OK',
    statusError: 'ERROR',
    copyJson: 'Copy',
    copiedJson: 'Copied',
    noArguments: 'No arguments',
    topologySubtitle: 'Connected MCP servers, tools, and live data flow',
    refreshTopology: 'Refresh',
    openFullTopology: 'Full view',
    loadingTopology: 'Probing connected MCP servers…',
    topologyErrorTitle: 'Could not load MCP topology',
    retryLabel: 'Retry',
    layerOrchestrator: 'Orchestrator',
    orchestratorTitle: 'Torus API Orchestrator',
    runtimeLabel: 'Runtime',
    aiProviderLabel: 'AI Engine',
    sseLabel: 'Stream',
    sseConnected: 'Connected',
    sseIdle: 'Idle',
    tracesRecorded: 'traces',
    transportFlowLabel: 'Streamable HTTP · JSON-RPC 2.0',
    layerServers: 'Connected MCP Servers',
    statusOnline: 'ONLINE',
    statusOffline: 'OFFLINE',
    endpointLabel: 'Endpoint',
    transportLabel: 'Transport',
    callsLabel: 'Calls',
    toolsLabel: 'Registered Tools',
    workspacesLabel: 'Connected Modules',
    pingServer: 'Ping',
    pingingServer: 'Pinging…',
    filterTraces: 'View traces',
    layerDatabase: 'Shared Persistence',
    sharedDatabase: 'Shared Database',
    rowsUnit: 'rows',
    serverNames: {
      inventory_mcp: 'Inventory MCP',
      billing_khata_mcp: 'Billing & Khata MCP',
      restock_mcp: 'Restock & Suppliers MCP',
    },
    serverShort: {
      inventory_mcp: 'Inventory',
      billing_khata_mcp: 'Billing',
      restock_mcp: 'Restock',
    },
    workspaces: {
      'Fridge Watch': 'Fridge Watch',
      'Employee Log': 'Employee Log',
      'CCTV Floor': 'CCTV Floor',
    },
  },
  hi: {
    windowTitle: 'MCP ट्रेस',
    liveBadge: 'लाइव SSE',
    idleBadge: 'निष्क्रिय',
    closeWindow: 'MCP ट्रेस विंडो बंद करें',
    tabTrace: 'MCP ट्रेस',
    tabTopology: 'MCP टोपोलॉजी',
    allServers: 'सभी',
    totalCalls: 'कॉल्स',
    avgLatency: 'औसत',
    errorsLabel: 'त्रुटियाँ',
    expandAll: 'सभी खोलें',
    collapseAll: 'सभी बंद करें',
    emptyTraceTitle: 'अभी कोई MCP ट्रेस दर्ज नहीं हुआ है',
    emptyTraceBody:
      'लाइव JSON-RPC कॉल और डेटाबेस बदलाव देखने के लिए वॉइस कमांड चलाएँ, बिल स्कैन करें, या किसी MCP सर्वर को पिंग करें।',
    emptyFilterTitle: 'इस सर्वर के लिए कोई ट्रेस नहीं',
    emptyFilterBody: 'चुने गए MCP सर्वर के लिए अभी कोई टूल कॉल दर्ज नहीं हुई है।',
    clearFilter: 'सभी सर्वर दिखाएँ',
    viewTopologyCta: 'टोपोलॉजी देखें',
    pingDemoCta: 'इन्वेंटरी MCP पिंग करें',
    requestSection: 'अनुरोध (Request)',
    responseSection: 'प्रतिक्रिया (Response)',
    argumentsLabel: 'आर्ग्युमेंट्स',
    outcomeLabel: 'परिणाम',
    dbDiffLabel: 'डेटाबेस बदलाव',
    traceIdLabel: 'ट्रेस आईडी',
    modeLabel: 'मोड',
    statusOk: 'सफल',
    statusError: 'त्रुटि',
    copyJson: 'कॉपी',
    copiedJson: 'कॉपी हुआ',
    noArguments: 'कोई आर्ग्युमेंट नहीं',
    topologySubtitle: 'जुड़े हुए MCP सर्वर, टूल्स और लाइव डेटा प्रवाह',
    refreshTopology: 'रीफ्रेश',
    openFullTopology: 'पूर्ण दृश्य',
    loadingTopology: 'जुड़े MCP सर्वरों की जाँच हो रही है…',
    topologyErrorTitle: 'MCP टोपोलॉजी लोड नहीं हो सकी',
    retryLabel: 'पुनः प्रयास करें',
    layerOrchestrator: 'ऑर्केस्ट्रेटर',
    orchestratorTitle: 'Torus API ऑर्केस्ट्रेटर',
    runtimeLabel: 'रनटाइम',
    aiProviderLabel: 'AI इंजन',
    sseLabel: 'स्ट्रीम',
    sseConnected: 'जुड़ा हुआ',
    sseIdle: 'निष्क्रिय',
    tracesRecorded: 'ट्रेस',
    transportFlowLabel: 'Streamable HTTP · JSON-RPC 2.0',
    layerServers: 'जुड़े हुए MCP सर्वर',
    statusOnline: 'ऑनलाइन',
    statusOffline: 'ऑफ़लाइन',
    endpointLabel: 'एंडपॉइंट',
    transportLabel: 'ट्रांसपोर्ट',
    callsLabel: 'कॉल्स',
    toolsLabel: 'पंजीकृत टूल्स',
    workspacesLabel: 'जुड़े मॉड्यूल',
    pingServer: 'पिंग',
    pingingServer: 'पिंग हो रहा है…',
    filterTraces: 'ट्रेस देखें',
    layerDatabase: 'साझा डेटाबेस',
    sharedDatabase: 'साझा डेटाबेस',
    rowsUnit: 'पंक्तियाँ',
    serverNames: {
      inventory_mcp: 'इन्वेंटरी MCP',
      billing_khata_mcp: 'बिलिंग और खाता MCP',
      restock_mcp: 'रीस्टॉक और सप्लायर MCP',
    },
    serverShort: {
      inventory_mcp: 'इन्वेंटरी',
      billing_khata_mcp: 'बिलिंग',
      restock_mcp: 'रीस्टॉक',
    },
    workspaces: {
      'Fridge Watch': 'फ्रिज वॉच',
      'Employee Log': 'कर्मचारी लॉग',
      'CCTV Floor': 'सीसीटीवी फ्लोर',
    },
  },
  mr: {
    windowTitle: 'MCP ट्रेस',
    liveBadge: 'लाइव्ह SSE',
    idleBadge: 'निष्क्रिय',
    closeWindow: 'MCP ट्रेस विंडो बंद करा',
    tabTrace: 'MCP ट्रेस',
    tabTopology: 'MCP टोपोलॉजी',
    allServers: 'सर्व',
    totalCalls: 'कॉल्स',
    avgLatency: 'सरासरी',
    errorsLabel: 'त्रुटी',
    expandAll: 'सर्व उघडा',
    collapseAll: 'सर्व बंद करा',
    emptyTraceTitle: 'अद्याप कोणतेही MCP ट्रेस नोंदवलेले नाहीत',
    emptyTraceBody:
      'लाइव्ह JSON-RPC कॉल्स आणि डेटाबेस बदल पाहण्यासाठी व्हॉइस कमांड द्या, बिल स्कॅन करा किंवा MCP सर्व्हर पिंग करा.',
    emptyFilterTitle: 'या सर्व्हरसाठी कोणतेही ट्रेस नाहीत',
    emptyFilterBody: 'निवडलेल्या MCP सर्व्हरसाठी अलीकडील कोणतेही टूल कॉल नोंदवलेले नाहीत.',
    clearFilter: 'सर्व सर्व्हर दाखवा',
    viewTopologyCta: 'टोपोलॉजी पहा',
    pingDemoCta: 'इन्व्हेंटरी MCP पिंग करा',
    requestSection: 'विनंती (Request)',
    responseSection: 'प्रतिसाद (Response)',
    argumentsLabel: 'आर्ग्युमेंट्स',
    outcomeLabel: 'निकाल',
    dbDiffLabel: 'डेटाबेस बदल',
    traceIdLabel: 'ट्रेस आयडी',
    modeLabel: 'मोड',
    statusOk: 'यशस्वी',
    statusError: 'त्रुटी',
    copyJson: 'कॉपी',
    copiedJson: 'कॉपी झाले',
    noArguments: 'आर्ग्युमेंट्स नाहीत',
    topologySubtitle: 'जोडलेले MCP सर्व्हर, टूल्स आणि लाइव्ह डेटा प्रवाह',
    refreshTopology: 'रीफ्रेश',
    openFullTopology: 'पूर्ण दृश्य',
    loadingTopology: 'जोडलेले MCP सर्व्हर तपासत आहे…',
    topologyErrorTitle: 'MCP टोपोलॉजी लोड करता आली नाही',
    retryLabel: 'पुन्हा प्रयत्न करा',
    layerOrchestrator: 'ऑर्केस्ट्रेटर',
    orchestratorTitle: 'Torus API ऑर्केस्ट्रेटर',
    runtimeLabel: 'रनटाइम',
    aiProviderLabel: 'AI इंजिन',
    sseLabel: 'स्ट्रीम',
    sseConnected: 'जोडलेले',
    sseIdle: 'निष्क्रिय',
    tracesRecorded: 'ट्रेस',
    transportFlowLabel: 'Streamable HTTP · JSON-RPC 2.0',
    layerServers: 'जोडलेले MCP सर्व्हर',
    statusOnline: 'ऑनलाइन',
    statusOffline: 'ऑफलाइन',
    endpointLabel: 'एंडपॉइंट',
    transportLabel: 'ट्रान्सपोर्ट',
    callsLabel: 'कॉल्स',
    toolsLabel: 'नोंदणीकृत टूल्स',
    workspacesLabel: 'जोडलेले मॉड्यूल्स',
    pingServer: 'पिंग',
    pingingServer: 'पिंग होत आहे…',
    filterTraces: 'ट्रेस पहा',
    layerDatabase: 'सामायिक डेटाबेस',
    sharedDatabase: 'सामायिक डेटाबेस',
    rowsUnit: 'ओळी',
    serverNames: {
      inventory_mcp: 'इन्व्हेंटरी MCP',
      billing_khata_mcp: 'बिलिंग आणि खाते MCP',
      restock_mcp: 'रीस्टॉक आणि पुरवठादार MCP',
    },
    serverShort: {
      inventory_mcp: 'इन्व्हेंटरी',
      billing_khata_mcp: 'बिलिंग',
      restock_mcp: 'रीस्टॉक',
    },
    workspaces: {
      'Fridge Watch': 'फ्रिज वॉच',
      'Employee Log': 'कर्मचारी नोंद',
      'CCTV Floor': 'सीसीटीव्ही फ्लोअर',
    },
  },
};

export const MCP_UI_LANG_OPTIONS: Array<{ code: McpUiLang; shortLabel: string; nativeLabel: string }> = [
  { code: 'en', shortLabel: 'EN', nativeLabel: 'English' },
  { code: 'hi', shortLabel: 'हिं', nativeLabel: 'हिन्दी' },
  { code: 'mr', shortLabel: 'मर', nativeLabel: 'मराठी' },
];

export function translateWorkspace(lang: McpUiLang, name: string): string {
  return MCP_TRACE_TRANSLATIONS[lang].workspaces[name] || name;
}

export function loadMcpUiLang(): McpUiLang {
  if (typeof window === 'undefined') return 'en';
  try {
    const raw = window.localStorage.getItem(MCP_UI_LANG_STORAGE_KEY);
    if (raw === 'en' || raw === 'hi' || raw === 'mr') return raw;
  } catch {
    // ignore storage errors
  }
  try {
    const navLangs =
      Array.isArray(window.navigator?.languages) && window.navigator.languages.length > 0
        ? window.navigator.languages
        : window.navigator?.language
          ? [window.navigator.language]
          : [];
    return detectDeviceUiLanguage(navLangs);
  } catch {
    return 'en';
  }
}

export function saveMcpUiLang(lang: McpUiLang): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MCP_UI_LANG_STORAGE_KEY, lang);
    window.dispatchEvent(new Event(MCP_UI_LANG_EVENT));
  } catch {
    // ignore storage errors
  }
}
