import type { McpTraceEvent } from '@torus/shared';

type TraceListener = (event: McpTraceEvent) => void;

const MAX_HISTORY = 120;
const history: McpTraceEvent[] = [];
const listeners = new Set<TraceListener>();

export function emitTrace(event: McpTraceEvent): void {
  history.unshift(event);
  if (history.length > MAX_HISTORY) {
    history.length = MAX_HISTORY;
  }
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // Ignore broken stream listeners
    }
  }
}

export function subscribeTrace(listener: TraceListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getTraceHistory(limit = 50): McpTraceEvent[] {
  return history.slice(0, limit);
}

export function clearTraceHistory(): void {
  history.length = 0;
}
