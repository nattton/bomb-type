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
  ApiError,
  fetchGameSettings,
  fetchLeaderboard,
  fetchPhrases,
  startGameSession,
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
    'idle' | 'submitting' | 'saved' | 'offline' | 'rejected'
  >('idle');
  const [rejectionMessage, setRejectionMessage] = useState<string | null>(null);

  const usedPhrasesRef = useRef<Set<string>>(new Set());
  const sessionCorrectRef = useRef(0);
  const sessionTotalRef = useRef(0);
  const sessionStartRef = useRef<number | null>(null);
  const bombsDefusedRef = useRef(0);
  const perfectStreakRef = useRef(0);
  const gameSessionIdRef = useRef<string | null>(null);
  const transitionTimerRef = useRef<number | null>(null);
  const stampTimerRef = useRef<number | null>(null);

  const settingsQuery = useQuery({
    queryKey: ['settings'],
    queryFn: () => fetchGameSettings(),
    staleTime: 60_000,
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
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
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
    onError: (err, payload) => {
      setSubmittedEntryId(null);
      setSubmittedRank(null);

      if (err instanceof ApiError && [400, 403, 409, 422].includes(err.status)) {
        setRejectionMessage(err.message);
        setSubmissionStatus('rejected');
        return;
      }

      saveOfflineScore(payload);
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
          session_id: gameSessionIdRef.current ?? undefined,
          name: player.name,
          squad: player.squad,
          lang: player.lang,
          bombs_defused: defused,
          wpm,
          accuracy,
          correct_chars: correct,
          total_keystrokes: total,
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
    gameSessionIdRef.current = null;

    setBombsDefused(0);
    setPerfectStreak(0);
    setDefuseStamp(null);
    setRunResult(null);
    setSubmittedEntryId(null);
    setSubmittedRank(null);
    setHighScoreBanner(null);
    setConfettiKey(null);
    setRejectionMessage(null);
    setSubmissionStatus('idle');
    resetTimer(liveSettingsRef.current.initial_seconds);

    void startGameSession(player)
      .then((res) => {
        gameSessionIdRef.current = res.session_id;
      })
      .catch(() => {
        gameSessionIdRef.current = null;
      });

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
      <header className="spark-card flex flex-wrap items-center justify-between gap-3 rounded-3xl px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex size-10 items-center justify-center rounded-full bg-gradient-to-br from-[#0050f0] to-[#f68b1f] text-white shadow-[0_0_18px_rgba(0,80,240,0.45)]">
            <Bomb className="size-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-white">
              {player.name} <span className="mx-1 text-[#4d84f5]">•</span>{' '}
              <span className="font-mono text-[#f9ae62]">{player.squad}</span>
            </p>
            <p className="font-mono text-xs text-slate-400">
              {phase === 'PLAYING'
                ? `Bombs Defused: ${bombsDefused}`
                : phase === 'COUNTDOWN'
                  ? 'Arming bomb...'
                  : 'Sparktopia EDM Party 2026 · Ready'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            className="flex size-8 items-center justify-center rounded-full border border-[#4d84f5]/30 bg-[#00122e]/80 text-slate-300 transition hover:border-[#4d84f5] hover:text-white"
          >
            {isMuted ? (
              <VolumeX className="size-4 text-rose-400" />
            ) : (
              <Volume2 className="size-4" />
            )}
          </button>

          <div className="flex rounded-full border border-[#4d84f5]/30 bg-[#00122e]/80 p-1">
            <button
              type="button"
              disabled={!canSwitchOrLogout}
              onClick={() => setLang('th')}
              className={`rounded-full px-3 py-1 text-xs font-bold transition disabled:opacity-50 ${
                player.lang === 'th'
                  ? 'bg-[#0050f0] text-white shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              🇹🇭 TH
            </button>
            <button
              type="button"
              disabled={!canSwitchOrLogout}
              onClick={() => setLang('en')}
              className={`rounded-full px-3 py-1 text-xs font-bold transition disabled:opacity-50 ${
                player.lang === 'en'
                  ? 'bg-[#0050f0] text-white shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              🇺🇸 EN
            </button>
          </div>

          {canSwitchOrLogout && (
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 rounded-full border border-[#4d84f5]/35 bg-[#00122e]/80 px-3.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-[#f68b1f]/70 hover:bg-[#f68b1f]/15 hover:text-[#f9ae62]"
            >
              <LogOut className="size-3.5" />
              Logout / Switch Player
            </button>
          )}
        </div>
      </header>

      {/* IDLE SCREEN */}
      {phase === 'IDLE' && (
        <section className="spark-card rounded-3xl p-8 text-center space-y-6">
          <div className="flex flex-col items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#f68b1f]/50 bg-[#f68b1f]/15 px-3.5 py-1 font-mono text-[11px] font-bold uppercase tracking-widest text-[#f9ae62]">
              <Sparkles className="size-3.5" />
              Sparktopia EDM Party 2026
            </span>
            <div className="inline-flex items-center gap-2.5 rounded-full border border-[#4d84f5]/45 bg-[#0050f0]/20 px-4 py-2 text-sm font-semibold text-blue-100">
              <Keyboard className="size-4 shrink-0 text-[#4d84f5]" />
              <span>
                {player.lang === 'th' ? 'กรุณาเปลี่ยนคีย์บอร์ดเป็นภาษาไทย' : 'Switch keyboard to English'}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <p className="font-mono text-6xl font-black tracking-tight text-[#f9ae62] drop-shadow-[0_0_22px_rgba(246,139,31,0.55)] tabular-nums">
              {liveSettings.initial_seconds.toFixed(2).padStart(5, '0')}
            </p>
            <p className="font-mono text-xs uppercase tracking-widest text-slate-300">
              Bombs 1-{liveSettings.easy_max_bomb}: EASY (+{liveSettings.easy_bonus_seconds}s) ·
              Bombs {liveSettings.easy_max_bomb + 1}-{liveSettings.medium_max_bomb}: MEDIUM (+
              {liveSettings.medium_bonus_seconds}s) · Bombs {liveSettings.medium_max_bomb + 1}+:
              BOSS (+{liveSettings.boss_bonus_seconds}s)
            </p>
            <p className="font-mono text-[11px] text-cyan-300">
              ⚡ {liveSettings.streak_threshold}+ Perfect Bombs (&ge;
              {liveSettings.streak_min_accuracy}% acc) = +
              {liveSettings.streak_bonus_seconds.toFixed(1)}s Streak Bonus
            </p>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={startCountdown}
              className="spark-pill-btn inline-flex items-center gap-2.5 rounded-full px-8 py-4 text-base font-extrabold text-white transition"
            >
              <Play className="size-5 fill-current" />
              Press SPACE or ENTER to Defuse
            </button>
          </div>
        </section>
      )}

      {/* COUNTDOWN SCREEN */}
      {phase === 'COUNTDOWN' && (
        <section className="spark-card flex min-h-[340px] flex-col items-center justify-center rounded-3xl p-8 text-center">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-[#4d84f5]">
            SPARKTOPIA EDM PARTY 2026 · HANDS ON KEYBOARD
          </p>
          <div
            key={String(countdownStep)}
            className={`mt-4 font-mono text-8xl sm:text-9xl font-black tracking-tight select-none ${
              countdownStep === 'GO'
                ? 'text-emerald-300 drop-shadow-[0_0_32px_rgba(52,211,153,0.75)]'
                : 'text-[#f9ae62] drop-shadow-[0_0_28px_rgba(246,139,31,0.7)]'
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
          <section className="spark-card rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="text-center space-y-2">
              {highScoreBanner && (
                <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#f68b1f]/70 bg-[#f68b1f]/20 px-4 py-1.5 font-mono text-xs font-black uppercase tracking-[0.2em] text-[#f9ae62] shadow-[0_0_22px_rgba(246,139,31,0.35)]">
                  <Sparkles className="size-4" />
                  {highScoreBanner === 'number-one' ? 'NEW #1 HIGH SCORE!' : 'NEW PERSONAL BEST!'}
                </div>
              )}
              <div
                className={`mx-auto flex size-14 items-center justify-center rounded-2xl border ${
                  highScoreBanner === 'number-one'
                    ? 'border-[#f68b1f]/70 bg-gradient-to-br from-[#0050f0] to-[#f68b1f] text-white shadow-[0_0_24px_rgba(246,139,31,0.45)]'
                    : 'border-[#4d84f5]/40 bg-[#0050f0]/20 text-[#4d84f5]'
                }`}
              >
                {highScoreBanner === 'number-one' ? (
                  <Crown className="size-7" />
                ) : (
                  <Trophy className="size-7" />
                )}
              </div>
              <p className="font-mono text-xs uppercase tracking-[0.25em] text-[#f9ae62]">
                SPARKTOPIA EDM PARTY 2026 · TIME&apos;S UP
              </p>
              <h2 className="text-2xl font-bold text-white">Run Complete</h2>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-[#4d84f5]/25 bg-[#00122e]/80 p-4 text-center">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  Bombs Defused
                </p>
                <p className="mt-1 font-mono text-3xl sm:text-4xl font-black text-[#f9ae62]">
                  {runResult.bombsDefused}
                </p>
              </div>

              <div className="rounded-2xl border border-[#4d84f5]/25 bg-[#00122e]/80 p-4 text-center">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">WPM</p>
                <p className="mt-1 font-mono text-3xl sm:text-4xl font-black text-white">
                  {runResult.wpm.toFixed(1)}
                </p>
              </div>

              <div className="rounded-2xl border border-[#4d84f5]/25 bg-[#00122e]/80 p-4 text-center">
                <p className="font-mono text-[11px] uppercase tracking-wider text-slate-400">
                  Accuracy
                </p>
                <p className="mt-1 font-mono text-3xl sm:text-4xl font-black text-emerald-300">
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
              {submissionStatus === 'rejected' && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-3.5 py-1.5 font-mono text-xs text-rose-200">
                  Score rejected: {rejectionMessage ?? 'Verification failed'}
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
                className="spark-pill-btn flex items-center justify-center gap-2 rounded-full px-5 py-3.5 text-sm font-extrabold text-white transition"
              >
                <RotateCcw className="size-4" />
                Play Again (SPACE)
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center justify-center gap-2 rounded-full border border-[#4d84f5]/40 bg-[#00122e]/80 px-5 py-3.5 text-sm font-semibold text-slate-200 transition hover:border-[#f68b1f]/60 hover:bg-[#002d63]/70 hover:text-white"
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
