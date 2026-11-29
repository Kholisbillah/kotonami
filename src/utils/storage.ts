import type { ProgressState, StudyItem } from '@/types/study';

const ITEMS_KEY = 'kotonome-imported-items-v1';
const PROGRESS_KEY = 'cell-japanese-progress-v2';
const ROLL_KEY = 'cell-japanese-roll-v2';
const STREAK_KEY = 'kotonami-streak-v1';
const QUIZ_BEST_KEY = 'kotonami-quiz-best-v1';

export function loadQuizBestScores(): Record<string, number> {
  try {
    const saved = localStorage.getItem(QUIZ_BEST_KEY);
    return saved ? (JSON.parse(saved) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export function saveQuizBestScore(scopeKey: string, score: number) {
  const current = loadQuizBestScores();
  if ((current[scopeKey] ?? -1) < score) {
    localStorage.setItem(QUIZ_BEST_KEY, JSON.stringify({ ...current, [scopeKey]: score }));
  }
}

export function loadStreak(): { count: number; lastDate: string } {
  try {
    const saved = localStorage.getItem(STREAK_KEY);
    return saved ? (JSON.parse(saved) as { count: number; lastDate: string }) : { count: 0, lastDate: '' };
  } catch {
    return { count: 0, lastDate: '' };
  }
}

export function recordStudyStreak(): number {
  const today = new Date().toISOString().slice(0, 10);
  const current = loadStreak();
  if (current.lastDate === today) return Math.max(1, current.count);
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  const nextCount = current.lastDate === yesterday ? current.count + 1 : 1;
  localStorage.setItem(STREAK_KEY, JSON.stringify({ count: nextCount, lastDate: today }));
  return nextCount;
}

export function loadItems(baseItems: StudyItem[]): StudyItem[] {
  try {
    const saved = localStorage.getItem(ITEMS_KEY);
    if (!saved) return baseItems;
    const imported = JSON.parse(saved) as StudyItem[];
    if (!Array.isArray(imported)) return baseItems;
    const baseIds = new Set(baseItems.map((item) => item.id));
    return [...baseItems, ...imported.filter((item) => !baseIds.has(item.id))];
  } catch {
    return baseItems;
  }
}
export function saveItems(items: StudyItem[]) { localStorage.setItem(ITEMS_KEY, JSON.stringify(items)); }
export function loadProgress(): ProgressState { try { const saved = localStorage.getItem(PROGRESS_KEY); return saved ? JSON.parse(saved) as ProgressState : { memorized: [], starred: [], lastScope: 'all' }; } catch { return { memorized: [], starred: [], lastScope: 'all' }; } }
export function saveProgress(progress: ProgressState) { localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress)); }
export function loadRoll(): { scope: string; pool: string[]; total: number; wrong: string[] } | null { try { const saved = localStorage.getItem(ROLL_KEY); return saved ? JSON.parse(saved) as { scope: string; pool: string[]; total: number; wrong: string[] } : null; } catch { return null; } }
export function saveRoll(roll: { scope: string; pool: string[]; total: number; wrong: string[] } | null) { if (roll) localStorage.setItem(ROLL_KEY, JSON.stringify(roll)); else localStorage.removeItem(ROLL_KEY); }
export function normalizeItem(value: unknown, index: number): StudyItem | null { if (!value || typeof value !== 'object') return null; const item = value as Record<string, unknown>; const type = item.type === 'kanji' || item.type === 'kotoba' ? item.type : null; if (!type || typeof item.kanji !== 'string' || typeof item.hiragana !== 'string' || typeof item.romaji !== 'string' || typeof item.meaning !== 'string') return null; const kana = ['あ','か','さ','た','な','は','ま','や','ら','わ']; const kanaRow = kana.includes(String(item.kanaRow)) ? String(item.kanaRow) as StudyItem['kanaRow'] : undefined; const bab = typeof item.bab === 'number' && item.bab >= 1 && item.bab <= 18 ? item.bab : undefined; return { id: typeof item.id === 'string' ? item.id : `imported-${Date.now()}-${index}`, type, kanji: item.kanji, hiragana: item.hiragana, romaji: item.romaji, meaning: item.meaning, ...(type === 'kotoba' ? { kanaRow, bab } : {}) }; }
export function normalizeImport(value: unknown): StudyItem[] { if (Array.isArray(value)) return value.map(normalizeItem).filter((item): item is StudyItem => item !== null); if (value && typeof value === 'object' && Array.isArray((value as { items?: unknown }).items)) return ((value as { items: unknown[] }).items).map(normalizeItem).filter((item): item is StudyItem => item !== null); return []; }
