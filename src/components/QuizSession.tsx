import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Lightbulb,
  RotateCcw,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import type { StudyItem } from '@/types/study';
import { getMeaningHintChar, isKanaMatch, isMeaningMatch, isRomajiMatch, romajiToHiragana } from '@/utils/kanaConverter';
import {
  buildChoiceOptions,
  buildQuizRoll,
  fisherYatesShuffle,
  type ConcreteAnswerType,
  type QuizConfig,
  type RollQuestionItem,
} from '@/utils/quizEngine';
import { recordStudyStreak, saveQuizBestScore } from '@/utils/storage';
import { HexBuddy, PLAYFUL_SPRING, SNAPPY_SPRING } from '@/components/PlayfulArt';

export interface QuizSessionProps {
  title: string;
  categoryLabel: string;
  scopeKey: string;
  items: StudyItem[];
  allItems: StudyItem[];
  config: QuizConfig;
  memorizedIds: string[];
  starredIds: string[];
  onToggleStar: (id: string) => void;
  onBack: () => void;
}

type QuizReviewedEntry = {
  question: RollQuestionItem;
  isCorrect: boolean;
  userAnswer: string;
  correctAnswer: string;
};

const TYPE_LABELS: Record<ConcreteAnswerType, string> = {
  choice: 'Pilihan Ganda',
  hiragana: 'Ketik Hiragana',
  romaji: 'Ketik Romaji',
  meaning: 'Ketik Arti',
};

const TYPE_PILL_COLORS: Record<ConcreteAnswerType, string> = {
  choice: 'bg-periwinkle text-ink',
  hiragana: 'bg-limepop text-ink',
  romaji: 'bg-orchid text-ink',
  meaning: 'bg-mintpop text-ink',
};

export function QuizSession({
  title,
  categoryLabel,
  scopeKey,
  items,
  allItems,
  config,
  memorizedIds,
  starredIds,
  onToggleStar,
  onBack,
}: QuizSessionProps) {
  const [roll, setRoll] = useState<RollQuestionItem[]>(() =>
    buildQuizRoll(items, config, memorizedIds, starredIds)
  );
  const [index, setIndex] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [typedInput, setTypedInput] = useState('');
  const [hintShown, setHintShown] = useState(false);
  const [wrongState, setWrongState] = useState<{
    userAnswer: string;
    correctAnswer: string;
  } | null>(null);
  const [isCorrectFlash, setIsCorrectFlash] = useState(false);
  const [reviewed, setReviewed] = useState<QuizReviewedEntry[]>([]);
  const [finished, setFinished] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [, setStreak] = useState(1);
  const [audioPulse, setAudioPulse] = useState(0);

  const startTimeRef = useRef<number>(Date.now());
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [viewportHeight, setViewportHeight] = useState<number | null>(() =>
    typeof window !== 'undefined' && window.visualViewport ? window.visualViewport.height : null
  );

  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    function syncHeight() {
      if (vv) setViewportHeight(vv.height);
    }
    syncHeight();
    vv.addEventListener('resize', syncHeight);
    vv.addEventListener('scroll', syncHeight);
    return () => {
      vv.removeEventListener('resize', syncHeight);
      vv.removeEventListener('scroll', syncHeight);
    };
  }, []);

  const currentQ = roll[index];

  useEffect(() => {
    if (currentQ && currentQ.answerType !== 'choice' && !wrongState && !finished) {
      inputRef.current?.focus();
    } else if (!wrongState && !finished) {
      containerRef.current?.focus();
    }
  }, [index, currentQ, wrongState, finished]);

  const options = useMemo(() => {
    if (!currentQ || currentQ.answerType !== 'choice') return [];
    return buildChoiceOptions(currentQ.item, currentQ.direction, allItems);
  }, [currentQ, allItems]);

  function speakJapanese(text: string) {
    setAudioPulse((n) => n + 1);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = 0.9;
    window.speechSynthesis.speak(utterance);
  }

  function advanceOrFinish(nextReviewed: QuizReviewedEntry[]) {
    if (index + 1 >= roll.length) {
      const secs = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
      const correctCount = nextReviewed.filter((r) => r.isCorrect).length;
      const score = roll.length ? Math.round((correctCount / roll.length) * 100) : 0;
      saveQuizBestScore(scopeKey, score);
      setElapsedSec(secs);
      setStreak(recordStudyStreak());
      setFinished(true);
    } else {
      setIndex((i) => i + 1);
      setSelectedIdx(null);
      setTypedInput('');
      setHintShown(false);
      setWrongState(null);
      setIsCorrectFlash(false);
    }
  }

  function restartRoll(nextRoll: RollQuestionItem[]) {
    setRoll(nextRoll);
    setIndex(0);
    setSelectedIdx(null);
    setTypedInput('');
    setHintShown(false);
    setWrongState(null);
    setIsCorrectFlash(false);
    setReviewed([]);
    setFinished(false);
    startTimeRef.current = Date.now();
  }

  function handleChoiceSelect(optIdx: number) {
    if (!currentQ || selectedIdx !== null || wrongState || isCorrectFlash || finished) return;
    const chosen = options[optIdx];
    if (!chosen) return;

    setSelectedIdx(optIdx);
    const correctOpt = options.find((o) => o.isCorrect);
    const entry: QuizReviewedEntry = {
      question: currentQ,
      isCorrect: chosen.isCorrect,
      userAnswer: chosen.label,
      correctAnswer: correctOpt?.label ?? '',
    };
    const nextReviewed = [...reviewed, entry];
    setReviewed(nextReviewed);

    if (chosen.isCorrect) {
      setIsCorrectFlash(true);
      window.setTimeout(() => advanceOrFinish(nextReviewed), 500);
    } else {
      speakJapanese(currentQ.item.type === 'kotoba' ? currentQ.item.hiragana : currentQ.item.kanji);
      setWrongState({
        userAnswer: chosen.label,
        correctAnswer: correctOpt?.label ?? '',
      });
    }
  }

  function handleTypedSubmit() {
    if (!currentQ || wrongState || isCorrectFlash || finished) return;
    const raw = typedInput.trim();
    if (!raw) return;

    const { item, answerType } = currentQ;
    let isCorrect = false;
    let expectedDisplay = '';

    if (answerType === 'hiragana') {
      isCorrect = isKanaMatch(raw, item.hiragana);
      expectedDisplay = item.hiragana;
    } else if (answerType === 'meaning') {
      isCorrect = isMeaningMatch(raw, item.meaning);
      expectedDisplay = item.meaning;
    } else {
      isCorrect = isRomajiMatch(raw, item.romaji);
      expectedDisplay = item.romaji;
    }

    const entry: QuizReviewedEntry = {
      question: currentQ,
      isCorrect,
      userAnswer: raw,
      correctAnswer: expectedDisplay,
    };
    const nextReviewed = [...reviewed, entry];
    setReviewed(nextReviewed);

    if (isCorrect) {
      setIsCorrectFlash(true);
      window.setTimeout(() => advanceOrFinish(nextReviewed), 500);
    } else {
      speakJapanese(item.type === 'kotoba' ? item.hiragana : item.kanji);
      setWrongState({
        userAnswer: raw,
        correctAnswer: expectedDisplay,
      });
    }
  }

  function handleHint() {
    if (!currentQ || hintShown || wrongState || isCorrectFlash) return;
    const firstChar =
      currentQ.answerType === 'hiragana'
        ? currentQ.item.hiragana.slice(0, 1)
        : currentQ.answerType === 'meaning'
          ? getMeaningHintChar(currentQ.item.meaning)
          : currentQ.item.romaji.split('/')[0].trim().slice(0, 1);
    setTypedInput(firstChar);
    setHintShown(true);
    inputRef.current?.focus();
  }

  useEffect(() => {
    if (!wrongState || finished) return;
    function onWindowKeyDown(e: KeyboardEvent) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        advanceOrFinish(reviewed);
      }
    }
    window.addEventListener('keydown', onWindowKeyDown);
    return () => window.removeEventListener('keydown', onWindowKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wrongState, finished, reviewed]);

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (finished) return;
    if (wrongState) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        advanceOrFinish(reviewed);
      }
      return;
    }
    if (currentQ?.answerType === 'choice') {
      const k = e.key.toLowerCase();
      if (k === '1' || k === 'a') handleChoiceSelect(0);
      else if (k === '2' || k === 'b') handleChoiceSelect(1);
      else if (k === '3' || k === 'c') handleChoiceSelect(2);
      else if (k === '4' || k === 'd') handleChoiceSelect(3);
    }
    if (e.key.toLowerCase() === 'r' && currentQ && (e.target as HTMLElement)?.tagName !== 'INPUT') {
      e.preventDefault();
      speakJapanese(currentQ.item.type === 'kotoba' ? currentQ.item.hiragana : currentQ.item.kanji);
    }
  }

  const shellClass =
    'w-full h-[100dvh] max-h-[100dvh] bg-canvas text-ink-primary flex flex-col overflow-hidden overscroll-none outline-none pt-[env(safe-area-inset-top)]';

  if (!roll.length) {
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
          <HexBuddy className="w-28 h-24" />
          <p className="text-sm font-semibold text-ink/60 dark:text-slate-400">
            Tidak ada kata yang cocok dengan filter sumber kata yang dipilih.
          </p>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            className="h-11 px-6 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink text-xs font-bold"
            onClick={onBack}
          >
            Kembali ke Lobby Quiz
          </motion.button>
        </div>
      </div>
    );
  }

  if (finished) {
    const total = roll.length;
    const correctCount = reviewed.filter((r) => r.isCorrect).length;
    const wrongEntries = reviewed.filter((r) => !r.isCorrect);
    const wrongCount = wrongEntries.length;
    const accuracy = total ? Math.round((correctCount / total) * 100) : 0;

    const typeStats = (['choice', 'meaning', 'hiragana', 'romaji'] as ConcreteAnswerType[])
      .map((t) => {
        const subset = reviewed.filter((r) => r.question.answerType === t);
        if (!subset.length) return null;
        const ok = subset.filter((r) => r.isCorrect).length;
        return { type: t, label: TYPE_LABELS[t], ok, total: subset.length, pct: Math.round((ok / subset.length) * 100) };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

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
            <span className="px-3 py-1 rounded-full bg-periwinkle text-ink font-display text-xs font-bold tabular-nums shrink-0">
              {accuracy}% Skor
            </span>
          </div>

          {/* Main Locked Viewport Content: 3-zone vertical on Mobile, 2-col on Desktop */}
          <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 gap-3 md:gap-4 overflow-hidden">
            {/* Left / Top: Score Card + Desktop Actions */}
            <div className="shrink-0 lg:col-span-5 flex flex-col justify-between gap-3 md:gap-4">
              <section className="relative overflow-hidden rounded-card bg-periwinkle text-ink p-4 md:p-5">
                <div className="relative z-10">
                  <span className="text-xs font-semibold text-ink/65">Hasil Quiz</span>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1.5 tabular-nums">
                      <strong className="font-display text-3xl md:text-4xl font-bold leading-none">
                        {correctCount}
                      </strong>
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
                      <span className="block text-[11px] font-semibold text-ink/60">Benar</span>
                      <strong className="font-display text-base font-bold text-emerald-700 tabular-nums">
                        {correctCount}
                      </strong>
                    </div>
                    <div className="rounded-tile bg-white/80 px-3 py-2">
                      <span className="block text-[11px] font-semibold text-ink/60">Salah</span>
                      <strong className="font-display text-base font-bold text-rose-600 tabular-nums">
                        {wrongCount}
                      </strong>
                    </div>
                    <div className="rounded-tile bg-white/80 px-3 py-2">
                      <span className="block text-[11px] font-semibold text-ink/60">Durasi</span>
                      <strong className="font-display text-base font-bold text-ink tabular-nums">
                        {elapsedSec}s
                      </strong>
                    </div>
                  </div>

                  {typeStats.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {typeStats.map((st) => (
                        <span
                          key={st.type}
                          className="px-2.5 py-0.5 rounded-full bg-white/80 text-ink text-[11px] font-bold tabular-nums"
                        >
                          {st.label}: {st.ok}/{st.total} ({st.pct}%)
                        </span>
                      ))}
                    </div>
                  )}
                </div>
                <div className="pointer-events-none absolute -right-2 -top-2 opacity-30">
                  <HexBuddy className="w-24 h-20" />
                </div>
              </section>

              {/* Desktop Actions (lg+) */}
              <div className="hidden lg:flex flex-col gap-2.5">
                {wrongCount > 0 && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    className="w-full h-12 px-5 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink font-display font-bold text-sm flex items-center justify-center gap-2"
                    onClick={() => restartRoll(fisherYatesShuffle(wrongEntries.map((w) => w.question)))}
                  >
                    <span>Ulangi {wrongCount} Soal Salah</span>
                    <ArrowRight size={16} />
                  </motion.button>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    className="h-11 px-4 rounded-full bg-surface hover:bg-surface-hover text-ink-primary text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                    onClick={() => restartRoll(buildQuizRoll(items, config, memorizedIds, starredIds))}
                  >
                    <RotateCcw size={14} /> Roll Ulang
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    className="h-11 px-4 rounded-full bg-surface hover:bg-surface-hover text-ink-primary text-xs font-bold inline-flex items-center justify-center transition-colors"
                    onClick={onBack}
                  >
                    Lobby Quiz
                  </motion.button>
                </div>
              </div>
            </div>

            {/* Right / Middle: Flex-1 Corrections or Perfect Celebration Card */}
            {wrongCount > 0 ? (
              <section className="flex-1 min-h-0 lg:col-span-7 rounded-card bg-tile p-4 flex flex-col overflow-hidden">
                <div className="flex items-center justify-between text-xs font-bold text-ink-muted mb-2.5 shrink-0">
                  <span>Koreksi {wrongCount} Soal</span>
                  <span>Jawabanmu → Benar</span>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                  {wrongEntries.map((entry, idx) => {
                    const it = entry.question.item;
                    return (
                      <div
                        key={`${it.id}-${idx}`}
                        className="flex items-center justify-between gap-2.5 rounded-tile bg-elevated px-3.5 py-2.5"
                      >
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            className="w-7 h-7 rounded-full bg-surface text-ink-primary flex items-center justify-center"
                            onClick={() => speakJapanese(it.type === 'kotoba' ? it.hiragana : it.kanji)}
                            aria-label="Putar suara"
                          >
                            <Volume2 size={13} />
                          </button>
                          <strong className="jp-text text-sm font-bold text-ink-primary">{it.kanji}</strong>
                        </div>
                        <span className="text-xs text-right truncate">
                          <span className="line-through text-rose-500 font-semibold">{entry.userAnswer}</span>{' '}
                          <span className="opacity-40">→</span>{' '}
                          <strong className="text-emerald-600 dark:text-limepop font-bold">
                            {it.hiragana} · {it.meaning}
                          </strong>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>
            ) : (
              <section className="flex-1 min-h-0 lg:col-span-7 rounded-card bg-tile p-6 flex flex-col items-center justify-center text-center gap-3">
                <HexBuddy className="w-28 h-24" />
                <div>
                  <h3 className="font-display text-xl font-bold text-ink-primary">Sempurna!</h3>
                  <p className="text-xs font-medium text-ink-muted mt-1">
                    Semua {total} soal dijawab benar tanpa satu pun kesalahan.
                  </p>
                </div>
              </section>
            )}
          </div>

          {/* Mobile Bottom Actions (Pinned, < lg) */}
          <div className="lg:hidden space-y-2 shrink-0">
            {wrongCount > 0 && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.97 }}
                className="w-full h-11 px-5 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink font-display font-bold text-xs flex items-center justify-center gap-2"
                onClick={() => restartRoll(fisherYatesShuffle(wrongEntries.map((w) => w.question)))}
              >
                <span>Ulangi {wrongCount} Soal Salah</span>
                <ArrowRight size={15} />
              </motion.button>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                className="h-10 px-3 rounded-full bg-surface text-ink-primary text-xs font-bold inline-flex items-center justify-center gap-1.5"
                onClick={() => restartRoll(buildQuizRoll(items, config, memorizedIds, starredIds))}
              >
                <RotateCcw size={14} /> Roll Ulang
              </motion.button>
              <motion.button
                type="button"
                whileTap={{ scale: 0.96 }}
                className="h-10 px-3 rounded-full bg-surface text-ink-primary text-xs font-bold inline-flex items-center justify-center"
                onClick={onBack}
              >
                Lobby Quiz
              </motion.button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  const { item, direction, answerType } = currentQ;
  const promptText =
    direction === 'jp-to-id'
      ? answerType === 'hiragana'
        ? item.kanji
        : item.type === 'kotoba'
          ? item.hiragana
          : item.kanji
      : item.meaning;
  const isJapanesePrompt = direction === 'jp-to-id';
  const isStarred = starredIds.includes(item.id);
  const progressPct = (index / roll.length) * 100;
  const isTyping = answerType === 'hiragana' || answerType === 'romaji' || answerType === 'meaning';
  const hasNext1 = index + 1 < roll.length;
  const hasNext2 = index + 2 < roll.length;

  const isMobileViewport = typeof window !== 'undefined' && window.innerWidth < 640;

  return (
    <div
      className={shellClass}
      style={isMobileViewport && viewportHeight ? { height: `${viewportHeight}px`, maxHeight: `${viewportHeight}px` } : undefined}
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      {/* Zone 1: Header + Active Type Badge + Progress Bar */}
      <div className="w-full px-4 sm:px-6 lg:px-8 pt-3 pb-2 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            className="w-10 h-10 rounded-2xl bg-[#F2F3F6] dark:bg-[#1D212B] text-ink dark:text-white flex items-center justify-center shrink-0"
            onClick={onBack}
            aria-label="Kembali ke Lobby Quiz"
          >
            <ArrowLeft size={18} />
          </motion.button>

          <div className="text-center min-w-0 flex-1">
            <strong className="font-display text-xs font-bold text-ink/70 dark:text-slate-300 block truncate tabular-nums">
              {title} · {index + 1} / {roll.length}
            </strong>
            <span
              className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wide ${TYPE_PILL_COLORS[answerType]}`}
            >
              {TYPE_LABELS[answerType]}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              animate={audioPulse > 0 ? { scale: [1, 1.15, 1] } : undefined}
              key={`qtts-${audioPulse}`}
              transition={SNAPPY_SPRING}
              className="w-10 h-10 rounded-2xl bg-[#F2F3F6] dark:bg-[#1D212B] text-ink dark:text-white flex items-center justify-center"
              onClick={() => speakJapanese(item.type === 'kotoba' ? item.hiragana : item.kanji)}
              title="Putar Audio (R)"
              aria-label="Putar Audio"
            >
              <Volume2 size={18} />
            </motion.button>
            <motion.button
              type="button"
              whileTap={{ scale: 0.86 }}
              className={`w-10 h-10 rounded-2xl flex items-center justify-center transition-colors ${
                isStarred
                  ? 'bg-amber-400/20 text-amber-500'
                  : 'bg-[#F2F3F6] dark:bg-[#1D212B] text-ink/50 dark:text-slate-400'
              }`}
              onClick={() => onToggleStar(item.id)}
              title="Tandai Kata Sulit"
              aria-label="Tandai Kata Sulit"
            >
              <motion.span
                key={isStarred ? 'qstar-on' : 'qstar-off'}
                initial={{ scale: 0.7, rotate: -25 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={PLAYFUL_SPRING}
              >
                <Star size={17} fill={isStarred ? 'currentColor' : 'none'} />
              </motion.span>
            </motion.button>
          </div>
        </div>

        <div className="mt-3 h-2 w-full rounded-full bg-surface overflow-hidden">
          <motion.div
            animate={{ scaleX: progressPct / 100 }}
            transition={PLAYFUL_SPRING}
            className="h-full w-full origin-left rounded-full bg-periwinkle"
          />
        </div>
      </div>

      {/* Zone 2: Adaptive Prompt Card */}
      <div className={`flex-1 flex items-center justify-center px-5 md:px-8 ${isTyping ? 'py-2' : 'py-4'} min-h-0`}>
        <div className={`relative w-full max-w-[600px] h-full ${isTyping ? 'max-h-[210px] md:max-h-[260px]' : 'max-h-[270px] md:max-h-[340px]'}`}>
          {hasNext2 && (
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-[30px] bg-orchid/45 dark:bg-orchid/15 translate-y-4 scale-[0.91]"
            />
          )}
          {hasNext1 && (
            <div
              aria-hidden="true"
              className="absolute inset-0 rounded-[30px] bg-periwinkle/55 dark:bg-periwinkle/20 translate-y-2 scale-[0.955]"
            />
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={`${index}-${item.id}`}
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.96 }}
              transition={PLAYFUL_SPRING}
              className={`relative w-full h-full rounded-[30px] bg-[#FAFAFC] dark:bg-[#1B1E27] border-2 shadow-sm flex items-center justify-center px-6 text-center transition-colors ${
                isCorrectFlash
                  ? 'border-emerald-400 bg-emerald-50/70 dark:bg-emerald-500/15'
                  : wrongState
                    ? 'border-rose-400 bg-rose-50/60 dark:bg-rose-500/10'
                    : 'border-black/[0.06] dark:border-white/[0.08]'
              }`}
            >
              <strong
                className={`${
                  isJapanesePrompt ? 'jp-text text-4xl sm:text-5xl' : 'font-display text-2xl sm:text-3xl'
                } font-bold text-ink dark:text-white leading-snug break-words`}
              >
                {promptText}
              </strong>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Zone 3: Interaction Modes or Wrong-Answer Correction Panel */}
      <div className="w-full max-w-[640px] mx-auto px-4 sm:px-6 lg:px-8 pt-1 pb-4 md:pb-6 pb-safe shrink-0">
        <AnimatePresence mode="wait">
          {wrongState ? (
            <motion.div
              key="wrong-panel"
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 16 }}
              transition={PLAYFUL_SPRING}
              className="rounded-[26px] bg-rose-50 dark:bg-rose-500/10 border-2 border-rose-200 dark:border-rose-500/25 p-4 space-y-3"
            >
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <small className="font-semibold text-rose-500">Jawabanmu</small>
                  <span className="font-bold text-rose-600 dark:text-rose-400 line-through truncate">
                    {wrongState.userAnswer}
                  </span>
                </div>
                <div className="rounded-tile bg-elevated p-3">
                  <small className="block text-xs font-semibold text-emerald-600 dark:text-limepop mb-0.5">
                    Seharusnya
                  </small>
                  <strong className="jp-text text-sm font-bold text-ink dark:text-white">
                    {item.kanji} {item.kanji !== item.hiragana ? `(${item.hiragana})` : ''} · {item.meaning}
                  </strong>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.95 }}
                  className={`h-11 px-3.5 rounded-full text-xs font-bold inline-flex items-center justify-center gap-1.5 ${
                    isStarred
                      ? 'bg-amber-400/25 text-amber-700 dark:text-amber-300'
                      : 'bg-white dark:bg-[#232733] text-ink dark:text-slate-200'
                  }`}
                  onClick={() => onToggleStar(item.id)}
                >
                  <Star size={14} fill={isStarred ? 'currentColor' : 'none'} />
                  {isStarred ? 'Tersimpan' : 'Sulit'}
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  className="flex-1 h-11 px-4 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink font-display font-bold text-xs inline-flex items-center justify-center gap-1.5"
                  onClick={() => advanceOrFinish(reviewed)}
                >
                  Soal Berikutnya <ArrowRight size={15} />
                </motion.button>
              </div>
            </motion.div>
          ) : answerType === 'choice' ? (
            <motion.div
              key={`choices-${index}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="grid grid-cols-1 md:grid-cols-2 gap-2 md:gap-3"
            >
              {options.map((opt, optIdx) => {
                const isPicked = selectedIdx === optIdx;
                const isCorrectOpt = selectedIdx !== null && opt.isCorrect;
                const isWrongOpt = selectedIdx !== null && isPicked && !opt.isCorrect;
                const isDimmed = selectedIdx !== null && !opt.isCorrect && !isPicked;

                return (
                  <motion.button
                    key={`${opt.id}-${optIdx}`}
                    type="button"
                    whileTap={selectedIdx === null ? { scale: 0.97 } : undefined}
                    animate={
                      isWrongOpt
                        ? { x: [0, -7, 7, -4, 4, 0] }
                        : isCorrectOpt
                          ? { scale: [1, 1.03, 1] }
                          : undefined
                    }
                    transition={{ duration: 0.3 }}
                    onClick={() => handleChoiceSelect(optIdx)}
                    disabled={selectedIdx !== null}
                    className={`w-full min-h-[46px] md:min-h-[54px] px-4 py-2 rounded-tile text-left flex items-center gap-3 border-2 transition-colors ${
                      isCorrectOpt
                        ? 'bg-limepop border-ink text-ink'
                        : isWrongOpt
                          ? 'bg-rose-100 dark:bg-rose-500/20 border-rose-400 text-rose-700 dark:text-rose-200'
                          : isDimmed
                            ? 'bg-[#F2F3F6] dark:bg-[#1B1E27] border-transparent opacity-45 text-ink dark:text-slate-400'
                            : 'bg-[#F6F7FA] dark:bg-[#1B1E27] border-transparent hover:border-ink/20 dark:hover:border-white/20 text-ink dark:text-white'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-xl text-xs font-extrabold flex items-center justify-center shrink-0 ${
                        isCorrectOpt
                          ? 'bg-ink text-limepop'
                          : isWrongOpt
                            ? 'bg-rose-500 text-white'
                            : 'bg-white dark:bg-[#272C3A] text-ink/60 dark:text-slate-300'
                      }`}
                    >
                      {optIdx + 1}
                    </span>
                    <span className="flex-1 text-sm font-bold leading-snug">{opt.label}</span>
                    {isCorrectOpt && <Check size={18} strokeWidth={2.8} className="shrink-0" />}
                    {isWrongOpt && <X size={18} strokeWidth={2.8} className="shrink-0" />}
                  </motion.button>
                );
              })}
            </motion.div>
          ) : (
            <motion.form
              key={`typed-${index}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-2.5"
              onSubmit={(e) => {
                e.preventDefault();
                handleTypedSubmit();
              }}
            >
              <input
                ref={inputRef}
                type="text"
                className={`w-full h-13 py-3.5 px-4 rounded-2xl bg-[#F2F3F6] dark:bg-[#1D212B] text-ink dark:text-white text-base font-bold outline-none border-2 transition-colors ${
                  answerType === 'hiragana' ? 'jp-text' : ''
                } ${
                  isCorrectFlash
                    ? 'border-emerald-400 bg-emerald-50 dark:bg-emerald-500/15'
                    : 'border-transparent focus:border-ink dark:focus:border-limepop'
                }`}
                value={typedInput}
                onChange={(e) =>
                  setTypedInput(answerType === 'hiragana' ? romajiToHiragana(e.target.value) : e.target.value)
                }
                placeholder={
                  answerType === 'meaning'
                    ? 'Ketik artinya dalam Bahasa Indonesia...'
                    : answerType === 'hiragana'
                      ? 'Ketik bahasa Jepangnya (otomatis Hiragana)...'
                      : 'Ketik bahasa Jepangnya (Romaji)...'
                }
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck={false}
              />
              <div className="flex items-center gap-2">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  className="h-11 px-4 rounded-full bg-cream dark:bg-[#252A36] text-ink dark:text-limepop text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                  onClick={handleHint}
                  disabled={hintShown}
                >
                  <Lightbulb size={15} /> Hint
                </motion.button>
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.96 }}
                  className="flex-1 h-11 px-5 rounded-full bg-ink dark:bg-limepop text-white dark:text-ink font-display font-bold text-xs inline-flex items-center justify-center gap-1.5"
                >
                  Cek Jawaban <ArrowRight size={15} />
                </motion.button>
              </div>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
