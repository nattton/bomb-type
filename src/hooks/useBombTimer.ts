import { useCallback, useEffect, useRef, useState } from 'react';
import { GAME_SETTINGS } from '../config/gameSettings';

interface UseBombTimerOptions {
  initialSeconds?: number;
  dangerThreshold?: number;
  onTick?: (urgent: boolean) => void;
  onExplode?: () => void;
}

export interface UseBombTimerResult {
  timeLeft: number;
  isRunning: boolean;
  isDanger: boolean;
  isExploded: boolean;
  start: (seconds?: number) => void;
  addTime: (bonusSeconds: number) => void;
  stop: () => void;
  reset: (seconds?: number) => void;
}

const NORMAL_TICK_MS = GAME_SETTINGS.timer.normalTickMs;
const URGENT_TICK_MS = GAME_SETTINGS.timer.urgentTickMs;

export function useBombTimer({
  initialSeconds = GAME_SETTINGS.timer.initialSeconds,
  dangerThreshold = GAME_SETTINGS.timer.dangerThresholdSeconds,
  onTick,
  onExplode,
}: UseBombTimerOptions = {}): UseBombTimerResult {
  const [timeLeft, setTimeLeft] = useState(initialSeconds);
  const [isRunning, setIsRunning] = useState(false);
  const [isExploded, setIsExploded] = useState(false);

  const rafIdRef = useRef<number | null>(null);
  const lastFrameRef = useRef<number | null>(null);
  const timeLeftRef = useRef<number>(initialSeconds);
  const tickAccumRef = useRef<number>(0);
  const runningRef = useRef<boolean>(false);

  const onTickRef = useRef(onTick);
  const onExplodeRef = useRef(onExplode);
  useEffect(() => {
    onTickRef.current = onTick;
    onExplodeRef.current = onExplode;
  }, [onTick, onExplode]);

  const cancelFrame = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    lastFrameRef.current = null;
  }, []);

  const loop = useCallback(
    (now: number) => {
      if (!runningRef.current) return;

      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }

      const deltaMs = Math.min(now - lastFrameRef.current, 100);
      lastFrameRef.current = now;

      const nextTime = Math.max(0, timeLeftRef.current - deltaMs / 1000);
      timeLeftRef.current = nextTime;
      setTimeLeft(nextTime);

      if (nextTime <= 0) {
        runningRef.current = false;
        setIsRunning(false);
        setIsExploded(true);
        cancelFrame();
        onExplodeRef.current?.();
        return;
      }

      const urgent = nextTime <= dangerThreshold;
      const tickInterval = urgent ? URGENT_TICK_MS : NORMAL_TICK_MS;
      tickAccumRef.current += deltaMs;
      if (tickAccumRef.current >= tickInterval) {
        tickAccumRef.current = 0;
        onTickRef.current?.(urgent);
      }

      rafIdRef.current = window.requestAnimationFrame(loop);
    },
    [cancelFrame, dangerThreshold],
  );

  const start = useCallback(
    (seconds = initialSeconds) => {
      cancelFrame();
      timeLeftRef.current = seconds;
      tickAccumRef.current = 0;
      runningRef.current = true;
      setTimeLeft(seconds);
      setIsExploded(false);
      setIsRunning(true);
      onTickRef.current?.(seconds <= dangerThreshold);
      rafIdRef.current = window.requestAnimationFrame(loop);
    },
    [cancelFrame, dangerThreshold, initialSeconds, loop],
  );

  const addTime = useCallback((bonusSeconds: number) => {
    if (!runningRef.current) return;
    const next = Math.min(GAME_SETTINGS.timer.maxSeconds, timeLeftRef.current + bonusSeconds);
    timeLeftRef.current = next;
    setTimeLeft(next);
  }, []);

  const stop = useCallback(() => {
    runningRef.current = false;
    setIsRunning(false);
    cancelFrame();
  }, [cancelFrame]);

  const reset = useCallback(
    (seconds = initialSeconds) => {
      runningRef.current = false;
      cancelFrame();
      timeLeftRef.current = seconds;
      tickAccumRef.current = 0;
      setTimeLeft(seconds);
      setIsRunning(false);
      setIsExploded(false);
    },
    [cancelFrame, initialSeconds],
  );

  useEffect(() => {
    return () => {
      runningRef.current = false;
      cancelFrame();
    };
  }, [cancelFrame]);

  return {
    timeLeft,
    isRunning,
    isDanger: isRunning && timeLeft <= dangerThreshold && timeLeft > 0,
    isExploded,
    start,
    addTime,
    stop,
    reset,
  };
}
