import { useEffect, useMemo, useRef, useState } from 'react';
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
          <mark key={i} className="km-highlight">{part}</mark>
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
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'table' : 'grid'
  );
  const [blurMeaning, setBlurMeaning] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [page, setPage] = useState(0);
  const [jumpInput, setJumpInput] = useState('1');
  const [selectedItem, setSelectedItem] = useState<StudyItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');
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
    <div className="km-root">
      {/* Unified Compact Control Bar (2 Compact Rows on Mobile & Desktop) */}
      <div className="km-control-deck">
        {/* Row 1: Title + Count (Left) & Mobile Utility Icons (Right on <640px) + Category Pills (Right on >=640px) */}
        <div className="km-top-row">
          <div className="km-title-group">
            <h2>Kamus</h2>
            <span className="km-count-pill">{filtered.length}</span>
            {hasActiveFilter && filtered.length > 0 && (
              <button
                className="km-train-pill km-hide-mobile"
                onClick={() =>
                  onTrainFiltered(
                    filtered,
                    `Latihan Kamus (${filtered.length})`,
                    filter === 'kotoba' ? 'KOTOBA' : filter === 'kanji' ? 'KANJI' : 'MIX'
                  )
                }
              >
                <BookOpen size={13} /> Latih {filtered.length} <ArrowRight size={13} />
              </button>
            )}
          </div>

          <div className="km-mobile-utils">
            <button
              type="button"
              className={`km-sq-btn ${blurMeaning ? 'active' : ''}`}
              onClick={() => setBlurMeaning((b) => !b)}
              title="Sembunyikan Arti"
              aria-label="Sembunyikan Arti"
            >
              {blurMeaning ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            <button
              type="button"
              className={`km-sq-btn ${mobileFilterOpen || hasSubFilter ? 'active' : ''}`}
              onClick={() => setMobileFilterOpen((o) => !o)}
              title="Filter & Urutkan"
              aria-label="Filter dan Urutkan"
            >
              <SlidersHorizontal size={15} />
            </button>
            <button
              type="button"
              className="km-sq-btn"
              onClick={() => setViewMode((v) => (v === 'table' ? 'grid' : 'table'))}
              title="Ganti Tampilan"
              aria-label="Ganti Tampilan"
            >
              {viewMode === 'table' ? <LayoutGrid size={15} /> : <List size={15} />}
            </button>
          </div>

          <div className="km-search-box km-desktop-search">
            <Search size={14} />
            <input
              ref={searchInputRef}
              value={search}
              onChange={(e) => { setSearch(e.target.value); handlePageChange(0); }}
              placeholder="Cari kanji, kana, romaji, arti... (/)"
            />
            {search && (
              <button className="km-clear-btn" onClick={() => { setSearch(''); handlePageChange(0); }} aria-label="Bersihkan pencarian">
                <X size={13} />
              </button>
            )}
          </div>

          <div className="type-switcher km-cat-pills">
            <button className={filter === 'all' ? 'selected' : ''} onClick={() => { setFilter('all'); setScopeFilter('all'); handlePageChange(0); }}>Semua</button>
            <button className={filter === 'kanji' ? 'selected' : ''} onClick={() => { setFilter('kanji'); setScopeFilter('all'); handlePageChange(0); }}>Kanji</button>
            <button className={filter === 'kotoba' ? 'selected' : ''} onClick={() => { setFilter('kotoba'); setScopeFilter('all'); handlePageChange(0); }}>Kotoba</button>
            <button className={filter === 'starred' ? 'selected' : ''} onClick={() => { setFilter('starred'); setScopeFilter('all'); handlePageChange(0); }}>★ Sulit</button>
          </div>
        </div>

        {/* Row 3 on Mobile: Full-Width Search Input */}
        <div className="km-mobile-row2">
          <div className="km-search-box km-mobile-search">
            <Search size={14} />
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); handlePageChange(0); }}
              placeholder="Cari kata atau arti..."
            />
            {search && (
              <button className="km-clear-btn" onClick={() => { setSearch(''); handlePageChange(0); }} aria-label="Bersihkan pencarian">
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Popover Filter Panel (Only shown when SlidersHorizontal is clicked on mobile) */}
        {mobileFilterOpen && (
          <div className="km-mobile-filter-pop">
            {filter === 'kanji' && (
              <select value={scopeFilter} onChange={(e) => { setScopeFilter(e.target.value); handlePageChange(0); }}>
                <option value="all">Semua Segmen</option>
                {Array.from({ length: kanjiSegments }, (_, i) => (
                  <option key={i} value={`seg-${i}`}>Segmen #{i + 1}</option>
                ))}
              </select>
            )}
            {filter === 'kotoba' && (
              <select value={scopeFilter} onChange={(e) => { setScopeFilter(e.target.value); handlePageChange(0); }}>
                <option value="all">Semua Bab</option>
                {Array.from({ length: 18 }, (_, i) => (
                  <option key={i + 1} value={`bab-${i + 1}`}>Bab {i + 1}</option>
                ))}
              </select>
            )}
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as StatusFilter); handlePageChange(0); }}>
              <option value="all">Semua Status</option>
              <option value="memorized">Sudah Hafal</option>
              <option value="unmemorized">Belum Hafal</option>
            </select>
            <select value={sortMode} onChange={(e) => { setSortMode(e.target.value as SortMode); handlePageChange(0); }}>
              <option value="default">Urut: Default</option>
              <option value="romaji">Urut: A–Z Romaji</option>
              <option value="unmemorized">Urut: Belum Hafal</option>
              <option value="starred">Urut: Kata Sulit</option>
            </select>
          </div>
        )}

        {/* Desktop Sub-Row */}
        <div className="km-sub-row km-desktop-subrow">
          <div className="km-selects">
            {filter === 'kanji' && (
              <select value={scopeFilter} onChange={(e) => { setScopeFilter(e.target.value); handlePageChange(0); }}>
                <option value="all">Semua Segmen</option>
                {Array.from({ length: kanjiSegments }, (_, i) => (
                  <option key={i} value={`seg-${i}`}>Segmen #{i + 1}</option>
                ))}
              </select>
            )}
            {filter === 'kotoba' && (
              <select value={scopeFilter} onChange={(e) => { setScopeFilter(e.target.value); handlePageChange(0); }}>
                <option value="all">Semua Bab</option>
                {Array.from({ length: 18 }, (_, i) => (
                  <option key={i + 1} value={`bab-${i + 1}`}>Bab {i + 1}</option>
                ))}
              </select>
            )}
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as StatusFilter); handlePageChange(0); }}>
              <option value="all">Semua Status</option>
              <option value="memorized">Sudah Hafal</option>
              <option value="unmemorized">Belum Hafal</option>
            </select>
            <select value={sortMode} onChange={(e) => { setSortMode(e.target.value as SortMode); handlePageChange(0); }}>
              <option value="default">Urut: Default</option>
              <option value="romaji">Urut: A–Z Romaji</option>
              <option value="unmemorized">Urut: Belum Hafal</option>
              <option value="starred">Urut: Kata Sulit</option>
            </select>
          </div>

          <div className="km-actions-right">
            <button
              className={`km-toggle-btn ${blurMeaning ? 'active' : ''}`}
              onClick={() => setBlurMeaning((b) => !b)}
              title="Sembunyikan Arti (Latihan)"
            >
              {blurMeaning ? <EyeOff size={13} /> : <Eye size={13} />}
              <span>Sembunyikan Arti</span>
            </button>

            <div className="km-view-switch">
              <button className={viewMode === 'table' ? 'active' : ''} onClick={() => setViewMode('table')} aria-label="Tampilan Tabel">
                <List size={14} />
              </button>
              <button className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')} aria-label="Tampilan Grid">
                <LayoutGrid size={14} />
              </button>
            </div>

            <div className="km-inline-pager">
              <form
                className="km-jump-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const num = Number(jumpInput);
                  if (!Number.isNaN(num) && num >= 1) handlePageChange(num - 1);
                }}
              >
                <input
                  type="number"
                  min={1}
                  max={totalPages}
                  value={jumpInput}
                  onChange={(e) => setJumpInput(e.target.value)}
                  aria-label="Nomor halaman"
                />
                <span>/ {totalPages}</span>
              </form>
              <button disabled={safePage === 0} onClick={() => handlePageChange(safePage - 1)} aria-label="Halaman sebelumnya">
                <ArrowLeft size={13} />
              </button>
              <button disabled={safePage + 1 >= totalPages} onClick={() => handlePageChange(safePage + 1)} aria-label="Halaman berikutnya">
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Vocabulary List / Grid */}
      {viewMode === 'table' ? (
        <section className="km-glass-table-wrap">
          {/* Desktop Table */}
          <table className="km-compact-table km-desktop-table">
            <thead>
              <tr>
                <th>Kata &amp; Bacaan</th>
                <th>Arti Indonesia</th>
                <th className="km-hide-sm">Asal</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.map((item) => {
                const isMem = progress.memorized.includes(item.id);
                const isStarred = progress.starred.includes(item.id);
                const isKotobaSame = item.type === 'kotoba' && item.kanji === item.hiragana;
                return (
                  <tr key={item.id} className="km-row" onClick={() => setSelectedItem(item)}>
                    <td>
                      <div className="km-word-cell">
                        <button
                          className="km-tts-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakJapanese(item.type === 'kotoba' ? item.hiragana : item.kanji);
                          }}
                          aria-label="Putar suara"
                        >
                          <Volume2 size={12} />
                        </button>
                        <div className="km-word-stack">
                          <strong className="jp-text"><HighlightText text={item.kanji} query={search} /></strong>
                          <span className="km-sub-reading">
                            {!isKotobaSame && <><HighlightText text={item.hiragana} query={search} /> · </>}
                            <em><HighlightText text={item.romaji} query={search} /></em>
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="km-meaning-cell">
                      <span className={blurMeaning ? 'km-blurred' : ''}>
                        <HighlightText text={item.meaning} query={search} />
                      </span>
                    </td>
                    <td className="km-hide-sm">
                      <span className="km-origin-chip">{getOriginLabel(item)}</span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className={`km-status-btn ${isMem ? 'mastered' : 'new'}`}
                        onClick={(e) => { e.stopPropagation(); onToggleMemorized(item.id); }}
                        title="Klik untuk ubah status hafal"
                      >
                        {isMem && <Check size={12} />}
                        {isMem ? 'Hafal' : 'Belum'}
                      </button>
                    </td>
                    <td className="km-star-col">
                      <button
                        className={`star-button ${isStarred ? 'starred' : ''}`}
                        onClick={(e) => { e.stopPropagation(); onStar(item.id); }}
                        aria-label="Tandai kata sulit"
                      >
                        <Star size={14} fill={isStarred ? 'currentColor' : 'none'} />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {visible.length === 0 && (
                <tr>
                  <td colSpan={5} className="km-empty-cell">Tidak ada kata yang cocok dengan filter ini.</td>
                </tr>
              )}
            </tbody>
          </table>

          {/* Mobile Compact List Rows (6-8 items visible per screen) */}
          <div className="km-mobile-list">
            {visible.map((item) => {
              const isMem = progress.memorized.includes(item.id);
              const isStarred = progress.starred.includes(item.id);
              const showHira = item.kanji !== item.hiragana;
              return (
                <div key={item.id} className="km-m-item" onClick={() => setSelectedItem(item)}>
                  <div className="km-m-left">
                    <div className="km-m-wordline">
                      <strong className="jp-text"><HighlightText text={item.kanji} query={search} /></strong>
                      {showHira && (
                        <span className="jp-text km-m-hira"><HighlightText text={item.hiragana} query={search} /></span>
                      )}
                    </div>
                    <p className={`km-m-meaning ${blurMeaning ? 'km-blurred' : ''}`}>
                      <HighlightText text={item.meaning} query={search} />
                    </p>
                  </div>
                  <div className="km-m-actions">
                    <button
                      type="button"
                      className="km-m-icon"
                      onClick={(e) => {
                        e.stopPropagation();
                        speakJapanese(item.type === 'kotoba' ? item.hiragana : item.kanji);
                      }}
                      aria-label="Putar suara"
                    >
                      <Volume2 size={13} />
                    </button>
                    <button
                      type="button"
                      className={`km-m-icon check ${isMem ? 'active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleMemorized(item.id);
                      }}
                      aria-label="Tandai hafal"
                    >
                      <Check size={13} />
                    </button>
                    <button
                      type="button"
                      className={`km-m-icon star ${isStarred ? 'active' : ''}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onStar(item.id);
                      }}
                      aria-label="Tandai kata sulit"
                    >
                      <Star size={13} fill={isStarred ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>
              );
            })}
            {visible.length === 0 && (
              <div className="km-empty-cell">Tidak ada kata yang cocok dengan filter ini.</div>
            )}
          </div>
        </section>
      ) : (
        <div className="km-card-grid">
          {visible.map((item) => {
            const isMem = progress.memorized.includes(item.id);
            const isStarred = progress.starred.includes(item.id);
            const showHira = item.kanji !== item.hiragana;
            return (
              <div key={item.id} className="km-grid-card" onClick={() => setSelectedItem(item)}>
                <div className="km-grid-top">
                  <strong className="jp-text km-grid-kanji"><HighlightText text={item.kanji} query={search} /></strong>
                  <div className="km-grid-icons">
                    <button
                      className="km-tts-btn"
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
                      className={`km-m-icon check km-show-mobile-inline ${isMem ? 'active' : ''}`}
                      onClick={(e) => { e.stopPropagation(); onToggleMemorized(item.id); }}
                      aria-label="Tandai hafal"
                    >
                      <Check size={12} />
                    </button>
                    <button
                      className={`star-button ${isStarred ? 'starred' : ''}`}
                      onClick={(e) => { e.stopPropagation(); onStar(item.id); }}
                      aria-label="Tandai kata sulit"
                    >
                      <Star size={13} fill={isStarred ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>
                <span className="km-grid-reading">
                  {showHira ? <HighlightText text={item.hiragana} query={search} /> : <span className="km-hide-mobile"><HighlightText text={item.hiragana} query={search} /></span>}
                  <span className="km-hide-mobile"> · <HighlightText text={item.romaji} query={search} /></span>
                </span>
                <p className={`km-grid-meaning ${blurMeaning ? 'km-blurred' : ''}`}>
                  <HighlightText text={item.meaning} query={search} />
                </p>
                <button
                  type="button"
                  className={`km-status-btn km-hide-mobile ${isMem ? 'mastered' : 'new'}`}
                  onClick={(e) => { e.stopPropagation(); onToggleMemorized(item.id); }}
                >
                  {isMem && <Check size={12} />}
                  {isMem ? 'Hafal' : 'Belum'}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom Pagination Bar */}
      <div className="km-bottom-pager">
        <button disabled={safePage === 0} onClick={() => handlePageChange(safePage - 1)} aria-label="Halaman sebelumnya">
          <ArrowLeft size={14} />
        </button>
        <span>Halaman <strong>{safePage + 1}</strong> / {totalPages}</span>
        <button disabled={safePage + 1 >= totalPages} onClick={() => handlePageChange(safePage + 1)} aria-label="Halaman berikutnya">
          <ArrowRight size={14} />
        </button>
      </div>

      {selectedItem && (
        <div className="km-drawer-backdrop" onClick={() => setSelectedItem(null)}>
          <div className="km-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="km-drawer-top">
              <span className="km-origin-chip">{getOriginLabel(selectedItem)}</span>
              <button className="close-button" onClick={() => setSelectedItem(null)} aria-label="Tutup detail">
                <X size={18} />
              </button>
            </div>

            <div className="km-drawer-hero">
              <ruby className="jp-text km-drawer-ruby">
                {selectedItem.kanji}
                <rt>{selectedItem.hiragana}</rt>
              </ruby>
              <p className="km-drawer-romaji">{selectedItem.romaji}</p>
              <h3 className="km-drawer-meaning">{selectedItem.meaning}</h3>
            </div>

            <div className="km-drawer-actions">
              <button
                className="km-action-btn"
                onClick={() => speakJapanese(selectedItem.type === 'kotoba' ? selectedItem.hiragana : selectedItem.kanji)}
              >
                <Volume2 size={15} /> Suara
              </button>
              <button className="km-action-btn" onClick={() => copyWord(selectedItem)}>
                {copiedId === selectedItem.id ? <Check size={15} /> : <Copy size={15} />}
                {copiedId === selectedItem.id ? 'Tersalin' : 'Salin'}
              </button>
              <a
                className="km-action-btn"
                href={`https://jisho.org/search/${encodeURIComponent(selectedItem.kanji)}`}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink size={15} /> Jisho
              </a>
            </div>

            <div className="km-drawer-toggles">
              <button
                type="button"
                className={`km-action-btn ${progress.memorized.includes(selectedItem.id) ? 'active' : ''}`}
                onClick={() => onToggleMemorized(selectedItem.id)}
              >
                <Check size={15} />
                {progress.memorized.includes(selectedItem.id) ? 'Sudah Hafal' : 'Tandai Hafal'}
              </button>
              <button
                type="button"
                className={`km-action-btn ${progress.starred.includes(selectedItem.id) ? 'starred' : ''}`}
                onClick={() => onStar(selectedItem.id)}
              >
                <Star size={15} fill={progress.starred.includes(selectedItem.id) ? 'currentColor' : 'none'} />
                {progress.starred.includes(selectedItem.id) ? 'Kata Sulit' : 'Tandai Sulit'}
              </button>
            </div>

            <button
              className="hm-btn-primary km-train-single"
              onClick={() => {
                const target = selectedItem;
                setSelectedItem(null);
                onTrainFiltered([target], target.kanji, target.type === 'kotoba' ? 'KOTOBA' : 'KANJI');
              }}
            >
              <BookOpen size={15} /> Latih Kata Ini di Flashcard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
