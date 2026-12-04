import { useCallback, useEffect, useRef, useState } from 'react';
import { loadLeaderboardCache, saveLeaderboardCache } from '../lib/offlineCache';
import type { LeaderboardLangFilter, LeaderboardResponse } from '../shared/schemas';

export interface LeaderboardSnapshot {
  updated_at: string;
  best: Record<LeaderboardLangFilter, LeaderboardResponse>;
  allRuns: Record<LeaderboardLangFilter, LeaderboardResponse>;
}

export type SocketStatus = 'connecting' | 'connected' | 'reconnecting';

function loadCachedSnapshot(): LeaderboardSnapshot | null {
  const all = loadLeaderboardCache('all');
  const th = loadLeaderboardCache('th');
  const en = loadLeaderboardCache('en');
  if (!all && !th && !en) return null;

  const empty = (lang: LeaderboardLangFilter): LeaderboardResponse => ({
    lang,
    entries: [],
    top_squads: [],
  });

  const resolvedAll = all ?? empty('all');
  const resolvedTh = th ?? empty('th');
  const resolvedEn = en ?? empty('en');

  return {
    updated_at: new Date().toISOString(),
    best: { all: resolvedAll, th: resolvedTh, en: resolvedEn },
    allRuns: { all: resolvedAll, th: resolvedTh, en: resolvedEn },
  };
}

export function useLeaderboardSocket() {
  const [snapshot, setSnapshot] = useState<LeaderboardSnapshot | null>(() => loadCachedSnapshot());
  const [status, setStatus] = useState<SocketStatus>('connecting');
  const [hasReceivedLive, setHasReceivedLive] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const attemptRef = useRef(0);
  const disposedRef = useRef(false);

  const clearTimers = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (pingTimerRef.current !== null) {
      window.clearInterval(pingTimerRef.current);
      pingTimerRef.current = null;
    }
  }, []);

  const connect = useCallback(() => {
    if (disposedRef.current || typeof window === 'undefined') return;

    clearTimers();
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }

    setStatus(attemptRef.current === 0 ? 'connecting' : 'reconnecting');

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/leaderboard/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      if (disposedRef.current) {
        ws.close();
        return;
      }
      attemptRef.current = 0;
      setStatus('connected');

      pingTimerRef.current = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send('ping');
        }
      }, 30_000);
    };

    ws.onmessage = (event) => {
      if (typeof event.data !== 'string' || event.data === 'pong') return;
      try {
        const parsed = JSON.parse(event.data) as {
          type?: string;
          data?: LeaderboardSnapshot;
        };
        if (parsed.type === 'snapshot' && parsed.data) {
          setSnapshot(parsed.data);
          setHasReceivedLive(true);
          saveLeaderboardCache('all', parsed.data.best.all);
          saveLeaderboardCache('th', parsed.data.best.th);
          saveLeaderboardCache('en', parsed.data.best.en);
        }
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onerror = () => {
      try {
        ws.close();
      } catch {
        // Ignore
      }
    };

    ws.onclose = () => {
      if (disposedRef.current) return;
      clearTimers();
      setStatus('reconnecting');
      const delayMs = Math.min(10_000, 1000 * Math.pow(2, attemptRef.current));
      attemptRef.current += 1;
      reconnectTimerRef.current = window.setTimeout(() => {
        connect();
      }, delayMs);
    };
  }, [clearTimers]);

  useEffect(() => {
    disposedRef.current = false;
    connect();

    return () => {
      disposedRef.current = true;
      clearTimers();
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {
          // Ignore
        }
        wsRef.current = null;
      }
    };
  }, [connect, clearTimers]);

  const requestRefresh = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send('refresh');
    } else {
      attemptRef.current = 0;
      connect();
    }
  }, [connect]);

  return {
    snapshot,
    status,
    isLoading: !snapshot && status === 'connecting',
    isConnected: status === 'connected',
    usingOfflineCache: status === 'reconnecting' && snapshot !== null,
    hasReceivedLive,
    requestRefresh,
  };
}
