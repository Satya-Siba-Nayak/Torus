'use client';

import { useEffect, useState } from 'react';
import { MCP_UI_LANG_EVENT, loadMcpUiLang, type McpUiLang } from '@/lib/mcp-trace-i18n';

export interface ColdChainCopy {
  storedIn: string;
  unassigned: string;
  pairTitle: string;
  pairBody: string;
  unitName: string;
  freezer: string;
  deepFreezer: string;
  pairWifi: string;
  pairing: string;
  paired: string;
  kindFreezer: string;
  kindDeep: string;
  kindChiller: string;
}

const COPY: Record<McpUiLang, ColdChainCopy> = {
  en: {
    storedIn: 'Stored in',
    unassigned: 'Not assigned',
    pairTitle: 'Pair a freezer',
    pairBody: 'Demo registration over the shop Wi-Fi. The unit starts reporting temperature and door state.',
    unitName: 'Unit name',
    freezer: 'Freezer',
    deepFreezer: 'Deep freezer',
    pairWifi: 'Pair on shop Wi-Fi',
    pairing: 'Pairing…',
    paired: 'Freezer paired',
    kindFreezer: 'Freezer',
    kindDeep: 'Deep freezer',
    kindChiller: 'Chiller',
  },
  hi: {
    storedIn: 'किस फ्रिज में',
    unassigned: 'असाइन नहीं',
    pairTitle: 'फ्रीजर जोड़ें',
    pairBody: 'दुकान के वाई-फाई पर डेमो रजिस्ट्रेशन। यूनिट तापमान और दरवाज़ा बताना शुरू कर देगी।',
    unitName: 'यूनिट का नाम',
    freezer: 'फ्रीजर',
    deepFreezer: 'डीप फ्रीजर',
    pairWifi: 'दुकान वाई-फाई पर जोड़ें',
    pairing: 'जुड़ रहा है…',
    paired: 'फ्रीजर जुड़ गया',
    kindFreezer: 'फ्रीजर',
    kindDeep: 'डीप फ्रीजर',
    kindChiller: 'चिलर',
  },
  mr: {
    storedIn: 'कोणत्या फ्रिजमध्ये',
    unassigned: 'असाइन नाही',
    pairTitle: 'फ्रीजर जोडा',
    pairBody: 'दुकानाच्या वाय-फायवर डेमो नोंदणी. युनिट तापमान आणि दार कळवू लागेल.',
    unitName: 'युनिटचे नाव',
    freezer: 'फ्रीजर',
    deepFreezer: 'डीप फ्रीजर',
    pairWifi: 'दुकान वाय-फायवर जोडा',
    pairing: 'जोडत आहे…',
    paired: 'फ्रीजर जोडला',
    kindFreezer: 'फ्रीजर',
    kindDeep: 'डीप फ्रीजर',
    kindChiller: 'चिलर',
  },
};

export function useColdChainCopy(): ColdChainCopy {
  const [lang, setLang] = useState<McpUiLang>('en');
  useEffect(() => {
    const sync = () => setLang(loadMcpUiLang());
    sync();
    window.addEventListener(MCP_UI_LANG_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(MCP_UI_LANG_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return COPY[lang];
}
