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
  const [showOfflineBanner, setShowOfflineBanner] = useState(false);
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
    const prevWs = wsRef.current;
    wsRef.current = null;
    if (prevWs) {
      prevWs.onopen = null;
      prevWs.onmessage = null;
      prevWs.onerror = null;
      prevWs.onclose = null;
      try {
        prevWs.close();
      } catch {
        // Ignore
      }
    }

    if (attemptRef.current === 0) {
      setStatus('connecting');
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/leaderboard/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      if (disposedRef.current || wsRef.current !== ws) {
        ws.close();
        return;
      }
      attemptRef.current = 0;
      setStatus('connected');
      setShowOfflineBanner(false);

      pingTimerRef.current = window.setInterval(() => {
        if (wsRef.current === ws && ws.readyState === WebSocket.OPEN) {
          ws.send('ping');
        }
      }, 30_000);
    };

    ws.onmessage = (event) => {
      if (disposedRef.current || wsRef.current !== ws) return;
      if (typeof event.data !== 'string' || event.data === 'pong') return;
      try {
        const parsed = JSON.parse(event.data) as {
          type?: string;
          data?: LeaderboardSnapshot;
        };
        if (parsed.type === 'snapshot' && parsed.data) {
          setSnapshot(parsed.data);
          setHasReceivedLive(true);
          setShowOfflineBanner(false);
          saveLeaderboardCache('all', parsed.data.best.all);
          saveLeaderboardCache('th', parsed.data.best.th);
          saveLeaderboardCache('en', parsed.data.best.en);
        }
      } catch {
        // Ignore malformed messages
      }
    };

    ws.onerror = () => {
      if (wsRef.current !== ws) return;
      try {
        ws.close();
      } catch {
        // Ignore
      }
    };

    ws.onclose = () => {
      if (disposedRef.current || wsRef.current !== ws) return;
      wsRef.current = null;
      clearTimers();
      setStatus('reconnecting');
      attemptRef.current += 1;
      if (attemptRef.current >= 2) {
        setShowOfflineBanner(true);
      }
      const delayMs = Math.min(10_000, 1000 * Math.pow(2, attemptRef.current - 1));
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
      const ws = wsRef.current;
      wsRef.current = null;
      if (ws) {
        ws.onopen = null;
        ws.onmessage = null;
        ws.onerror = null;
        ws.onclose = null;
        try {
          ws.close();
        } catch {
          // Ignore
        }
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
    usingOfflineCache: showOfflineBanner && snapshot !== null,
    hasReceivedLive,
    requestRefresh,
  };
}
