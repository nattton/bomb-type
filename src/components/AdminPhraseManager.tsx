import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileUp,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { numericTierToPhraseTier } from '../data/defaultPhrases';
import {
  createBulkPhrases,
  createPhrase,
  deleteBulkPhrases,
  deletePhrase,
  fetchPhrases,
  updatePhrase,
} from '../lib/api';
import {
  createPhraseSchema,
  updatePhraseSchema,
  type Lang,
  type LeaderboardLangFilter,
  type Phrase,
} from '../shared/schemas';

interface AdminPhraseManagerProps {
  enabled: boolean;
  onAuthError: (err: Error) => void;
}

const PAGE_SIZE = 15;
const HARD_SYMBOL_REGEX = /[{}[\];<>\\|@#$%^&*+=~]/;
const THAI_CHAR_REGEX = /[\u0E00-\u0E7F]/;
const LATIN_CHAR_REGEX = /[a-zA-Z]/;

function suggestTierForLength(length: number): 1 | 2 | 3 {
  if (length <= 28) return 1;
  if (length <= 70) return 2;
  return 3;
}

function analyzePhraseWarnings(text: string, lang: Lang): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const warnings: string[] = [];
  if (HARD_SYMBOL_REGEX.test(trimmed)) {
    warnings.push('Contains special symbols that slow down typing');
  }
  const hasThai = THAI_CHAR_REGEX.test(trimmed);
  const hasLatin = LATIN_CHAR_REGEX.test(trimmed);
  if (hasThai && hasLatin) {
    warnings.push('Mixes Thai & English (forces keyboard switching mid-phrase)');
  } else if (lang === 'th' && hasLatin && !hasThai) {
    warnings.push('Language is set to TH, but text looks like English');
  } else if (lang === 'en' && hasThai && !hasLatin) {
    warnings.push('Language is set to EN, but text looks like Thai');
  }

  return warnings;
}

export function AdminPhraseManager({ enabled, onAuthError }: AdminPhraseManagerProps) {
  const queryClient = useQueryClient();

  // Filter & pagination state
  const [langFilter, setLangFilter] = useState<LeaderboardLangFilter>('all');
  const [tierFilter, setTierFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  // Add / Bulk Import state
  const [bulkMode, setBulkMode] = useState(false);
  const [lang, setLang] = useState<Lang>('th');
  const [tier, setTier] = useState<number>(1);
  const [text, setText] = useState('');
  const [bulkText, setBulkText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Inline Edit state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editLang, setEditLang] = useState<Lang>('th');
  const [editTier, setEditTier] = useState<number>(1);
  const [editText, setEditText] = useState('');

  // Multi-select Bulk Delete state
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());

  const phrasesQuery = useQuery({
    queryKey: ['phrases', 'all'],
    queryFn: () => fetchPhrases(),
    enabled,
  });

  const allPhrases = phrasesQuery.data?.phrases ?? [];

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
    setSelectedIds(new Set());
  }, [langFilter, tierFilter, searchQuery]);

  // Tier counts for the currently selected language filter
  const tierCounts = useMemo(() => {
    const counts = { total: 0, easy: 0, medium: 0, boss: 0 };
    for (const p of allPhrases) {
      if (langFilter !== 'all' && p.lang !== langFilter) continue;
      counts.total += 1;
      if (p.tier <= 1) counts.easy += 1;
      else if (p.tier === 2) counts.medium += 1;
      else counts.boss += 1;
    }
    return counts;
  }, [allPhrases, langFilter]);

  const filteredPhrases = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return allPhrases.filter((p) => {
      if (langFilter !== 'all' && p.lang !== langFilter) return false;
      if (tierFilter !== 'all' && p.tier !== tierFilter) return false;
      if (needle && !p.text.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [allPhrases, langFilter, tierFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredPhrases.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagePhrases = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredPhrases.slice(start, start + PAGE_SIZE);
  }, [filteredPhrases, safePage]);

  // Smart input analysis for Single Add
  const trimmedText = text.trim();
  const suggestedTier = suggestTierForLength(trimmedText.length);
  const inputWarnings = useMemo(() => analyzePhraseWarnings(text, lang), [text, lang]);
  const isDuplicateLocal = useMemo(() => {
    if (!trimmedText) return false;
    const normalized = trimmedText.toLowerCase();
    return allPhrases.some((p) => p.lang === lang && p.text.trim().toLowerCase() === normalized);
  }, [allPhrases, lang, trimmedText]);

  const bulkLines = useMemo(
    () =>
      bulkText
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0),
    [bulkText],
  );

  const addPhraseMutation = useMutation({
    mutationFn: createPhrase,
    onSuccess: () => {
      setText('');
      setFormError(null);
      setStatusMessage('Phrase added to D1.');
      queryClient.invalidateQueries({ queryKey: ['phrases'] });
    },
    onError: (err: Error) => {
      onAuthError(err);
      setStatusMessage(null);
      setFormError(err.message);
    },
  });

  const updatePhraseMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: number;
      payload: { lang: Lang; tier: number; text: string };
    }) => updatePhrase(id, payload),
    onSuccess: () => {
      setEditingId(null);
      setFormError(null);
      setStatusMessage('Phrase updated.');
      queryClient.invalidateQueries({ queryKey: ['phrases'] });
    },
    onError: (err: Error) => {
      onAuthError(err);
      setStatusMessage(null);
      setFormError(err.message);
    },
  });

  const removePhraseMutation = useMutation({
    mutationFn: deletePhrase,
    onSuccess: (_data, deletedId) => {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(deletedId);
        return next;
      });
      queryClient.invalidateQueries({ queryKey: ['phrases'] });
    },
    onError: onAuthError,
  });

  const bulkImportMutation = useMutation({
    mutationFn: createBulkPhrases,
    onSuccess: ({ inserted, skipped }) => {
      setBulkText('');
      setFormError(null);
      setStatusMessage(
        skipped > 0
          ? `Imported ${inserted} phrase(s), skipped ${skipped} duplicate(s).`
          : `Imported ${inserted} phrase(s) into D1.`,
      );
      queryClient.invalidateQueries({ queryKey: ['phrases'] });
    },
    onError: (err: Error) => {
      onAuthError(err);
      setStatusMessage(null);
      setFormError(err.message);
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: deleteBulkPhrases,
    onSuccess: ({ deleted }) => {
      setSelectedIds(new Set());
      setFormError(null);
      setStatusMessage(`Deleted ${deleted} phrase(s).`);
      queryClient.invalidateQueries({ queryKey: ['phrases'] });
    },
    onError: (err: Error) => {
      onAuthError(err);
      setStatusMessage(null);
      setFormError(err.message);
    },
  });

  function handleAddPhrase(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatusMessage(null);
    const parsed = createPhraseSchema.safeParse({ lang, tier, text });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid phrase');
      return;
    }
    if (isDuplicateLocal) {
      setFormError('This phrase already exists for the selected language.');
      return;
    }
    setFormError(null);
    addPhraseMutation.mutate(parsed.data);
  }

  function handleBulkImport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatusMessage(null);
    if (bulkLines.length === 0) {
      setFormError('Paste at least one phrase (one per line).');
      return;
    }
    if (bulkLines.length > 100) {
      setFormError('Please import at most 100 phrases per batch.');
      return;
    }
    setFormError(null);
    bulkImportMutation.mutate({ lang, tier, texts: bulkLines });
  }

  function startEditing(phrase: Phrase) {
    setEditingId(phrase.id);
    setEditLang(phrase.lang);
    setEditTier(phrase.tier);
    setEditText(phrase.text);
    setFormError(null);
    setStatusMessage(null);
  }

  function handleSaveEdit(id: number) {
    const parsed = updatePhraseSchema.safeParse({
      lang: editLang,
      tier: editTier,
      text: editText,
    });
    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? 'Invalid phrase');
      return;
    }
    updatePhraseMutation.mutate({ id, payload: parsed.data });
  }

  function toggleRowSelected(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allOnPageSelected =
    pagePhrases.length > 0 && pagePhrases.every((phrase) => selectedIds.has(phrase.id));

  function toggleSelectPage() {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        for (const p of pagePhrases) next.delete(p.id);
      } else {
        for (const p of pagePhrases) next.add(p.id);
      }
      return next;
    });
  }

  function handleBulkDelete() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (window.confirm(`Delete ${ids.length} selected phrase(s) from D1?`)) {
      bulkDeleteMutation.mutate({ ids });
    }
  }

  return (
    <section className="spark-card rounded-3xl p-5 sm:p-6 space-y-5">
      {/* Header + Mode Switch + Language Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white">Custom Phrase Manager (D1)</h2>
          <p className="font-mono text-xs text-slate-400">
            {tierCounts.total} total ·{' '}
            <span className="text-emerald-300">EASY {tierCounts.easy}</span> ·{' '}
            <span className="text-[#f9ae62]">MEDIUM {tierCounts.medium}</span> ·{' '}
            <span className="text-rose-300">BOSS {tierCounts.boss}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setBulkMode((prev) => !prev);
              setFormError(null);
              setStatusMessage(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-mono text-xs font-bold transition ${
              bulkMode
                ? 'border-[#f68b1f]/70 bg-[#f68b1f]/20 text-[#f9ae62]'
                : 'border-[#4d84f5]/35 bg-[#00122e]/80 text-slate-200 hover:border-[#4d84f5]'
            }`}
          >
            <FileUp className="size-3.5" />
            {bulkMode ? 'Single Add' : 'Bulk Import'}
          </button>

          <div className="flex rounded-full border border-[#4d84f5]/30 bg-[#00122e]/80 p-1">
            {(['all', 'th', 'en'] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setLangFilter(option)}
                className={`rounded-full px-3 py-1 font-mono text-xs font-bold transition ${
                  langFilter === option
                    ? 'bg-[#0050f0] text-white shadow'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {option === 'all' ? 'All' : option === 'th' ? '🇹🇭 TH' : '🇺🇸 EN'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Add Single Phrase OR Bulk Import Form */}
      {!bulkMode ? (
        <form onSubmit={handleAddPhrase} className="space-y-2.5">
          <div className="grid gap-3 sm:grid-cols-12">
            <select
              aria-label="Phrase language"
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
              className="rounded-xl border border-[#4d84f5]/30 bg-[#00122e]/80 px-3 py-2 font-mono text-sm text-white sm:col-span-2"
            >
              <option value="th">🇹🇭 TH</option>
              <option value="en">🇺🇸 EN</option>
            </select>

            <select
              aria-label="Phrase tier"
              value={tier}
              onChange={(e) => setTier(Number(e.target.value))}
              className="rounded-xl border border-[#4d84f5]/30 bg-[#00122e]/80 px-3 py-2 font-mono text-sm text-white sm:col-span-3"
            >
              <option value={1}>Tier 1 — EASY</option>
              <option value={2}>Tier 2 — MEDIUM</option>
              <option value={3}>Tier 3 — BOSS</option>
            </select>

            <input
              type="text"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setFormError(null);
              }}
              placeholder="Add a custom Thai or English phrase..."
              className="rounded-xl border border-[#4d84f5]/30 bg-[#00122e]/80 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 focus:border-[#4d84f5] focus:outline-none sm:col-span-5"
            />

            <button
              type="submit"
              disabled={addPhraseMutation.isPending || isDuplicateLocal}
              className="spark-pill-btn flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold text-white transition disabled:opacity-45 sm:col-span-2"
            >
              <Plus className="size-4" />
              Add
            </button>
          </div>

          {/* Smart Input Telemetry & Warnings */}
          {trimmedText.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <span className="rounded-full border border-[#4d84f5]/25 bg-[#00122e]/70 px-2.5 py-0.5 text-slate-300">
                {trimmedText.length} chars
              </span>

              {suggestedTier !== tier && (
                <button
                  type="button"
                  onClick={() => setTier(suggestedTier)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#4d84f5]/45 bg-[#0050f0]/20 px-2.5 py-0.5 text-blue-200 transition hover:bg-[#0050f0]/35"
                >
                  <Sparkles className="size-3" />
                  Use suggested: {numericTierToPhraseTier(suggestedTier)}
                </button>
              )}

              {isDuplicateLocal && (
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/50 bg-rose-500/15 px-2.5 py-0.5 text-rose-200">
                  <AlertTriangle className="size-3" />
                  Duplicate phrase already in D1
                </span>
              )}

              {inputWarnings.map((warning) => (
                <span
                  key={warning}
                  className="inline-flex items-center gap-1 rounded-full border border-[#f68b1f]/50 bg-[#f68b1f]/15 px-2.5 py-0.5 text-[#f9ae62]"
                >
                  <AlertTriangle className="size-3" />
                  {warning}
                </span>
              ))}
            </div>
          )}
        </form>
      ) : (
        <form onSubmit={handleBulkImport} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <select
              aria-label="Bulk phrase language"
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
              className="rounded-xl border border-[#4d84f5]/30 bg-[#00122e]/80 px-3 py-2 font-mono text-sm text-white"
            >
              <option value="th">🇹🇭 TH</option>
              <option value="en">🇺🇸 EN</option>
            </select>

            <select
              aria-label="Bulk phrase tier"
              value={tier}
              onChange={(e) => setTier(Number(e.target.value))}
              className="rounded-xl border border-[#4d84f5]/30 bg-[#00122e]/80 px-3 py-2 font-mono text-sm text-white"
            >
              <option value={1}>Tier 1 — EASY</option>
              <option value={2}>Tier 2 — MEDIUM</option>
              <option value={3}>Tier 3 — BOSS</option>
            </select>
          </div>

          <textarea
            rows={5}
            value={bulkText}
            onChange={(e) => {
              setBulkText(e.target.value);
              setFormError(null);
            }}
            placeholder="Paste phrases here (one phrase per line, up to 100 lines — duplicates are automatically skipped)..."
            className="w-full rounded-2xl border border-[#4d84f5]/30 bg-[#00122e]/80 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-[#4d84f5] focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xs text-slate-400">
              {bulkLines.length} line{bulkLines.length === 1 ? '' : 's'} ready (max 100)
            </span>
            <button
              type="submit"
              disabled={bulkImportMutation.isPending || bulkLines.length === 0}
              className="spark-pill-btn inline-flex items-center gap-1.5 rounded-full px-5 py-2 text-xs font-bold text-white transition disabled:opacity-45"
            >
              <FileUp className="size-3.5" />
              {bulkImportMutation.isPending ? 'Importing...' : `Import ${bulkLines.length} Phrases`}
            </button>
          </div>
        </form>
      )}

      {formError && <p className="text-sm text-rose-300">{formError}</p>}
      {statusMessage && (
        <p className="inline-flex items-center gap-1.5 text-sm text-emerald-300">
          <CheckCircle2 className="size-4" />
          {statusMessage}
        </p>
      )}

      {/* Search + Tier Filter + Bulk Delete Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#4d84f5]/20 pt-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search phrases..."
            className="w-full rounded-full border border-[#4d84f5]/30 bg-[#00122e]/80 py-2 pr-4 pl-10 text-sm text-white placeholder:text-slate-500 focus:border-[#4d84f5] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full border border-[#4d84f5]/25 bg-[#00122e]/80 p-1">
            {(
              [
                { value: 'all', label: 'All Tiers' },
                { value: 1, label: 'EASY' },
                { value: 2, label: 'MEDIUM' },
                { value: 3, label: 'BOSS' },
              ] as const
            ).map((option) => (
              <button
                key={String(option.value)}
                type="button"
                onClick={() => setTierFilter(option.value)}
                className={`rounded-full px-2.5 py-1 font-mono text-xs font-bold transition ${
                  tierFilter === option.value
                    ? 'bg-[#0050f0] text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          {selectedIds.size > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              disabled={bulkDeleteMutation.isPending}
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/50 bg-rose-500/20 px-3.5 py-1.5 font-mono text-xs font-bold text-rose-200 transition hover:bg-rose-500/30 disabled:opacity-50"
            >
              <Trash2 className="size-3.5" />
              Delete Selected ({selectedIds.size})
            </button>
          )}
        </div>
      </div>

      {/* Phrase List Table */}
      <div className="divide-y divide-[#4d84f5]/15 rounded-2xl border border-[#4d84f5]/25 bg-[#00122e]/70">
        {pagePhrases.length > 0 && (
          <div className="flex items-center justify-between px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-slate-400">
            <label className="inline-flex cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={allOnPageSelected}
                onChange={toggleSelectPage}
                className="size-3.5 rounded accent-[#0050f0]"
              />
              <span>Select page ({pagePhrases.length})</span>
            </label>
            <span>
              Showing {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filteredPhrases.length)} of {filteredPhrases.length}
            </span>
          </div>
        )}

        {phrasesQuery.isLoading ? (
          <p className="p-6 text-center font-mono text-sm text-slate-400">Loading phrases...</p>
        ) : phrasesQuery.isError ? (
          <p className="p-6 text-center font-mono text-sm text-[#f9ae62]">
            D1 offline — gameplay will automatically fall back to built-in phrases.
          </p>
        ) : pagePhrases.length === 0 ? (
          <p className="p-6 text-center font-mono text-sm text-slate-400">
            {allPhrases.length === 0
              ? 'No custom phrases in D1 yet. Built-in phrases remain active.'
              : 'No phrases match your current search/filter.'}
          </p>
        ) : (
          pagePhrases.map((phrase) => {
            const isEditing = editingId === phrase.id;
            const isSelected = selectedIds.has(phrase.id);

            if (isEditing) {
              return (
                <div key={phrase.id} className="grid gap-2 px-4 py-3 sm:grid-cols-12 items-center">
                  <select
                    aria-label="Edit language"
                    value={editLang}
                    onChange={(e) => setEditLang(e.target.value as Lang)}
                    className="rounded-lg border border-[#4d84f5]/40 bg-[#001c46] px-2 py-1.5 font-mono text-xs text-white sm:col-span-2"
                  >
                    <option value="th">🇹🇭 TH</option>
                    <option value="en">🇺🇸 EN</option>
                  </select>

                  <select
                    aria-label="Edit tier"
                    value={editTier}
                    onChange={(e) => setEditTier(Number(e.target.value))}
                    className="rounded-lg border border-[#4d84f5]/40 bg-[#001c46] px-2 py-1.5 font-mono text-xs text-white sm:col-span-2"
                  >
                    <option value={1}>EASY</option>
                    <option value={2}>MEDIUM</option>
                    <option value={3}>BOSS</option>
                  </select>

                  <input
                    type="text"
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleSaveEdit(phrase.id);
                      } else if (e.key === 'Escape') {
                        setEditingId(null);
                      }
                    }}
                    autoFocus
                    className="rounded-lg border border-[#4d84f5] bg-[#001c46] px-3 py-1.5 text-sm text-white focus:outline-none sm:col-span-6"
                  />

                  <div className="flex items-center justify-end gap-1 sm:col-span-2">
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(phrase.id)}
                      disabled={updatePhraseMutation.isPending}
                      aria-label="Save phrase edit"
                      className="rounded-lg bg-emerald-500/20 p-1.5 text-emerald-300 transition hover:bg-emerald-500/35"
                    >
                      <Check className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      aria-label="Cancel phrase edit"
                      className="rounded-lg bg-slate-700/40 p-1.5 text-slate-300 transition hover:bg-slate-700/70"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </div>
              );
            }

            return (
              <div
                key={phrase.id}
                className={`flex items-center justify-between gap-3 px-4 py-2.5 text-sm transition ${
                  isSelected ? 'bg-[#0050f0]/15' : 'hover:bg-[#002d63]/35'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleRowSelected(phrase.id)}
                    aria-label={`Select phrase ${phrase.id}`}
                    className="size-3.5 shrink-0 rounded accent-[#0050f0]"
                  />
                  <span className="shrink-0 rounded-full border border-[#4d84f5]/30 bg-[#002d63]/80 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-200">
                    {phrase.lang === 'th' ? '🇹🇭 TH' : '🇺🇸 EN'}
                  </span>
                  <span className="shrink-0 rounded-full border border-[#f68b1f]/40 bg-[#f68b1f]/15 px-2 py-0.5 font-mono text-[11px] font-bold text-[#f9ae62]">
                    {numericTierToPhraseTier(phrase.tier)}
                  </span>
                  <span className="truncate text-slate-100">{phrase.text}</span>
                  <span className="hidden shrink-0 font-mono text-[10px] text-slate-500 sm:inline">
                    ({phrase.text.length})
                  </span>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEditing(phrase)}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-[#0050f0]/25 hover:text-blue-200"
                    aria-label={`Edit phrase ${phrase.id}`}
                  >
                    <Pencil className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removePhraseMutation.mutate(phrase.id)}
                    disabled={removePhraseMutation.isPending}
                    className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/20 hover:text-rose-300"
                    aria-label={`Delete phrase ${phrase.id}`}
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination Controls */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-3 pt-1 font-mono text-xs text-slate-300">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-full border border-[#4d84f5]/30 bg-[#00122e]/80 px-3.5 py-1.5 font-bold transition hover:border-[#4d84f5] disabled:opacity-40"
          >
            <ChevronLeft className="size-4" />
            Prev
          </button>

          <span>
            Page {safePage} of {totalPages}
          </span>

          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-full border border-[#4d84f5]/30 bg-[#00122e]/80 px-3.5 py-1.5 font-bold transition hover:border-[#4d84f5] disabled:opacity-40"
          >
            Next
            <ChevronRight className="size-4" />
          </button>
        </div>
      )}
    </section>
  );
}
