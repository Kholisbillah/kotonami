import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
import { LimeBuddy, PLAYFUL_SPRING, SNAPPY_SPRING } from '@/components/PlayfulArt';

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
  const [audioPulse, setAudioPulse] = useState(0);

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
    setAudioPulse((n) => n + 1);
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

  const shellClass =
    'w-full h-[100dvh] max-h-[100dvh] bg-canvas text-ink-primary flex flex-col overflow-hidden overscroll-none outline-none pt-[env(safe-area-inset-top)]';

  if (!deck.length) {
    return (
      <div className={shellClass}>
        <div className="px-5 pt-4 pt-safe pb-3 flex items-center justify-between">
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            className="w-10 h-10 rounded-2xl bg-[#F2F3F6] dark:bg-[#1D212B] text-ink dark:text-white flex items-center justify-center"
            onClick={onBack}
            aria-label="Kembali"
          >
            <ArrowLeft size={18} />
          </motion.button>
          <div className="text-center">
            <strong className="font-display text-sm font-bold text-ink dark:text-white block">{title}</strong>
            <span className="text-[11px] font-semibold text-ink/50 dark:text-slate-400">0 / 0</span>
          </div>
          <div className="w-10" />
        </div>
        <div className="flex-1 flex flex-col items-center justify-center px-6 text-center gap-4">
          <LimeBuddy className="w-28 h-24" />
          <p className="text-sm font-semibold text-ink/60 dark:text-slate-400">Belum ada kartu pada sesi ini.</p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            className="h-11 px-6 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink text-xs font-bold"
            onClick={onBack}
          >
            Kembali ke Pilihan Dek
          </motion.button>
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
      <div className={shellClass}>
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={PLAYFUL_SPRING}
          className="w-full flex-1 min-h-0 px-4 sm:px-6 lg:px-8 pt-3 pb-4 pb-safe flex flex-col gap-3 md:gap-4 overflow-hidden"
        >
          {/* Top Bar */}
          <div className="flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                className="w-10 h-10 rounded-control bg-surface hover:bg-surface-hover text-ink-primary flex items-center justify-center shrink-0 transition-colors"
                onClick={onBack}
                aria-label="Kembali"
              >
                <ArrowLeft size={18} />
              </motion.button>
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink-muted leading-none mb-0.5">{categoryLabel}</p>
                <strong className="font-display text-sm md:text-base font-bold text-ink-primary block truncate">
                  {title}
                </strong>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full bg-limepop text-ink font-display text-xs font-bold tabular-nums shrink-0">
              {accuracy}% Selesai
            </span>
          </div>

          {/* Main Locked Viewport Content: 3-zone vertical on Mobile, 2-col on Desktop */}
          <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-3 md:gap-4 overflow-hidden">
            {/* Left / Top: Celebration Score Card + Desktop Actions */}
            <div className="shrink-0 lg:col-span-5 flex flex-col justify-between gap-3 md:gap-4">
              <section className="relative overflow-hidden rounded-card bg-limepop text-ink p-4 md:p-5">
                <div className="relative z-10">
                  <span className="text-xs font-semibold text-ink/65">Ringkasan Flashcard</span>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1.5 tabular-nums">
                      <strong className="font-display text-3xl md:text-4xl font-bold leading-none">{gotItCount}</strong>
                      <span className="text-sm md:text-base font-bold opacity-60">/ {total}</span>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-ink text-limepop font-display text-sm md:text-base font-bold tabular-nums">
                      {accuracy}%
                    </span>
                  </div>

                  <div className="mt-3 h-2 w-full rounded-full bg-ink/15 overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: accuracy / 100 }}
                      transition={PLAYFUL_SPRING}
                      className="h-full w-full origin-left rounded-full bg-ink"
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2.5">
                    <div className="rounded-tile bg-white/80 px-3 py-2">
                      <span className="block text-[11px] font-semibold text-ink/60">Hafal</span>
                      <strong className="font-display text-base font-bold text-emerald-700 tabular-nums">
                        {gotItCount}
                      </strong>
                    </div>
                    <div className="rounded-tile bg-white/80 px-3 py-2">
                      <span className="block text-[11px] font-semibold text-ink/60">Belum</span>
                      <strong className="font-display text-base font-bold text-rose-600 tabular-nums">
                        {missedCount}
                      </strong>
                    </div>
                    <div className="rounded-tile bg-white/80 px-3 py-2">
                      <span className="block text-[11px] font-semibold text-ink/60">Durasi</span>
                      <strong className="font-display text-sm font-bold text-ink tabular-nums">
                        {elapsedSec}s <small className="font-sans text-[11px] opacity-65">({avgPerCard}s)</small>
                      </strong>
                    </div>
                  </div>
                </div>
                <div className="pointer-events-none absolute -right-2 -top-2 opacity-30">
                  <LimeBuddy className="w-24 h-20" />
                </div>
              </section>

              {/* Desktop Actions (Visible lg+) */}
              <div className="hidden lg:flex flex-col gap-2.5">
                {missedCount > 0 && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    className="w-full h-12 px-5 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink font-display font-bold text-sm flex items-center justify-center gap-2"
                    onClick={() => resetSession(missedItems)}
                  >
                    <span>Ulangi {missedCount} kartu yang belum hafal</span>
                    <ArrowRight size={16} />
                  </motion.button>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    className="h-11 px-4 rounded-full bg-surface hover:bg-surface-hover text-ink-primary text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    onClick={() => resetSession(deck)}
                  >
                    <RotateCcw size={14} /> Ulangi Sesi
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    className="h-11 px-4 rounded-full bg-surface hover:bg-surface-hover text-ink-primary text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    onClick={() => resetSession(items)}
                  >
                    <Layers size={14} /> Semua ({items.length})
                  </motion.button>
                </div>
              </div>
            </div>

            {/* Right / Middle: Flex-1 Reviewed Cards Container (Internal Scroll Only) */}
            <section className="flex-1 min-h-0 lg:col-span-7 rounded-card bg-tile p-4 flex flex-col overflow-hidden">
              <div className="flex items-center justify-between text-xs font-bold text-ink-muted mb-2.5 shrink-0">
                <span>Ringkasan Kartu</span>
                <span className="tabular-nums">
                  {reviewed.length} / {total}
                </span>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                {reviewed.map(({ item, gotIt }, idx) => (
                  <div
                    key={`${item.id}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-tile bg-elevated px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-2.5 h-2.5 rounded-full shrink-0 ${gotIt ? 'bg-emerald-500' : 'bg-rose-500'}`}
                      />
                      <strong className="jp-text text-sm font-bold text-ink-primary truncate">
                        {item.type === 'kotoba' ? item.hiragana : item.kanji}
                      </strong>
                    </div>
                    <span className="text-xs font-medium text-ink-muted truncate text-right">
                      {item.romaji} · {item.meaning}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Mobile Bottom Actions (Pinned, < lg) */}
          <div className="lg:hidden space-y-2 shrink-0">
            {missedCount > 0 && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                className="w-full h-11 px-5 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink font-display font-bold text-xs flex items-center justify-center gap-2"
                onClick={() => resetSession(missedItems)}
              >
                <span>Ulangi {missedCount} kartu belum hafal</span>
                <ArrowRight size={15} />
              </motion.button>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                className="h-10 px-3 rounded-full bg-surface text-ink-primary text-xs font-bold inline-flex items-center justify-center gap-1.5"
                onClick={() => resetSession(deck)}
              >
                <RotateCcw size={14} /> Ulangi Sesi
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                className="h-10 px-3 rounded-full bg-surface text-ink-primary text-xs font-bold inline-flex items-center justify-center gap-1.5"
                onClick={() => resetSession(items)}
              >
                <Layers size={14} /> Semua ({items.length})
              </motion.button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  const isStarred = currentCard ? starredIds.includes(currentCard.id) : false;
  const progressPct = (index / deck.length) * 100;
  const isKotobaCard = currentCard.type === 'kotoba';
  const showWordOnKotoba = isKotobaCard && currentCard.kanji && currentCard.kanji !== currentCard.hiragana;

  const frontFace = isKotobaCard ? (
    <div className="w-full px-6 flex flex-col gap-2" style={{ textAlign }}>
      <strong className="jp-text font-bold text-ink dark:text-white leading-tight break-words" style={{ fontSize: `${fontSize}px` }}>
        {currentCard.hiragana}
      </strong>
    </div>
  ) : (
    <div className="w-full px-6 flex flex-col gap-2" style={{ textAlign }}>
      <strong className="jp-text font-bold text-ink dark:text-white leading-tight break-words" style={{ fontSize: `${fontSize}px` }}>
        {currentCard.kanji}
      </strong>
    </div>
  );

  const backFace = isKotobaCard ? (
    <div className="w-full px-6 flex flex-col gap-3" style={{ textAlign }}>
      {showWordOnKotoba && (
        <strong className="jp-text font-bold text-ink dark:text-white leading-tight break-words" style={{ fontSize: `${fontSize}px` }}>
          {currentCard.kanji}
        </strong>
      )}
      <strong className="font-display font-bold text-ink dark:text-limepop leading-snug break-words" style={{ fontSize: `${Math.min(fontSize, 36)}px` }}>
        {currentCard.meaning}
      </strong>
    </div>
  ) : (
    <div className="w-full px-6 flex flex-col gap-3" style={{ textAlign }}>
      <strong className="jp-text font-bold text-ink dark:text-white leading-tight break-words" style={{ fontSize: `${Math.min(fontSize, 40)}px` }}>
        {currentCard.hiragana}
      </strong>
      <strong className="font-display font-bold text-ink/80 dark:text-limepop leading-snug break-words" style={{ fontSize: `${Math.min(fontSize, 32)}px` }}>
        {currentCard.meaning}
      </strong>
    </div>
  );

  const hasDistinctKanji = Boolean(currentCard.kanji && currentCard.kanji !== currentCard.hiragana);

  const frontContent = swapped ? (
    <div className="w-full px-6 flex flex-col gap-2" style={{ textAlign }}>
      <strong className="font-display font-bold text-ink dark:text-white leading-snug break-words" style={{ fontSize: `${Math.min(fontSize, 38)}px` }}>
        {currentCard.meaning}
      </strong>
    </div>
  ) : (
    frontFace
  );

  const backContent = swapped ? (
    <div className="w-full px-6 flex flex-col gap-3" style={{ textAlign }}>
      {hasDistinctKanji && (
        <strong className="jp-text font-bold text-ink dark:text-white leading-tight break-words" style={{ fontSize: `${fontSize}px` }}>
          {currentCard.kanji}
        </strong>
      )}
      <strong className="jp-text font-bold text-ink/80 dark:text-limepop leading-tight break-words" style={{ fontSize: `${Math.min(fontSize, 38)}px` }}>
        {currentCard.hiragana}
      </strong>
    </div>
  ) : (
    backFace
  );

  const clampedRot = Math.max(-7, Math.min(7, dragX * 0.02));
  const dragY = Math.min(10, Math.abs(dragX) * 0.025);

  const dragTransform =
    flyOutDir === 'right'
      ? 'translate3d(125%, 14px, 0) rotate(14deg)'
      : flyOutDir === 'left'
        ? 'translate3d(-125%, 14px, 0) rotate(-14deg)'
        : `translate3d(${dragX.toFixed(1)}px, ${dragY.toFixed(1)}px, 0) rotate(${clampedRot.toFixed(2)}deg)`;

  const dragProgress = flyOutDir ? 1 : Math.min(Math.abs(dragX) / SWIPE_THRESHOLD, 1);
  const tintSide = flyOutDir ?? (dragX > 0 ? 'right' : dragX < 0 ? 'left' : null);
  const rightTintOpacity = tintSide === 'right' ? dragProgress : 0;
  const leftTintOpacity = tintSide === 'left' ? dragProgress : 0;

  const cardQuickTools = (
    <>
      {/* Playful Swipe Stamps */}
      <div
        className="pointer-events-none absolute inset-0 rounded-[32px] bg-limepop/25 transition-opacity duration-75"
        style={{ opacity: rightTintOpacity }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute top-5 left-5 px-3.5 py-1.5 rounded-full bg-limepop text-ink font-display text-xs font-bold shadow-sm flex items-center gap-1"
        style={{
          opacity: rightTintOpacity,
          transform: `scale(${0.8 + rightTintOpacity * 0.2}) rotate(-6deg)`,
        }}
        aria-hidden="true"
      >
        <Check size={14} strokeWidth={3} /> Hafal!
      </div>

      <div
        className="pointer-events-none absolute inset-0 rounded-[32px] bg-orchid/25 transition-opacity duration-75"
        style={{ opacity: leftTintOpacity }}
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute top-5 right-14 px-3.5 py-1.5 rounded-full bg-orchid text-ink font-display text-xs font-bold shadow-sm flex items-center gap-1"
        style={{
          opacity: leftTintOpacity,
          transform: `scale(${0.8 + leftTintOpacity * 0.2}) rotate(6deg)`,
        }}
        aria-hidden="true"
      >
        <X size={14} strokeWidth={3} /> Belum
      </div>

      {/* Star Toggle Button */}
      <motion.button
        type="button"
        whileTap={{ scale: 0.84 }}
        className={`absolute top-4 right-4 z-10 w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
          isStarred
            ? 'bg-amber-400/20 text-amber-500'
            : 'bg-[#F2F3F6] dark:bg-[#2A2F3D] text-ink/40 dark:text-slate-400 hover:text-amber-500'
        }`}
        onClick={(e) => {
          e.stopPropagation();
          onToggleStar(currentCard.id);
        }}
        title="Tandai Kata Sulit (S)"
        aria-label="Tandai Kata Sulit"
      >
        <motion.span
          key={isStarred ? 'starred' : 'unstarred'}
          initial={{ scale: 0.7, rotate: -25 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={PLAYFUL_SPRING}
        >
          <Star size={18} fill={isStarred ? 'currentColor' : 'none'} />
        </motion.span>
      </motion.button>

      {/* Subtle tap-to-flip hint */}
      <span className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 text-[11px] font-semibold text-ink/30 dark:text-slate-500">
        {flipped ? 'Sisi Jawaban' : 'Tap untuk balik'}
      </span>
    </>
  );

  const hasNext1 = index + 1 < deck.length;
  const hasNext2 = index + 2 < deck.length;

  return (
    <div className={shellClass} ref={containerRef} tabIndex={0} onKeyDown={handleKeyDown}>
      {/* Zone 1: Header + Progress Bar */}
      <div className="w-full px-4 sm:px-6 lg:px-8 pt-3 pb-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            className="w-10 h-10 rounded-2xl bg-[#F2F3F6] dark:bg-[#1D212B] text-ink dark:text-white flex items-center justify-center shrink-0"
            onClick={onBack}
            aria-label="Kembali ke Pilihan Dek"
          >
            <ArrowLeft size={18} />
          </motion.button>

          <div className="text-center min-w-0 flex-1">
            <strong className="font-display text-sm font-bold text-ink dark:text-white block truncate">{title}</strong>
            <span className="text-[11px] font-bold text-ink/50 dark:text-slate-400 tabular-nums">
              {index + 1} / {deck.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              animate={audioPulse > 0 ? { scale: [1, 1.15, 1] } : undefined}
              key={`tts-${audioPulse}`}
              transition={SNAPPY_SPRING}
              className="w-10 h-10 rounded-2xl bg-[#F2F3F6] dark:bg-[#1D212B] text-ink dark:text-white flex items-center justify-center"
              onClick={() => currentCard && speakJapanese(currentCard.type === 'kotoba' ? currentCard.hiragana : currentCard.kanji)}
              title="Putar Audio (R)"
              aria-label="Putar Audio"
            >
              <Volume2 size={18} />
            </motion.button>

            <div className="relative">
              <motion.button
                type="button"
                whileTap={{ scale: 0.9 }}
                className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-colors ${
                  menuOpen
                    ? 'bg-ink text-white dark:bg-limepop dark:text-ink'
                    : 'bg-[#F2F3F6] dark:bg-[#1D212B] text-ink dark:text-white'
                }`}
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="Menu opsi"
              >
                <MoreVertical size={18} />
              </motion.button>

              <AnimatePresence>
                {menuOpen && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.9, y: -8 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: -8 }}
                    transition={SNAPPY_SPRING}
                    style={{ transformOrigin: 'top right' }}
                    className="absolute right-0 mt-2 w-60 rounded-[24px] bg-white dark:bg-[#1C2029] shadow-2xl border border-black/10 dark:border-white/10 p-3.5 z-40 space-y-3"
                  >
                    <div>
                      <span className="block text-xs font-semibold text-ink-muted mb-1.5">
                        Perataan teks
                      </span>
                      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#F2F3F6] dark:bg-[#252A36]">
                        {(
                          [
                            ['left', AlignLeft],
                            ['center', AlignCenter],
                            ['right', AlignRight],
                          ] as const
                        ).map(([align, Icon]) => (
                          <button
                            key={align}
                            type="button"
                            onClick={() => setTextAlign(align)}
                            className={`h-8 rounded-lg flex items-center justify-center transition-colors ${
                              textAlign === align
                                ? 'bg-ink text-white dark:bg-limepop dark:text-ink'
                                : 'text-ink/60 dark:text-slate-400'
                            }`}
                          >
                            <Icon size={14} />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-xs font-semibold text-ink-muted mb-1.5">
                        <span>Ukuran huruf</span>
                        <span className="tabular-nums text-ink-primary">{fontSize}px</span>
                      </div>
                      <input
                        type="range"
                        min={28}
                        max={64}
                        value={fontSize}
                        onChange={(e) => setFontSize(Number(e.target.value))}
                        className="ktn-slider"
                      />
                    </div>

                    <div className="h-px bg-black/10 dark:bg-white/10" />

                    <div className="space-y-1">
                      <button
                        type="button"
                        className="w-full h-9 px-2.5 rounded-xl text-xs font-bold text-ink dark:text-slate-200 hover:bg-[#F2F3F6] dark:hover:bg-[#252A36] flex items-center gap-2"
                        onClick={() => {
                          resetSession(deck);
                          setMenuOpen(false);
                        }}
                      >
                        <RotateCcw size={14} /> Ulang dari awal
                      </button>
                      <button
                        type="button"
                        className="w-full h-9 px-2.5 rounded-xl text-xs font-bold text-ink dark:text-slate-200 hover:bg-[#F2F3F6] dark:hover:bg-[#252A36] flex items-center gap-2"
                        onClick={shuffleSession}
                      >
                        <Shuffle size={14} /> Acak urutan kartu
                      </button>
                      <button
                        type="button"
                        className="w-full h-9 px-2.5 rounded-xl text-xs font-bold text-ink dark:text-slate-200 hover:bg-[#F2F3F6] dark:hover:bg-[#252A36] flex items-center gap-2"
                        onClick={() => {
                          setSwapped((s) => !s);
                          setFlipped(false);
                          setMenuOpen(false);
                        }}
                      >
                        <ArrowLeftRight size={14} /> Tukar sisi depan/belakang
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Playful Progress Bar */}
        <div className="mt-3 h-2 w-full rounded-full bg-surface overflow-hidden">
          <motion.div
            animate={{ scaleX: progressPct / 100 }}
            transition={PLAYFUL_SPRING}
            className="h-full w-full origin-left rounded-full bg-limepop"
          />
        </div>
      </div>

      {/* Zone 2: Flexible Center Card Stage */}
      <div className="flex-1 flex items-center justify-center px-5 md:px-8 py-4 min-h-0">
        <div className="relative w-full max-w-[560px] h-full max-h-[420px] md:max-h-[460px] fc-perspective">
          {/* Under-stack playful pastel shells */}
          {hasNext2 && (
            <div
              aria-hidden="true"
              className={`absolute inset-0 rounded-[32px] bg-periwinkle/65 dark:bg-periwinkle/20 transition-transform duration-300 ease-out ${
                flyOutDir ? 'translate-y-2.5 scale-[0.95]' : 'translate-y-5 scale-[0.9]'
              }`}
            />
          )}
          {hasNext1 && (
            <div
              aria-hidden="true"
              className={`absolute inset-0 rounded-[32px] bg-limepop/75 dark:bg-limepop/25 transition-transform duration-300 ease-out ${
                flyOutDir ? 'translate-y-0 scale-100' : 'translate-y-2.5 scale-[0.95]'
              }`}
            />
          )}

          {/* Outer drag/tilt/fly-out layer */}
          <div
            key={`${index}-${currentCard.id}`}
            style={{
              transform: dragTransform,
              transition: isDragging
                ? 'none'
                : flyOutDir
                  ? 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
                  : isSnapping
                    ? 'transform 340ms cubic-bezier(0.34, 1.56, 0.64, 1)'
                    : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onClick={() => {
              if (!didDragRef.current && flyOutDir === null) setFlipped((f) => !f);
            }}
            className="relative w-full h-full cursor-grab active:cursor-grabbing select-none touch-none"
          >
            {/* Inner 3D flip layer */}
            <div
              className={`relative w-full h-full fc-preserve-3d transition-transform duration-500 [transition-timing-function:cubic-bezier(0.22,1,0.36,1)] ${
                flipped ? 'fc-rotate-y-180' : ''
              }`}
            >
              {/* Front Face */}
              <div className="absolute inset-0 fc-backface-hidden rounded-[32px] bg-[#FAFAFC] dark:bg-[#1B1E27] border-2 border-black/[0.06] dark:border-white/[0.08] shadow-sm flex items-center justify-center overflow-hidden">
                {cardQuickTools}
                {frontContent}
              </div>

              {/* Back Face */}
              <div className="absolute inset-0 fc-backface-hidden fc-rotate-y-180 rounded-[32px] bg-cream/60 dark:bg-[#202431] border-2 border-limepop/80 dark:border-limepop/35 shadow-sm flex items-center justify-center overflow-hidden">
                {cardQuickTools}
                {backContent}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Zone 3: Thumb-Zone Bottom Action Bar */}
      <div className="w-full max-w-[560px] mx-auto px-4 sm:px-6 lg:px-8 pt-1 pb-4 md:pb-6 pb-safe shrink-0">
        <div className="flex items-center gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            className="w-11 h-12 rounded-2xl bg-[#F2F3F6] dark:bg-[#1D212B] text-ink dark:text-white flex items-center justify-center disabled:opacity-35 shrink-0"
            onClick={() => moveCard(-1)}
            disabled={index === 0 || flyOutDir !== null}
            aria-label="Sebelumnya"
          >
            <ChevronLeft size={20} />
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            className="flex-1 h-12 px-3 rounded-2xl bg-orchid text-ink font-display font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            onClick={() => commitGrade(false)}
            disabled={flyOutDir !== null}
          >
            <X size={16} strokeWidth={2.6} />
            <span>Belum</span>
            <strong className="px-1.5 py-0.5 rounded-full bg-white/70 text-[10px] tabular-nums">{missedCount}</strong>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            className="flex-1 h-12 px-3 rounded-2xl bg-limepop text-ink font-display font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
            onClick={() => commitGrade(true)}
            disabled={flyOutDir !== null}
          >
            <Check size={16} strokeWidth={2.6} />
            <span>Hafal</span>
            <strong className="px-1.5 py-0.5 rounded-full bg-white/70 text-[10px] tabular-nums">{gotItCount}</strong>
          </motion.button>

          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            className="w-11 h-12 rounded-2xl bg-[#F2F3F6] dark:bg-[#1D212B] text-ink dark:text-white flex items-center justify-center disabled:opacity-35 shrink-0"
            onClick={() => moveCard(1)}
            disabled={index >= deck.length - 1 || flyOutDir !== null}
            aria-label="Berikutnya"
          >
            <ChevronRight size={20} />
          </motion.button>
        </div>

        <div
          className="hidden sm:flex items-center justify-center gap-2.5 mt-3 text-[10px] font-semibold text-ink/40 dark:text-slate-500"
          aria-hidden="true"
        >
          <span>Space Balik</span>
          <span>·</span>
          <span>← Belum</span>
          <span>·</span>
          <span>→ Hafal</span>
          <span>·</span>
          <span>R Suara</span>
          <span>·</span>
          <span>S Bintang</span>
        </div>
      </div>
    </div>
  );
}
