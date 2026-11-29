import type { StudyItem } from '@/types/study';
import { fisherYatesShuffle } from '@/utils/quizEngine';

export type FlashcardPriorityMode =
  | 'priority-unmemorized'
  | 'unmemorized-only'
  | 'all'
  | 'starred';
export type FlashcardOrderMode = 'shuffle' | 'sequential';
export type FlashcardFrontMode = 'jp' | 'id';

export interface FlashcardConfig {
  count: number | 'all';
  priorityMode: FlashcardPriorityMode;
  orderMode: FlashcardOrderMode;
  frontMode: FlashcardFrontMode;
}

export function getFlashcardPoolForMode(
  pool: StudyItem[],
  priorityMode: FlashcardPriorityMode,
  memorizedIds: string[],
  starredIds: string[]
): StudyItem[] {
  if (priorityMode === 'unmemorized-only') {
    return pool.filter((item) => !memorizedIds.includes(item.id));
  }
  if (priorityMode === 'starred') {
    return pool.filter((item) => starredIds.includes(item.id));
  }
  return pool;
}

export function buildFlashcardQueue(
  pool: StudyItem[],
  config: FlashcardConfig,
  memorizedIds: string[],
  starredIds: string[]
): StudyItem[] {
  const order = (list: StudyItem[]) =>
    config.orderMode === 'shuffle' ? fisherYatesShuffle(list) : [...list];

  if (config.priorityMode === 'priority-unmemorized') {
    const belumHafal = order(pool.filter((item) => !memorizedIds.includes(item.id)));
    const sudahHafal = order(pool.filter((item) => memorizedIds.includes(item.id)));
    const combined = [...belumHafal, ...sudahHafal];
    return config.count === 'all'
      ? combined
      : combined.slice(0, Math.min(config.count, combined.length));
  }

  const filtered = getFlashcardPoolForMode(pool, config.priorityMode, memorizedIds, starredIds);
  const ordered = order(filtered);
  return config.count === 'all'
    ? ordered
    : ordered.slice(0, Math.min(config.count, ordered.length));
}
