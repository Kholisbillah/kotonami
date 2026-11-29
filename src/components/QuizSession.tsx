import { useEffect, useMemo, useRef, useState } from 'react';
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

  if (!roll.length) {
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
            <p className="muted">Tidak ada kata yang cocok dengan filter sumber kata yang dipilih.</p>
            <button className="hm-btn-primary" onClick={onBack}>Kembali ke Lobby Quiz</button>
          </div>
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
                <span className="res-eyebrow">Hasil Quiz</span>
                <div className="res-score-num">
                  <strong>{correctCount}</strong>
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
                <span className="res-metric-label">Benar</span>
                <strong className="res-metric-val good">{correctCount}</strong>
              </div>
              <div className="res-metric-item">
                <span className="res-metric-label">Salah</span>
                <strong className="res-metric-val bad">{wrongCount}</strong>
              </div>
              <div className="res-metric-item">
                <span className="res-metric-label">Durasi</span>
                <strong className="res-metric-val">{elapsedSec}s</strong>
              </div>
            </div>

            {typeStats.length > 0 && (
              <div className="res-mode-strip">
                {typeStats.map((st) => (
                  <div key={st.type} className="res-mode-item">
                    <span>{st.label}</span>
                    <strong>{st.ok}/{st.total} <small>({st.pct}%)</small></strong>
                  </div>
                ))}
              </div>
            )}
          </section>

          {wrongCount > 0 && (
            <section className="res-list-card">
              <div className="res-list-head">
                <span>Koreksi {wrongCount} Soal</span>
                <span>Jawabanmu vs Seharusnya</span>
              </div>
              <div className="res-list-body">
                {wrongEntries.map((entry, idx) => {
                  const it = entry.question.item;
                  return (
                    <div key={`${it.id}-${idx}`} className="res-list-row">
                      <div className="res-row-left">
                        <button
                          type="button"
                          className="km-tts-btn"
                          onClick={() => speakJapanese(it.type === 'kotoba' ? it.hiragana : it.kanji)}
                          aria-label="Putar suara"
                        >
                          <Volume2 size={13} />
                        </button>
                        <strong className="jp-text">{it.kanji}</strong>
                      </div>
                      <span className="res-row-right">
                        <span className="qz-wrong-strike">{entry.userAnswer}</span> →{' '}
                        <strong className="qz-right-ans">{it.hiragana} · {it.meaning}</strong>
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <div className="res-actions">
            {wrongCount > 0 && (
              <button
                className="hm-btn-primary res-primary-btn"
                onClick={() => restartRoll(fisherYatesShuffle(wrongEntries.map((w) => w.question)))}
              >
                <span>Ulangi {wrongCount} Soal Salah</span>
                <ArrowRight size={16} />
              </button>
            )}
            <div className="res-sub-actions">
              <button
                className="fc-secondary-btn"
                onClick={() => restartRoll(buildQuizRoll(items, config, memorizedIds, starredIds))}
              >
                <RotateCcw size={14} /> Roll Ulang Sesi
              </button>
              <button className="fc-secondary-btn" onClick={onBack}>
                Kembali ke Lobby Quiz
              </button>
            </div>
          </div>
        </div>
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

  return (
    <div
      className="fc-viewport-lock qz-viewport-lock"
      style={viewportHeight ? { height: `${viewportHeight}px`, maxHeight: `${viewportHeight}px` } : undefined}
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <div className="fc-shell-inner">
        {/* Zone 1: Header + Active Type Badge + Progress Bar */}
        <div className="fc-top-zone">
          <div className="fc-header">
            <button className="fc-icon-btn" onClick={onBack} aria-label="Kembali ke Lobby Quiz">
              <ArrowLeft size={18} />
            </button>

            <div className="fc-title-wrap">
              <strong>{title} · {index + 1} / {roll.length}</strong>
              <span className="qz-active-type-pill">{TYPE_LABELS[answerType]}</span>
            </div>

            <div className="fc-header-right">
              <button
                className="fc-icon-btn"
                onClick={() => speakJapanese(item.type === 'kotoba' ? item.hiragana : item.kanji)}
                title="Putar Audio (R)"
                aria-label="Putar Audio"
              >
                <Volume2 size={18} />
              </button>
              <button
                className={`fc-icon-btn ${isStarred ? 'qz-star-active' : ''}`}
                onClick={() => onToggleStar(item.id)}
                title="Tandai Kata Sulit"
                aria-label="Tandai Kata Sulit"
              >
                <Star size={17} fill={isStarred ? 'currentColor' : 'none'} />
              </button>
            </div>
          </div>

          <div className="fc-progress-track">
            <div className="fc-progress-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        {/* Zone 2: Clean Adaptive Prompt Card */}
        <div className={`fc-stage-zone ${isTyping ? 'qz-stage-typing' : 'qz-stage-zone'}`}>
          <div className={`fc-deck-box ${isTyping ? 'qz-deck-typing' : 'qz-deck-box'}`}>
            {hasNext2 && <div className="fc-under-shell shell-2" aria-hidden="true" />}
            {hasNext1 && <div className="fc-under-shell shell-1" aria-hidden="true" />}

            <div key={`${index}-${item.id}`} className="fc-face-solid fc-front-solid qz-card-solid">
              <div className="fc-face-inner fc-text-fade" style={{ textAlign: 'center' }}>
                <strong className={isJapanesePrompt ? 'jp-text qz-prompt-text' : 'qz-prompt-text'}>
                  {promptText}
                </strong>
              </div>
            </div>
          </div>
        </div>

        {/* Zone 3: 3 Interaction Modes or Wrong-Answer Correction Panel */}
        <div className="fc-bottom-zone">
          {wrongState ? (
            <div className="qz-correction-panel">
              <div className="qz-corr-rows">
                <div className="qz-corr-item bad">
                  <small>Jawabanmu:</small>
                  <span>{wrongState.userAnswer}</span>
                </div>
                <div className="qz-corr-item good">
                  <small>Seharusnya:</small>
                  <strong className="jp-text">
                    {item.kanji} {item.kanji !== item.hiragana ? `(${item.hiragana})` : ''} · {item.meaning}
                  </strong>
                </div>
              </div>
              <div className="qz-corr-actions">
                <button
                  type="button"
                  className={`fc-secondary-btn ${isStarred ? 'qz-star-active' : ''}`}
                  onClick={() => onToggleStar(item.id)}
                >
                  <Star size={14} fill={isStarred ? 'currentColor' : 'none'} />
                  {isStarred ? 'Tersimpan' : 'Tandai Kata Sulit'}
                </button>
                <button
                  type="button"
                  className="hm-btn-primary"
                  onClick={() => advanceOrFinish(reviewed)}
                >
                  Soal Berikutnya <ArrowRight size={15} />
                </button>
              </div>
            </div>
          ) : answerType === 'choice' ? (
            <div className="qz-options-grid qz-options-solid">
              {options.map((opt, optIdx) => {
                const isPicked = selectedIdx === optIdx;
                const stateClass = selectedIdx !== null
                  ? opt.isCorrect ? 'correct' : isPicked ? 'wrong' : 'dimmed'
                  : '';
                return (
                  <button
                    key={`${opt.id}-${optIdx}`}
                    className={`qz-option-btn ${stateClass}`}
                    onClick={() => handleChoiceSelect(optIdx)}
                    disabled={selectedIdx !== null}
                  >
                    <span className="qz-option-key">{optIdx + 1}</span>
                    <span className="qz-option-text">{opt.label}</span>
                    {selectedIdx !== null && opt.isCorrect && <Check size={16} className="qz-option-icon" />}
                    {selectedIdx !== null && isPicked && !opt.isCorrect && <X size={16} className="qz-option-icon" />}
                  </button>
                );
              })}
            </div>
          ) : (
            <form
              className={`qz-typed-box ${isCorrectFlash ? 'is-correct' : ''}`}
              onSubmit={(e) => {
                e.preventDefault();
                handleTypedSubmit();
              }}
            >
              <input
                ref={inputRef}
                type="text"
                className={`qz-typed-input ${answerType === 'hiragana' ? 'jp-text' : ''}`}
                value={typedInput}
                onChange={(e) =>
                  setTypedInput(
                    answerType === 'hiragana' ? romajiToHiragana(e.target.value) : e.target.value
                  )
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
              <div className="qz-typed-actions">
                <button
                  type="button"
                  className="qz-hint-btn"
                  onClick={handleHint}
                  disabled={hintShown}
                >
                  <Lightbulb size={14} /> Hint
                </button>
                <button type="submit" className="hm-btn-primary">
                  Cek Jawaban <ArrowRight size={14} />
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
