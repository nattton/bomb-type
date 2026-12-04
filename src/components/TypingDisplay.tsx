import { AlertCircle, CheckCircle2, Keyboard } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CompositionEvent,
} from 'react';
import type { Lang } from '../shared/schemas';

export interface TypingStats {
  wpm: number;
  accuracy: number;
  correctKeystrokes: number;
  totalKeystrokes: number;
  mistakes: number;
  elapsedMs: number;
  progress: number;
  completed: boolean;
}

interface TypingDisplayProps {
  phrase: string;
  lang: Lang;
  active?: boolean;
  onKeystroke?: (correct: boolean) => void;
  onStatsChange?: (stats: TypingStats) => void;
  onComplete?: (stats: TypingStats) => void;
}

interface GraphemeCluster {
  segment: string;
  start: number;
  end: number;
}

function segmentGraphemes(text: string, lang: Lang): GraphemeCluster[] {
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter(lang, { granularity: 'grapheme' });
    const clusters: GraphemeCluster[] = [];
    for (const part of segmenter.segment(text)) {
      clusters.push({
        segment: part.segment,
        start: part.index,
        end: part.index + part.segment.length,
      });
    }
    return clusters;
  }

  const clusters: GraphemeCluster[] = [];
  let index = 0;
  for (const ch of text) {
    clusters.push({ segment: ch, start: index, end: index + ch.length });
    index += ch.length;
  }
  return clusters;
}

function computeStats(
  correctKeystrokes: number,
  totalKeystrokes: number,
  mistakes: number,
  startedAt: number | null,
  now: number,
  cursor: number,
  phraseLength: number,
): TypingStats {
  const completed = phraseLength > 0 && cursor >= phraseLength;
  const elapsedMs = startedAt !== null ? Math.max(now - startedAt, 0) : 0;
  const elapsedMinutes = elapsedMs / 60_000;
  const wpm =
    startedAt !== null && elapsedMs >= 200 && correctKeystrokes > 0
      ? Math.round((correctKeystrokes / 5 / elapsedMinutes) * 10) / 10
      : 0;
  const accuracy =
    totalKeystrokes === 0 ? 100 : Math.round((correctKeystrokes / totalKeystrokes) * 1000) / 10;
  const progress =
    phraseLength === 0 ? 0 : Math.min(100, Math.round((cursor / phraseLength) * 100));

  return {
    wpm,
    accuracy,
    correctKeystrokes,
    totalKeystrokes,
    mistakes,
    elapsedMs,
    progress,
    completed,
  };
}

export function TypingDisplay({
  phrase,
  lang,
  active = true,
  onKeystroke,
  onStatsChange,
  onComplete,
}: TypingDisplayProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const isComposingRef = useRef(false);
  const flashTimerRef = useRef<number | null>(null);
  const completedFiredRef = useRef(false);

  const [cursor, setCursor] = useState(0);
  const [correctKeystrokes, setCorrectKeystrokes] = useState(0);
  const [totalKeystrokes, setTotalKeystrokes] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [isFocused, setIsFocused] = useState(false);
  const [errorFlash, setErrorFlash] = useState(false);
  const [shakeCount, setShakeCount] = useState(0);

  const clusters = useMemo(() => segmentGraphemes(phrase, lang), [phrase, lang]);

  const focusInput = useCallback(() => {
    if (!active) return;
    inputRef.current?.focus({ preventScroll: true });
  }, [active]);

  // Reset typing state whenever the phrase changes
  useEffect(() => {
    setCursor(0);
    setCorrectKeystrokes(0);
    setTotalKeystrokes(0);
    setMistakes(0);
    setStartedAt(null);
    setNow(Date.now());
    setErrorFlash(false);
    completedFiredRef.current = false;
    isComposingRef.current = false;
    if (active) {
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [phrase, active]);

  // Keep hidden input focused during gameplay when window regains focus or user starts typing
  useEffect(() => {
    if (!active) return;

    const handleWindowFocus = () => focusInput();
    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        target !== inputRef.current &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.activeElement !== inputRef.current) {
        focusInput();
      }
    };

    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('keydown', handleWindowKeyDown);
    return () => {
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('keydown', handleWindowKeyDown);
    };
  }, [active, focusInput]);

  // Clean up flash timer on unmount
  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  // Live WPM ticker while phrase is in progress
  const isCompleted = phrase.length > 0 && cursor >= phrase.length;
  useEffect(() => {
    if (!active || startedAt === null || isCompleted) return;
    const interval = window.setInterval(() => {
      setNow(Date.now());
    }, 250);
    return () => window.clearInterval(interval);
  }, [active, startedAt, isCompleted]);

  const stats = useMemo(
    () =>
      computeStats(
        correctKeystrokes,
        totalKeystrokes,
        mistakes,
        startedAt,
        now,
        cursor,
        phrase.length,
      ),
    [correctKeystrokes, totalKeystrokes, mistakes, startedAt, now, cursor, phrase.length],
  );

  useEffect(() => {
    onStatsChange?.(stats);
  }, [stats, onStatsChange]);

  const triggerErrorFeedback = useCallback(() => {
    setErrorFlash(true);
    setShakeCount((count) => count + 1);
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setErrorFlash(false);
    }, 300);
  }, []);

  const processInputValue = useCallback(
    (incomingValue: string) => {
      if (!active || isCompleted) return;

      // Ignore backspace/deletion attempts that shorten below the confirmed prefix
      if (incomingValue.length <= cursor) {
        return;
      }

      const added = incomingValue.slice(cursor);
      if (!added) return;

      const timestamp = Date.now();
      const effectiveStart = startedAt ?? timestamp;
      if (startedAt === null) {
        setStartedAt(timestamp);
      }
      setNow(timestamp);

      let nextCursor = cursor;
      let addedCorrect = 0;
      let addedTotal = 0;
      let addedMistakes = 0;

      for (let i = 0; i < added.length; i += 1) {
        if (nextCursor >= phrase.length) break;
        const ch = added[i];
        addedTotal += 1;
        if (ch === phrase[nextCursor]) {
          addedCorrect += 1;
          nextCursor += 1;
          onKeystroke?.(true);
        } else {
          addedMistakes += 1;
          onKeystroke?.(false);
          triggerErrorFeedback();
          break;
        }
      }

      const nextCorrect = correctKeystrokes + addedCorrect;
      const nextTotal = totalKeystrokes + addedTotal;
      const nextMistakes = mistakes + addedMistakes;

      setCursor(nextCursor);
      setCorrectKeystrokes(nextCorrect);
      setTotalKeystrokes(nextTotal);
      setMistakes(nextMistakes);

      if (nextCursor >= phrase.length && phrase.length > 0 && !completedFiredRef.current) {
        completedFiredRef.current = true;
        const finalStats = computeStats(
          nextCorrect,
          nextTotal,
          nextMistakes,
          effectiveStart,
          timestamp,
          nextCursor,
          phrase.length,
        );
        onComplete?.(finalStats);
      }
    },
    [
      active,
      isCompleted,
      cursor,
      startedAt,
      phrase,
      correctKeystrokes,
      totalKeystrokes,
      mistakes,
      triggerErrorFeedback,
      onKeystroke,
      onComplete,
    ],
  );

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (isComposingRef.current) return;
    processInputValue(event.target.value);
  };

  const handleCompositionStart = () => {
    isComposingRef.current = true;
  };

  const handleCompositionEnd = (event: CompositionEvent<HTMLInputElement>) => {
    isComposingRef.current = false;
    processInputValue(event.currentTarget.value);
  };

  const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    setIsFocused(false);
    if (!active) return;

    const nextTarget = event.relatedTarget as HTMLElement | null;
    if (
      nextTarget &&
      (nextTarget.tagName === 'BUTTON' ||
        nextTarget.tagName === 'A' ||
        nextTarget.tagName === 'INPUT' ||
        nextTarget.tagName === 'SELECT' ||
        nextTarget.tagName === 'TEXTAREA')
    ) {
      return;
    }

    window.requestAnimationFrame(() => {
      focusInput();
    });
  };

  const confirmedValue = phrase.slice(0, cursor);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <div className="spark-card rounded-2xl px-4 py-3">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Speed</p>
          <p className="mt-0.5 font-mono text-2xl font-bold text-[#f9ae62]">
            {stats.wpm.toFixed(1)}
            <span className="ml-1 text-xs font-medium text-slate-400">WPM</span>
          </p>
        </div>

        <div className="spark-card rounded-2xl px-4 py-3">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Accuracy</p>
          <p
            className={`mt-0.5 font-mono text-2xl font-bold ${
              stats.accuracy >= 95
                ? 'text-emerald-400'
                : stats.accuracy >= 85
                  ? 'text-[#f9ae62]'
                  : 'text-rose-400'
            }`}
          >
            {stats.accuracy.toFixed(1)}
            <span className="ml-0.5 text-xs font-medium text-slate-400">%</span>
          </p>
        </div>

        <div className="spark-card rounded-2xl px-4 py-3">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">Progress</p>
          <p className="mt-0.5 font-mono text-2xl font-bold text-white">
            {stats.progress}
            <span className="ml-0.5 text-xs font-medium text-slate-400">%</span>
          </p>
        </div>
      </div>

      <div
        role="group"
        aria-label="Typing area"
        onClick={focusInput}
        className={`relative cursor-text rounded-3xl border-2 p-6 sm:p-8 transition-colors duration-150 backdrop-blur-md ${
          errorFlash
            ? 'border-rose-500 bg-rose-950/40 shadow-[0_0_28px_rgba(244,63,94,0.35)]'
            : isCompleted
              ? 'border-emerald-400/70 bg-emerald-950/25'
              : isFocused
                ? 'border-[#4d84f5]/75 bg-[#001c46]/85 shadow-[0_0_32px_rgba(0,80,240,0.28)]'
                : 'border-[#4d84f5]/25 bg-[#001638]/75'
        }`}
      >
        <input
          ref={inputRef}
          type="text"
          value={confirmedValue}
          onChange={handleChange}
          onCompositionStart={handleCompositionStart}
          onCompositionEnd={handleCompositionEnd}
          onFocus={() => setIsFocused(true)}
          onBlur={handleBlur}
          onPaste={(e) => e.preventDefault()}
          aria-label="Type the displayed phrase"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          disabled={!active}
          className="fixed top-0 left-0 size-px opacity-0 pointer-events-none"
        />

        <div key={shakeCount} className={errorFlash ? 'animate-typing-shake' : undefined}>
          <p
            lang={lang}
            className={`select-none break-words ${
              lang === 'th'
                ? 'text-2xl sm:text-3xl font-medium leading-[2.3] tracking-normal'
                : 'font-mono text-2xl sm:text-3xl font-medium leading-relaxed tracking-wide'
            }`}
          >
            {clusters.map((cluster) => {
              const isTyped = cluster.end <= cursor;
              const isPartial = cluster.start < cursor && cursor < cluster.end;
              const isCurrent = cluster.start === cursor;

              if (isPartial) {
                const typedPart = cluster.segment.slice(0, cursor - cluster.start);
                return (
                  <span
                    key={cluster.start}
                    className={`relative inline-block rounded-md px-0.5 transition-colors ${
                      errorFlash
                        ? 'bg-rose-500/35 ring-1 ring-rose-400'
                        : 'bg-[#0050f0]/30 ring-1 ring-[#f68b1f]/80'
                    }`}
                  >
                    {/* Full cluster intact so upper/lower vowels & tone marks stay perfectly aligned */}
                    <span className={errorFlash ? 'text-rose-200' : 'text-[#f9ae62]'}>
                      {cluster.segment}
                    </span>
                    {/* Typed prefix overlaid in bright green right on top */}
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 px-0.5 text-emerald-300"
                    >
                      {typedPart}
                    </span>
                  </span>
                );
              }

              let className = 'text-slate-400/80';
              if (isTyped) {
                className = 'text-emerald-300';
              } else if (isCurrent) {
                className = errorFlash
                  ? 'inline-block rounded-md bg-rose-500/35 px-0.5 text-rose-200 ring-1 ring-rose-400'
                  : 'inline-block rounded-md bg-[#0050f0]/40 px-0.5 text-white ring-1 ring-[#f68b1f]/80';
              }

              const displayChar = cluster.segment === ' ' && isCurrent ? '\u00A0' : cluster.segment;

              return (
                <span key={cluster.start} className={className}>
                  {displayChar}
                </span>
              );
            })}
          </p>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/80 pt-3 font-mono text-xs">
          <div className="flex items-center gap-2">
            {isCompleted ? (
              <span className="flex items-center gap-1.5 text-emerald-400">
                <CheckCircle2 className="size-4" />
                DEFUSED — Phrase complete!
              </span>
            ) : errorFlash ? (
              <span className="flex items-center gap-1.5 text-red-400">
                <AlertCircle className="size-4" />
                Wrong key — try again
              </span>
            ) : isFocused ? (
              <span className="flex items-center gap-1.5 text-emerald-400">
                <Keyboard className="size-4" />
                Keyboard locked ({lang === 'th' ? '🇹🇭 TH' : '🇺🇸 EN'}) — start typing
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-amber-400">
                <Keyboard className="size-4" />
                Click here or press any key to focus
              </span>
            )}
          </div>

          <span className="text-zinc-500">
            {cursor}/{phrase.length} chars · {mistakes} {mistakes === 1 ? 'miss' : 'misses'}
          </span>
        </div>
      </div>
    </div>
  );
}
