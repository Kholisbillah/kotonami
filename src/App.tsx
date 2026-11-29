import { Suspense, lazy, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Check,
  Database,
  Download,
  FileUp,
  Home as HomeIcon,
  Layers,
  ListChecks,
  Moon,
  RotateCcw,
  Star,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { defaultItems } from '@/data';
import { filterQuizPool, type QuizConfig } from '@/utils/quizEngine';
import { buildFlashcardQueue, getFlashcardPoolForMode, type FlashcardConfig } from '@/utils/flashcardEngine';
import type { KamusFilter } from '@/components/KamusView';

const FlashcardSession = lazy(() =>
  import('@/components/FlashcardSession').then((m) => ({ default: m.FlashcardSession }))
);
const QuizSession = lazy(() =>
  import('@/components/QuizSession').then((m) => ({ default: m.QuizSession }))
);
const KamusView = lazy(() =>
  import('@/components/KamusView').then((m) => ({ default: m.KamusView }))
);
import {
  BottomSheet,
  CreamOrb,
  HexBuddy,
  PinkSlice,
  PLAYFUL_SPRING,
  SlidingPillSwitcher,
  SNAPPY_SPRING,
  staggerContainer,
  staggerItem,
} from '@/components/PlayfulArt';
import type { ProgressState, StudyItem, StudyType } from '@/types/study';
import { loadItems, loadProgress, loadQuizBestScores, normalizeImport, saveItems, saveProgress } from '@/utils/storage';

const tabs = ['Home', 'Flashcard', 'Quiz', 'Kamus'] as const;
type Tab = (typeof tabs)[number];
type ActiveSession = { title: string; categoryLabel: string; items: StudyItem[]; initialSwapped?: boolean; key: string } | null;
type ActiveQuizSession = { title: string; categoryLabel: string; scopeKey: string; items: StudyItem[]; config: QuizConfig; key: string } | null;

const TAB_META: Record<Tab, { label: string; icon: typeof HomeIcon }> = {
  Home: { label: 'Home', icon: HomeIcon },
  Flashcard: { label: 'Kartu', icon: Layers },
  Quiz: { label: 'Quiz', icon: Zap },
  Kamus: { label: 'Kamus', icon: BookOpen },
};

function App() {
  const [items, setItems] = useState<StudyItem[]>(() => loadItems(defaultItems));
  const [progress, setProgress] = useState<ProgressState>(() => loadProgress());
  const [tab, setTab] = useState<Tab>('Home');
  const [activeSession, setActiveSession] = useState<ActiveSession>(null);
  const [activeQuizSession, setActiveQuizSession] = useState<ActiveQuizSession>(null);
  const [kamusFilter] = useState<KamusFilter>('all');
  const [showDataModal, setShowDataModal] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() =>
    typeof window !== 'undefined' && localStorage.getItem('kotonami-theme') === 'dark' ? 'dark' : 'light'
  );
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = theme;
    localStorage.setItem('kotonami-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#111318' : '#FAFBFE');
    }
  }, [theme]);

  const kanji = useMemo(() => items.filter((item) => item.type === 'kanji'), [items]);
  const kotoba = useMemo(() => items.filter((item) => item.type === 'kotoba'), [items]);

  function updateProgress(next: ProgressState) {
    setProgress(next);
    saveProgress(next);
  }

  function toggleMemorized(id: string, forceState?: boolean) {
    const has = progress.memorized.includes(id);
    const shouldAdd = forceState !== undefined ? forceState : !has;
    if (shouldAdd && !has) {
      updateProgress({ ...progress, memorized: [...progress.memorized, id] });
    } else if (!shouldAdd && has) {
      updateProgress({ ...progress, memorized: progress.memorized.filter((value) => value !== id) });
    }
  }

  function toggleStar(id: string) {
    const has = progress.starred.includes(id);
    updateProgress({
      ...progress,
      starred: has ? progress.starred.filter((value) => value !== id) : [...progress.starred, id],
    });
  }

  function importItems(value: unknown) {
    const imported = normalizeImport(value);
    if (!imported.length) {
      setNotice('JSON tidak valid. Gunakan items dengan type, kanji, hiragana, romaji, dan meaning.');
      window.setTimeout(() => setNotice(''), 3500);
      return;
    }
    const next = [...items.filter((item) => !imported.some((entry) => entry.id === item.id)), ...imported];
    setItems(next);
    saveItems(next);
    setShowDataModal(false);
    setNotice(`${imported.length} item Jepang berhasil diimpor.`);
    window.setTimeout(() => setNotice(''), 3000);
  }

  function exportItems() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ items }, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kotonome-backup.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  function reset() {
    updateProgress({ memorized: [], starred: progress.starred, lastScope: progress.lastScope });
    setShowDataModal(false);
    setNotice('Progress hafalan direset.');
    window.setTimeout(() => setNotice(''), 2500);
  }

  useEffect(() => {
    const isSessionOpen = Boolean(activeSession || activeQuizSession);
    if (!isSessionOpen) return;
    const prevOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [activeSession, activeQuizSession]);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-[100dvh] w-full bg-canvas text-ink-primary relative flex flex-col overflow-x-clip">
        {/* Slim, Balanced Full-Width Navbar (zero backdrop-blur for 60fps mobile thermal efficiency) */}
        <header className="sticky top-0 z-20 bg-canvas border-b border-black/[0.05] dark:border-white/[0.06] pt-[env(safe-area-inset-top)]">
          <div className="w-full px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-4">
            {/* Brand Lockup (Left) */}
            <motion.button
              type="button"
              whileTap={{ scale: 0.95 }}
              transition={SNAPPY_SPRING}
              onClick={() => setTab('Home')}
              className="flex items-center gap-1.5 min-w-0 rounded-full pr-2 py-1 text-left group"
              title="Kotonami"
            >
              <img
                src={theme === 'dark' ? '/logo-lime.svg' : '/logo.svg'}
                alt="Kotonami"
                className="w-7 h-7 object-contain shrink-0 transition-transform duration-200 group-hover:scale-105"
              />
              <span className="font-display text-lg font-bold tracking-tight text-ink-primary leading-none">
                Kotonami
              </span>
            </motion.button>

            {/* Desktop Pill Navigation (Centered) */}
            <nav
              aria-label="Navigasi Utama Desktop"
              className="hidden md:flex items-center gap-1 p-1 rounded-full bg-surface"
            >
              {tabs.map((value) => {
                const active = tab === value;
                const Icon = TAB_META[value].icon;
                return (
                  <motion.button
                    key={value}
                    type="button"
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setTab(value)}
                    className={`relative px-4 h-9 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${active
                      ? 'text-white dark:text-ink'
                      : 'text-ink-muted hover:text-ink-primary'
                      }`}
                    aria-current={active ? 'page' : undefined}
                  >
                    {active && (
                      <motion.span
                        layoutId="desktop-nav-pill"
                        transition={PLAYFUL_SPRING}
                        className="absolute inset-0 rounded-full bg-ink dark:bg-limepop"
                      />
                    )}
                    <span className="relative z-10 inline-flex items-center gap-1.5">
                      <Icon size={15} strokeWidth={active ? 2.4 : 2} />
                      <span>{value}</span>
                    </span>
                  </motion.button>
                );
              })}
            </nav>

            {/* Unified Pill Utility Capsule (Right) */}
            <div className="flex items-center gap-1 p-1 rounded-full bg-surface shrink-0">
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                transition={SNAPPY_SPRING}
                onClick={() => setShowDataModal(true)}
                className="h-8 px-2.5 md:px-3 rounded-full text-ink-muted hover:text-ink-primary hover:bg-canvas dark:hover:bg-surface-hover flex items-center justify-center gap-1.5 transition-colors text-xs font-bold"
                title="Kelola Data JSON"
                aria-label="Kelola Data JSON"
              >
                <Database size={15} />
                <span className="hidden sm:inline">Data</span>
              </motion.button>
              <span className="w-px h-4 bg-black/10 dark:bg-white/10" aria-hidden="true" />
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                transition={SNAPPY_SPRING}
                onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                className="w-8 h-8 rounded-full bg-canvas dark:bg-elevated text-ink-primary dark:text-limepop flex items-center justify-center shadow-sm transition-colors"
                title={theme === 'dark' ? 'Mode Siang' : 'Mode Malam'}
                aria-label="Ganti Tema"
              >
                <AnimatePresence mode="wait" initial={false}>
                  <motion.span
                    key={theme}
                    initial={{ rotate: -60, scale: 0.5, opacity: 0 }}
                    animate={{ rotate: 0, scale: 1, opacity: 1 }}
                    exit={{ rotate: 60, scale: 0.5, opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="flex items-center justify-center"
                  >
                    {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
            </div>
          </div>
        </header>

        {/* Full-Width Main Tab Content */}
        <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 pt-4 md:pt-5 pb-28 md:pb-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              {tab === 'Home' && (
                <Home
                  items={items}
                  kanji={kanji}
                  kotoba={kotoba}
                  progress={progress}
                  onStartFlashcard={(session, scopeKey) => {
                    if (scopeKey) updateProgress({ ...progress, lastScope: scopeKey });
                    setActiveSession(session);
                  }}
                  onStartQuiz={(session) => setActiveQuizSession(session)}
                  onOpenData={() => setShowDataModal(true)}
                />
              )}
              {tab === 'Flashcard' && (
                <FlashcardDeckPicker
                  items={items}
                  kanji={kanji}
                  kotoba={kotoba}
                  progress={progress}
                  onStartFlashcard={(session, scopeKey) => {
                    if (scopeKey) updateProgress({ ...progress, lastScope: scopeKey });
                    setActiveSession(session);
                  }}
                />
              )}
              {tab === 'Quiz' && (
                <QuizDeckPicker
                  items={items}
                  kanji={kanji}
                  kotoba={kotoba}
                  progress={progress}
                  onStartQuiz={(session) => setActiveQuizSession(session)}
                />
              )}
              {tab === 'Kamus' && (
                <Suspense fallback={<div className="py-16 text-center text-xs font-semibold text-ink-muted">Memuat kamus...</div>}>
                  <KamusView
                    key={kamusFilter}
                    items={items}
                    progress={progress}
                    initialFilter={kamusFilter}
                    onStar={toggleStar}
                    onToggleMemorized={(id) => toggleMemorized(id)}
                    onTrainFiltered={(filteredItems, title, categoryLabel) =>
                      setActiveSession({
                        title,
                        categoryLabel,
                        items: filteredItems,
                        key: `kamus-${Date.now()}`,
                      })
                    }
                  />
                </Suspense>
              )}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Mobile Floating Pill Bottom Navigation Dock (< 768px) */}
        <div className="md:hidden fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[min(calc(100%-32px),364px)] pointer-events-none">
          <nav
            aria-label="Navigasi Utama"
            className="pointer-events-auto flex items-center justify-between gap-1 p-1.5 rounded-full bg-elevated shadow-dock dark:shadow-dock-dark border border-black/[0.06] dark:border-white/[0.08]"
          >
            {tabs.map((value) => {
              const active = tab === value;
              const Icon = TAB_META[value].icon;
              return (
                <motion.button
                  key={value}
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={() => setTab(value)}
                  className={`relative flex-1 flex items-center justify-center gap-1.5 h-11 rounded-full text-xs font-bold transition-colors ${active
                    ? 'text-white dark:text-ink'
                    : 'text-ink/45 dark:text-slate-400 hover:text-ink dark:hover:text-white'
                    }`}
                  aria-current={active ? 'page' : undefined}
                >
                  {active && (
                    <motion.span
                      layoutId="floating-dock-pill"
                      transition={PLAYFUL_SPRING}
                      className="absolute inset-0 rounded-full bg-ink dark:bg-limepop"
                    />
                  )}
                  <motion.span
                    className="relative z-10 flex items-center gap-1.5"
                    animate={active ? { scale: [0.9, 1.08, 1] } : { scale: 1 }}
                    transition={SNAPPY_SPRING}
                  >
                    <Icon size={18} strokeWidth={active ? 2.4 : 2} />
                    {active && <span className="text-[11px] font-bold">{TAB_META[value].label}</span>}
                  </motion.span>
                </motion.button>
              );
            })}
          </nav>
        </div>

        {/* Toast Notification */}
        <AnimatePresence>
          {notice && (
            <motion.div
              initial={{ opacity: 0, y: -16, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.94 }}
              transition={PLAYFUL_SPRING}
              className="fixed top-4 left-1/2 -translate-x-1/2 z-[60] max-w-[400px] w-[calc(100%-32px)] px-4 py-3 rounded-2xl bg-ink dark:bg-limepop text-white dark:text-ink text-xs font-semibold shadow-xl flex items-center justify-between gap-2"
            >
              <span>{notice}</span>
              <button
                type="button"
                onClick={() => setNotice('')}
                className="p-1 rounded-full hover:bg-white/15 dark:hover:bg-black/10"
                aria-label="Tutup notifikasi"
              >
                <X size={14} />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Data Modal Sheet */}
        <AnimatePresence>
          {showDataModal && (
            <DataModal
              onClose={() => setShowDataModal(false)}
              onImport={importItems}
              onExport={exportItems}
              onReset={reset}
            />
          )}
        </AnimatePresence>

        {/* Fullscreen Study Sessions Overlay with Smooth Enter/Exit */}
        <AnimatePresence>
          {activeSession && (
            <motion.div
              key="fc-session-overlay"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={PLAYFUL_SPRING}
              className="fixed inset-0 z-50 bg-white dark:bg-[#111318]"
            >
              <Suspense fallback={null}>
                <FlashcardSession
                  key={activeSession.key}
                  title={activeSession.title}
                  categoryLabel={activeSession.categoryLabel}
                  items={activeSession.items}
                  starredIds={progress.starred}
                  initialSwapped={activeSession.initialSwapped}
                  onToggleStar={toggleStar}
                  onGrade={toggleMemorized}
                  onBack={() => setActiveSession(null)}
                />
              </Suspense>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {activeQuizSession && (
            <motion.div
              key="qz-session-overlay"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 24 }}
              transition={PLAYFUL_SPRING}
              className="fixed inset-0 z-50 bg-white dark:bg-[#111318]"
            >
              <Suspense fallback={null}>
                <QuizSession
                  key={activeQuizSession.key}
                  title={activeQuizSession.title}
                  categoryLabel={activeQuizSession.categoryLabel}
                  scopeKey={activeQuizSession.scopeKey}
                  items={activeQuizSession.items}
                  allItems={items}
                  config={activeQuizSession.config}
                  memorizedIds={progress.memorized}
                  starredIds={progress.starred}
                  onToggleStar={toggleStar}
                  onBack={() => setActiveQuizSession(null)}
                />
              </Suspense>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}

type PendingFlashcardTarget = {
  title: string;
  categoryLabel: string;
  scopeKey?: string;
  pool: StudyItem[];
};

function FlashcardConfigSheet({
  target,
  progress,
  onClose,
  onStart,
}: {
  target: PendingFlashcardTarget;
  progress: ProgressState;
  onClose: () => void;
  onStart: (session: NonNullable<ActiveSession>, scopeKey?: string) => void;
}) {
  const [config, setConfig] = useState<FlashcardConfig>(() => ({
    count: target.pool.length <= 20 ? 'all' : 20,
    priorityMode: 'priority-unmemorized',
    orderMode: 'shuffle',
    frontMode: 'jp',
  }));

  const sheetPoolForMode = getFlashcardPoolForMode(
    target.pool,
    config.priorityMode,
    progress.memorized,
    progress.starred
  );
  const sheetUnmemorizedCount = target.pool.filter((i) => !progress.memorized.includes(i.id)).length;
  const sheetMemorizedCount = target.pool.length - sheetUnmemorizedCount;
  const memorizedPct = target.pool.length ? Math.round((sheetMemorizedCount / target.pool.length) * 100) : 0;
  const effectiveCount =
    config.count === 'all' ? sheetPoolForMode.length : Math.min(config.count, sheetPoolForMode.length);

  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-start justify-between gap-3 mb-5">
        <div className="flex-1 min-w-0">
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-limepop text-ink text-xs font-bold mb-1.5">
            {target.categoryLabel}
          </span>
          <h3 className="font-display text-xl font-bold text-ink dark:text-white leading-tight">{target.title}</h3>
          <div className="flex items-center gap-3 text-xs text-ink/60 dark:text-slate-400 mt-1 tabular-nums">
            <span>
              <strong className="text-ink dark:text-white">{sheetMemorizedCount}</strong> / {target.pool.length} hafal
            </span>
            <span>·</span>
            <span>{sheetUnmemorizedCount} belum hafal</span>
          </div>
          <div className="mt-2.5 h-2 w-full rounded-full bg-surface overflow-hidden">
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: memorizedPct / 100 }}
              transition={PLAYFUL_SPRING}
              className="h-full w-full origin-left rounded-full bg-limepop"
            />
          </div>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-[#F2F3F6] dark:bg-[#262B38] text-ink dark:text-slate-200 flex items-center justify-center shrink-0"
          aria-label="Tutup"
        >
          <X size={16} />
        </motion.button>
      </div>

      <div className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-ink-muted mb-2">
            Jumlah Kartu Sesi
          </label>
          <div className="flex flex-wrap gap-2">
            {([10, 20, 30, 50, 'all'] as const).map((opt) => {
              if (opt !== 'all' && opt > sheetPoolForMode.length) return null;
              const active = config.count === opt;
              return (
                <motion.button
                  key={String(opt)}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => setConfig({ ...config, count: opt })}
                  className={`flex-1 min-w-[56px] h-10 px-3 rounded-2xl text-xs font-bold transition-colors ${active
                    ? 'bg-ink text-white dark:bg-limepop dark:text-ink'
                    : 'bg-[#F2F3F6] dark:bg-[#232733] text-ink/70 dark:text-slate-300'
                    }`}
                >
                  {opt === 'all' ? 'Semua' : opt}
                </motion.button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-ink-muted mb-2">
            Filter Prioritas Kartu
          </label>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['priority-unmemorized', 'Prioritas Belum Hafal'],
                ['unmemorized-only', 'Belum Hafal Saja'],
                ['all', 'Semua Kartu'],
                ['starred', 'Kata Sulit (★)'],
              ] as const
            ).map(([mode, label]) => {
              const active = config.priorityMode === mode;
              return (
                <motion.button
                  key={mode}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setConfig({ ...config, priorityMode: mode })}
                  className={`h-11 px-3 rounded-2xl text-xs font-bold transition-colors text-center ${active
                    ? 'bg-ink text-white dark:bg-limepop dark:text-ink'
                    : 'bg-[#F2F3F6] dark:bg-[#232733] text-ink/75 dark:text-slate-300'
                    }`}
                >
                  {label}
                </motion.button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-ink-muted mb-2">
              Urutan Kartu
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#F2F3F6] dark:bg-[#232733]">
              {(
                [
                  ['shuffle', 'Acak'],
                  ['sequential', 'Urut'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setConfig({ ...config, orderMode: mode })}
                  className={`h-9 rounded-xl text-xs font-bold transition-colors ${config.orderMode === mode
                    ? 'bg-ink text-white dark:bg-limepop dark:text-ink'
                    : 'text-ink/65 dark:text-slate-400'
                    }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink-muted mb-2">
              Sisi Depan
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#F2F3F6] dark:bg-[#232733]">
              {(
                [
                  ['jp', 'Jepang'],
                  ['id', 'Indo'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setConfig({ ...config, frontMode: mode })}
                  className={`h-9 rounded-xl text-xs font-bold transition-colors ${config.frontMode === mode
                    ? 'bg-ink text-white dark:bg-limepop dark:text-ink'
                    : 'text-ink/65 dark:text-slate-400'
                    }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6">
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          disabled={effectiveCount === 0}
          onClick={() => {
            const queue = buildFlashcardQueue(target.pool, config, progress.memorized, progress.starred);
            onStart(
              {
                title: target.title,
                categoryLabel: target.categoryLabel,
                items: queue,
                initialSwapped: config.frontMode === 'id',
                key: `fc-${Date.now()}`,
              },
              target.scopeKey
            );
          }}
          className="w-full h-13 py-3.5 px-5 rounded-full bg-limepop text-ink font-display font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 disabled:pointer-events-none shadow-sm"
        >
          <span>Mulai Flashcard ({effectiveCount} Kartu)</span>
          <ArrowRight size={17} strokeWidth={2.5} />
        </motion.button>
      </div>
    </BottomSheet>
  );
}

function Home({
  items,
  kanji,
  kotoba,
  progress,
  onStartFlashcard,
  onStartQuiz,
  onOpenData,
}: {
  items: StudyItem[];
  kanji: StudyItem[];
  kotoba: StudyItem[];
  progress: ProgressState;
  onStartFlashcard: (session: NonNullable<ActiveSession>, scopeKey?: string) => void;
  onStartQuiz: (session: NonNullable<ActiveQuizSession>) => void;
  onOpenData: () => void;
}) {
  const [roadmapTab, setRoadmapTab] = useState<StudyType>('kanji');
  const [multiSelect, setMultiSelect] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [pendingTarget, setPendingTarget] = useState<PendingFlashcardTarget | null>(null);

  const kMem = kanji.filter((item) => progress.memorized.includes(item.id)).length;
  const wMem = kotoba.filter((item) => progress.memorized.includes(item.id)).length;
  const kanjiSegments = Math.ceil(kanji.length / 50);
  const starredItems = items.filter((item) => progress.starred.includes(item.id));

  function getSegmentItems(key: string): StudyItem[] {
    if (key.startsWith('kanji-')) {
      const idx = Number(key.replace('kanji-', '')) - 1;
      return kanji.slice(idx * 50, (idx + 1) * 50);
    }
    if (key.startsWith('kotoba-bab-')) {
      const bab = Number(key.replace('kotoba-bab-', ''));
      return kotoba.filter((item) => item.bab === bab);
    }
    return [];
  }

  function toggleMultiKey(key: string) {
    setSelectedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  const multiPool = selectedKeys.flatMap((k) => getSegmentItems(k));

  const scope = progress.lastScope || 'kanji-1';
  const isEmpty = kanji.length === 0 && kotoba.length === 0;
  const isKotobaScope = !isEmpty && (scope.startsWith('kotoba-bab-') || (kanji.length === 0 && kotoba.length > 0));
  const activeBabNum = isKotobaScope ? Number(scope.replace('kotoba-bab-', '')) || 1 : 1;
  const activeSegNum = !isKotobaScope
    ? Math.min(Math.max(1, Number(scope.split('-')[1]) || 1), Math.max(1, kanjiSegments))
    : 1;

  const activeItems = isKotobaScope
    ? kotoba.filter((item) => item.bab === activeBabNum)
    : kanji.slice((activeSegNum - 1) * 50, activeSegNum * 50);
  const activeDone = activeItems.filter((item) => progress.memorized.includes(item.id)).length;
  const activeRemaining = Math.max(0, activeItems.length - activeDone);
  const activePct = activeItems.length ? Math.round((activeDone / activeItems.length) * 100) : 0;

  const activeTitle = isEmpty
    ? 'Belum ada data'
    : isKotobaScope
      ? `Kotoba — Bab ${activeBabNum}`
      : `Kanji — Segmen #${activeSegNum}`;

  const activeScopeKey = isKotobaScope ? `kotoba-bab-${activeBabNum}` : `kanji-${activeSegNum}`;

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Responsive Hero Grid: Unified gap-3 / md:gap-4 and 3-tier radius scale */}
      <motion.div
        variants={staggerContainer}
        initial="hidden"
        animate="show"
        className="grid grid-cols-1 lg:grid-cols-12 gap-3 md:gap-4"
      >
        {/* Mastery Snapshot 3-Tile Strip (Top on Mobile, Top-Right on Desktop) */}
        <motion.div
          variants={staggerItem}
          className="order-1 lg:order-2 lg:col-span-5 grid grid-cols-3 gap-3 md:gap-4"
        >
          <div className="rounded-tile bg-limepop p-3.5 md:p-4 text-ink flex flex-col justify-between min-h-[88px]">
            <span className="text-xs font-semibold text-ink/70">Kanji</span>
            <div className="mt-2 flex items-baseline gap-1 tabular-nums">
              <strong className="font-display text-xl lg:text-2xl font-bold leading-none">{kMem}</strong>
              <span className="text-xs font-semibold text-ink/60">/{kanji.length}</span>
            </div>
          </div>

          <div className="rounded-tile bg-periwinkle p-3.5 md:p-4 text-ink flex flex-col justify-between min-h-[88px]">
            <span className="text-xs font-semibold text-ink/70">Kotoba</span>
            <div className="mt-2 flex items-baseline gap-1 tabular-nums">
              <strong className="font-display text-xl lg:text-2xl font-bold leading-none">{wMem}</strong>
              <span className="text-xs font-semibold text-ink/60">/{kotoba.length}</span>
            </div>
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            disabled={progress.starred.length === 0}
            onClick={() =>
              setPendingTarget({
                title: 'Kata Sulit',
                categoryLabel: 'Kata Sulit',
                pool: starredItems,
              })
            }
            className="rounded-tile bg-ink dark:bg-surface p-3.5 md:p-4 text-white flex flex-col justify-between text-left min-h-[88px] disabled:opacity-60"
          >
            <span className="text-xs font-semibold text-white/75 flex items-center gap-1.5">
              <Star size={12} className="text-limepop fill-limepop" /> Sulit
            </span>
            <div className="mt-2 flex items-baseline justify-between tabular-nums">
              <strong className="font-display text-xl lg:text-2xl font-bold leading-none">
                {progress.starred.length}
              </strong>
              <ArrowRight size={14} className="text-limepop" />
            </div>
          </motion.button>
        </motion.div>

        {/* Resume Active Scope Card (Middle on Mobile, Spacious Left Hero on Desktop) */}
        <motion.section
          variants={staggerItem}
          className="order-2 lg:order-1 lg:col-span-7 lg:row-span-2 relative overflow-hidden rounded-card bg-limepop text-ink p-5 md:p-6 flex flex-col justify-between"
        >
          <div className="relative z-10 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink/65">Lanjutkan belajar</p>
                  <h2 className="font-display text-2xl md:text-[28px] font-bold leading-tight mt-0.5">
                    {activeTitle}
                  </h2>
                </div>
                {!isEmpty && (
                  <span className="px-3 py-1 rounded-full bg-white/80 text-ink text-xs font-extrabold tabular-nums shrink-0">
                    {activeDone}/{activeItems.length}
                  </span>
                )}
              </div>

              {!isEmpty && (
                <div className="mt-4 max-w-[70%]">
                  <div className="h-2.5 w-full rounded-full bg-ink/15 overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: activePct / 100 }}
                      transition={PLAYFUL_SPRING}
                      className="h-full w-full origin-left rounded-full bg-ink"
                    />
                  </div>
                  <p className="text-xs md:text-sm font-semibold text-ink/75 mt-2 leading-snug">
                    {activeRemaining > 0
                      ? `${activeRemaining} kata lagi untuk tuntas`
                      : 'Semua kata di segmen ini sudah hafal!'}
                  </p>
                </div>
              )}
            </div>

            <div className="mt-5 md:mt-6 flex items-center gap-3">
              {isEmpty ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={onOpenData}
                  className="h-11 px-5 rounded-full bg-ink text-white text-xs font-bold inline-flex items-center gap-2"
                >
                  Import JSON <ArrowRight size={15} />
                </motion.button>
              ) : (
                <>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() =>
                      setPendingTarget({
                        title: isKotobaScope ? `Kotoba Bab ${activeBabNum}` : `Segmen #${activeSegNum}`,
                        categoryLabel: isKotobaScope ? 'Kotoba' : 'Kanji',
                        scopeKey: activeScopeKey,
                        pool: activeItems,
                      })
                    }
                    className="h-11 px-5 rounded-full bg-ink text-white text-xs font-bold inline-flex items-center gap-2"
                  >
                    Lanjut Flashcard <ArrowRight size={14} />
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() =>
                      onStartQuiz({
                        title: isKotobaScope ? `Kotoba Bab ${activeBabNum}` : `Segmen #${activeSegNum}`,
                        categoryLabel: isKotobaScope ? 'Kotoba' : 'Kanji',
                        scopeKey: `quiz-${activeScopeKey}`,
                        items: activeItems,
                        config: { count: 'all', sourceFilter: 'all', directionMode: 'both', answerTypeMode: 'mixed' },
                        key: `quiz-${activeScopeKey}-${Date.now()}`,
                      })
                    }
                    className="h-11 px-5 rounded-full bg-white text-ink text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Zap size={14} /> Quiz
                  </motion.button>
                </>
              )}
            </div>
          </div>

          <div className="pointer-events-none absolute -right-2 -bottom-2 opacity-95">
            <CreamOrb className="w-28 h-24 md:w-36 md:h-28" />
          </div>
        </motion.section>

        {/* Kata Sulit Quick Card (Bottom on Mobile, Bottom-Right on Desktop) */}
        <motion.section
          variants={staggerItem}
          className="order-3 lg:col-span-5 relative overflow-hidden rounded-card bg-orchid text-ink p-5 flex items-center justify-between gap-4"
        >
          <div className="relative z-10 min-w-0">
            <div className="flex items-center gap-1.5">
              <Star size={14} className="fill-ink shrink-0" />
              <span className="font-display text-base font-bold">Kata Sulit</span>
            </div>
            <p className="text-xs font-semibold text-ink/75 mt-1">
              {progress.starred.length > 0
                ? `${progress.starred.length} kata berbintang siap dilatih`
                : 'Tandai kata sulit saat belajar untuk latihan khusus'}
            </p>
          </div>

          <div className="pointer-events-none absolute right-20 -bottom-3 opacity-85">
            <PinkSlice className="w-20 h-16" />
          </div>

          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            disabled={progress.starred.length === 0}
            onClick={() =>
              setPendingTarget({
                title: 'Kata Sulit',
                categoryLabel: 'Kata Sulit',
                pool: starredItems,
              })
            }
            className="relative z-10 h-10 px-4 rounded-full bg-white text-ink text-xs font-bold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-45 disabled:pointer-events-none"
          >
            Latih <ArrowRight size={13} />
          </motion.button>
        </motion.section>
      </motion.div>

      {/* Peta Belajar Section */}
      <section className="pt-2">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="font-display text-lg font-bold text-ink dark:text-white">Peta Belajar</h3>
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                setMultiSelect((m) => !m);
                setSelectedKeys([]);
              }}
              className={`h-9 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${multiSelect
                ? 'bg-periwinkle text-ink'
                : 'bg-[#F2F3F6] dark:bg-[#1D212B] text-ink/75 dark:text-slate-300'
                }`}
            >
              <ListChecks size={14} />
              <span>
                {multiSelect ? (selectedKeys.length > 0 ? `Batal (${selectedKeys.length})` : 'Batal') : 'Pilih'}
              </span>
            </motion.button>
            <SlidingPillSwitcher
              layoutId="home-roadmap-tab"
              value={roadmapTab}
              onChange={setRoadmapTab}
              options={[
                { value: 'kanji', label: 'Kanji' },
                { value: 'kotoba', label: 'Kotoba' },
              ]}
            />
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={roadmapTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            {roadmapTab === 'kanji' ? (
              kanjiSegments > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-3 md:gap-4">
                  {Array.from({ length: kanjiSegments }, (_, index) => {
                    const slice = kanji.slice(index * 50, (index + 1) * 50);
                    const done = slice.filter((item) => progress.memorized.includes(item.id)).length;
                    const pct = slice.length ? (done / slice.length) * 100 : 0;
                    const segKey = `kanji-${index + 1}`;
                    const isChecked = selectedKeys.includes(segKey);
                    const isActive = multiSelect ? isChecked : activeScopeKey === segKey;
                    const isComplete = !multiSelect && slice.length > 0 && done === slice.length;
                    return (
                      <DeckCard
                        key={segKey}
                        index={index}
                        title={`Segmen #${index + 1}`}
                        subtitle={`${done} / ${slice.length}`}
                        progressPct={pct}
                        isActive={isActive}
                        isComplete={isComplete}
                        multiSelect={multiSelect}
                        isChecked={isChecked}
                        onClick={() =>
                          multiSelect
                            ? toggleMultiKey(segKey)
                            : setPendingTarget({
                              title: `Segmen #${index + 1}`,
                              categoryLabel: 'KANJI',
                              scopeKey: segKey,
                              pool: slice,
                            })
                        }
                      />
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-ink/55 dark:text-slate-400 py-6 text-center">
                  Belum ada data Kanji — tambahkan file JSON di <code>src/data/kanji.json</code>.
                </p>
              )
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-3 md:gap-4">
                {Array.from({ length: 18 }, (_, index) => {
                  const babNum = index + 1;
                  const slice = kotoba.filter((item) => item.bab === babNum);
                  const done = slice.filter((item) => progress.memorized.includes(item.id)).length;
                  const pct = slice.length ? (done / slice.length) * 100 : 0;
                  const segKey = `kotoba-bab-${babNum}`;
                  const isChecked = selectedKeys.includes(segKey);
                  const isActive = multiSelect ? isChecked : activeScopeKey === segKey;
                  const isComplete = !multiSelect && slice.length > 0 && done === slice.length;
                  return (
                    <DeckCard
                      key={segKey}
                      index={index}
                      title={`Bab ${babNum}`}
                      subtitle={`${done} / ${slice.length}`}
                      progressPct={pct}
                      isActive={isActive}
                      isComplete={isComplete}
                      multiSelect={multiSelect}
                      isChecked={isChecked}
                      onClick={() =>
                        multiSelect
                          ? toggleMultiKey(segKey)
                          : setPendingTarget({
                            title: `Kotoba Bab ${babNum}`,
                            categoryLabel: 'KOTOBA',
                            scopeKey: segKey,
                            pool: slice,
                          })
                      }
                    />
                  );
                })}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>

      {/* Multi-select Floating Bar */}
      <AnimatePresence>
        {multiSelect && selectedKeys.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.94 }}
            transition={PLAYFUL_SPRING}
            className="fixed bottom-20 md:bottom-7 left-1/2 -translate-x-1/2 z-30 w-[min(calc(100%-32px),420px)]"
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() =>
                setPendingTarget({
                  title: `${selectedKeys.length} Segmen Terpilih`,
                  categoryLabel: 'MIX',
                  pool: multiPool,
                })
              }
              className="w-full h-12 px-5 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink text-xs font-bold shadow-xl flex items-center justify-between gap-2"
            >
              <span>
                Lanjut Konfigurasi ({selectedKeys.length} Segmen · {multiPool.length} Kartu)
              </span>
              <ArrowRight size={16} />
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pendingTarget && (
          <FlashcardConfigSheet
            target={pendingTarget}
            progress={progress}
            onClose={() => setPendingTarget(null)}
            onStart={(session, scopeKey) => {
              setPendingTarget(null);
              setMultiSelect(false);
              setSelectedKeys([]);
              onStartFlashcard(session, scopeKey);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function FlashcardDeckPicker({
  items,
  kanji,
  kotoba,
  progress,
  onStartFlashcard,
}: {
  items: StudyItem[];
  kanji: StudyItem[];
  kotoba: StudyItem[];
  progress: ProgressState;
  onStartFlashcard: (session: NonNullable<ActiveSession>, scopeKey?: string) => void;
}) {
  const [deckTab, setDeckTab] = useState<StudyType>('kanji');
  const [multiSelect, setMultiSelect] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [pendingTarget, setPendingTarget] = useState<PendingFlashcardTarget | null>(null);

  const kanjiSegments = Math.ceil(kanji.length / 50);
  const starredItems = items.filter((item) => progress.starred.includes(item.id));

  function getSegmentItems(key: string): StudyItem[] {
    if (key.startsWith('kanji-')) {
      const idx = Number(key.replace('kanji-', '')) - 1;
      return kanji.slice(idx * 50, (idx + 1) * 50);
    }
    if (key.startsWith('kotoba-bab-')) {
      const bab = Number(key.replace('kotoba-bab-', ''));
      return kotoba.filter((item) => item.bab === bab);
    }
    return [];
  }

  function toggleMultiKey(key: string) {
    setSelectedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  const multiPool = selectedKeys.flatMap((k) => getSegmentItems(k));

  function openSheet(title: string, categoryLabel: string, pool: StudyItem[], scopeKey?: string) {
    setPendingTarget({ title, categoryLabel, scopeKey, pool });
  }

  return (
    <div className="space-y-4">
      {/* Quick Featured Card: Kata Sulit */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.98 }}
        disabled={starredItems.length === 0}
        onClick={() => openSheet('Kata Sulit', 'KATA SULIT', starredItems)}
        className="relative overflow-hidden w-full rounded-card bg-orchid text-ink p-5 text-left flex items-center justify-between gap-3 disabled:opacity-55"
      >
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink/70">
            <Star size={11} className="fill-ink" /> Koleksi Berbintang
          </span>
          <h2 className="font-display text-xl font-bold mt-0.5">Kata Sulit ({starredItems.length})</h2>
          <p className="text-xs font-semibold text-ink/75 mt-1">
            {starredItems.length > 0 ? `${starredItems.length} kartu tersimpan` : 'Belum ada kata berbintang'}
          </p>
        </div>
        <div className="pointer-events-none absolute right-14 -bottom-3 opacity-85">
          <PinkSlice className="w-24 h-20" />
        </div>
        <span className="relative z-10 w-11 h-11 rounded-full bg-white text-ink flex items-center justify-center shrink-0">
          <ArrowRight size={18} />
        </span>
      </motion.button>

      {/* Deck Picker Header */}
      <section className="pt-1">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="font-display text-lg font-bold text-ink dark:text-white">Pilih Dek</h3>
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                setMultiSelect((m) => !m);
                setSelectedKeys([]);
              }}
              className={`h-9 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${multiSelect
                ? 'bg-periwinkle text-ink'
                : 'bg-[#F2F3F6] dark:bg-[#1D212B] text-ink/75 dark:text-slate-300'
                }`}
            >
              <ListChecks size={14} />
              <span>
                {multiSelect ? (selectedKeys.length > 0 ? `Batal (${selectedKeys.length})` : 'Batal') : 'Pilih'}
              </span>
            </motion.button>
            <SlidingPillSwitcher
              layoutId="fc-deck-tab"
              value={deckTab}
              onChange={setDeckTab}
              options={[
                { value: 'kanji', label: 'Kanji' },
                { value: 'kotoba', label: 'Kotoba' },
              ]}
            />
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={deckTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            {deckTab === 'kanji' ? (
              kanjiSegments > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-3 md:gap-4">
                  {Array.from({ length: kanjiSegments }, (_, index) => {
                    const slice = kanji.slice(index * 50, (index + 1) * 50);
                    const done = slice.filter((item) => progress.memorized.includes(item.id)).length;
                    const pct = slice.length ? (done / slice.length) * 100 : 0;
                    const segKey = `kanji-${index + 1}`;
                    const isChecked = selectedKeys.includes(segKey);
                    const isComplete = slice.length > 0 && done === slice.length;
                    return (
                      <DeckCard
                        key={segKey}
                        index={index}
                        title={`Segmen #${index + 1}`}
                        subtitle={`${done} / ${slice.length}`}
                        progressPct={pct}
                        isActive={multiSelect ? isChecked : progress.lastScope === segKey}
                        isComplete={!multiSelect && isComplete}
                        multiSelect={multiSelect}
                        isChecked={isChecked}
                        onClick={() =>
                          multiSelect
                            ? toggleMultiKey(segKey)
                            : openSheet(`Segmen #${index + 1}`, 'KANJI', slice, segKey)
                        }
                      />
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-ink/55 dark:text-slate-400 py-6 text-center">
                  Belum ada data Kanji — tambahkan file JSON di <code>src/data/kanji.json</code>.
                </p>
              )
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-3 md:gap-4">
                {Array.from({ length: 18 }, (_, index) => {
                  const babNum = index + 1;
                  const slice = kotoba.filter((item) => item.bab === babNum);
                  const done = slice.filter((item) => progress.memorized.includes(item.id)).length;
                  const pct = slice.length ? (done / slice.length) * 100 : 0;
                  const segKey = `kotoba-bab-${babNum}`;
                  const isChecked = selectedKeys.includes(segKey);
                  const isComplete = slice.length > 0 && done === slice.length;
                  return (
                    <DeckCard
                      key={segKey}
                      index={index}
                      title={`Bab ${babNum}`}
                      subtitle={`${done} / ${slice.length}`}
                      progressPct={pct}
                      isActive={multiSelect ? isChecked : progress.lastScope === segKey}
                      isComplete={!multiSelect && isComplete}
                      multiSelect={multiSelect}
                      isChecked={isChecked}
                      onClick={() =>
                        multiSelect
                          ? toggleMultiKey(segKey)
                          : openSheet(`Kotoba Bab ${babNum}`, 'KOTOBA', slice, segKey)
                      }
                    />
                  );
                })}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>

      <AnimatePresence>
        {multiSelect && selectedKeys.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.94 }}
            transition={PLAYFUL_SPRING}
            className="fixed bottom-20 md:bottom-7 left-1/2 -translate-x-1/2 z-30 w-[min(calc(100%-32px),420px)]"
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() => openSheet(`${selectedKeys.length} Segmen Terpilih`, 'MIX', multiPool)}
              className="w-full h-12 px-5 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink text-xs font-bold shadow-xl flex items-center justify-between gap-2"
            >
              <span>
                Lanjut Konfigurasi ({selectedKeys.length} Segmen · {multiPool.length} Kartu)
              </span>
              <ArrowRight size={16} />
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pendingTarget && (
          <FlashcardConfigSheet
            target={pendingTarget}
            progress={progress}
            onClose={() => setPendingTarget(null)}
            onStart={(session, scopeKey) => {
              setPendingTarget(null);
              setMultiSelect(false);
              setSelectedKeys([]);
              onStartFlashcard(session, scopeKey);
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function QuizDeckPicker({
  items,
  kanji,
  kotoba,
  progress,
  onStartQuiz,
}: {
  items: StudyItem[];
  kanji: StudyItem[];
  kotoba: StudyItem[];
  progress: ProgressState;
  onStartQuiz: (session: NonNullable<ActiveQuizSession>) => void;
}) {
  const [quizTab, setQuizTab] = useState<StudyType>('kanji');
  const [multiSelect, setMultiSelect] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [pendingTarget, setPendingTarget] = useState<{
    title: string;
    categoryLabel: string;
    scopeKey: string;
    pool: StudyItem[];
  } | null>(null);
  const [config, setConfig] = useState<QuizConfig>({
    count: 20,
    sourceFilter: 'all',
    directionMode: 'both',
    answerTypeMode: 'mixed',
  });

  const bestScores = loadQuizBestScores();
  const kanjiSegments = Math.ceil(kanji.length / 50);
  const starredItems = items.filter((item) => progress.starred.includes(item.id));

  function formatBest(key: string): string {
    const score = bestScores[key];
    return score !== undefined ? `Best: ${score}%` : 'Belum diuji';
  }

  function getSegmentItems(key: string): StudyItem[] {
    if (key.startsWith('kanji-')) {
      const idx = Number(key.replace('kanji-', '')) - 1;
      return kanji.slice(idx * 50, (idx + 1) * 50);
    }
    if (key.startsWith('kotoba-bab-')) {
      const bab = Number(key.replace('kotoba-bab-', ''));
      return kotoba.filter((item) => item.bab === bab);
    }
    return [];
  }

  function toggleMultiKey(key: string) {
    setSelectedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  }

  const multiPool = selectedKeys.flatMap((k) => getSegmentItems(k));

  function openSheet(title: string, categoryLabel: string, scopeKey: string, pool: StudyItem[]) {
    setConfig((prev) => ({
      ...prev,
      count: pool.length <= 20 ? 'all' : prev.count,
    }));
    setPendingTarget({ title, categoryLabel, scopeKey, pool });
  }

  const filteredSheetPool = pendingTarget
    ? filterQuizPool(pendingTarget.pool, config.sourceFilter, progress.memorized, progress.starred)
    : [];
  const effectiveCount =
    config.count === 'all' ? filteredSheetPool.length : Math.min(config.count, filteredSheetPool.length);

  return (
    <div className="space-y-4">
      {/* Responsive Quiz Quick Cards: Stacked on Mobile -> Side-by-Side on Desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          onClick={() => openSheet('Gabung Semua', 'MIX', 'quiz-all', items)}
          className="relative overflow-hidden w-full rounded-card bg-periwinkle text-ink p-5 text-left flex items-center justify-between gap-3"
        >
          <div className="relative z-10">
            <span className="inline-block text-xs font-semibold text-ink/70">
              Tantangan Campuran
            </span>
            <h2 className="font-display text-xl font-bold mt-0.5">Gabung Semua</h2>
            <p className="text-xs font-semibold text-ink/75 mt-1 tabular-nums">
              {items.length} Soal · {formatBest('quiz-all')}
            </p>
          </div>
          <div className="pointer-events-none absolute right-14 -bottom-3 opacity-90">
            <HexBuddy className="w-24 h-20" />
          </div>
          <span className="relative z-10 w-11 h-11 rounded-full bg-ink text-white flex items-center justify-center shrink-0">
            <ArrowRight size={18} />
          </span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.98 }}
          disabled={starredItems.length === 0}
          onClick={() => openSheet('Kata Sulit', 'KATA SULIT', 'quiz-starred', starredItems)}
          className="relative overflow-hidden w-full rounded-[24px] bg-orchid text-ink px-5 py-4 text-left flex items-center justify-between gap-3 disabled:opacity-55"
        >
          <div className="relative z-10">
            <div className="flex items-center gap-1.5">
              <Star size={14} className="fill-ink" />
              <strong className="font-display text-base font-bold">Kata Sulit ({starredItems.length})</strong>
            </div>
            <p className="text-xs font-semibold text-ink/75 mt-0.5 tabular-nums">
              {starredItems.length > 0
                ? `${starredItems.length} Soal · ${formatBest('quiz-starred')}`
                : 'Belum ada kata berbintang'}
            </p>
          </div>
          <span className="relative z-10 w-10 h-10 rounded-full bg-white text-ink flex items-center justify-center shrink-0">
            <ArrowRight size={16} />
          </span>
        </motion.button>
      </div>

      {/* Segment Grid */}
      <section className="pt-1">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="font-display text-lg font-bold text-ink dark:text-white">Segmen Quiz</h3>
          <div className="flex items-center gap-2">
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={() => {
                setMultiSelect((m) => !m);
                setSelectedKeys([]);
              }}
              className={`h-9 px-3 rounded-full text-xs font-bold inline-flex items-center gap-1.5 transition-colors ${multiSelect
                ? 'bg-periwinkle text-ink'
                : 'bg-[#F2F3F6] dark:bg-[#1D212B] text-ink/75 dark:text-slate-300'
                }`}
            >
              <ListChecks size={14} />
              <span>
                {multiSelect ? (selectedKeys.length > 0 ? `Batal (${selectedKeys.length})` : 'Batal') : 'Pilih'}
              </span>
            </motion.button>
            <SlidingPillSwitcher
              layoutId="qz-deck-tab"
              value={quizTab}
              onChange={setQuizTab}
              options={[
                { value: 'kanji', label: 'Kanji' },
                { value: 'kotoba', label: 'Kotoba' },
              ]}
            />
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={quizTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            {quizTab === 'kanji' ? (
              kanjiSegments > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-3 md:gap-4">
                  {Array.from({ length: kanjiSegments }, (_, index) => {
                    const slice = kanji.slice(index * 50, (index + 1) * 50);
                    const segKey = `kanji-${index + 1}`;
                    const scopeKey = `quiz-${segKey}`;
                    const best = bestScores[scopeKey];
                    const isChecked = selectedKeys.includes(segKey);
                    return (
                      <DeckCard
                        key={segKey}
                        index={index}
                        title={`Segmen #${index + 1}`}
                        subtitle={formatBest(scopeKey)}
                        progressPct={best ?? 0}
                        isActive={multiSelect && isChecked}
                        isComplete={!multiSelect && best === 100}
                        multiSelect={multiSelect}
                        isChecked={isChecked}
                        onClick={() =>
                          multiSelect
                            ? toggleMultiKey(segKey)
                            : openSheet(`Segmen #${index + 1}`, 'KANJI', scopeKey, slice)
                        }
                      />
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-ink/55 dark:text-slate-400 py-6 text-center">
                  Belum ada data Kanji — tambahkan file JSON di <code>src/data/kanji.json</code>.
                </p>
              )
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8 gap-3 md:gap-4">
                {Array.from({ length: 18 }, (_, index) => {
                  const babNum = index + 1;
                  const slice = kotoba.filter((item) => item.bab === babNum);
                  const segKey = `kotoba-bab-${babNum}`;
                  const scopeKey = `quiz-${segKey}`;
                  const best = bestScores[scopeKey];
                  const isChecked = selectedKeys.includes(segKey);
                  return (
                    <DeckCard
                      key={segKey}
                      index={index}
                      title={`Bab ${babNum}`}
                      subtitle={formatBest(scopeKey)}
                      progressPct={best ?? 0}
                      isActive={multiSelect && isChecked}
                      isComplete={!multiSelect && best === 100}
                      multiSelect={multiSelect}
                      isChecked={isChecked}
                      onClick={() =>
                        multiSelect
                          ? toggleMultiKey(segKey)
                          : openSheet(`Kotoba Bab ${babNum}`, 'KOTOBA', scopeKey, slice)
                      }
                    />
                  );
                })}
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>

      <AnimatePresence>
        {multiSelect && selectedKeys.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.94 }}
            transition={PLAYFUL_SPRING}
            className="fixed bottom-20 md:bottom-7 left-1/2 -translate-x-1/2 z-30 w-[min(calc(100%-32px),420px)]"
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={() =>
                openSheet(`${selectedKeys.length} Segmen Terpilih`, 'MIX', `quiz-multi-${selectedKeys.length}`, multiPool)
              }
              className="w-full h-12 px-5 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink text-xs font-bold shadow-xl flex items-center justify-between gap-2"
            >
              <span>
                Lanjut Konfigurasi ({selectedKeys.length} Segmen · {multiPool.length} Kata)
              </span>
              <ArrowRight size={16} />
            </motion.button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quiz Config Bottom Sheet */}
      <AnimatePresence>
        {pendingTarget && (() => {
          const qzMemCount = pendingTarget.pool.filter((i) => progress.memorized.includes(i.id)).length;
          const qzUnmemCount = pendingTarget.pool.length - qzMemCount;
          const qzMemPct = pendingTarget.pool.length ? Math.round((qzMemCount / pendingTarget.pool.length) * 100) : 0;
          return (
            <BottomSheet key="quiz-config-sheet" onClose={() => setPendingTarget(null)}>
              <div className="flex items-start justify-between gap-3 mb-5">
                <div className="flex-1 min-w-0">
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-periwinkle text-ink text-xs font-bold mb-1.5">
                    {pendingTarget.categoryLabel}
                  </span>
                  <h3 className="font-display text-xl font-bold text-ink dark:text-white leading-tight">
                    {pendingTarget.title}
                  </h3>
                  <div className="flex items-center gap-3 text-xs text-ink/60 dark:text-slate-400 mt-1 tabular-nums">
                    <span>
                      <strong className="text-ink dark:text-white">{qzMemCount}</strong> / {pendingTarget.pool.length}{' '}
                      hafal
                    </span>
                    <span>·</span>
                    <span>{qzUnmemCount} belum hafal</span>
                  </div>
                  <div className="mt-2.5 h-2 w-full rounded-full bg-surface overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: qzMemPct / 100 }}
                      transition={PLAYFUL_SPRING}
                      className="h-full w-full origin-left rounded-full bg-periwinkle"
                    />
                  </div>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.9 }}
                  onClick={() => setPendingTarget(null)}
                  className="w-9 h-9 rounded-full bg-[#F2F3F6] dark:bg-[#262B38] text-ink dark:text-slate-200 flex items-center justify-center shrink-0"
                  aria-label="Tutup"
                >
                  <X size={16} />
                </motion.button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-ink-muted mb-2">
                    Jumlah Soal
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {([10, 20, 30, 50, 'all'] as const).map((opt) => {
                      if (opt !== 'all' && opt > filteredSheetPool.length) return null;
                      const active = config.count === opt;
                      return (
                        <motion.button
                          key={String(opt)}
                          type="button"
                          whileTap={{ scale: 0.94 }}
                          onClick={() => setConfig({ ...config, count: opt })}
                          className={`flex-1 min-w-[56px] h-10 px-3 rounded-2xl text-xs font-bold transition-colors ${active
                            ? 'bg-ink text-white dark:bg-limepop dark:text-ink'
                            : 'bg-[#F2F3F6] dark:bg-[#232733] text-ink/70 dark:text-slate-300'
                            }`}
                        >
                          {opt === 'all' ? 'Semua' : opt}
                        </motion.button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-muted mb-2">
                    Filter Sumber Kata
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ['all', 'Semua Kata'],
                        ['unmemorized', 'Belum Hafal'],
                        ['starred', 'Sulit (★)'],
                      ] as const
                    ).map(([mode, label]) => (
                      <motion.button
                        key={mode}
                        type="button"
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setConfig({ ...config, sourceFilter: mode })}
                        className={`h-10 px-2 rounded-2xl text-xs font-bold transition-colors ${config.sourceFilter === mode
                          ? 'bg-ink text-white dark:bg-limepop dark:text-ink'
                          : 'bg-[#F2F3F6] dark:bg-[#232733] text-ink/75 dark:text-slate-300'
                          }`}
                      >
                        {label}
                      </motion.button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-muted mb-2">
                    Arah Pertanyaan
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-[#F2F3F6] dark:bg-[#232733]">
                    {(
                      [
                        ['both', 'Bolak-balik'],
                        ['jp-to-id', 'JP → ID'],
                        ['id-to-jp', 'ID → JP'],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setConfig({ ...config, directionMode: mode })}
                        className={`h-9 rounded-xl text-xs font-bold transition-colors ${config.directionMode === mode
                          ? 'bg-ink text-white dark:bg-limepop dark:text-ink'
                          : 'text-ink/65 dark:text-slate-400'
                          }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-ink-muted mb-2">
                    Tipe Jawaban
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['mixed', 'Acak 3 Tipe'],
                        ['choice', 'Pilihan Ganda'],
                        ['hiragana', 'Ketik Hiragana'],
                        ['romaji', 'Ketik Romaji'],
                      ] as const
                    ).map(([mode, label]) => (
                      <motion.button
                        key={mode}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => setConfig({ ...config, answerTypeMode: mode })}
                        className={`h-11 px-3 rounded-2xl text-xs font-bold transition-colors ${config.answerTypeMode === mode
                          ? 'bg-ink text-white dark:bg-limepop dark:text-ink'
                          : 'bg-[#F2F3F6] dark:bg-[#232733] text-ink/75 dark:text-slate-300'
                          }`}
                      >
                        {label}
                      </motion.button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-6">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  disabled={effectiveCount === 0}
                  onClick={() => {
                    const target = pendingTarget;
                    setPendingTarget(null);
                    setMultiSelect(false);
                    setSelectedKeys([]);
                    onStartQuiz({
                      title: target.title,
                      categoryLabel: target.categoryLabel,
                      scopeKey: target.scopeKey,
                      items: target.pool,
                      config,
                      key: `${target.scopeKey}-${Date.now()}`,
                    });
                  }}
                  className="w-full py-3.5 px-5 rounded-full bg-periwinkle text-ink font-display font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40 disabled:pointer-events-none shadow-sm"
                >
                  <span>Mulai Quiz ({effectiveCount} Soal)</span>
                  <ArrowRight size={17} strokeWidth={2.5} />
                </motion.button>
              </div>
            </BottomSheet>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}

function DataModal({
  onClose,
  onImport,
  onExport,
  onReset,
}: {
  onClose: () => void;
  onImport: (value: unknown) => void;
  onExport: () => void;
  onReset: () => void;
}) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');

  function parse(value: string) {
    try {
      onImport(JSON.parse(value));
    } catch {
      setError('JSON tidak bisa dibaca.');
    }
  }

  function file(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    if (selected) selected.text().then(parse);
  }

  function sample() {
    const value = {
      items: [
        { id: 'kanji-1', type: 'kanji', kanji: '日', hiragana: 'ひ', romaji: 'hi', meaning: 'hari' },
        { id: 'kotoba-1', type: 'kotoba', kanji: 'たべる', hiragana: 'たべる', romaji: 'taberu', meaning: 'makan', kanaRow: 'た', bab: 1 },
      ],
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kotonome-template.json';
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <span className="inline-block px-2.5 py-0.5 rounded-full bg-mintpop text-ink text-xs font-bold mb-1.5">
            Data Offline
          </span>
          <h2 className="font-display text-xl font-bold text-ink dark:text-white">Kelola Data JSON</h2>
          <p className="text-xs text-ink/60 dark:text-slate-400 mt-1">
            Import koleksi baru, export backup, atau reset progress hafalan di perangkat ini.
          </p>
        </div>
        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={onClose}
          className="w-9 h-9 rounded-full bg-[#F2F3F6] dark:bg-[#262B38] text-ink dark:text-slate-200 flex items-center justify-center shrink-0"
          aria-label="Tutup"
        >
          <X size={16} />
        </motion.button>
      </div>

      <label className="flex flex-col items-center justify-center gap-1.5 py-5 px-4 rounded-3xl border-2 border-dashed border-ink/15 dark:border-white/15 bg-[#FAFAFC] dark:bg-[#222632] cursor-pointer hover:border-ink/35 dark:hover:border-limepop/50 transition-colors">
        <span className="w-10 h-10 rounded-2xl bg-limepop text-ink flex items-center justify-center mb-1">
          <FileUp size={18} />
        </span>
        <span className="text-xs font-bold text-ink dark:text-white">Pilih file JSON</span>
        <small className="text-[11px] text-ink/50 dark:text-slate-400">atau tap untuk unggah backup</small>
        <input type="file" accept=".json,application/json" onChange={file} className="hidden" />
      </label>

      <div className="my-3 flex items-center gap-3 text-[11px] font-semibold text-ink/40 dark:text-slate-500">
        <span className="flex-1 h-px bg-black/10 dark:bg-white/10" />
        <span>atau paste JSON</span>
        <span className="flex-1 h-px bg-black/10 dark:bg-white/10" />
      </div>

      <textarea
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          if (error) setError('');
        }}
        rows={4}
        placeholder={'{\n  "items": [...]\n}'}
        className="w-full rounded-2xl bg-[#F2F3F6] dark:bg-[#222632] text-ink dark:text-white text-xs font-mono p-3.5 outline-none focus:ring-2 focus:ring-ink dark:focus:ring-limepop resize-none"
      />

      {error && <p className="text-xs font-semibold text-rose-500 mt-2">{error}</p>}

      <div className="mt-4 flex items-center gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={sample}
          className="h-11 px-4 rounded-full bg-[#F2F3F6] dark:bg-[#232733] text-ink dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <Download size={14} /> Template
        </motion.button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={() => parse(text)}
          className="flex-1 h-11 px-4 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink text-xs font-bold"
        >
          Import JSON
        </motion.button>
      </div>

      <div className="mt-4 pt-4 border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2">
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={onExport}
          className="flex-1 h-10 px-3 rounded-full bg-[#F2F3F6] dark:bg-[#232733] text-ink dark:text-slate-200 text-xs font-bold inline-flex items-center justify-center gap-1.5"
        >
          <Download size={14} /> Export Backup
        </motion.button>
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          onClick={onReset}
          className="flex-1 h-10 px-3 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 text-xs font-bold inline-flex items-center justify-center gap-1.5"
        >
          <RotateCcw size={14} /> Reset Hafalan
        </motion.button>
      </div>
    </BottomSheet>
  );
}

const DECK_ACCENT_BARS = ['bg-limepop', 'bg-periwinkle', 'bg-orchid', 'bg-mintpop'];

function DeckCard({
  index = 0,
  title,
  subtitle,
  progressPct = 0,
  isActive = false,
  isComplete = false,
  multiSelect = false,
  isChecked = false,
  onClick,
}: {
  index?: number;
  title: string;
  subtitle: string;
  progressPct?: number;
  isActive?: boolean;
  isComplete?: boolean;
  multiSelect?: boolean;
  isChecked?: boolean;
  onClick: () => void;
}) {
  const clamped = Math.min(100, Math.max(0, progressPct));
  const barColor = DECK_ACCENT_BARS[index % DECK_ACCENT_BARS.length];

  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.96 }}
      transition={SNAPPY_SPRING}
      onClick={onClick}
      className={`relative text-left p-4 rounded-tile transition-colors flex flex-col justify-between min-h-[100px] border-2 ${isActive
        ? 'bg-ink text-white border-ink dark:bg-limepop dark:text-ink dark:border-limepop'
        : isComplete
          ? 'bg-mintpop/45 dark:bg-mintpop/15 text-ink-primary border-mintpop/70 dark:border-mintpop/30'
          : 'bg-tile text-ink-primary border-transparent hover:border-black/10 dark:hover:border-white/10'
        }`}
    >
      <div className="flex items-start justify-between gap-2">
        <strong className="font-display text-[15px] font-bold leading-snug">{title}</strong>
        {multiSelect ? (
          <span
            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border-2 transition-colors ${isChecked
              ? 'bg-limepop border-limepop text-ink dark:bg-ink dark:border-ink dark:text-limepop'
              : 'border-ink/25 dark:border-white/25'
              }`}
          >
            {isChecked && <Check size={12} strokeWidth={3} />}
          </span>
        ) : isComplete ? (
          <span className="w-5 h-5 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink flex items-center justify-center shrink-0">
            <Check size={12} strokeWidth={3} />
          </span>
        ) : null}
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between text-xs font-semibold opacity-70 tabular-nums mb-1.5">
          <span>{subtitle}</span>
          <span>{Math.round(clamped)}%</span>
        </div>
        <div
          className={`h-1.5 w-full rounded-full overflow-hidden ${isActive ? 'bg-white/20 dark:bg-ink/20' : 'bg-black/[0.08] dark:bg-white/[0.08]'
            }`}
        >
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: clamped / 100 }}
            transition={PLAYFUL_SPRING}
            className={`h-full w-full origin-left rounded-full ${isActive ? 'bg-limepop dark:bg-ink' : barColor}`}
          />
        </div>
      </div>
    </motion.button>
  );
}

export default App;
