import type { StudyItem } from '@/types/study';

export type QuizSourceFilter = 'all' | 'unmemorized' | 'starred';
export type QuizDirectionMode = 'both' | 'jp-to-id' | 'id-to-jp';
export type QuizAnswerTypeMode = 'mixed' | 'choice' | 'hiragana' | 'romaji';
export type ConcreteDirection = 'jp-to-id' | 'id-to-jp';
export type ConcreteAnswerType = 'choice' | 'hiragana' | 'romaji' | 'meaning';

export interface QuizConfig {
  count: number | 'all';
  sourceFilter: QuizSourceFilter;
  directionMode: QuizDirectionMode;
  answerTypeMode: QuizAnswerTypeMode;
}

export interface RollQuestionItem {
  item: StudyItem;
  direction: ConcreteDirection;
  answerType: ConcreteAnswerType;
}

export function fisherYatesShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function filterQuizPool(
  pool: StudyItem[],
  sourceFilter: QuizSourceFilter,
  memorizedIds: string[],
  starredIds: string[]
): StudyItem[] {
  if (sourceFilter === 'unmemorized') {
    return pool.filter((item) => !memorizedIds.includes(item.id));
  }
  if (sourceFilter === 'starred') {
    return pool.filter((item) => starredIds.includes(item.id));
  }
  return pool;
}

export function buildQuizRoll(
  pool: StudyItem[],
  config: QuizConfig,
  memorizedIds: string[],
  starredIds: string[]
): RollQuestionItem[] {
  const filtered = filterQuizPool(pool, config.sourceFilter, memorizedIds, starredIds);
  const shuffled = fisherYatesShuffle(filtered);
  const sliced =
    config.count === 'all'
      ? shuffled
      : shuffled.slice(0, Math.min(config.count, shuffled.length));

  return sliced.map((item) => {
    let direction: ConcreteDirection;
    let answerType: ConcreteAnswerType;

    if (config.answerTypeMode === 'hiragana' || config.answerTypeMode === 'romaji') {
      // Specific Japanese typing mode always prompts in Indonesian
      direction = 'id-to-jp';
      answerType = config.answerTypeMode;
    } else if (config.answerTypeMode === 'choice') {
      direction =
        config.directionMode === 'both'
          ? Math.random() > 0.5
            ? 'jp-to-id'
            : 'id-to-jp'
          : config.directionMode;
      answerType = 'choice';
    } else {
      // Mixed answer types
      direction =
        config.directionMode === 'both'
          ? Math.random() > 0.5
            ? 'jp-to-id'
            : 'id-to-jp'
          : config.directionMode;

      if (direction === 'jp-to-id') {
        answerType = Math.random() > 0.5 ? 'choice' : 'meaning';
      } else {
        const idToJpTypes: ConcreteAnswerType[] = ['choice', 'hiragana', 'romaji'];
        answerType = idToJpTypes[Math.floor(Math.random() * idToJpTypes.length)];
      }
    }

    return { item, direction, answerType };
  });
}

export function getChoiceOptionLabel(item: StudyItem, direction: ConcreteDirection): string {
  if (direction === 'jp-to-id') {
    if (item.type === 'kotoba') {
      return item.kanji && item.kanji !== item.hiragana
        ? `${item.meaning} (${item.kanji})`
        : item.meaning;
    }
    return `${item.meaning} (${item.hiragana})`;
  }
  return item.type === 'kotoba' ? item.hiragana : item.kanji;
}

export function buildChoiceOptions(
  target: StudyItem,
  direction: ConcreteDirection,
  allItems: StudyItem[]
): Array<{ id: string; label: string; isCorrect: boolean }> {
  const sameType = allItems.filter((entry) => entry.id !== target.id && entry.type === target.type);
  const fallback = sameType.length >= 3 ? sameType : allItems.filter((entry) => entry.id !== target.id);
  const distractors = fisherYatesShuffle(fallback)
    .slice(0, 3)
    .map((entry) => ({
      id: entry.id,
      label: getChoiceOptionLabel(entry, direction),
      isCorrect: false,
    }));

  return fisherYatesShuffle([
    ...distractors,
    {
      id: target.id,
      label: getChoiceOptionLabel(target, direction),
      isCorrect: true,
    },
  ]);
}
