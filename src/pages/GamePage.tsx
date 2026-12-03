import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Bomb,
  CheckCircle2,
  CloudOff,
  Crown,
  Keyboard,
  LogOut,
  Medal,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BombVisual } from '../components/BombVisual';
import { ConfettiBurst } from '../components/ConfettiBurst';
import { QuickLoginCard } from '../components/QuickLoginCard';
import { TypingDisplay, type TypingStats } from '../components/TypingDisplay';
import { GAME_SETTINGS, getDifficultyForBomb } from '../config/gameSettings';
import { DEFAULT_PHRASES, numericTierToPhraseTier, type PhraseTier } from '../data/defaultPhrases';
import { soundManager } from '../engine/SoundManager';
import { useBombTimer } from '../hooks/useBombTimer';
import {
  fetchGameSettings,
  fetchLeaderboard,
  fetchPhrases,
  submitScore,
  type ScoreRank,
} from '../lib/api';
import { saveOfflineScore } from '../lib/offlineCache';
import { DEFAULT_LIVE_GAME_SETTINGS, type Lang } from '../shared/schemas';
import { usePlayerStore } from '../store/usePlayerStore';

type GamePhase = 'IDLE' | 'COUNTDOWN' | 'PLAYING' | 'RESULT';
type CountdownStep = 3 | 2 | 1 | 'GO';

interface RunResult {
  bombsDefused: number;
  wpm: number;
  accuracy: number;
}

const PERSONAL_BEST_PREFIX = 'bomb-type-pb:';

function checkAndUpdatePersonalBest(
  name: string,
  lang: Lang,
  bombsDefused: number,
  wpm: number,
): boolean {
  if (bombsDefused <= 0) return false;
  const key = `${PERSONAL_BEST_PREFIX}${name.trim().toLowerCase()}:${lang}`;
  try {
    const raw = window.localStorage.getItem(key);
    const prev = raw ? (JSON.parse(raw) as { bombsDefused: number; wpm: number }) : null;
    const isBetter =
      !prev ||
      bombsDefused > prev.bombsDefused ||
      (bombsDefused === prev.bombsDefused && wpm > prev.wpm);
    if (isBetter) {
      window.localStorage.setItem(key, JSON.stringify({ bombsDefused, wpm }));
      return prev !== null; // True when beating an existing personal best
    }
    return false;
  } catch {
    return false;
  }
}

export function GamePage() {
  const queryClient = useQueryClient();
  const { player, login, setLang, logout } = usePlayerStore();

  const [phase, setPhase] = useState<GamePhase>('IDLE');
  const [countdownStep, setCountdownStep] = useState<CountdownStep>(3);
  const [bombsDefused, setBombsDefused] = useState(0);
  const [perfectStreak, setPerfectStreak] = useState(0);
  const [currentPhrase, setCurrentPhrase] = useState('');
  const [defuseStamp, setDefuseStamp] = useState<{
    key: number;
    bonus: number;
    streakBonus?: number;
    streakCount?: number;
  } | null>(null);
  const [isMuted, setIsMuted] = useState(() => soundManager.isMuted());
  const [explosionShakeKey, setExplosionShakeKey] = useState(0);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [submittedEntryId, setSubmittedEntryId] = useState<number | null>(null);
  const [submittedRank, setSubmittedRank] = useState<ScoreRank | null>(null);
  const [highScoreBanner, setHighScoreBanner] = useState<'number-one' | 'personal-best' | null>(
    null,
  );
  const [confettiKey, setConfettiKey] = useState<number | null>(null);
  const [submissionStatus, setSubmissionStatus] = useState<
    'idle' | 'submitting' | 'saved' | 'offline'
  >('idle');

  const usedPhrasesRef = useRef<Set<string>>(new Set());
  const sessionCorrectRef = useRef(0);
  const sessionTotalRef = useRef(0);
  const sessionStartRef = useRef<number | null>(null);
  const bombsDefusedRef = useRef(0);
  const perfectStreakRef = useRef(0);
  const transitionTimerRef = useRef<number | null>(null);
  const stampTimerRef = useRef<number | null>(null);

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: fetchGameSettings,
    staleTime: 30_000,
    retry: 1,
  });

  const liveSettings = settingsQuery.data?.settings ?? DEFAULT_LIVE_GAME_SETTINGS;
  const liveSettingsRef = useRef(liveSettings);
  useEffect(() => {
    liveSettingsRef.current = liveSettings;
  }, [liveSettings]);

  const activeLang: Lang = player?.lang ?? 'en';
  const currentBombNumber = bombsDefused + 1;
  const currentDifficulty = getDifficultyForBomb(currentBombNumber, liveSettings);

  const customPhrasesQuery = useQuery({
    queryKey: ['phrases', activeLang],
    queryFn: () => fetchPhrases({ lang: activeLang }),
    enabled: player !== null,
  });

  const resultLeaderboardQuery = useQuery({
    queryKey: ['leaderboard', activeLang, 'result', submittedEntryId],
    queryFn: () => fetchLeaderboard(activeLang),
    enabled: phase === 'RESULT' && submissionStatus === 'saved',
  });

  const customPhrasesByTier = useMemo(() => {
    const grouped: Record<PhraseTier, string[]> = { EASY: [], MEDIUM: [], BOSS: [] };
    for (const item of customPhrasesQuery.data?.phrases ?? []) {
      grouped[numericTierToPhraseTier(item.tier)].push(item.text);
    }
    return grouped;
  }, [customPhrasesQuery.data]);

  const pickPhrase = useCallback(
    (lang: Lang, tier: PhraseTier): string => {
      const pool = [...DEFAULT_PHRASES[lang][tier], ...customPhrasesByTier[tier]];
      if (pool.length === 0) return '';

      const unused = pool.filter((item) => !usedPhrasesRef.current.has(item));
      const source = unused.length > 0 ? unused : pool;
      const chosen = source[Math.floor(Math.random() * source.length)];
      usedPhrasesRef.current.add(chosen);
      return chosen;
    },
    [customPhrasesByTier],
  );

  const pickPhraseRef = useRef(pickPhrase);
  useEffect(() => {
    pickPhraseRef.current = pickPhrase;
  }, [pickPhrase]);

  const submitScoreMutation = useMutation({
    mutationFn: submitScore,
    onSuccess: (data) => {
      setSubmittedEntryId(data.entry.id);
      setSubmittedRank(data.rank ?? null);
      setSubmissionStatus('saved');
      queryClient.invalidateQueries({ queryKey: ['leaderboard'] });

      const isNewNumberOne = data.rank?.lang === 1 && data.entry.bombs_defused > 0;
      const isNewPersonalBest = checkAndUpdatePersonalBest(
        data.entry.name,
        data.entry.lang,
        data.entry.bombs_defused,
        data.entry.wpm,
      );

      if (isNewNumberOne) {
        setHighScoreBanner('number-one');
        setConfettiKey(Date.now());
        soundManager.playNewLeaderFanfare();
      } else if (isNewPersonalBest) {
        setHighScoreBanner('personal-best');
        setConfettiKey(Date.now());
        soundManager.playPerfectStreakChime();
      }
    },
    onError: (_err, payload) => {
      saveOfflineScore(payload);
      setSubmittedEntryId(null);
      setSubmittedRank(null);
      setSubmissionStatus('offline');

      const isNewPersonalBest = checkAndUpdatePersonalBest(
        payload.name,
        payload.lang,
        payload.bombs_defused,
        payload.wpm,
      );
      if (isNewPersonalBest) {
        setHighScoreBanner('personal-best');
        setConfettiKey(Date.now());
        soundManager.playPerfectStreakChime();
      }
    },
  });

  const handleExplode = useCallback(() => {
    soundManager.playExplosion();
    setExplosionShakeKey((k) => k + 1);

    const endTime = Date.now();
    const correct = sessionCorrectRef.current;
    const total = sessionTotalRef.current;
    const elapsedMs =
      sessionStartRef.current !== null ? Math.max(endTime - sessionStartRef.current, 1000) : 1000;
    const wpm = correct > 0 ? Math.round((correct / 5 / (elapsedMs / 60_000)) * 10) / 10 : 0;
    const accuracy = total === 0 ? 0 : Math.round((correct / total) * 1000) / 10;
    const defused = bombsDefusedRef.current;

    const finalResult: RunResult = {
      bombsDefused: defused,
      wpm,
      accuracy,
    };
    setRunResult(finalResult);

    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
    }

    transitionTimerRef.current = window.setTimeout(() => {
      setPhase('RESULT');
      if (player) {
        setSubmissionStatus('submitting');
        submitScoreMutation.mutate({
          name: player.name,
          squad: player.squad,
          lang: player.lang,
          bombs_defused: defused,
          wpm,
          accuracy,
        });
      }
    }, GAME_SETTINGS.effects.explosionToResultDelayMs);
  }, [player, submitScoreMutation]);

  const {
    timeLeft,
    isDanger,
    isExploded,
    start: startTimer,
    addTime,
    stop: stopTimer,
    reset: resetTimer,
  } = useBombTimer({
    initialSeconds: liveSettings.initial_seconds,
    dangerThreshold: liveSettings.danger_threshold_seconds,
    onTick: (urgent) => soundManager.playTick(urgent),
    onExplode: handleExplode,
  });

  const startCountdown = useCallback(() => {
    if (!player) return;
    soundManager.unlock();
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }

    usedPhrasesRef.current.clear();
    sessionCorrectRef.current = 0;
    sessionTotalRef.current = 0;
    sessionStartRef.current = null;
    bombsDefusedRef.current = 0;
    perfectStreakRef.current = 0;

    setBombsDefused(0);
    setPerfectStreak(0);
    setDefuseStamp(null);
    setRunResult(null);
    setSubmittedEntryId(null);
    setSubmittedRank(null);
    setHighScoreBanner(null);
    setConfettiKey(null);
    setSubmissionStatus('idle');
    resetTimer(liveSettingsRef.current.initial_seconds);

    setCountdownStep(3);
    setPhase('COUNTDOWN');
  }, [player, resetTimer]);

  // Run the 3 -> 2 -> 1 -> GO! countdown sequence
  useEffect(() => {
    if (phase !== 'COUNTDOWN' || !player) return;

    const steps: CountdownStep[] = [3, 2, 1, 'GO'];
    let idx = 0;
    setCountdownStep(steps[0]);
    soundManager.playCountdownBeep(false);

    const interval = window.setInterval(() => {
      idx += 1;
      if (idx < steps.length) {
        const step = steps[idx];
        setCountdownStep(step);
        soundManager.playCountdownBeep(step === 'GO');
      } else {
        window.clearInterval(interval);
        const settings = liveSettingsRef.current;
        const firstPhrase = pickPhraseRef.current(
          player.lang,
          getDifficultyForBomb(1, settings).tier,
        );
        setCurrentPhrase(firstPhrase);
        sessionStartRef.current = Date.now();
        setPhase('PLAYING');
        startTimer(settings.initial_seconds);
      }
    }, GAME_SETTINGS.countdown.stepDurationMs);

    return () => window.clearInterval(interval);
  }, [phase, player, startTimer]);

  // Keyboard shortcuts for IDLE (Space / Enter) and RESULT (Space)
  useEffect(() => {
    if (!player) return;
    if (phase !== 'IDLE' && phase !== 'RESULT') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.tagName === 'A')
      ) {
        return;
      }

      if (phase === 'IDLE' && (event.code === 'Space' || event.code === 'Enter')) {
        event.preventDefault();
        startCountdown();
      } else if (phase === 'RESULT' && event.code === 'Space') {
        event.preventDefault();
        startCountdown();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [phase, player, startCountdown]);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current);
      }
      if (stampTimerRef.current !== null) {
        window.clearTimeout(stampTimerRef.current);
      }
    };
  }, []);

  const handleKeystroke = useCallback((correct: boolean) => {
    sessionTotalRef.current += 1;
    if (correct) {
      sessionCorrectRef.current += 1;
      soundManager.playKeyClick();
    } else {
      soundManager.playErrorBuzz();
    }
  }, []);

  const handlePhraseComplete = useCallback(
    (stats: TypingStats) => {
      if (!player || phase !== 'PLAYING') return;

      const settings = liveSettingsRef.current;
      const completedBomb = bombsDefusedRef.current + 1;
      const { bonus } = getDifficultyForBomb(completedBomb, settings);

      const isPerfect = stats.accuracy >= settings.streak_min_accuracy;
      const nextStreak = isPerfect ? perfectStreakRef.current + 1 : 0;
      perfectStreakRef.current = nextStreak;
      setPerfectStreak(nextStreak);

      const triggeredStreakBonus =
        nextStreak >= settings.streak_threshold ? settings.streak_bonus_seconds : 0;

      if (triggeredStreakBonus > 0) {
        soundManager.playPerfectStreakChime();
      } else {
        soundManager.playDefusedChime();
      }

      addTime(bonus + triggeredStreakBonus);

      const nextDefused = bombsDefusedRef.current + 1;
      bombsDefusedRef.current = nextDefused;
      setBombsDefused(nextDefused);

      const stampKey = Date.now();
      setDefuseStamp({
        key: stampKey,
        bonus,
        streakBonus: triggeredStreakBonus,
        streakCount: nextStreak,
      });
      if (stampTimerRef.current !== null) {
        window.clearTimeout(stampTimerRef.current);
      }
      stampTimerRef.current = window.setTimeout(() => {
        setDefuseStamp(null);
      }, GAME_SETTINGS.effects.defuseStampDurationMs);

      const nextDifficulty = getDifficultyForBomb(nextDefused + 1, settings);
      const nextPhrase = pickPhraseRef.current(player.lang, nextDifficulty.tier);
      setCurrentPhrase(nextPhrase);
    },
    [player, phase, addTime],
  );

  const handleLogout = useCallback(() => {
    stopTimer();
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current);
      transitionTimerRef.current = null;
    }
    setPhase('IDLE');
    setBombsDefused(0);
    setRunResult(null);
    setSubmittedEntryId(null);
    setSubmittedRank(null);
    setHighScoreBanner(null);
    setConfettiKey(null);
    setSubmissionStatus('idle');
    logout();
  }, [logout, stopTimer]);

  const handleToggleMute = () => {
    const nextMuted = soundManager.toggleMute();
    setIsMuted(nextMuted);
  };

  if (!player) {
    return <QuickLoginCard onLogin={login} />;
  }

  const canSwitchOrLogout = phase === 'IDLE' || phase === 'RESULT';

  return (
    <div
      key={explosionShakeKey}
      className={`mx-auto max-w-3xl space-y-6 ${
        isExploded && phase === 'PLAYING' ? 'animate-explosion-shake' : ''
      }`}
    >
      {/* Persistent Top Player Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/80 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-xl border border-amber-400/30 bg-amber-400/10 text-amber-400">
            <Bomb className="size-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-zinc-100">
              {player.name} <span className="mx-1 text-zinc-600">•</span>{' '}
              <span className="font-mono text-amber-300">{player.squad}</span>
            </p>
            <p className="font-mono text-xs text-zinc-500">
              {phase === 'PLAYING'
                ? `Bombs Defused: ${bombsDefused}`
                : phase === 'COUNTDOWN'
                  ? 'Arming bomb...'
                  : 'Ready for defusal'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="flex size-8 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-400 transition hover:border-zinc-700 hover:text-zinc-100"
          >
            {isMuted ? <VolumeX className="size-4 text-red-400" /> : <Volume2 className="size-4" />}
          </button>

          <div className="flex rounded-lg border border-zinc-800 bg-zinc-950 p-1">
            <button
              type="button"
              disabled={!canSwitchOrLogout}
              onClick={() => setLang('th')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                player.lang === 'th'
                  ? 'bg-amber-400 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              🇹🇭 TH
            </button>
            <button
              type="button"
              disabled={!canSwitchOrLogout}
              onClick={() => setLang('en')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition disabled:opacity-50 ${
                player.lang === 'en'
                  ? 'bg-amber-400 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              🇺🇸 EN
            </button>
          </div>

          {canSwitchOrLogout && (
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-red-500/50 hover:bg-red-500/10 hover:text-red-300"
            >
              <LogOut className="size-3.5" />
              Logout / Switch Player
            </button>
          )}
        </div>
      </header>

      {/* IDLE SCREEN */}
      {phase === 'IDLE' && (
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-8 text-center shadow-2xl space-y-6">
          <div className="mx-auto inline-flex items-center gap-2.5 rounded-full border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm font-semibold text-amber-300">
            <Keyboard className="size-4 shrink-0" />
            <span>
              {player.lang === 'th' ? 'กรุณาเปลี่ยนคีย์บอร์ดเป็นภาษาไทย' : 'Switch keyboard to English'}
            </span>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-6xl font-black tracking-tight text-red-500 drop-shadow-[0_0_16px_rgba(239,68,68,0.55)] tabular-nums">
              {liveSettings.initial_seconds.toFixed(2).padStart(5, '0')}
            </p>
            <p className="font-mono text-xs uppercase tracking-widest text-zinc-500">
              Bombs 1-{liveSettings.easy_max_bomb}: EASY (+{liveSettings.easy_bonus_seconds}s) ·
              Bombs {liveSettings.easy_max_bomb + 1}-{liveSettings.medium_max_bomb}: MEDIUM (+
              {liveSettings.medium_bonus_seconds}s) · Bombs {liveSettings.medium_max_bomb + 1}+:
              BOSS (+{liveSettings.boss_bonus_seconds}s)
            </p>
            <p className="font-mono text-[11px] text-cyan-400/90">
              ⚡ {liveSettings.streak_threshold}+ Perfect Bombs (&ge;
              {liveSettings.streak_min_accuracy}% acc) = +
              {liveSettings.streak_bonus_seconds.toFixed(1)}s Streak Bonus
            </p>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={startCountdown}
              className="inline-flex items-center gap-2.5 rounded-xl bg-amber-400 px-7 py-4 text-base font-extrabold text-zinc-950 shadow-[0_0_25px_rgba(251,191,36,0.3)] transition hover:bg-amber-300"
            >
              <Play className="size-5 fill-current" />
              Press SPACE or ENTER to Defuse
            </button>
          </div>
        </section>
      )}

      {/* COUNTDOWN SCREEN */}
      {phase === 'COUNTDOWN' && (
        <section className="flex min-h-[340px] flex-col items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900/70 p-8 text-center shadow-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-zinc-400">
            GET READY — HANDS ON KEYBOARD
          </p>
          <div
            key={String(countdownStep)}
            className={`mt-4 font-mono text-8xl sm:text-9xl font-black tracking-tight select-none ${
              countdownStep === 'GO'
                ? 'text-emerald-400 drop-shadow-[0_0_30px_rgba(16,185,129,0.75)]'
                : 'text-amber-400 drop-shadow-[0_0_24px_rgba(251,191,36,0.65)]'
            }`}
          >
            {countdownStep === 'GO' ? 'GO!' : countdownStep}
          </div>
        </section>
      )}

      {/* PLAYING SCREEN */}
      {phase === 'PLAYING' && (
        <div className="space-y-5">
          <BombVisual
            timeLeft={timeLeft}
            maxSeconds={liveSettings.initial_seconds}
            bombNumber={currentBombNumber}
            tier={currentDifficulty.tier}
            bonusSeconds={currentDifficulty.bonus}
            perfectStreak={perfectStreak}
            streakThreshold={liveSettings.streak_threshold}
            streakBonusSeconds={liveSettings.streak_bonus_seconds}
            isDanger={isDanger}
            isExploded={isExploded}
            defuseStamp={defuseStamp}
          />

          <TypingDisplay
            phrase={currentPhrase}
            lang={player.lang}
            active={!isExploded}
            onKeystroke={handleKeystroke}
            onComplete={handlePhraseComplete}
          />
        </div>
      )}

      {/* RESULT SCREEN */}
      {phase === 'RESULT' && runResult && (
        <>
          {confettiKey !== null && <ConfettiBurst triggerKey={confettiKey} />}
          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 sm:p-8 shadow-2xl space-y-6">
            <div className="text-center space-y-2">
              {highScoreBanner && (
                <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-amber-400/60 bg-amber-400/15 px-4 py-1.5 font-mono text-xs font-black uppercase tracking-[0.2em] text-amber-300 shadow-[0_0_20px_rgba(251,191,36,0.3)]">
                  <Sparkles className="size-4" />
                  {highScoreBanner === 'number-one' ? 'NEW #1 HIGH SCORE!' : 'NEW PERSONAL BEST!'}
                </div>
              )}
              <div
                className={`mx-auto flex size-14 items-center justify-center rounded-2xl border ${
                  highScoreBanner === 'number-one'
                    ? 'border-amber-400/60 bg-amber-400/15 text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.4)]'
                    : 'border-red-500/40 bg-red-500/10 text-red-400'
                }`}
              >
                {highScoreBanner === 'number-one' ? (
                  <Crown className="size-7" />
                ) : (
                  <Trophy className="size-7" />
                )}
              </div>
              <p className="font-mono text-xs uppercase tracking-[0.25em] text-red-400">
                TIME&apos;S UP — BOOM!
              </p>
              <h2 className="text-2xl font-bold text-zinc-50">Run Complete</h2>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 text-center">
                <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                  Bombs Defused
                </p>
                <p className="mt-1 font-mono text-3xl sm:text-4xl font-black text-amber-400">
                  {runResult.bombsDefused}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 text-center">
                <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">WPM</p>
                <p className="mt-1 font-mono text-3xl sm:text-4xl font-black text-zinc-100">
                  {runResult.wpm.toFixed(1)}
                </p>
              </div>

              <div className="rounded-xl border border-zinc-800 bg-zinc-950/80 p-4 text-center">
                <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
                  Accuracy
                </p>
                <p className="mt-1 font-mono text-3xl sm:text-4xl font-black text-emerald-400">
                  {runResult.accuracy.toFixed(1)}%
                </p>
              </div>
            </div>

            <div className="flex flex-col items-center gap-3">
              {submissionStatus === 'submitting' && (
                <span className="font-mono text-xs text-zinc-400">
                  Submitting score &amp; calculating rank...
                </span>
              )}
              {submissionStatus === 'saved' && submittedRank && (
                <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl border border-amber-400/40 bg-amber-400/10 px-5 py-3">
                  <div className="flex items-center gap-2 font-mono text-base sm:text-lg font-black text-amber-300">
                    {submittedRank.lang === 1 ? (
                      <Crown className="size-5 text-amber-300" />
                    ) : submittedRank.lang <= 3 ? (
                      <Medal className="size-5 text-amber-300" />
                    ) : (
                      <Trophy className="size-5 text-amber-400" />
                    )}
                    <span>
                      Rank #{submittedRank.lang}
                      <span className="text-xs font-semibold text-amber-200/75">
                        {' '}
                        / {submittedRank.lang_total} ({player.lang === 'th' ? '🇹🇭 TH' : '🇺🇸 EN'})
                      </span>
                    </span>
                  </div>
                  <span className="hidden text-zinc-600 sm:inline">|</span>
                  <span className="font-mono text-xs font-semibold text-zinc-300">
                    Overall #{submittedRank.overall} / {submittedRank.total}
                  </span>
                </div>
              )}
              {submissionStatus === 'saved' && !submittedRank && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-xs text-emerald-300">
                  <CheckCircle2 className="size-3.5" />
                  Score saved to leaderboard
                </span>
              )}
              {submissionStatus === 'offline' && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 font-mono text-xs text-amber-300">
                  <CloudOff className="size-3.5" />
                  Offline — score saved locally
                </span>
              )}
            </div>

            {submissionStatus === 'saved' &&
              (resultLeaderboardQuery.data?.entries.length ?? 0) > 0 && (
                <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-400">
                      Top 5 · {player.lang === 'th' ? '🇹🇭 Thai' : '🇺🇸 English'}
                    </p>
                    <Link
                      to="/leaderboard"
                      className="font-mono text-xs font-semibold text-amber-400 hover:text-amber-300"
                    >
                      Full Leaderboard →
                    </Link>
                  </div>

                  <div className="space-y-1.5">
                    {resultLeaderboardQuery.data!.entries.slice(0, 5).map((entry, idx) => {
                      const isCurrentRun = entry.id === submittedEntryId;
                      return (
                        <div
                          key={entry.id}
                          className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${
                            isCurrentRun
                              ? 'border-amber-400/60 bg-amber-400/15 text-amber-100'
                              : 'border-zinc-800/70 bg-zinc-900/50 text-zinc-300'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`w-6 font-mono text-xs font-black ${
                                idx === 0
                                  ? 'text-amber-300'
                                  : idx === 1
                                    ? 'text-zinc-200'
                                    : idx === 2
                                      ? 'text-orange-300'
                                      : 'text-zinc-500'
                              }`}
                            >
                              #{idx + 1}
                            </span>
                            <span className="truncate font-semibold">{entry.name}</span>
                            <span className="truncate text-xs text-zinc-400">({entry.squad})</span>
                            {isCurrentRun && (
                              <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] font-black text-zinc-950">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-3 shrink-0 font-mono text-xs">
                            <span className="font-bold text-amber-400">
                              {entry.bombs_defused} bombs
                            </span>
                            <span className="text-zinc-400">{entry.wpm.toFixed(1)} WPM</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

            <div className="grid gap-3 sm:grid-cols-2 pt-2">
              <button
                type="button"
                onClick={startCountdown}
                className="flex items-center justify-center gap-2 rounded-xl bg-amber-400 px-5 py-3.5 text-sm font-extrabold text-zinc-950 transition hover:bg-amber-300"
              >
                <RotateCcw className="size-4" />
                Play Again (SPACE)
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center justify-center gap-2 rounded-xl border border-zinc-700 bg-zinc-950 px-5 py-3.5 text-sm font-semibold text-zinc-200 transition hover:border-zinc-500 hover:bg-zinc-900"
              >
                <LogOut className="size-4" />
                Logout / Next Player
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
