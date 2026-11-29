'use client';

import { useEffect, useState } from 'react';
import { MCP_UI_LANG_EVENT, loadMcpUiLang, type McpUiLang } from '@/lib/mcp-trace-i18n';

export interface BarcodeUiCopy {
  barcode: string;
  scanBarcode: string;
  typeBarcode: string;
  editProduct: string;
  save: string;
  cancel: string;
  cameraUnavailable: string;
  scanning: string;
  saved: string;
}

const COPY: Record<McpUiLang, BarcodeUiCopy> = {
  en: {
    barcode: 'Barcode',
    scanBarcode: 'Scan barcode',
    typeBarcode: 'Or type the barcode',
    editProduct: 'Edit product',
    save: 'Save',
    cancel: 'Cancel',
    cameraUnavailable: 'Camera is unavailable. Type the barcode instead.',
    scanning: 'Point the camera at a barcode',
    saved: 'Barcode saved',
  },
  hi: {
    barcode: 'बारकोड',
    scanBarcode: 'बारकोड स्कैन करें',
    typeBarcode: 'या बारकोड टाइप करें',
    editProduct: 'प्रोडक्ट बदलें',
    save: 'सेव करें',
    cancel: 'रद्द करें',
    cameraUnavailable: 'कैमरा उपलब्ध नहीं है। बारकोड टाइप करें।',
    scanning: 'कैमरा बारकोड पर रखें',
    saved: 'बारकोड सेव हो गया',
  },
  mr: {
    barcode: 'बारकोड',
    scanBarcode: 'बारकोड स्कॅन करा',
    typeBarcode: 'किंवा बारकोड टाइप करा',
    editProduct: 'प्रॉडक्ट बदला',
    save: 'सेव्ह करा',
    cancel: 'रद्द करा',
    cameraUnavailable: 'कॅमेरा उपलब्ध नाही. बारकोड टाइप करा.',
    scanning: 'कॅमेरा बारकोडवर धरा',
    saved: 'बारकोड सेव्ह झाला',
  },
};

export function useBarcodeUiCopy(): BarcodeUiCopy {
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
