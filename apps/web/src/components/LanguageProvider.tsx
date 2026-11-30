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
import { usePathname } from 'next/navigation';
import { Check, Languages } from 'lucide-react';
import { uiLanguageToBcp47, type UiLanguage } from '@torus/shared';
import { APP_SHELL_COPY, recoverUiSource, translateUiPhrase, type AppShellCopy } from '@/lib/i18n';
import {
  loadMcpUiLang,
  MCP_UI_LANG_EVENT,
  MCP_UI_LANG_OPTIONS,
  saveMcpUiLang,
} from '@/lib/mcp-trace-i18n';

interface LanguageContextValue {
  lang: UiLanguage;
  setLang: (next: UiLanguage) => void;
  speechLang: 'en-IN' | 'hi-IN' | 'mr-IN';
  copy: AppShellCopy;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'NOSCRIPT']);

function shouldSkipElement(el: Element | null): boolean {
  let cur: Element | null = el;
  while (cur) {
    if (SKIP_TAGS.has(cur.tagName)) return true;
    if (cur.getAttribute('data-no-translate') === 'true') return true;
    cur = cur.parentElement;
  }
  return false;
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || '/';
  const [lang, setLangState] = useState<UiLanguage>('en');
  const originalTextMapRef = useRef<WeakMap<Text, string>>(new WeakMap());
  const originalAttrMapRef = useRef<WeakMap<Element, Record<string, string>>>(new WeakMap());
  const langRef = useRef<UiLanguage>('en');
  langRef.current = lang;

  useEffect(() => {
    const sync = () => {
      const resolved = loadMcpUiLang();
      setLangState(resolved);
      if (typeof document !== 'undefined') {
        document.documentElement.lang = resolved;
        document.documentElement.setAttribute('data-lang', resolved);
      }
    };
    sync();
    window.addEventListener(MCP_UI_LANG_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(MCP_UI_LANG_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const setLang = useCallback((next: UiLanguage) => {
    setLangState(next);
    saveMcpUiLang(next);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = next;
      document.documentElement.setAttribute('data-lang', next);
    }
  }, []);

  // Reversible DOM-level phrase translator so switching languages immediately updates
  // every visible UI label across all pages/modals without losing original English text.
  useEffect(() => {
    if (typeof document === 'undefined' || !document.body) return;
    const textMap = originalTextMapRef.current;
    const attrMap = originalAttrMapRef.current;
    let isMutating = false;

    const translatedOf = (original: string, targetLang: UiLanguage) =>
      targetLang === 'en' ? original : translateUiPhrase(original, targetLang);

    // React often replaces a text node after the first paint (saved shortcut, name, count).
    // If the live string is neither the stored English nor its Hindi/Marathi rendering, it is new source copy.
    // Switching back to English must not treat the Hindi still on screen as that new source.
    const resolveOriginal = (stored: string | undefined, current: string, targetLang: UiLanguage) =>
      recoverUiSource(stored, current, targetLang);

    const applyToTextNode = (node: Text, targetLang: UiLanguage) => {
      if (shouldSkipElement(node.parentElement)) return;
      const current = node.nodeValue ?? '';
      if (!current.trim()) return;

      const original = resolveOriginal(textMap.get(node), current, targetLang);
      textMap.set(node, original);
      const desired = translatedOf(original, targetLang);
      if (desired !== current) {
        node.nodeValue = desired;
      }
    };

    const applyToElementAttrs = (el: Element, targetLang: UiLanguage) => {
      // Translate placeholder/title/aria on textareas, but never their typed value.
      if (shouldSkipElement(el) && el.tagName !== 'TEXTAREA') return;
      for (const attr of ['placeholder', 'aria-label', 'title']) {
        const val = el.getAttribute(attr);
        if (!val || !val.trim()) continue;
        let saved = attrMap.get(el);
        if (!saved) {
          saved = {};
          attrMap.set(el, saved);
        }
        const original = resolveOriginal(saved[attr], val, targetLang);
        saved[attr] = original;
        const desired = translatedOf(original, targetLang);
        if (desired !== val) {
          el.setAttribute(attr, desired);
        }
      }
    };

    const translateTree = (root: Node, targetLang: UiLanguage) => {
      isMutating = true;
      try {
        if (root.nodeType === Node.TEXT_NODE) {
          applyToTextNode(root as Text, targetLang);
          return;
        }
        if (root.nodeType !== Node.ELEMENT_NODE) return;
        const rootEl = root as Element;
        if (shouldSkipElement(rootEl)) return;
        applyToElementAttrs(rootEl, targetLang);

        const walker = document.createTreeWalker(
          rootEl,
          NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT
        );
        let cur: Node | null = walker.nextNode();
        while (cur) {
          if (cur.nodeType === Node.TEXT_NODE) {
            applyToTextNode(cur as Text, targetLang);
          } else if (cur.nodeType === Node.ELEMENT_NODE) {
            applyToElementAttrs(cur as Element, targetLang);
          }
          cur = walker.nextNode();
        }
      } finally {
        isMutating = false;
      }
    };

    translateTree(document.body, lang);

    const rememberLiveText = (node: Text) => {
      const val = node.nodeValue ?? '';
      if (!val.trim() || shouldSkipElement(node.parentElement)) return;
      textMap.set(node, resolveOriginal(textMap.get(node), val, 'en'));
    };

    const rememberLiveAttr = (el: Element, attr: string) => {
      if (shouldSkipElement(el) && el.tagName !== 'TEXTAREA') return;
      const val = el.getAttribute(attr);
      if (!val || !val.trim()) return;
      const saved = attrMap.get(el) ?? {};
      saved[attr] = resolveOriginal(saved[attr], val, 'en');
      attrMap.set(el, saved);
    };

    const liveTextIsKnownRendering = (node: Text, value: string) => {
      const stored = textMap.get(node);
      return stored !== undefined && value !== stored && resolveOriginal(stored, value, 'en') === stored;
    };

    const observer = new MutationObserver((mutations) => {
      if (isMutating) return;
      const targetLang = langRef.current;
      for (const m of mutations) {
        if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
          const textNode = m.target as Text;
          const val = textNode.nodeValue ?? '';
          if (!val.trim() || shouldSkipElement(textNode.parentElement)) continue;
          // Hindi/Marathi already on screen is the rendering of the stored English, not new copy.
          if (liveTextIsKnownRendering(textNode, val)) {
            const stored = textMap.get(textNode) as string;
            if (val !== translatedOf(stored, targetLang)) {
              isMutating = true;
              try {
                applyToTextNode(textNode, targetLang);
              } finally {
                isMutating = false;
              }
            }
            continue;
          }
          // English still has to record the new string, or the next pass restores the first paint.
          if (targetLang === 'en') {
            rememberLiveText(textNode);
            continue;
          }
          textMap.set(textNode, val);
          isMutating = true;
          try {
            applyToTextNode(textNode, targetLang);
          } finally {
            isMutating = false;
          }
        } else if (
          m.type === 'attributes' &&
          m.target.nodeType === Node.ELEMENT_NODE &&
          m.attributeName &&
          (m.attributeName === 'placeholder' ||
            m.attributeName === 'aria-label' ||
            m.attributeName === 'title')
        ) {
          const el = m.target as Element;
          const attrName = m.attributeName;
          const attrVal = el.getAttribute(attrName) ?? '';
          const saved = attrMap.get(el);
          const storedAttr = saved?.[attrName];
          if (
            storedAttr !== undefined &&
            attrVal !== storedAttr &&
            resolveOriginal(storedAttr, attrVal, 'en') === storedAttr
          ) {
            if (attrVal !== translatedOf(storedAttr, targetLang)) {
              isMutating = true;
              try {
                applyToElementAttrs(el, targetLang);
              } finally {
                isMutating = false;
              }
            }
            continue;
          }
          if (targetLang === 'en') {
            rememberLiveAttr(el, attrName);
            continue;
          }
          rememberLiveAttr(el, attrName);
          isMutating = true;
          try {
            applyToElementAttrs(el, targetLang);
          } finally {
            isMutating = false;
          }
        } else if (m.type === 'childList' && targetLang !== 'en') {
          m.addedNodes.forEach((n) => translateTree(n, targetLang));
        }
      }
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['placeholder', 'aria-label', 'title'],
    });

    return () => {
      observer.disconnect();
    };
  }, [lang, pathname]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      lang,
      setLang,
      speechLang: uiLanguageToBcp47(lang),
      copy: APP_SHELL_COPY[lang],
    }),
    [lang, setLang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: 'en',
      setLang: () => {},
      speechLang: 'en-IN',
      copy: APP_SHELL_COPY.en,
    };
  }
  return ctx;
}

/**
 * Compact Translate dropdown button placed beside the Torus website logo
 * on both desktop sidebar and mobile header.
 */
export function TranslateButton({ compact = false }: { compact?: boolean }) {
  const { lang, setLang, copy } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeOpt =
    MCP_UI_LANG_OPTIONS.find((o) => o.code === lang) ?? MCP_UI_LANG_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative shrink-0" data-no-translate="true">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={copy.translateTitle}
        aria-haspopup="menu"
        aria-expanded={open}
        title={copy.translateTitle}
        className={`inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer ${
          compact ? 'px-1.5 py-1 text-[10px]' : 'px-2 py-1 text-[11px]'
        } font-medium`}
      >
        <Languages className="h-3.5 w-3.5 shrink-0" />
        <span className="font-mono font-semibold">{activeOpt.shortLabel}</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label={copy.chooseLanguage}
          className="absolute left-0 sm:left-auto sm:right-0 top-full z-50 mt-1.5 w-36 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-1 shadow-xl"
        >
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {copy.chooseLanguage}
          </div>
          {MCP_UI_LANG_OPTIONS.map((opt) => {
            const active = opt.code === lang;
            return (
              <button
                key={opt.code}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setLang(opt.code);
                  setOpen(false);
                }}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--bg-active-nav)] font-semibold text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-[var(--text-muted)] w-5">
                    {opt.shortLabel}
                  </span>
                  <span>{opt.nativeLabel}</span>
                </span>
                {active && <Check className="h-3.5 w-3.5 text-emerald-500 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
