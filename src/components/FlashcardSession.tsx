import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  MoreVertical,
  RotateCcw,
  Shuffle,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import type { StudyItem } from '@/types/study';
import { recordStudyStreak } from '@/utils/storage';

export interface FlashcardSessionProps {
  title: string;
  categoryLabel: string;
  items: StudyItem[];
  starredIds: string[];
  initialSwapped?: boolean;
  onToggleStar: (id: string) => void;
  onGrade: (id: string, memorized: boolean) => void;
  onBack: () => void;
}

type TextAlign = 'left' | 'center' | 'right';
type ReviewedEntry = { item: StudyItem; gotIt: boolean };
type FlyOutDir = 'left' | 'right' | null;

const SWIPE_THRESHOLD = 90;
const FLY_OUT_MS = 220;

export function FlashcardSession({
  title,
  categoryLabel,
  items,
  starredIds,
  initialSwapped = false,
  onToggleStar,
  onGrade,
  onBack,
}: FlashcardSessionProps) {
  const [deck, setDeck] = useState<StudyItem[]>(() => items);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [textAlign, setTextAlign] = useState<TextAlign>('center');
  const [fontSize, setFontSize] = useState(44);
  const [swapped, setSwapped] = useState(initialSwapped);
  const [reviewed, setReviewed] = useState<ReviewedEntry[]>([]);
  const [finished, setFinished] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [, setStreak] = useState(1);

  // Swipe & physics state
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isSnapping, setIsSnapping] = useState(false);
  const [flyOutDir, setFlyOutDir] = useState<FlyOutDir>(null);

  const dragStartRef = useRef<number | null>(null);
  const didDragRef = useRef(false);
  const flyTimerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    containerRef.current?.focus();
    return () => {
      if (flyTimerRef.current) window.clearTimeout(flyTimerRef.current);
    };
  }, []);

  const currentCard = deck[index];
  const missedCount = useMemo(() => reviewed.filter((r) => !r.gotIt).length, [reviewed]);
  const gotItCount = useMemo(() => reviewed.filter((r) => r.gotIt).length, [reviewed]);

  function speakJapanese(text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  }

  function resetSession(nextDeck: StudyItem[]) {
    if (flyTimerRef.current) window.clearTimeout(flyTimerRef.current);
    setDeck(nextDeck);
    setIndex(0);
    setFlipped(false);
    setReviewed([]);
    setFinished(false);
    setDragX(0);
    setIsDragging(false);
    setIsSnapping(false);
    setFlyOutDir(null);
    startTimeRef.current = Date.now();
  }

  function shuffleSession() {
    const shuffled = [...deck].sort(() => Math.random() - 0.5);
    resetSession(shuffled);
    setMenuOpen(false);
  }

  function commitGrade(gotIt: boolean) {
    if (!currentCard || finished || flyOutDir !== null) return;
    setFlyOutDir(gotIt ? 'right' : 'left');
    setIsDragging(false);
    setIsSnapping(false);

    flyTimerRef.current = window.setTimeout(() => {
      onGrade(currentCard.id, gotIt);
      const nextReviewed = [...reviewed, { item: currentCard, gotIt }];
      setReviewed(nextReviewed);
      setFlipped(false);
      setDragX(0);
      setIsSnapping(false);
      setFlyOutDir(null);

      if (index + 1 >= deck.length) {
        const secs = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        setElapsedSec(secs);
        setStreak(recordStudyStreak());
        setFinished(true);
      } else {
        setIndex((i) => i + 1);
      }
    }, FLY_OUT_MS);
  }

  function moveCard(step: number) {
    if (!deck.length || flyOutDir !== null) return;
    const next = Math.max(0, Math.min(deck.length - 1, index + step));
    if (next === index) return;
    setIndex(next);
    setFlipped(false);
    setDragX(0);
    setIsSnapping(false);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (finished || flyOutDir !== null) return;
    if (e.key === ' ') {
      e.preventDefault();
      setFlipped((f) => !f);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      commitGrade(false);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      commitGrade(true);
    } else if (e.key.toLowerCase() === 'r' && currentCard) {
      e.preventDefault();
      speakJapanese(currentCard.type === 'kotoba' ? currentCard.hiragana : currentCard.kanji);
    } else if (e.key.toLowerCase() === 's' && currentCard) {
      e.preventDefault();
      onToggleStar(currentCard.id);
    }
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (flyOutDir !== null || (e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = e.clientX;
    didDragRef.current = false;
    setIsSnapping(false);
    setIsDragging(true);
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (dragStartRef.current === null) return;
    const delta = e.clientX - dragStartRef.current;
    if (Math.abs(delta) > 8) didDragRef.current = true;
    setDragX(delta);
  }

  function onPointerUp(e: PointerEvent<HTMLDivElement>) {
    if (dragStartRef.current === null) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
    const finalX = dragX;
    dragStartRef.current = null;

    if (finalX >= SWIPE_THRESHOLD) {
      commitGrade(true);
    } else if (finalX <= -SWIPE_THRESHOLD) {
      commitGrade(false);
    } else {
      setIsSnapping(true);
      setDragX(0);
    }
  }

  if (!deck.length) {
    return (
      <div className="fc-viewport-lock">
        <div className="fc-shell-inner">
          <div className="fc-header">
            <button className="fc-icon-btn" onClick={onBack} aria-label="Kembali">
              <ArrowLeft size={18} />
            </button>
            <div className="fc-title-wrap">
              <strong>{title}</strong>
              <span>0 / 0</span>
            </div>
            <div style={{ width: 40 }} />
          </div>
          <div className="fc-empty">
            <p className="muted">Belum ada kartu pada sesi ini.</p>
            <button className="hm-btn-primary" onClick={onBack}>Kembali ke Pilihan Dek</button>
          </div>
        </div>
      </div>
    );
  }

  if (finished) {
    const total = deck.length;
    const accuracy = total ? Math.round((gotItCount / total) * 100) : 0;
    const avgPerCard = total ? (elapsedSec / total).toFixed(1) : '0.0';
    const missedItems = reviewed.filter((r) => !r.gotIt).map((r) => r.item);

    return (
      <div className="fc-result-scroll">
        <div className="fc-result-view res-view">
          <div className="res-top">
            <button className="fc-icon-btn" onClick={onBack} aria-label="Kembali">
              <ArrowLeft size={18} />
            </button>
            <span className="res-top-meta">{categoryLabel} · {title}</span>
          </div>

          <section className="res-card">
            <div className="res-score-row">
              <div className="res-score-main">
                <span className="res-eyebrow">Ringkasan Flashcard</span>
                <div className="res-score-num">
                  <strong>{gotItCount}</strong>
                  <span>/ {total}</span>
                </div>
              </div>
              <span className="res-score-pct">{accuracy}%</span>
            </div>

            <div className="res-bar" aria-hidden="true">
              <span style={{ width: `${accuracy}%` }} />
            </div>

            <div className="res-metrics-strip">
              <div className="res-metric-item">
                <span className="res-metric-label">Hafal</span>
                <strong className="res-metric-val good">{gotItCount}</strong>
              </div>
              <div className="res-metric-item">
                <span className="res-metric-label">Belum</span>
                <strong className="res-metric-val bad">{missedCount}</strong>
              </div>
              <div className="res-metric-item">
                <span className="res-metric-label">Durasi</span>
                <strong className="res-metric-val">{elapsedSec}s <small>({avgPerCard}s/kartu)</small></strong>
              </div>
            </div>
          </section>

          <section className="res-list-card">
            <div className="res-list-head">
              <span>Ringkasan Kartu</span>
              <span>{reviewed.length} / {total}</span>
            </div>
            <div className="res-list-body">
              {reviewed.map(({ item, gotIt }, idx) => (
                <div key={`${item.id}-${idx}`} className="res-list-row">
                  <div className="res-row-left">
                    <span className={`fc-dot ${gotIt ? 'green' : 'red'}`} />
                    <strong className="jp-text">{item.type === 'kotoba' ? item.hiragana : item.kanji}</strong>
                  </div>
                  <span className="res-row-right">
                    {item.romaji} · {item.meaning}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <div className="res-actions">
            {missedCount > 0 && (
              <button
                className="hm-btn-primary res-primary-btn"
                onClick={() => resetSession(missedItems)}
              >
                <span>Ulangi {missedCount} kartu yang belum hafal</span>
                <ArrowRight size={16} />
              </button>
            )}
            <div className="res-sub-actions">
              <button className="fc-secondary-btn" onClick={() => resetSession(deck)}>
                <RotateCcw size={14} /> Ulangi Sesi Ini
              </button>
              <button className="fc-secondary-btn" onClick={() => resetSession(items)}>
                <Layers size={14} /> Semua Kartu ({items.length})
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isStarred = currentCard ? starredIds.includes(currentCard.id) : false;
  const progressPct = (index / deck.length) * 100;
  const isKotobaCard = currentCard.type === 'kotoba';
  const showWordOnKotoba = isKotobaCard && currentCard.kanji && currentCard.kanji !== currentCard.hiragana;

  const frontFace = isKotobaCard ? (
    <div className="fc-face-inner fc-text-fade" style={{ textAlign }}>
      <strong className="jp-text fc-main-word" style={{ fontSize: `${fontSize}px` }}>{currentCard.hiragana}</strong>
    </div>
  ) : (
    <div className="fc-face-inner fc-text-fade" style={{ textAlign }}>
      <strong className="jp-text fc-main-word" style={{ fontSize: `${fontSize}px` }}>{currentCard.kanji}</strong>
    </div>
  );

  const backFace = isKotobaCard ? (
    <div className="fc-face-inner" style={{ textAlign }}>
      {showWordOnKotoba && (
        <strong className="jp-text fc-main-word" style={{ fontSize: `${fontSize}px` }}>
          {currentCard.kanji}
        </strong>
      )}
      <strong className="fc-main-word" style={{ fontSize: `${fontSize}px` }}>{currentCard.meaning}</strong>
    </div>
  ) : (
    <div className="fc-face-inner" style={{ textAlign }}>
      <strong className="jp-text fc-main-word" style={{ fontSize: `${fontSize}px` }}>{currentCard.hiragana}</strong>
      <strong className="fc-main-word" style={{ fontSize: `${fontSize}px` }}>{currentCard.meaning}</strong>
    </div>
  );

  const hasDistinctKanji = Boolean(currentCard.kanji && currentCard.kanji !== currentCard.hiragana);

  const frontContent = swapped ? (
    <div className="fc-face-inner fc-text-fade" style={{ textAlign }}>
      <strong className="fc-main-word" style={{ fontSize: `${fontSize}px` }}>{currentCard.meaning}</strong>
    </div>
  ) : (
    frontFace
  );

  const backContent = swapped ? (
    <div className="fc-face-inner" style={{ textAlign }}>
      {hasDistinctKanji && (
        <strong className="jp-text fc-main-word" style={{ fontSize: `${fontSize}px` }}>
          {currentCard.kanji}
        </strong>
      )}
      <strong className="jp-text fc-main-word" style={{ fontSize: `${fontSize}px` }}>
        {currentCard.hiragana}
      </strong>
    </div>
  ) : (
    backFace
  );

  const clampedRot = Math.max(-5, Math.min(5, dragX * 0.015));
  const dragY = Math.min(8, Math.abs(dragX) * 0.02);

  const dragTransform =
    flyOutDir === 'right'
      ? 'translate3d(115%, 10px, 0) rotate(12deg)'
      : flyOutDir === 'left'
        ? 'translate3d(-115%, 10px, 0) rotate(-12deg)'
        : `translate3d(${dragX.toFixed(1)}px, ${dragY.toFixed(1)}px, 0) rotate(${clampedRot.toFixed(2)}deg)`;

  const dragStateClass = flyOutDir
    ? 'is-flying'
    : isDragging
      ? 'is-dragging'
      : isSnapping
        ? 'is-snapping'
        : '';

  const dragProgress = flyOutDir
    ? 1
    : Math.min(Math.abs(dragX) / SWIPE_THRESHOLD, 1);
  const tintSide = flyOutDir ?? (dragX > 0 ? 'right' : dragX < 0 ? 'left' : null);
  const rightTintOpacity = tintSide === 'right' ? dragProgress : 0;
  const leftTintOpacity = tintSide === 'left' ? dragProgress : 0;

  const cardQuickTools = (
    <>
      <span
        className="fc-tint-overlay right"
        style={{ opacity: rightTintOpacity }}
        aria-hidden="true"
      />
      <span
        className="fc-tint-overlay left"
        style={{ opacity: leftTintOpacity }}
        aria-hidden="true"
      />
      <button
        type="button"
        className={`fc-card-star ${isStarred ? 'active' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          onToggleStar(currentCard.id);
        }}
        title="Tandai Kata Sulit (S)"
        aria-label="Tandai Kata Sulit"
      >
        <Star size={16} fill={isStarred ? 'currentColor' : 'none'} />
      </button>
    </>
  );

  const hasNext1 = index + 1 < deck.length;
  const hasNext2 = index + 2 < deck.length;

  return (
    <div
      className="fc-viewport-lock"
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <div className="fc-shell-inner">
        {/* Zone 1: Header + Progress Bar */}
        <div className="fc-top-zone">
          <div className="fc-header">
            <button className="fc-icon-btn" onClick={onBack} aria-label="Kembali ke Pilihan Dek">
              <ArrowLeft size={18} />
            </button>

            <div className="fc-title-wrap">
              <strong>{title}</strong>
              <span>{index + 1} / {deck.length}</span>
            </div>

            <div className="fc-header-right">
              <button
                className="fc-icon-btn"
                onClick={() => currentCard && speakJapanese(currentCard.type === 'kotoba' ? currentCard.hiragana : currentCard.kanji)}
                title="Putar Audio (R)"
                aria-label="Putar Audio"
              >
                <Volume2 size={18} />
              </button>
              <div className="fc-menu-wrap">
                <button
                  className="fc-icon-btn"
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-label="Menu opsi"
                >
                  <MoreVertical size={18} />
                </button>
                {menuOpen && (
                  <div className="fc-popover">
                    <div className="fc-pop-section">
                      <span className="fc-pop-label">Perataan teks</span>
                      <div className="fc-align-group">
                        <button className={textAlign === 'left' ? 'active' : ''} onClick={() => setTextAlign('left')}><AlignLeft size={14} /></button>
                        <button className={textAlign === 'center' ? 'active' : ''} onClick={() => setTextAlign('center')}><AlignCenter size={14} /></button>
                        <button className={textAlign === 'right' ? 'active' : ''} onClick={() => setTextAlign('right')}><AlignRight size={14} /></button>
                      </div>
                    </div>

                    <div className="fc-pop-section">
                      <div className="fc-pop-row-between">
                        <span className="fc-pop-label">Ukuran huruf</span>
                        <span className="fc-pop-value">{fontSize}px</span>
                      </div>
                      <input
                        type="range"
                        min={28}
                        max={64}
                        value={fontSize}
                        onChange={(e) => setFontSize(Number(e.target.value))}
                        className="fc-slider"
                      />
                    </div>

                    <div className="fc-pop-divider" />

                    <button className="fc-pop-item" onClick={() => { resetSession(deck); setMenuOpen(false); }}>
                      <RotateCcw size={14} /> Ulang dari awal
                    </button>
                    <button className="fc-pop-item" onClick={shuffleSession}>
                      <Shuffle size={14} /> Acak urutan kartu
                    </button>
                    <button className="fc-pop-item" onClick={() => { setSwapped((s) => !s); setFlipped(false); setMenuOpen(false); }}>
                      <ArrowLeftRight size={14} /> Tukar sisi depan/belakang
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="fc-progress-track">
            <div className="fc-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        {/* Zone 2: Flexible Center Card Stage */}
        <div className="fc-stage-zone">
          <div className="fc-deck-box">
            {/* Empty solid under-stack shells (zero text, no bleed) */}
            {hasNext2 && (
              <div className={`fc-under-shell shell-2 ${flyOutDir ? 'promoting' : ''}`} aria-hidden="true" />
            )}
            {hasNext1 && (
              <div className={`fc-under-shell shell-1 ${flyOutDir ? 'promoting' : ''}`} aria-hidden="true" />
            )}

            {/* Outer drag/tilt/fly-out layer — unique key per card prevents fly-back DOM recycling */}
            <div
              key={`${index}-${currentCard.id}`}
              className={`fc-drag-layer ${dragStateClass}`}
              style={{ transform: dragTransform }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onClick={() => {
                if (!didDragRef.current && flyOutDir === null) setFlipped((f) => !f);
              }}
            >
              {/* Inner 3D flip layer with strict backface culling */}
              <div className={`fc-flip-inner ${flipped ? 'is-flipped' : ''}`}>
                <div className="fc-face-solid fc-front-solid">
                  {cardQuickTools}
                  {frontContent}
                </div>
                <div className="fc-face-solid fc-back-solid">
                  {cardQuickTools}
                  {backContent}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Zone 3: Bottom Action Bar + Keyboard Hints */}
        <div className="fc-bottom-zone">
          <div className="fc-bottom-bar">
            <button className="fc-nav-btn" onClick={() => moveCard(-1)} disabled={index === 0 || flyOutDir !== null} aria-label="Sebelumnya">
              <ChevronLeft size={18} />
            </button>

            <button className="fc-grade-btn missed" onClick={() => commitGrade(false)} disabled={flyOutDir !== null}>
              <X size={16} />
              <span>Belum</span>
              <strong>{missedCount}</strong>
            </button>

            <button className="fc-grade-btn gotit" onClick={() => commitGrade(true)} disabled={flyOutDir !== null}>
              <Check size={16} />
              <span>Hafal</span>
              <strong>{gotItCount}</strong>
            </button>

            <button className="fc-nav-btn" onClick={() => moveCard(1)} disabled={index >= deck.length - 1 || flyOutDir !== null} aria-label="Berikutnya">
              <ChevronRight size={18} />
            </button>
          </div>

          <div className="fc-key-hints" aria-hidden="true">
            <span><kbd>Space</kbd> Balik</span>
            <span>·</span>
            <span><kbd>←</kbd> Belum</span>
            <span>·</span>
            <span><kbd>→</kbd> Hafal</span>
            <span>·</span>
            <span><kbd>R</kbd> Suara</span>
            <span>·</span>
            <span><kbd>S</kbd> Bintang</span>
          </div>
        </div>
      </div>
    </div>
  );
}
