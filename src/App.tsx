import { useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { ArrowRight, Download, FileUp, ListChecks, Moon, RotateCcw, Star, Sun, Volume2, X } from 'lucide-react';
import { defaultItems } from '@/data';
import { FlashcardSession } from '@/components/FlashcardSession';
import { QuizSession } from '@/components/QuizSession';
import { filterQuizPool, type QuizConfig } from '@/utils/quizEngine';
import { buildFlashcardQueue, getFlashcardPoolForMode, type FlashcardConfig } from '@/utils/flashcardEngine';
import { KamusView, type KamusFilter } from '@/components/KamusView';
import { LiquidGlassButton } from '@/components/ui/apple-tahoe-liquid-glass-button';
import type { ProgressState, StudyItem, StudyType } from '@/types/study';
import { loadItems, loadProgress, loadQuizBestScores, normalizeImport, saveItems, saveProgress } from '@/utils/storage';

const tabs = ['Home', 'Flashcard', 'Quiz', 'Kamus'] as const;
type Tab = typeof tabs[number];
type ActiveSession = { title: string; categoryLabel: string; items: StudyItem[]; initialSwapped?: boolean; key: string } | null;
type ActiveQuizSession = { title: string; categoryLabel: string; scopeKey: string; items: StudyItem[]; config: QuizConfig; key: string } | null;
const dateLabel = new Intl.DateTimeFormat('id-ID', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date());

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

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = theme;
    localStorage.setItem('kotonami-theme', theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#07090B' : '#112116');
    }
  }, [theme]);
  const [, setNotice] = useState('');
  const kanji = useMemo(() => items.filter((item) => item.type === 'kanji'), [items]);
  const kotoba = useMemo(() => items.filter((item) => item.type === 'kotoba'), [items]);

  function updateProgress(next: ProgressState) { setProgress(next); saveProgress(next); }
  function toggleMemorized(id: string, forceState?: boolean) {
    const has = progress.memorized.includes(id);
    const shouldAdd = forceState !== undefined ? forceState : !has;
    if (shouldAdd && !has) {
      updateProgress({ ...progress, memorized: [...progress.memorized, id] });
    } else if (!shouldAdd && has) {
      updateProgress({ ...progress, memorized: progress.memorized.filter((value) => value !== id) });
    }
  }
  function toggleStar(id: string) { const has = progress.starred.includes(id); updateProgress({ ...progress, starred: has ? progress.starred.filter((value) => value !== id) : [...progress.starred, id] }); }
  function importItems(value: unknown) { const imported = normalizeImport(value); if (!imported.length) { setNotice('JSON tidak valid. Gunakan items dengan type, kanji, hiragana, romaji, dan meaning.'); window.setTimeout(() => setNotice(''), 3500); return; } const next = [...items.filter((item) => !imported.some((entry) => entry.id === item.id)), ...imported]; setItems(next); saveItems(next); setShowDataModal(false); setNotice(`${imported.length} item Jepang berhasil diimpor.`); window.setTimeout(() => setNotice(''), 3000); }
  function exportItems() { const url = URL.createObjectURL(new Blob([JSON.stringify({ items }, null, 2)], { type: 'application/json' })); const link = document.createElement('a'); link.href = url; link.download = 'kotonome-backup.json'; link.click(); URL.revokeObjectURL(url); }
  function reset() { updateProgress({ memorized: [], starred: progress.starred, lastScope: progress.lastScope }); setShowDataModal(false); setNotice('Progress hafalan direset.'); window.setTimeout(() => setNotice(''), 2500); }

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

  if (activeSession) {
    return (
      <div className="fc-fullscreen-shell">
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
      </div>
    );
  }

  if (activeQuizSession) {
    return (
      <div className="fc-fullscreen-shell">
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
      </div>
    );
  }

  return <div className="app-shell app-japanese">
    <header className="hero">
      <div className="hero-bg-layer hero-bg-day" aria-hidden="true" />
      <div className="hero-bg-layer hero-bg-night" aria-hidden="true" />
      <div className="hero-inner">
        <div className="hero-top">
          <div className="hero-greeting">
            <p className="hero-date">{dateLabel}</p>
            <h1>Konnichiwa,<br /><em>scholar.</em></h1>
          </div>
          <div className="hero-utility-row">
            <LiquidGlassButton
              interactive
              size="icon"
              appearance="dark"
              material="clear"
              className="h-10 w-10 rounded-xl text-[#F2F0EC]"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              title={theme === 'dark' ? 'Mode Siang' : 'Mode Malam'}
              aria-label="Ganti Tema"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </LiquidGlassButton>
            <LiquidGlassButton
              interactive
              size="icon"
              appearance="dark"
              material="clear"
              className="h-10 w-10 rounded-xl text-[#F2F0EC]"
              title="Audio TTS Jepang (ja-JP)"
              aria-label="Audio TTS"
            >
              <Volume2 size={16} />
            </LiquidGlassButton>
          </div>
        </div>
        <div className="hero-bottom">
          <nav className="hero-pill-nav">
            {tabs.map((value) => (
              <button
                key={value}
                className={tab === value ? 'active' : ''}
                onClick={() => setTab(value)}
              >
                {value}
              </button>
            ))}
          </nav>
          <div className="hero-filters">
            <LiquidGlassButton
              interactive
              size="sm"
              appearance="dark"
              material="clear"
              className="h-10 px-4 rounded-xl text-sm font-medium text-[#F2F0EC]"
              onClick={() => setTab('Flashcard')}
            >
              Semua Materi
            </LiquidGlassButton>
          </div>
        </div>
      </div>
    </header>
    <main className="canvas">
      <div key={tab} className="ktn-page-enter">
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
        )}
      </div>
    </main>
    {showDataModal && <DataModal onClose={() => setShowDataModal(false)} onImport={importItems} onExport={exportItems} onReset={reset} />}
  </div>;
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
    <div className="modal-backdrop qz-sheet-backdrop" onClick={onClose}>
      <div className="qz-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="qz-sheet-handle" aria-hidden="true" />
        <div className="qz-sheet-head">
          <div className="qz-sheet-title-wrap">
            <h3>{target.title}</h3>
            <div className="qz-sheet-progress-meta">
              <span><strong>{sheetMemorizedCount}</strong> / {target.pool.length} hafal</span>
              <span>{sheetUnmemorizedCount} belum hafal</span>
            </div>
            <div className="qz-sheet-progress-track" aria-hidden="true">
              <span style={{ width: `${memorizedPct}%` }} />
            </div>
          </div>
          <button type="button" className="qz-sheet-close" onClick={onClose} aria-label="Tutup">
            <X size={16} />
          </button>
        </div>

        <div className="qz-sheet-group">
          <label>Jumlah Kartu Sesi</label>
          <div className="qz-grid-equal">
            {([10, 20, 30, 50, 'all'] as const).map((opt) => {
              if (opt !== 'all' && opt > sheetPoolForMode.length) return null;
              return (
                <button
                  key={String(opt)}
                  type="button"
                  className={config.count === opt ? 'active' : ''}
                  onClick={() => setConfig({ ...config, count: opt })}
                >
                  {opt === 'all' ? 'Semua' : opt}
                </button>
              );
            })}
          </div>
        </div>

        <div className="qz-sheet-group">
          <label>Filter Prioritas Kartu</label>
          <div className="qz-grid-2x2">
            <button
              type="button"
              className={config.priorityMode === 'priority-unmemorized' ? 'active' : ''}
              onClick={() => setConfig({ ...config, priorityMode: 'priority-unmemorized' })}
            >
              Prioritas Belum Hafal
            </button>
            <button
              type="button"
              className={config.priorityMode === 'unmemorized-only' ? 'active' : ''}
              onClick={() => setConfig({ ...config, priorityMode: 'unmemorized-only' })}
            >
              Belum Hafal Saja
            </button>
            <button
              type="button"
              className={config.priorityMode === 'all' ? 'active' : ''}
              onClick={() => setConfig({ ...config, priorityMode: 'all' })}
            >
              Semua Kartu
            </button>
            <button
              type="button"
              className={config.priorityMode === 'starred' ? 'active' : ''}
              onClick={() => setConfig({ ...config, priorityMode: 'starred' })}
            >
              Kata Sulit (★)
            </button>
          </div>
        </div>

        <div className="qz-sheet-group">
          <label>Urutan Kartu</label>
          <div className="qz-seg-track">
            <button
              type="button"
              className={config.orderMode === 'shuffle' ? 'active' : ''}
              onClick={() => setConfig({ ...config, orderMode: 'shuffle' })}
            >
              Acak
            </button>
            <button
              type="button"
              className={config.orderMode === 'sequential' ? 'active' : ''}
              onClick={() => setConfig({ ...config, orderMode: 'sequential' })}
            >
              Urut Nomor
            </button>
          </div>
        </div>

        <div className="qz-sheet-group">
          <label>Sisi Depan Kartu</label>
          <div className="qz-seg-track">
            <button
              type="button"
              className={config.frontMode === 'jp' ? 'active' : ''}
              onClick={() => setConfig({ ...config, frontMode: 'jp' })}
            >
              Jepang
            </button>
            <button
              type="button"
              className={config.frontMode === 'id' ? 'active' : ''}
              onClick={() => setConfig({ ...config, frontMode: 'id' })}
            >
              Indonesia
            </button>
          </div>
        </div>

        <div className="qz-sheet-footer">
          <button
            type="button"
            className="hm-btn-primary qz-sheet-start"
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
          >
            <span>Mulai Flashcard ({effectiveCount} Kartu)</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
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
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  const multiPool = selectedKeys.flatMap((k) => getSegmentItems(k));

  const scope = progress.lastScope || 'kanji-1';
  const isEmpty = kanji.length === 0 && kotoba.length === 0;
  const isKotobaScope = !isEmpty && (scope.startsWith('kotoba-bab-') || (kanji.length === 0 && kotoba.length > 0));
  const activeBabNum = isKotobaScope ? Number(scope.replace('kotoba-bab-', '')) || 1 : 1;
  const activeSegNum = !isKotobaScope ? Math.min(Math.max(1, Number(scope.split('-')[1]) || 1), Math.max(1, kanjiSegments)) : 1;

  const activeItems = isKotobaScope
    ? kotoba.filter((item) => item.bab === activeBabNum)
    : kanji.slice((activeSegNum - 1) * 50, activeSegNum * 50);
  const activeDone = activeItems.filter((item) => progress.memorized.includes(item.id)).length;
  const activeRemaining = Math.max(0, activeItems.length - activeDone);
  const activePct = activeItems.length ? Math.round((activeDone / activeItems.length) * 100) : 0;

  const activeTitle = isEmpty
    ? 'Belum ada data Kanji & Kotoba'
    : isKotobaScope
      ? `Kotoba · Bab ${activeBabNum}`
      : `Kanji · Segmen #${activeSegNum}`;

  const activeScopeKey = isKotobaScope ? `kotoba-bab-${activeBabNum}` : `kanji-${activeSegNum}`;

  function renderSegmentedBlocks(done: number, total: number) {
    const pct = total ? Math.min(100, Math.max(0, (done / total) * 100)) : 0;
    return (
      <div className="hm-linear-track" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
    );
  }

  return (
    <div className="hm-root">
      <div className="hm-bento">
        <section className="hm-card hm-col-7 hm-resume">
          <div className="hm-resume-top">
            <h2 className="hm-resume-title">
              {isEmpty ? (
                activeTitle
              ) : isKotobaScope ? (
                <>Kotoba · Bab <em className="serif-num">{activeBabNum}</em></>
              ) : (
                <>Kanji · Segmen <em className="serif-num">#{activeSegNum}</em></>
              )}
            </h2>
            {!isEmpty && (
              <div className="hm-resume-ratio">
                <strong>{activeDone} <span>/ {activeItems.length}</span></strong>
                <span className="hm-resume-pct">{activePct}%</span>
              </div>
            )}
          </div>

          {!isEmpty && (
            <div className="hm-resume-progress">
              {renderSegmentedBlocks(activeDone, activeItems.length)}
              <p className="hm-resume-info">
                {activeRemaining > 0
                  ? `${activeRemaining} kata tersisa untuk diselesaikan`
                  : 'Semua kata di segmen ini sudah hafal'}
              </p>
            </div>
          )}

          <div className="hm-resume-actions">
            {isEmpty ? (
              <button className="hm-btn-primary" onClick={onOpenData}>
                Import JSON <ArrowRight size={15} />
              </button>
            ) : (
              <>
                <button
                  className="hm-btn-primary"
                  onClick={() =>
                    setPendingTarget({
                      title: isKotobaScope ? `Kotoba Bab ${activeBabNum}` : `Segmen #${activeSegNum}`,
                      categoryLabel: isKotobaScope ? 'KOTOBA' : 'KANJI',
                      scopeKey: activeScopeKey,
                      pool: activeItems,
                    })
                  }
                >
                  Lanjut Flashcard <ArrowRight size={15} />
                </button>
                <button
                  className="hm-btn-secondary"
                  onClick={() =>
                    onStartQuiz({
                      title: isKotobaScope ? `Kotoba Bab ${activeBabNum}` : `Segmen #${activeSegNum}`,
                      categoryLabel: isKotobaScope ? 'KOTOBA' : 'KANJI',
                      scopeKey: `quiz-${activeScopeKey}`,
                      items: activeItems,
                      config: { count: 'all', sourceFilter: 'all', directionMode: 'both', answerTypeMode: 'mixed' },
                      key: `quiz-${activeScopeKey}-${Date.now()}`,
                    })
                  }
                >
                  Quiz
                </button>
              </>
            )}
          </div>
        </section>

        <section className="hm-card hm-col-5 hm-mastery">
          <div className="hm-mastery-block">
            <div className="hm-mastery-head">
              <span className="hm-mastery-label">Kanji</span>
              <strong className="hm-mastery-ratio">{kMem} <span>/ {kanji.length}</span></strong>
            </div>
            {renderSegmentedBlocks(kMem, kanji.length)}
          </div>

          <div className="hm-mastery-block">
            <div className="hm-mastery-head">
              <span className="hm-mastery-label">Kotoba</span>
              <strong className="hm-mastery-ratio">{wMem} <span>/ {kotoba.length}</span></strong>
            </div>
            {renderSegmentedBlocks(wMem, kotoba.length)}
          </div>

          <div className="hm-starred-bar">
            <div className="hm-starred-info">
              <Star size={14} />
              <span>Kata Sulit · <strong>{progress.starred.length}</strong></span>
            </div>
            <button
              className="hm-starred-btn"
              disabled={progress.starred.length === 0}
              onClick={() =>
                setPendingTarget({
                  title: 'Kata Sulit',
                  categoryLabel: 'KATA SULIT',
                  pool: starredItems,
                })
              }
            >
              Latih <ArrowRight size={13} />
            </button>
          </div>
        </section>
      </div>

      <section className="hm-roadmap">
        <div className="hm-roadmap-head">
          <h3>Peta Belajar</h3>
          <div className="hm-roadmap-controls">
            <button
              type="button"
              className={`qz-multi-toggle ${multiSelect ? 'active' : ''}`}
              onClick={() => {
                setMultiSelect((m) => !m);
                setSelectedKeys([]);
              }}
            >
              <ListChecks size={14} />
              <span>{multiSelect ? (selectedKeys.length > 0 ? `Batal (${selectedKeys.length})` : 'Batal Pilih') : 'Pilih Banyak'}</span>
            </button>
            <div className="type-switcher">
              <button className={roadmapTab === 'kanji' ? 'selected' : ''} onClick={() => setRoadmapTab('kanji')}>
                Kanji
              </button>
              <button className={roadmapTab === 'kotoba' ? 'selected' : ''} onClick={() => setRoadmapTab('kotoba')}>
                Kotoba
              </button>
            </div>
          </div>
        </div>

        {roadmapTab === 'kanji' ? (
          kanjiSegments > 0 ? (
            <div className="dk-grid">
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
                    key={index}
                    title={`Segmen #${index + 1}`}
                    subtitle={`${done} / ${slice.length}`}
                    progressPct={pct}
                    isActive={isActive}
                    isComplete={isComplete}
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
            <p className="muted">Belum ada data Kanji — tambahkan file JSON di <code>src/data/kanji.json</code>.</p>
          )
        ) : (
          <div className="dk-grid">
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
                  key={babNum}
                  title={`Bab ${babNum}`}
                  subtitle={`${done} / ${slice.length}`}
                  progressPct={pct}
                  isActive={isActive}
                  isComplete={isComplete}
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
      </section>

      {multiSelect && selectedKeys.length > 0 && (
        <div className="qz-floating-bar">
          <button
            type="button"
            className="hm-btn-primary qz-floating-btn"
            onClick={() =>
              setPendingTarget({
                title: `${selectedKeys.length} Segmen Terpilih`,
                categoryLabel: 'MIX',
                pool: multiPool,
              })
            }
          >
            <span>Lanjut Konfigurasi ({selectedKeys.length} Segmen · {multiPool.length} Kartu)</span>
            <ArrowRight size={15} />
          </button>
        </div>
      )}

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
  const [pendingTarget, setPendingTarget] = useState<{
    title: string;
    categoryLabel: string;
    scopeKey?: string;
    pool: StudyItem[];
  } | null>(null);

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
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  const multiPool = selectedKeys.flatMap((k) => getSegmentItems(k));

  function openSheet(title: string, categoryLabel: string, pool: StudyItem[], scopeKey?: string) {
    setPendingTarget({ title, categoryLabel, scopeKey, pool });
  }

  return (
    <div className="hm-root">
      <div className="qz-quick-grid">
        <button
          type="button"
          className="fp-quick-card"
          disabled={starredItems.length === 0}
          onClick={() => openSheet('Kata Sulit', 'KATA SULIT', starredItems)}
        >
          <div>
            <strong>Kata Sulit ({starredItems.length})</strong>
            <p>{starredItems.length > 0 ? `${starredItems.length} Kartu tersimpan` : 'Belum ada kata berbintang'}</p>
          </div>
          <span className="fp-quick-arrow"><Star size={15} /></span>
        </button>
      </div>

      <section className="hm-roadmap">
        <div className="hm-roadmap-head">
          <h3>Pilih Dek Flashcard</h3>
          <div className="hm-roadmap-controls">
            <button
              type="button"
              className={`qz-multi-toggle ${multiSelect ? 'active' : ''}`}
              onClick={() => {
                setMultiSelect((m) => !m);
                setSelectedKeys([]);
              }}
            >
              <ListChecks size={14} />
              <span>{multiSelect ? (selectedKeys.length > 0 ? `Batal (${selectedKeys.length})` : 'Batal Pilih') : 'Pilih Banyak'}</span>
            </button>
            <div className="type-switcher">
              <button className={deckTab === 'kanji' ? 'selected' : ''} onClick={() => setDeckTab('kanji')}>Kanji</button>
              <button className={deckTab === 'kotoba' ? 'selected' : ''} onClick={() => setDeckTab('kotoba')}>Kotoba</button>
            </div>
          </div>
        </div>

        {deckTab === 'kanji' ? (
          kanjiSegments > 0 ? (
            <div className="dk-grid">
              {Array.from({ length: kanjiSegments }, (_, index) => {
                const slice = kanji.slice(index * 50, (index + 1) * 50);
                const done = slice.filter((item) => progress.memorized.includes(item.id)).length;
                const pct = slice.length ? (done / slice.length) * 100 : 0;
                const segKey = `kanji-${index + 1}`;
                const isChecked = selectedKeys.includes(segKey);
                const isComplete = slice.length > 0 && done === slice.length;
                return (
                  <DeckCard
                    key={index}
                    title={`Segmen #${index + 1}`}
                    subtitle={`${done} / ${slice.length}`}
                    progressPct={pct}
                    isActive={multiSelect ? isChecked : progress.lastScope === segKey}
                    isComplete={!multiSelect && isComplete}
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
            <p className="muted">Belum ada data Kanji — tambahkan file JSON di <code>src/data/kanji.json</code>.</p>
          )
        ) : (
          <div className="dk-grid">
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
                  key={babNum}
                  title={`Bab ${babNum}`}
                  subtitle={`${done} / ${slice.length}`}
                  progressPct={pct}
                  isActive={multiSelect ? isChecked : progress.lastScope === segKey}
                  isComplete={!multiSelect && isComplete}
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
      </section>

      {multiSelect && selectedKeys.length > 0 && (
        <div className="qz-floating-bar">
          <button
            type="button"
            className="hm-btn-primary qz-floating-btn"
            onClick={() =>
              openSheet(
                `${selectedKeys.length} Segmen Terpilih`,
                'MIX',
                multiPool
              )
            }
          >
            <span>Lanjut Konfigurasi ({selectedKeys.length} Segmen · {multiPool.length} Kartu)</span>
            <ArrowRight size={15} />
          </button>
        </div>
      )}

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
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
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
    <div className="hm-root">
      <div className="qz-quick-grid">
        <button
          type="button"
          className="fp-quick-card primary"
          onClick={() => openSheet('Gabung Semua', 'MIX', 'quiz-all', items)}
        >
          <div>
            <strong>Gabung Semua</strong>
            <p>{items.length} Soal · {formatBest('quiz-all')}</p>
          </div>
          <span className="fp-quick-arrow"><ArrowRight size={16} /></span>
        </button>

        <button
          type="button"
          className="fp-quick-card"
          disabled={starredItems.length === 0}
          onClick={() => openSheet('Kata Sulit', 'KATA SULIT', 'quiz-starred', starredItems)}
        >
          <div>
            <strong>Kata Sulit ({starredItems.length})</strong>
            <p>{starredItems.length > 0 ? `${starredItems.length} Soal · ${formatBest('quiz-starred')}` : 'Belum ada kata berbintang'}</p>
          </div>
          <span className="fp-quick-arrow"><Star size={15} /></span>
        </button>
      </div>

      <section className="hm-roadmap">
        <div className="hm-roadmap-head">
          <h3>Pilih Segmen Quiz</h3>
          <div className="hm-roadmap-controls">
            <button
              type="button"
              className={`qz-multi-toggle ${multiSelect ? 'active' : ''}`}
              onClick={() => {
                setMultiSelect((m) => !m);
                setSelectedKeys([]);
              }}
            >
              <ListChecks size={14} />
              <span>{multiSelect ? (selectedKeys.length > 0 ? `Batal (${selectedKeys.length})` : 'Batal Pilih') : 'Pilih Banyak'}</span>
            </button>
            <div className="type-switcher">
              <button className={quizTab === 'kanji' ? 'selected' : ''} onClick={() => setQuizTab('kanji')}>Kanji</button>
              <button className={quizTab === 'kotoba' ? 'selected' : ''} onClick={() => setQuizTab('kotoba')}>Kotoba</button>
            </div>
          </div>
        </div>

        {quizTab === 'kanji' ? (
          kanjiSegments > 0 ? (
            <div className="dk-grid">
              {Array.from({ length: kanjiSegments }, (_, index) => {
                const slice = kanji.slice(index * 50, (index + 1) * 50);
                const segKey = `kanji-${index + 1}`;
                const scopeKey = `quiz-${segKey}`;
                const best = bestScores[scopeKey];
                const isChecked = selectedKeys.includes(segKey);
                return (
                  <DeckCard
                    key={index}
                    title={`Segmen #${index + 1}`}
                    subtitle={formatBest(scopeKey)}
                    progressPct={best ?? 0}
                    isActive={multiSelect && isChecked}
                    isComplete={!multiSelect && best === 100}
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
            <p className="muted">Belum ada data Kanji — tambahkan file JSON di <code>src/data/kanji.json</code>.</p>
          )
        ) : (
          <div className="dk-grid">
            {Array.from({ length: 18 }, (_, index) => {
              const babNum = index + 1;
              const slice = kotoba.filter((item) => item.bab === babNum);
              const segKey = `kotoba-bab-${babNum}`;
              const scopeKey = `quiz-${segKey}`;
              const best = bestScores[scopeKey];
              const isChecked = selectedKeys.includes(segKey);
              return (
                <DeckCard
                  key={babNum}
                  title={`Bab ${babNum}`}
                  subtitle={formatBest(scopeKey)}
                  progressPct={best ?? 0}
                  isActive={multiSelect && isChecked}
                  isComplete={!multiSelect && best === 100}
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
      </section>

      {multiSelect && selectedKeys.length > 0 && (
        <div className="qz-floating-bar">
          <button
            type="button"
            className="hm-btn-primary qz-floating-btn"
            onClick={() =>
              openSheet(
                `${selectedKeys.length} Segmen Terpilih`,
                'MIX',
                `quiz-multi-${selectedKeys.length}`,
                multiPool
              )
            }
          >
            <span>Lanjut Konfigurasi ({selectedKeys.length} Segmen · {multiPool.length} Kata)</span>
            <ArrowRight size={15} />
          </button>
        </div>
      )}

      {pendingTarget && (() => {
        const qzMemCount = pendingTarget.pool.filter((i) => progress.memorized.includes(i.id)).length;
        const qzUnmemCount = pendingTarget.pool.length - qzMemCount;
        const qzMemPct = pendingTarget.pool.length ? Math.round((qzMemCount / pendingTarget.pool.length) * 100) : 0;
        return (
          <div className="modal-backdrop qz-sheet-backdrop" onClick={() => setPendingTarget(null)}>
            <div className="qz-sheet" onClick={(e) => e.stopPropagation()}>
              <div className="qz-sheet-handle" aria-hidden="true" />
              <div className="qz-sheet-head">
                <div className="qz-sheet-title-wrap">
                  <h3>{pendingTarget.title}</h3>
                  <div className="qz-sheet-progress-meta">
                    <span><strong>{qzMemCount}</strong> / {pendingTarget.pool.length} hafal</span>
                    <span>{qzUnmemCount} belum hafal</span>
                  </div>
                  <div className="qz-sheet-progress-track" aria-hidden="true">
                    <span style={{ width: `${qzMemPct}%` }} />
                  </div>
                </div>
                <button type="button" className="qz-sheet-close" onClick={() => setPendingTarget(null)} aria-label="Tutup">
                  <X size={16} />
                </button>
              </div>

              <div className="qz-sheet-group">
                <label>Jumlah Soal</label>
                <div className="qz-grid-equal">
                  {([10, 20, 30, 50, 'all'] as const).map((opt) => {
                    if (opt !== 'all' && opt > filteredSheetPool.length) return null;
                    return (
                      <button
                        key={String(opt)}
                        type="button"
                        className={config.count === opt ? 'active' : ''}
                        onClick={() => setConfig({ ...config, count: opt })}
                      >
                        {opt === 'all' ? 'Semua' : opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="qz-sheet-group">
                <label>Filter Sumber Kata</label>
                <div className="qz-grid-equal qz-grid-3">
                  <button
                    type="button"
                    className={config.sourceFilter === 'all' ? 'active' : ''}
                    onClick={() => setConfig({ ...config, sourceFilter: 'all' })}
                  >
                    Semua Kata
                  </button>
                  <button
                    type="button"
                    className={config.sourceFilter === 'unmemorized' ? 'active' : ''}
                    onClick={() => setConfig({ ...config, sourceFilter: 'unmemorized' })}
                  >
                    Belum Hafal
                  </button>
                  <button
                    type="button"
                    className={config.sourceFilter === 'starred' ? 'active' : ''}
                    onClick={() => setConfig({ ...config, sourceFilter: 'starred' })}
                  >
                    Kata Sulit (★)
                  </button>
                </div>
              </div>

              <div className="qz-sheet-group">
                <label>Arah Pertanyaan</label>
                <div className="qz-seg-track cols-3">
                  <button
                    type="button"
                    className={config.directionMode === 'both' ? 'active' : ''}
                    onClick={() => setConfig({ ...config, directionMode: 'both' })}
                  >
                    Bolak-balik
                  </button>
                  <button
                    type="button"
                    className={config.directionMode === 'jp-to-id' ? 'active' : ''}
                    onClick={() => setConfig({ ...config, directionMode: 'jp-to-id' })}
                  >
                    Jepang → Indo
                  </button>
                  <button
                    type="button"
                    className={config.directionMode === 'id-to-jp' ? 'active' : ''}
                    onClick={() => setConfig({ ...config, directionMode: 'id-to-jp' })}
                  >
                    Indo → Jepang
                  </button>
                </div>
              </div>

              <div className="qz-sheet-group">
                <label>Tipe Jawaban</label>
                <div className="qz-grid-2x2">
                  <button
                    type="button"
                    className={config.answerTypeMode === 'mixed' ? 'active' : ''}
                    onClick={() => setConfig({ ...config, answerTypeMode: 'mixed' })}
                  >
                    Acak 3 Tipe
                  </button>
                  <button
                    type="button"
                    className={config.answerTypeMode === 'choice' ? 'active' : ''}
                    onClick={() => setConfig({ ...config, answerTypeMode: 'choice' })}
                  >
                    Pilihan Ganda
                  </button>
                  <button
                    type="button"
                    className={config.answerTypeMode === 'hiragana' ? 'active' : ''}
                    onClick={() => setConfig({ ...config, answerTypeMode: 'hiragana' })}
                  >
                    Ketik Hiragana
                  </button>
                  <button
                    type="button"
                    className={config.answerTypeMode === 'romaji' ? 'active' : ''}
                    onClick={() => setConfig({ ...config, answerTypeMode: 'romaji' })}
                  >
                    Ketik Romaji
                  </button>
                </div>
              </div>

              <div className="qz-sheet-footer">
                <button
                  type="button"
                  className="hm-btn-primary qz-sheet-start"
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
                >
                  <span>Mulai Quiz ({effectiveCount} Soal)</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function DataModal({ onClose, onImport, onExport, onReset }: { onClose: () => void; onImport: (value: unknown) => void; onExport: () => void; onReset: () => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  function parse(value: string) { try { onImport(JSON.parse(value)); } catch { setError('JSON tidak bisa dibaca.'); } }
  function file(event: ChangeEvent<HTMLInputElement>) { const selected = event.target.files?.[0]; if (selected) selected.text().then(parse); }
  function sample() {
    const value = { items: [{ id: 'kanji-1', type: 'kanji', kanji: '日', hiragana: 'ひ', romaji: 'hi', meaning: 'hari' }, { id: 'kotoba-1', type: 'kotoba', kanji: 'たべる', hiragana: 'たべる', romaji: 'taberu', meaning: 'makan', kanaRow: 'た', bab: 1 }] };
    const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'kotonome-template.json'; link.click(); URL.revokeObjectURL(url);
  }
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <button className="close-button" onClick={onClose}><X size={18} /></button>
        <p className="eyebrow dark">Kelola data offline</p>
        <h2>Data <em>JSON.</em></h2>
        <p className="muted">Import koleksi baru, export backup, atau reset progress hafalan di perangkat ini.</p>
        <label className="file-drop"><FileUp size={20} /><span>Pilih file JSON</span><small>atau drag and drop</small><input type="file" accept=".json,application/json" onChange={file} /></label>
        <div className="or"><span>atau paste JSON</span></div>
        <textarea value={text} onChange={(event) => setText(event.target.value)} placeholder={'{\n  "items": [...]\n}'} />
        {error && <p className="error-text">{error}</p>}
        <div className="modal-actions">
          <button className="light-button" onClick={sample}><Download size={14} /> Template</button>
          <button className="dark-button" onClick={() => parse(text)}>Import JSON</button>
        </div>
        <div className="data-modal-footer">
          <button className="filter-button" onClick={onExport}><Download size={14} /> Export backup</button>
          <button className="danger-button" onClick={onReset}><RotateCcw size={14} /> Reset hafalan</button>
        </div>
      </div>
    </div>
  );
}

function DeckCard({
  title,
  subtitle,
  progressPct = 0,
  isActive = false,
  onClick,
}: {
  indexLabel?: string;
  title: string;
  subtitle: string;
  preview?: string;
  progressPct?: number;
  isActive?: boolean;
  isComplete?: boolean;
  onClick: () => void;
}) {
  const match = title.match(/^(.*?)(#?\d+)$/);
  const titleNode = match ? (
    <>
      {match[1]}
      <em className="serif-num">{match[2]}</em>
    </>
  ) : (
    title
  );

  return (
    <button
      type="button"
      onClick={onClick}
      className={`dk-card ${isActive ? 'is-active' : ''}`}
    >
      <div className="dk-top">
        <strong className="dk-title">{titleNode}</strong>
      </div>
      <div className="dk-foot">
        <span>{subtitle}</span>
      </div>
      <div className="dk-bar">
        <span style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }} />
      </div>
    </button>
  );
}

export default App;
