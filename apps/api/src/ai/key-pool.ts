export interface RotatedKeySlot {
  key: string;
  slotLabel: string;
}

/**
 * Parses 0, 1, 2, 3, or N API keys from comma-separated, newline-separated,
 * or array inputs, trimming whitespace and preserving first-seen uniqueness.
 */
export function parseKeyPool(...values: Array<string | string[] | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const val of values) {
    if (!val) continue;
    const chunks = Array.isArray(val) ? val : [val];
    for (const chunk of chunks) {
      if (typeof chunk !== 'string') continue;
      for (const rawPart of chunk.split(/[\r\n,]+/)) {
        const trimmed = rawPart.trim();
        if (!trimmed || seen.has(trimmed)) continue;
        seen.add(trimmed);
        result.push(trimmed);
      }
    }
  }

  return result;
}

/**
 * Returns the key pool starting at a random index (or deterministic startIndex)
 * and wrapping around all remaining keys for even distribution and automatic failover.
 * Never exposes raw key material in `slotLabel`.
 */
export function getRotatedKeyOrder(
  keys: string[],
  options?: { singleLabel?: string; startIndex?: number }
): RotatedKeySlot[] {
  const clean = parseKeyPool(keys);
  if (clean.length === 0) return [];

  if (clean.length === 1) {
    return [
      {
        key: clean[0],
        slotLabel: options?.singleLabel ?? 'Server Key',
      },
    ];
  }

  const total = clean.length;
  const start =
    typeof options?.startIndex === 'number' && Number.isFinite(options.startIndex)
      ? ((Math.floor(options.startIndex) % total) + total) % total
      : Math.floor(Math.random() * total);

  const ordered: RotatedKeySlot[] = [];
  for (let offset = 0; offset < total; offset++) {
    const idx = (start + offset) % total;
    ordered.push({
      key: clean[idx],
      slotLabel: `Key #${idx + 1}/${total}`,
    });
  }
  return ordered;
}

export function isAuthOrQuotaFailure(status: number): boolean {
  return status === 401 || status === 402 || status === 403;
}

export function isRetryableHttpStatus(status: number): boolean {
  return [401, 402, 403, 408, 429, 500, 502, 503, 504].includes(status);
}

export function formatHttpFailureReason(status: number): string {
  switch (status) {
    case 401:
      return 'HTTP 401 (Unauthorized)';
    case 402:
      return 'HTTP 402 (Quota Exhausted)';
    case 403:
      return 'HTTP 403 (Forbidden)';
    case 404:
      return 'HTTP 404 (Model Unavailable)';
    case 408:
      return 'HTTP 408 (Timeout)';
    case 429:
      return 'HTTP 429 (Rate Limited)';
    case 500:
      return 'HTTP 500 (Server Error)';
    case 502:
      return 'HTTP 502 (Bad Gateway)';
    case 503:
      return 'HTTP 503 (Service Unavailable)';
    case 504:
      return 'HTTP 504 (Gateway Timeout)';
    default:
      return `HTTP ${status}`;
  }
}

export function sanitizeAttemptReason(err: unknown, timeoutMs?: number): string {
  if (err instanceof Error && err.name === 'AbortError') {
    return timeoutMs ? `Timeout (${Math.round(timeoutMs / 1000)}s)` : 'Timeout';
  }
  const raw = err instanceof Error ? err.message : String(err);
  const redacted = raw
    .replace(/key=[^&\s]+/gi, 'key=[redacted]')
    .replace(/AIza[A-Za-z0-9_-]{10,}/g, '[redacted]')
    .replace(/sk-[A-Za-z0-9_-]{10,}/g, '[redacted]')
    .replace(/gsk_[A-Za-z0-9_-]{10,}/g, '[redacted]')
    .trim();
  if (!redacted) return 'Request failed';
  return redacted.length > 140 ? `${redacted.slice(0, 137)}...` : redacted;
}
