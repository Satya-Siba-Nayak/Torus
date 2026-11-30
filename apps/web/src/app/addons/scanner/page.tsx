'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  FileSpreadsheet,
  Minus,
  Plus,
  QrCode,
  RotateCcw,
  ScanBarcode,
  Search,
  ShoppingCart,
  Trash2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  extractInclusiveGst,
  roundMoney,
  type InvoiceRecord,
  type SkuRecord,
  type TransactionRecord,
} from '@torus/shared';
import { useShop } from '@/components/ShopProvider';
import { checkoutScannedItems } from '@/lib/api';

interface CartEntry {
  sku: SkuRecord;
  qty: number;
  lastScannedAt: string;
}

interface AutoBillReceipt {
  id: string;
  transaction: TransactionRecord;
  invoice: InvoiceRecord | null;
  total: number;
  gstTotal: number;
  summary: string;
  time: string;
}

function skuEan13(skuId: number): string {
  return `89010000${String(skuId).padStart(5, '0')}`;
}

function stockOnHand(sku: SkuRecord): number {
  const n = Number(sku.total_stock);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function formatStockQty(n: number): string {
  const rounded = Math.round(n * 1000) / 1000;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded);
}

function MiniBarcodeBars({ seed }: { seed: string }) {
  const bars = useMemo(() => {
    const out: number[] = [];
    for (let i = 0; i < 24; i++) {
      const code = seed.charCodeAt(i % seed.length) + i * 7;
      out.push(code % 3 === 0 ? 3 : code % 2 === 0 ? 2 : 1);
    }
    return out;
  }, [seed]);

  return (
    <div className="flex items-stretch gap-[1.5px] h-7 opacity-80" aria-hidden="true">
      {bars.map((w, i) => (
        <span
          key={i}
          className="bg-current rounded-[0.5px]"
          style={{ width: `${w}px` }}
        />
      ))}
    </div>
  );
}

function playScanBeep(success = true) {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = success ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(success ? 1180 : 340, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    setTimeout(() => void ctx.close().catch(() => {}), 200);
  } catch {
    // Audio optional
  }
}

export default function BarcodeScannerAddonPage() {
  const { dashboard, refreshDashboard, showToast, handleUndo } = useShop();
  const skus = useMemo(() => dashboard?.skus ?? [], [dashboard?.skus]);
  const customers = useMemo(() => dashboard?.customers ?? [], [dashboard?.customers]);

  const [cart, setCart] = useState<CartEntry[]>([]);
  const [scanInput, setScanInput] = useState('');
  const [shelfSearch, setShelfSearch] = useState('');
  const [autoBillInstant, setAutoBillInstant] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [paymentMode, setPaymentMode] = useState<'sale_cash' | 'sale_upi' | 'sale_khata'>('sale_upi');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [generateInvoice, setGenerateInvoice] = useState(true);
  const [billingBusy, setBillingBusy] = useState(false);
  const [receipts, setReceipts] = useState<AutoBillReceipt[]>([]);
  const [lastScannedBanner, setLastScannedBanner] = useState<string | null>(null);

  // Live Camera + BarcodeDetector state
  const [cameraOn, setCameraOn] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const lastCodeTimeRef = useRef<{ code: string; ts: number }>({ code: '', ts: 0 });
  const inputRef = useRef<HTMLInputElement | null>(null);

  const findSkuByCode = useCallback(
    (rawCode: string): SkuRecord | null => {
      const q = rawCode.trim().toLowerCase();
      if (!q) return null;
      // 1. Exact SKU code or EAN-13
      const exact = skus.find(
        (s) =>
          s.sku_code.toLowerCase() === q ||
          (s.barcode || '').toLowerCase() === q ||
          skuEan13(s.id) === q ||
          String(s.id) === q
      );
      if (exact) return exact;
      // 2. JSON QR payload {"sku_code":"..."} or {"id":1}
      if (q.startsWith('{')) {
        try {
          const parsed = JSON.parse(rawCode) as { sku_code?: string; id?: number; code?: string };
          if (parsed.id) return skus.find((s) => s.id === Number(parsed.id)) ?? null;
          if (parsed.sku_code || parsed.code) {
            const c = String(parsed.sku_code || parsed.code).toLowerCase();
            return skus.find((s) => s.sku_code.toLowerCase() === c) ?? null;
          }
        } catch {
          // ignore
        }
      }
      // 3. Partial SKU name or alias match
      return (
        skus.find(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.sku_code.toLowerCase().includes(q) ||
            s.hinglish_aliases.some((a) => a.toLowerCase().includes(q))
        ) ?? null
      );
    },
    [skus]
  );

  const billItemsNow = useCallback(
    async (itemsToBill: Array<{ sku: SkuRecord; qty: number }>): Promise<boolean> => {
      if (itemsToBill.length === 0) return false;
      const chosenCustomer = selectedCustomerId
        ? customers.find((c) => c.id === Number(selectedCustomerId))
        : null;
      if (paymentMode === 'sale_khata' && !chosenCustomer) {
        showToast('Select a customer account before billing on Store Credit.');
        return false;
      }

      setBillingBusy(true);
      try {
        const res = await checkoutScannedItems({
          items: itemsToBill.map((i) => ({ sku_id: i.sku.id, qty: i.qty })),
          payment_mode: paymentMode,
          customer_id: chosenCustomer?.id ?? null,
          customer_name: chosenCustomer?.name ?? null,
          generate_gst_invoice: generateInvoice,
        });

        setReceipts((prev) => [
          {
            id: `rec_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            transaction: res.transaction,
            invoice: res.invoice,
            total: res.total_amount,
            gstTotal: roundMoney(res.cgst_amount + res.sgst_amount),
            summary: res.summary,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          },
          ...prev.slice(0, 14),
        ]);
        showToast(res.summary);
        await refreshDashboard({ broadcast: true });
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Auto-billing failed');
        return false;
      } finally {
        setBillingBusy(false);
      }
    },
    [selectedCustomerId, customers, paymentMode, generateInvoice, showToast, refreshDashboard]
  );

  const stockLimitMessage = useCallback((sku: SkuRecord) => {
    const available = stockOnHand(sku);
    if (available <= 0) return `${sku.name} is out of stock`;
    return `Only ${formatStockQty(available)} ${sku.base_unit} of ${sku.name} left`;
  }, []);

  const handleProductScanned = useCallback(
    (sku: SkuRecord) => {
      const live = skus.find((s) => s.id === sku.id) ?? sku;
      const available = stockOnHand(live);
      const inCart = cart.find((c) => c.sku.id === live.id)?.qty ?? 0;
      if (inCart + 1 > available + 1e-9) {
        if (soundEnabled) playScanBeep(false);
        showToast(stockLimitMessage(live));
        return;
      }
      if (soundEnabled) playScanBeep(true);
      setLastScannedBanner(`Scanned ${live.name} · ₹${live.selling_price} (${live.gst_rate}% GST incl.)`);
      window.setTimeout(() => {
        setLastScannedBanner((cur) => (cur?.includes(live.name) ? null : cur));
      }, 2400);

      if (autoBillInstant) {
        void billItemsNow([{ sku: live, qty: 1 }]);
        return;
      }

      setCart((prev) => {
        const idx = prev.findIndex((c) => c.sku.id === live.id);
        const ts = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        if (idx >= 0) {
          return prev.map((entry, i) =>
            i === idx ? { ...entry, sku: live, qty: entry.qty + 1, lastScannedAt: ts } : entry
          );
        }
        return [{ sku: live, qty: 1, lastScannedAt: ts }, ...prev];
      });
    },
    [skus, cart, soundEnabled, autoBillInstant, billItemsNow, showToast, stockLimitMessage]
  );

  const processRawCode = useCallback(
    (rawCode: string) => {
      const matched = findSkuByCode(rawCode);
      if (!matched) {
        if (soundEnabled) playScanBeep(false);
        showToast(`No product matched barcode "${rawCode.trim()}"`);
        return;
      }
      handleProductScanned(matched);
    },
    [findSkuByCode, handleProductScanned, soundEnabled, showToast]
  );

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOn(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const startCamera = async () => {
    setCameraError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API unavailable in this browser. Use a USB scanner or click product barcodes below.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOn(true);

      // Attach stream once video mounts
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 60);

      // Native BarcodeDetector (Chrome / Edge / Android)
      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;

      if (DetectorCtor) {
        const detector = new DetectorCtor({
          formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a'],
        });
        scanTimerRef.current = window.setInterval(async () => {
          if (!videoRef.current || videoRef.current.readyState < 2) return;
          try {
            const codes = await detector.detect(videoRef.current);
            const raw = codes[0]?.rawValue?.trim();
            if (!raw) return;
            const now = Date.now();
            if (lastCodeTimeRef.current.code === raw && now - lastCodeTimeRef.current.ts < 1500) {
              return;
            }
            lastCodeTimeRef.current = { code: raw, ts: now };
            processRawCode(raw);
          } catch {
            // frame detect retry
          }
        }, 350);
      } else {
        setCameraError(
          'Live camera preview is active, but native BarcodeDetector is not enabled in this browser. Use a USB barcode gun or tap any product barcode below.'
        );
      }
    } catch {
      setCameraError('Camera permission denied. You can still use a USB barcode gun or quick-scan cards below.');
      stopCamera();
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scanInput.trim()) return;
    processRawCode(scanInput);
    setScanInput('');
    inputRef.current?.focus();
  };

  const cartTotals = useMemo(() => {
    let taxable = 0;
    let cgst = 0;
    let sgst = 0;
    let gross = 0;
    let units = 0;
    for (const item of cart) {
      const lineGross = roundMoney(item.qty * item.sku.selling_price);
      const split = extractInclusiveGst(lineGross, item.sku.gst_rate);
      taxable = roundMoney(taxable + split.taxableValue);
      cgst = roundMoney(cgst + split.cgstAmount);
      sgst = roundMoney(sgst + split.sgstAmount);
      gross = roundMoney(gross + lineGross);
      units += item.qty;
    }
    return { taxable, cgst, sgst, gross, units };
  }, [cart]);

  const shelfSkus = useMemo(() => {
    if (!shelfSearch.trim()) return skus.slice(0, 12);
    const q = shelfSearch.toLowerCase();
    return skus.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.sku_code.toLowerCase().includes(q) ||
        (s.barcode || skuEan13(s.id)).includes(q)
    );
  }, [skus, shelfSearch]);

  const handleCheckoutCart = async () => {
    if (cart.length === 0) return;
    const toBill = cart.map((c) => ({ sku: c.sku, qty: c.qty }));
    const ok = await billItemsNow(toBill);
    if (ok) {
      setCart([]);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end justify-between">
        <div>
          <Link
            href="/addons"
            className="text-[11px] font-medium uppercase tracking-[0.08em] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            ← Marketplace
          </Link>
          <div className="mt-1 flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)]">
              Barcode billing
            </h1>
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              Connected
            </span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Scan a product with the camera, a barcode gun, or a shelf label. Stock comes off the oldest batch, and a GST bill is made.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            className="torus-card inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            Beep {soundEnabled ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            onClick={() => setAutoBillInstant((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
              autoBillInstant
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'torus-card text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            {autoBillInstant ? 'Bill right away: ON' : 'Bill right away: OFF'}
          </button>

          <button
            type="button"
            onClick={() => (cameraOn ? stopCamera() : void startCamera())}
            className="torus-btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            {cameraOn ? <CameraOff className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
            {cameraOn ? 'Stop Camera' : 'Start Camera Scanner'}
          </button>
        </div>
      </div>

      {/* Top KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="torus-card rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Items in Scan Cart</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {cartTotals.units}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            {cart.length} {cart.length === 1 ? 'product' : 'products'}
          </div>
        </div>
        <div className="torus-card rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Cart total</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            ₹{cartTotals.gross.toLocaleString('en-IN')}
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
            Incl. ₹{roundMoney(cartTotals.cgst + cartTotals.sgst).toFixed(2)} GST
          </div>
        </div>
        <div className="torus-card rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Bills Completed (Session)</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {receipts.length}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Stock and GST saved in the books
          </div>
        </div>
        <div className="torus-card rounded-2xl p-4">
          <div className="text-[11px] text-[var(--text-muted)]">Catalog Ready to Scan</div>
          <div className="mt-1 font-mono text-2xl font-bold text-[var(--text-primary)] tabular-nums">
            {skus.length}
          </div>
          <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Barcodes and product codes
          </div>
        </div>
      </div>

      {/* Scan Feedback Toast Bar */}
      {lastScannedBanner && (
        <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{lastScannedBanner}</span>
        </div>
      )}

      {/* Main 2-Column Scanner Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 7 Cols: Camera / USB Gun Input + Quick-Scan Product Barcodes */}
        <div className="lg:col-span-7 space-y-5">
          {/* Scanner Input & Camera Box */}
          <section className="torus-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ScanBarcode className="h-4 w-4 text-[var(--text-primary)]" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Camera and barcode gun
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                {autoBillInstant ? 'Bills itself' : 'Cart'}
              </span>
            </div>

            {cameraOn && (
              <div className="relative overflow-hidden rounded-2xl border border-emerald-500/40 bg-black aspect-video">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="h-full w-full object-cover"
                />
                {/* Viewfinder reticle & animated laser scan line */}
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
                  <div className="relative w-[72%] max-w-[280px] aspect-[16/10] max-h-full rounded-2xl border-2 border-emerald-400/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.45)]">
                    <div className="absolute inset-x-3 top-1/2 h-[2px] bg-emerald-400 shadow-[0_0_12px_#10b981] animate-pulse" />
                  </div>
                </div>
                <div className="absolute bottom-3 left-3 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white">
                  Point camera at any product QR code or EAN barcode
                </div>
              </div>
            )}

            {cameraError && (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300">
                {cameraError}
              </div>
            )}

            {/* USB Hardware Barcode Gun / Keyboard Input */}
            <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
              <div className="relative flex-1">
                <QrCode className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  ref={inputRef}
                  type="text"
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  placeholder="Scan with a barcode gun, or type a barcode or product code (e.g. 8901000000001 or AMUL-MLK-500)..."
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] pl-9 pr-3 py-2.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={billingBusy || !scanInput.trim()}
                className="torus-btn-primary rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                Scan
              </button>
            </form>
          </section>

          {/* Product Barcode Shelf (1-Tap Test Scan / Printable EAN Labels) */}
          <section className="torus-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Product barcodes (tap to try a scan)
                </h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Each product has its own barcode and GST rate.
                </p>
              </div>
              <div className="relative sm:w-52">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                <input
                  type="text"
                  value={shelfSearch}
                  onChange={(e) => setShelfSearch(e.target.value)}
                  placeholder="Filter product or EAN..."
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] pl-8 pr-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
              {shelfSkus.map((sku) => {
                const ean = sku.barcode || skuEan13(sku.id);
                return (
                  <button
                    key={sku.id}
                    type="button"
                    disabled={billingBusy}
                    onClick={() => handleProductScanned(sku)}
                    className="group flex flex-col justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3 text-left hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)] transition-all cursor-pointer disabled:opacity-40"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                          {sku.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[10px] text-[var(--text-muted)]">
                          <span>{sku.sku_code}</span>
                          <span>·</span>
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {sku.gst_rate}% GST
                          </span>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold text-[var(--text-primary)] tabular-nums shrink-0">
                        ₹{sku.selling_price}
                      </span>
                    </div>

                    <div className="flex items-end justify-between gap-2 pt-1 text-[var(--text-primary)]">
                      <MiniBarcodeBars seed={ean} />
                      <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                        {ean}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right 5 Cols: Active Auto-Bill Cart + Recent Auto-Billed Receipts */}
        <div className="lg:col-span-5 space-y-5">
          {/* Active Scan Cart & Checkout */}
          <section className="torus-card rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-hairline)]">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-[var(--text-primary)]" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Incoming Bill Cart
                </h2>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-[11px] text-rose-500 hover:underline cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="p-4 space-y-4">
              {cart.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-strong)] py-8 px-4 text-center text-xs text-[var(--text-muted)]">
                  {autoBillInstant
                    ? 'Bill right away is on. Each scan makes a bill and saves stock and GST.'
                    : 'Scan a barcode or tap any product label on the left to queue items for instant billing.'}
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-hairline)] rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] max-h-64 overflow-y-auto">
                  {cart.map((entry) => {
                    const lineTotal = roundMoney(entry.qty * entry.sku.selling_price);
                    return (
                      <div
                        key={entry.sku.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-medium text-[var(--text-primary)] truncate">
                            {entry.sku.name}
                          </div>
                          <div className="font-mono text-[10px] text-[var(--text-muted)]">
                            ₹{entry.sku.selling_price} · {entry.sku.gst_rate}% GST · HSN{' '}
                            {entry.sku.hsn_code}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) =>
                                prev
                                  .map((c) =>
                                    c.sku.id === entry.sku.id ? { ...c, qty: c.qty - 1 } : c
                                  )
                                  .filter((c) => c.qty > 0)
                              )
                            }
                            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] cursor-pointer"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                            {entry.qty}
                          </span>
                          <button
                            type="button"
                            disabled={entry.qty + 1 > stockOnHand(skus.find((s) => s.id === entry.sku.id) ?? entry.sku) + 1e-9}
                            onClick={() => {
                              const live = skus.find((s) => s.id === entry.sku.id) ?? entry.sku;
                              const available = stockOnHand(live);
                              if (entry.qty + 1 > available + 1e-9) {
                                showToast(stockLimitMessage(live));
                                return;
                              }
                              setCart((prev) =>
                                prev.map((c) =>
                                  c.sku.id === entry.sku.id ? { ...c, sku: live, qty: c.qty + 1 } : c
                                )
                              );
                            }}
                            className="rounded-lg border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <span className="w-14 text-right font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                            ₹{lineTotal}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setCart((prev) => prev.filter((c) => c.sku.id !== entry.sku.id))
                            }
                            className="rounded p-1 text-[var(--text-muted)] hover:text-rose-500 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Payment & Customer Options */}
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'sale_upi', label: 'UPI' },
                    { id: 'sale_cash', label: 'Cash' },
                    { id: 'sale_khata', label: 'Khata' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setPaymentMode(m.id as 'sale_cash' | 'sale_upi' | 'sale_khata')
                      }
                      className={`rounded-xl border py-1.5 text-xs font-medium transition-all cursor-pointer ${
                        paymentMode === m.id
                          ? 'torus-btn-primary border-transparent'
                          : 'border-[var(--border-hairline)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <select
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-input)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="">Walk-in Customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {c.phone ? `(${c.phone})` : ''}
                    </option>
                  ))}
                </select>

                <label className="flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={generateInvoice}
                    onChange={(e) => setGenerateInvoice(e.target.checked)}
                    className="rounded border-[var(--border-strong)]"
                  />
                  <span>Auto-generate GST Tax Invoice (printable PDF in Invoicing)</span>
                </label>
              </div>

              {/* MRP-Inclusive Totals */}
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-elevated)] p-3.5 space-y-1 font-mono text-xs tabular-nums">
                <div className="flex justify-between text-[var(--text-muted)]">
                  <span>Taxable Value</span>
                  <span>₹{cartTotals.taxable.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[var(--text-muted)]">
                  <span>CGST + SGST (Incl.)</span>
                  <span>₹{roundMoney(cartTotals.cgst + cartTotals.sgst).toFixed(2)}</span>
                </div>
                <div className="flex justify-between pt-2 border-t border-[var(--border-hairline)] text-sm font-bold text-[var(--text-primary)]">
                  <span>Total Payable</span>
                  <span>₹{cartTotals.gross.toFixed(2)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={billingBusy || cart.length === 0}
                onClick={() => void handleCheckoutCart()}
                className="torus-btn-primary w-full rounded-xl py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                {billingBusy
                  ? 'Making the bill...'
                  : `Complete Bill · ₹${cartTotals.gross.toLocaleString('en-IN')}`}
              </button>
            </div>
          </section>

          {/* Auto-Billed Receipts Feed */}
          <section className="torus-card rounded-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border-hairline)]">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Recent bills ({receipts.length})
              </h2>
              <Link
                href="/invoicing"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <FileSpreadsheet className="h-3 w-3" />
                GST PDFs →
              </Link>
            </div>
            <div className="divide-y divide-[var(--border-hairline)]">
              {receipts.length === 0 ? (
                <div className="p-5 text-center text-xs text-[var(--text-muted)]">
                  Completed barcode bills will appear here with instant Undo &amp; GST invoice links.
                </div>
              ) : (
                receipts.map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-2 px-4 py-3 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-[var(--text-primary)] truncate">
                        {rec.transaction.summary}
                      </div>
                      <div className="mt-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                        {rec.time}
                        {rec.invoice ? ` · ${rec.invoice.invoice_number}` : ''} · GST ₹
                        {rec.gstTotal.toFixed(2)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                        ₹{rec.total}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleUndo(rec.transaction.id)}
                        title="Undo bill"
                        className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-rose-500 cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
