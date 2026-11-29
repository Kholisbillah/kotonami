import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import type { ProgressState, StudyItem } from '@/types/study';
import { BottomSheet, PLAYFUL_SPRING, SlidingPillSwitcher, SNAPPY_SPRING } from '@/components/PlayfulArt';

export type KamusFilter = 'all' | 'kanji' | 'kotoba' | 'starred';

export interface KamusViewProps {
  items: StudyItem[];
  progress: ProgressState;
  initialFilter: KamusFilter;
  onStar: (id: string) => void;
  onToggleMemorized: (id: string) => void;
  onTrainFiltered: (filteredItems: StudyItem[], title: string, categoryLabel: string) => void;
}

type StatusFilter = 'all' | 'memorized' | 'unmemorized';
type SortMode = 'default' | 'romaji' | 'unmemorized' | 'starred';
type ViewMode = 'table' | 'grid';

const PAGE_SIZE = 30;

function normalizeForMatch(value: string): string {
  return value.toLowerCase().replace(/[\s\-・/]+/g, '');
}

function HighlightText({ text, query }: { text: string; query: string }) {
  const trimmed = query.trim();
  if (!trimmed) return <>{text}</>;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  return (
    <>
      {parts.map((part, i) =>
        regex.test(part) ? (
          <mark key={i} className="km-highlight">
            {part}
          </mark>
        ) : (
          <span key={i}>{part}</span>
        )
      )}
    </>
  );
}

export function KamusView({
  items,
  progress,
  initialFilter,
  onStar,
  onToggleMemorized,
  onTrainFiltered,
}: KamusViewProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<KamusFilter>(initialFilter);
  const [scopeFilter, setScopeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [blurMeaning, setBlurMeaning] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [jumpInput, setJumpInput] = useState('1');
  const [selectedItem, setSelectedItem] = useState<StudyItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
      if ((e.key === '/' && !isInput) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape' && selectedItem) {
        setSelectedItem(null);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedItem]);

  const kanjiList = useMemo(() => items.filter((i) => i.type === 'kanji'), [items]);
  const kanjiSegments = Math.ceil(kanjiList.length / 50);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qNorm = normalizeForMatch(search);

    const list = items.filter((item) => {
      if (filter === 'kanji' && item.type !== 'kanji') return false;
      if (filter === 'kotoba' && item.type !== 'kotoba') return false;
      if (filter === 'starred' && !progress.starred.includes(item.id)) return false;

      if (scopeFilter !== 'all') {
        if (filter === 'kanji' && scopeFilter.startsWith('seg-')) {
          const segIdx = Number(scopeFilter.replace('seg-', ''));
          const idxInKanji = kanjiList.findIndex((k) => k.id === item.id);
          if (idxInKanji < segIdx * 50 || idxInKanji >= (segIdx + 1) * 50) return false;
        } else if (filter === 'kotoba' && scopeFilter.startsWith('bab-')) {
          const babNum = Number(scopeFilter.replace('bab-', ''));
          if (item.bab !== babNum) return false;
        }
      }

      const isMem = progress.memorized.includes(item.id);
      if (statusFilter === 'memorized' && !isMem) return false;
      if (statusFilter === 'unmemorized' && isMem) return false;

      if (!q) return true;
      const directMatch =
        item.kanji.toLowerCase().includes(q) ||
        item.hiragana.toLowerCase().includes(q) ||
        item.romaji.toLowerCase().includes(q) ||
        item.meaning.toLowerCase().includes(q);
      if (directMatch) return true;
      return normalizeForMatch(item.romaji).includes(qNorm);
    });

    if (sortMode === 'romaji') {
      return [...list].sort((a, b) => a.romaji.localeCompare(b.romaji));
    }
    if (sortMode === 'unmemorized') {
      return [...list].sort((a, b) => {
        const aMem = progress.memorized.includes(a.id) ? 1 : 0;
        const bMem = progress.memorized.includes(b.id) ? 1 : 0;
        return aMem - bMem;
      });
    }
    if (sortMode === 'starred') {
      return [...list].sort((a, b) => {
        const aStar = progress.starred.includes(a.id) ? 0 : 1;
        const bStar = progress.starred.includes(b.id) ? 0 : 1;
        return aStar - bStar;
      });
    }
    return list;
  }, [items, kanjiList, filter, scopeFilter, statusFilter, search, sortMode, progress.memorized, progress.starred]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visible = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const hasActiveFilter = filter !== 'all' || scopeFilter !== 'all' || statusFilter !== 'all' || search.trim() !== '';
  const hasSubFilter = scopeFilter !== 'all' || statusFilter !== 'all' || sortMode !== 'default';

  function speakJapanese(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  }

  function copyWord(item: StudyItem) {
    navigator.clipboard?.writeText(item.kanji);
    setCopiedId(item.id);
    window.setTimeout(() => setCopiedId(null), 1500);
  }

  function handlePageChange(nextPage: number) {
    const clamped = Math.max(0, Math.min(totalPages - 1, nextPage));
    setPage(clamped);
    setJumpInput(String(clamped + 1));
  }

  function getOriginLabel(item: StudyItem): string {
    if (item.type === 'kanji') {
      const idx = kanjiList.findIndex((k) => k.id === item.id);
      const seg = idx >= 0 ? Math.floor(idx / 50) + 1 : 1;
      return `Kanji #${seg}`;
    }
    return item.bab ? `Bab ${item.bab}` : 'Kotoba';
  }

  return (
    <div className="space-y-3.5">
      {/* Compact Mobile-First Control Deck */}
      <div className="space-y-2.5">
        {/* Top Row: Title + Count + Utility Buttons */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="font-display text-xl font-bold text-ink dark:text-white">Kamus</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-limepop text-ink text-xs font-extrabold tabular-nums">
              {filtered.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setBlurMeaning((b) => !b)}
              className={`w-9 h-9 rounded-2xl flex items-center justify-center transition-colors ${
                blurMeaning
                  ? 'bg-ink text-white dark:bg-limepop dark:text-ink'
                  : 'bg-[#F2F3F6] dark:bg-[#1D212B] text-ink/70 dark:text-slate-300'
              }`}
              title="Sembunyikan Arti"
              aria-label="Sembunyikan Arti"
            >
              {blurMeaning ? <EyeOff size={16} /> : <Eye size={16} />}
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setFilterOpen((o) => !o)}
              className={`w-9 h-9 rounded-2xl flex items-center justify-center transition-colors relative ${
                filterOpen || hasSubFilter
                  ? 'bg-periwinkle text-ink'
                  : 'bg-[#F2F3F6] dark:bg-[#1D212B] text-ink/70 dark:text-slate-300'
              }`}
              title="Filter & Urutkan"
              aria-label="Filter dan Urutkan"
            >
              <SlidersHorizontal size={16} />
              {hasSubFilter && (
                <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-ink border-2 border-white dark:border-[#111318]" />
              )}
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => setViewMode((v) => (v === 'table' ? 'grid' : 'table'))}
              className="w-9 h-9 rounded-2xl bg-[#F2F3F6] dark:bg-[#1D212B] text-ink/70 dark:text-slate-300 flex items-center justify-center"
              title="Ganti Tampilan"
              aria-label="Ganti Tampilan"
            >
              {viewMode === 'table' ? <LayoutGrid size={16} /> : <List size={16} />}
            </motion.button>
          </div>
        </div>

        {/* Search + Category Pills Row (Stacked on Mobile, Inline on Desktop) */}
        <div className="flex flex-col md:flex-row md:items-center gap-2.5">
          {/* Search Box */}
          <div className="relative flex items-center flex-1">
            <Search size={16} className="absolute left-3.5 text-ink/40 dark:text-slate-400 pointer-events-none" />
            <input
              ref={searchInputRef}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                handlePageChange(0);
              }}
              placeholder="Cari kanji, kana, romaji, atau arti..."
              className="w-full h-11 pl-10 pr-10 rounded-2xl bg-[#F2F3F6] dark:bg-[#1B1E27] text-ink dark:text-white placeholder:text-ink/40 dark:placeholder:text-slate-500 text-xs font-semibold outline-none border-2 border-transparent focus:border-ink dark:focus:border-limepop transition-colors"
            />
            <AnimatePresence>
              {search && (
                <motion.button
                  type="button"
                  initial={{ opacity: 0, scale: 0.7 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.7 }}
                  transition={SNAPPY_SPRING}
                  onClick={() => {
                    setSearch('');
                    handlePageChange(0);
                  }}
                  className="absolute right-2.5 w-6 h-6 rounded-full bg-ink/10 dark:bg-white/10 text-ink dark:text-white flex items-center justify-center"
                  aria-label="Bersihkan pencarian"
                >
                  <X size={13} />
                </motion.button>
              )}
            </AnimatePresence>
          </div>

          {/* Category Pills */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar py-0.5 shrink-0">
            <SlidingPillSwitcher
              layoutId="kamus-cat-pill"
              value={filter}
              onChange={(next) => {
                setFilter(next);
                setScopeFilter('all');
                handlePageChange(0);
              }}
              options={[
                { value: 'all', label: 'Semua' },
                { value: 'kanji', label: 'Kanji' },
                { value: 'kotoba', label: 'Kotoba' },
                { value: 'starred', label: '★ Sulit' },
              ]}
            />
          </div>
        </div>

        {/* Train Filtered CTA Pill */}
        <AnimatePresence>
          {hasActiveFilter && filtered.length > 0 && (
            <motion.button
              type="button"
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.96 }}
              transition={PLAYFUL_SPRING}
              whileTap={{ scale: 0.97 }}
              onClick={() =>
                onTrainFiltered(
                  filtered,
                  `Latihan Kamus (${filtered.length})`,
                  filter === 'kotoba' ? 'KOTOBA' : filter === 'kanji' ? 'KANJI' : 'MIX'
                )
              }
              className="w-full h-10 px-4 rounded-2xl bg-limepop text-ink text-xs font-bold flex items-center justify-between gap-2"
            >
              <span className="inline-flex items-center gap-1.5">
                <BookOpen size={14} /> Latih {filtered.length} kata hasil filter ini
              </span>
              <ArrowRight size={14} />
            </motion.button>
          )}
        </AnimatePresence>

        {/* Collapsible Filter & Sort Panel (GPU-only transform + opacity) */}
        <AnimatePresence>
          {filterOpen && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={SNAPPY_SPRING}
            >
              <div className="p-3 rounded-tile bg-tile grid grid-cols-2 md:grid-cols-3 gap-3">
                {filter === 'kanji' && (
                  <select
                    value={scopeFilter}
                    onChange={(e) => {
                      setScopeFilter(e.target.value);
                      handlePageChange(0);
                    }}
                    className="col-span-2 h-10 px-3 rounded-xl bg-white dark:bg-[#252A36] text-ink dark:text-white text-xs font-bold outline-none border border-black/[0.06] dark:border-white/[0.08]"
                  >
                    <option value="all">Semua Segmen</option>
                    {Array.from({ length: kanjiSegments }, (_, i) => (
                      <option key={i} value={`seg-${i}`}>
                        Segmen #{i + 1}
                      </option>
                    ))}
                  </select>
                )}
                {filter === 'kotoba' && (
                  <select
                    value={scopeFilter}
                    onChange={(e) => {
                      setScopeFilter(e.target.value);
                      handlePageChange(0);
                    }}
                    className="col-span-2 h-10 px-3 rounded-xl bg-white dark:bg-[#252A36] text-ink dark:text-white text-xs font-bold outline-none border border-black/[0.06] dark:border-white/[0.08]"
                  >
                    <option value="all">Semua Bab</option>
                    {Array.from({ length: 18 }, (_, i) => (
                      <option key={i + 1} value={`bab-${i + 1}`}>
                        Bab {i + 1}
                      </option>
                    ))}
                  </select>
                )}
                <select
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as StatusFilter);
                    handlePageChange(0);
                  }}
                  className="h-10 px-3 rounded-xl bg-white dark:bg-[#252A36] text-ink dark:text-white text-xs font-bold outline-none border border-black/[0.06] dark:border-white/[0.08]"
                >
                  <option value="all">Semua Status</option>
                  <option value="memorized">Sudah Hafal</option>
                  <option value="unmemorized">Belum Hafal</option>
                </select>
                <select
                  value={sortMode}
                  onChange={(e) => {
                    setSortMode(e.target.value as SortMode);
                    handlePageChange(0);
                  }}
                  className="h-10 px-3 rounded-xl bg-white dark:bg-[#252A36] text-ink dark:text-white text-xs font-bold outline-none border border-black/[0.06] dark:border-white/[0.08]"
                >
                  <option value="default">Urut: Default</option>
                  <option value="romaji">Urut: A–Z Romaji</option>
                  <option value="unmemorized">Urut: Belum Hafal</option>
                  <option value="starred">Urut: Kata Sulit</option>
                </select>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Vocabulary List / Grid */}
      {visible.length === 0 ? (
        <div className="py-12 px-4 rounded-[26px] bg-[#F6F7FA] dark:bg-[#1B1E27] text-center">
          <p className="text-xs font-bold text-ink/55 dark:text-slate-400">
            Tidak ada kata yang cocok dengan filter ini.
          </p>
        </div>
      ) : viewMode === 'table' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 md:gap-4">
          {visible.map((item) => {
            const isMem = progress.memorized.includes(item.id);
            const isStarred = progress.starred.includes(item.id);
            const showHira = item.kanji !== item.hiragana;
            return (
              <motion.div
                key={item.id}
                whileTap={{ scale: 0.985 }}
                onClick={() => setSelectedItem(item)}
                className="flex items-center justify-between gap-3 p-3.5 rounded-[20px] bg-[#F6F7FA] dark:bg-[#1B1E27] hover:bg-[#EFEFF4] dark:hover:bg-[#222632] transition-colors cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2 flex-wrap">
                    <strong className="jp-text text-base font-bold text-ink dark:text-white">
                      <HighlightText text={item.kanji} query={search} />
                    </strong>
                    {showHira && (
                      <span className="jp-text text-xs font-semibold text-ink/55 dark:text-slate-400">
                        <HighlightText text={item.hiragana} query={search} />
                      </span>
                    )}
                    <span className="text-[11px] font-medium text-ink/40 dark:text-slate-500">
                      <HighlightText text={item.romaji} query={search} />
                    </span>
                  </div>
                  <p
                    className={`text-xs font-semibold text-ink/75 dark:text-slate-300 mt-0.5 truncate transition-[filter,opacity] duration-200 ${
                      blurMeaning ? 'blur-[5px] select-none opacity-60' : ''
                    }`}
                  >
                    <HighlightText text={item.meaning} query={search} />
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.85 }}
                    className="w-8 h-8 rounded-xl bg-white dark:bg-[#262B38] text-ink/70 dark:text-slate-300 flex items-center justify-center"
                    onClick={(e) => {
                      e.stopPropagation();
                      speakJapanese(item.type === 'kotoba' ? item.hiragana : item.kanji);
                    }}
                    aria-label="Putar suara"
                  >
                    <Volume2 size={14} />
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.85 }}
                    className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
                      isMem
                        ? 'bg-limepop text-ink'
                        : 'bg-white dark:bg-[#262B38] text-ink/35 dark:text-slate-500'
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleMemorized(item.id);
                    }}
                    aria-label="Tandai hafal"
                  >
                    <Check size={14} strokeWidth={2.8} />
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.85 }}
                    className={`w-8 h-8 rounded-xl flex items-center justify-center transition-colors ${
                      isStarred
                        ? 'bg-amber-400/25 text-amber-500'
                        : 'bg-white dark:bg-[#262B38] text-ink/35 dark:text-slate-500'
                    }`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onStar(item.id);
                    }}
                    aria-label="Tandai kata sulit"
                  >
                    <Star size={14} fill={isStarred ? 'currentColor' : 'none'} />
                  </motion.button>
                </div>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-3 md:gap-4">
          {visible.map((item) => {
            const isMem = progress.memorized.includes(item.id);
            const isStarred = progress.starred.includes(item.id);
            const showHira = item.kanji !== item.hiragana;
            return (
              <motion.div
                key={item.id}
                whileTap={{ scale: 0.96 }}
                onClick={() => setSelectedItem(item)}
                className="p-3.5 rounded-[22px] bg-[#F6F7FA] dark:bg-[#1B1E27] flex flex-col justify-between gap-2.5 cursor-pointer"
              >
                <div className="flex items-start justify-between gap-1.5">
                  <strong className="jp-text text-xl font-bold text-ink dark:text-white leading-tight break-all">
                    <HighlightText text={item.kanji} query={search} />
                  </strong>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      className="w-7 h-7 rounded-lg bg-white dark:bg-[#262B38] text-ink/70 dark:text-slate-300 flex items-center justify-center"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakJapanese(item.type === 'kotoba' ? item.hiragana : item.kanji);
                      }}
                      aria-label="Putar suara"
                    >
                      <Volume2 size={12} />
                    </button>
                    <button
                      type="button"
                      className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                        isStarred
                          ? 'bg-amber-400/25 text-amber-500'
                          : 'bg-white dark:bg-[#262B38] text-ink/35 dark:text-slate-500'
                      }`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onStar(item.id);
                      }}
                      aria-label="Tandai kata sulit"
                    >
                      <Star size={12} fill={isStarred ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>

                <div>
                  {showHira && (
                    <span className="jp-text block text-[11px] font-semibold text-ink/55 dark:text-slate-400">
                      <HighlightText text={item.hiragana} query={search} />
                    </span>
                  )}
                  <p
                    className={`text-xs font-bold text-ink/80 dark:text-slate-200 mt-0.5 line-clamp-2 transition-[filter,opacity] duration-200 ${
                      blurMeaning ? 'blur-[5px] select-none opacity-60' : ''
                    }`}
                  >
                    <HighlightText text={item.meaning} query={search} />
                  </p>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleMemorized(item.id);
                  }}
                  className={`h-7 px-2.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 self-start transition-colors ${
                    isMem
                      ? 'bg-limepop text-ink'
                      : 'bg-white dark:bg-[#262B38] text-ink/55 dark:text-slate-400'
                  }`}
                >
                  {isMem && <Check size={11} strokeWidth={3} />}
                  {isMem ? 'Hafal' : 'Belum'}
                </button>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Bottom Pagination Bar */}
      <div className="pt-2 flex items-center justify-between gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          disabled={safePage === 0}
          onClick={() => handlePageChange(safePage - 1)}
          className="w-10 h-10 rounded-2xl bg-[#F2F3F6] dark:bg-[#1D212B] text-ink dark:text-white flex items-center justify-center disabled:opacity-35"
          aria-label="Halaman sebelumnya"
        >
          <ArrowLeft size={16} />
        </motion.button>

        <form
          className="flex items-center gap-1.5 text-xs font-bold text-ink/60 dark:text-slate-400 tabular-nums"
          onSubmit={(e) => {
            e.preventDefault();
            const num = Number(jumpInput);
            if (!Number.isNaN(num) && num >= 1) handlePageChange(num - 1);
          }}
        >
          <span>Hal</span>
          <input
            type="number"
            min={1}
            max={totalPages}
            value={jumpInput}
            onChange={(e) => setJumpInput(e.target.value)}
            aria-label="Nomor halaman"
            className="w-12 h-8 rounded-xl bg-[#F2F3F6] dark:bg-[#1D212B] text-center text-ink dark:text-white font-bold outline-none focus:ring-2 focus:ring-ink dark:focus:ring-limepop"
          />
          <span>/ {totalPages}</span>
        </form>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          disabled={safePage + 1 >= totalPages}
          onClick={() => handlePageChange(safePage + 1)}
          className="w-10 h-10 rounded-2xl bg-[#F2F3F6] dark:bg-[#1D212B] text-ink dark:text-white flex items-center justify-center disabled:opacity-35"
          aria-label="Halaman berikutnya"
        >
          <ArrowRight size={16} />
        </motion.button>
      </div>

      {/* Item Detail Bottom Sheet */}
      <AnimatePresence>
        {selectedItem && (
          <BottomSheet key="kamus-detail-sheet" onClose={() => setSelectedItem(null)}>
            <div className="flex items-center justify-between gap-2 mb-4">
              <span className="px-3 py-1 rounded-full bg-periwinkle text-ink text-xs font-extrabold">
                {getOriginLabel(selectedItem)}
              </span>
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                className="w-9 h-9 rounded-full bg-[#F2F3F6] dark:bg-[#262B38] text-ink dark:text-white flex items-center justify-center"
                onClick={() => setSelectedItem(null)}
                aria-label="Tutup detail"
              >
                <X size={16} />
              </motion.button>
            </div>

            {/* Playful Hero Word Block */}
            <div className="rounded-[26px] bg-cream/70 dark:bg-[#232836] p-6 text-center mb-4">
              <ruby className="jp-text text-5xl font-bold text-ink dark:text-white leading-tight">
                {selectedItem.kanji}
                <rt className="text-sm font-semibold text-ink/65 dark:text-limepop mb-1">
                  {selectedItem.hiragana}
                </rt>
              </ruby>
              <p className="text-xs font-bold text-ink/55 dark:text-slate-400 mt-2">{selectedItem.romaji}</p>
              <h3 className="font-display text-xl font-bold text-ink dark:text-white mt-1.5">
                {selectedItem.meaning}
              </h3>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-3 gap-2 mb-2.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                className="h-11 rounded-2xl bg-[#F2F3F6] dark:bg-[#232733] text-ink dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                onClick={() =>
                  speakJapanese(selectedItem.type === 'kotoba' ? selectedItem.hiragana : selectedItem.kanji)
                }
              >
                <Volume2 size={15} /> Suara
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                className={`h-11 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  copiedId === selectedItem.id
                    ? 'bg-limepop text-ink'
                    : 'bg-[#F2F3F6] dark:bg-[#232733] text-ink dark:text-white'
                }`}
                onClick={() => copyWord(selectedItem)}
              >
                {copiedId === selectedItem.id ? <Check size={15} strokeWidth={2.8} /> : <Copy size={15} />}
                {copiedId === selectedItem.id ? 'Tersalin' : 'Salin'}
              </motion.button>
              <motion.a
                whileTap={{ scale: 0.94 }}
                className="h-11 rounded-2xl bg-[#F2F3F6] dark:bg-[#232733] text-ink dark:text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                href={`https://jisho.org/search/${encodeURIComponent(selectedItem.kanji)}`}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink size={15} /> Jisho
              </motion.a>
            </div>

            {/* Status Toggles */}
            <div className="grid grid-cols-2 gap-2 mb-4">
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                className={`h-11 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  progress.memorized.includes(selectedItem.id)
                    ? 'bg-limepop text-ink'
                    : 'bg-[#F2F3F6] dark:bg-[#232733] text-ink dark:text-slate-200'
                }`}
                onClick={() => onToggleMemorized(selectedItem.id)}
              >
                <Check size={15} strokeWidth={2.6} />
                {progress.memorized.includes(selectedItem.id) ? 'Sudah Hafal' : 'Tandai Hafal'}
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.95 }}
                className={`h-11 rounded-2xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  progress.starred.includes(selectedItem.id)
                    ? 'bg-orchid text-ink'
                    : 'bg-[#F2F3F6] dark:bg-[#232733] text-ink dark:text-slate-200'
                }`}
                onClick={() => onStar(selectedItem.id)}
              >
                <Star size={15} fill={progress.starred.includes(selectedItem.id) ? 'currentColor' : 'none'} />
                {progress.starred.includes(selectedItem.id) ? 'Kata Sulit' : 'Tandai Sulit'}
              </motion.button>
            </div>

            {/* Train Single CTA */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              className="w-full py-3.5 px-5 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink font-display font-bold text-sm inline-flex items-center justify-center gap-2"
              onClick={() => {
                const target = selectedItem;
                setSelectedItem(null);
                onTrainFiltered([target], target.kanji, target.type === 'kotoba' ? 'KOTOBA' : 'KANJI');
              }}
            >
              <BookOpen size={16} /> Latih Kata Ini di Flashcard
            </motion.button>
          </BottomSheet>
        )}
      </AnimatePresence>
    </div>
  );
}
