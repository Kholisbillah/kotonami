import kanjiRaw from '@/data/kanji.json';
import kotobaRaw from '@/data/kotoba.json';
import type { KanaRow, StudyItem, StudyType } from '@/types/study';

const validKanaRows: KanaRow[] = ['あ', 'か', 'さ', 'た', 'な', 'は', 'ま', 'や', 'ら', 'わ'];

function normalizeEntry(value: unknown, type: StudyType, index: number): StudyItem | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Record<string, unknown>;

  const hiragana =
    typeof item.hiragana === 'string'
      ? item.hiragana
      : typeof item.kanaDisplay === 'string'
        ? item.kanaDisplay
        : Array.isArray(item.kana)
          ? item.kana.filter((v): v is string => typeof v === 'string').join('・')
          : '';

  const romaji =
    typeof item.romaji === 'string'
      ? item.romaji
      : Array.isArray(item.romaji)
        ? item.romaji.filter((v): v is string => typeof v === 'string').join(' / ')
        : '';

  const kanji =
    typeof item.kanji === 'string' && item.kanji.trim()
      ? item.kanji
      : hiragana;

  const meaning = typeof item.meaning === 'string' ? item.meaning : '';

  if (!kanji || !hiragana || !romaji || !meaning) {
    return null;
  }

  const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `${type}-${index + 1}`;

  if (type === 'kotoba') {
    const rawKanaRow = item.kanaRow ?? item.kanaGroup;
    const kanaRow = validKanaRows.includes(String(rawKanaRow) as KanaRow)
      ? (String(rawKanaRow) as KanaRow)
      : undefined;
    const rawBab = typeof item.bab === 'number' ? item.bab : typeof item.lesson === 'number' ? item.lesson : undefined;
    const bab = rawBab !== undefined && rawBab >= 1 && rawBab <= 18 ? rawBab : undefined;
    return {
      id,
      type: 'kotoba',
      kanji,
      hiragana,
      romaji,
      meaning,
      ...(kanaRow ? { kanaRow } : {}),
      ...(bab !== undefined ? { bab } : {}),
    };
  }

  return {
    id,
    type: 'kanji',
    kanji,
    hiragana,
    romaji,
    meaning,
  };
}

const rawKanjiList: unknown[] = Array.isArray(kanjiRaw) ? kanjiRaw : [];
const rawKotobaList: unknown[] = Array.isArray(kotobaRaw)
  ? kotobaRaw
  : kotobaRaw && typeof kotobaRaw === 'object' && Array.isArray((kotobaRaw as { kotoba?: unknown[] }).kotoba)
    ? (kotobaRaw as { kotoba: unknown[] }).kotoba
    : [];

export const kanjiItems: StudyItem[] = rawKanjiList
  .map((entry, idx) => normalizeEntry(entry, 'kanji', idx))
  .filter((item): item is StudyItem => item !== null);

export const kotobaItems: StudyItem[] = rawKotobaList
  .map((entry, idx) => normalizeEntry(entry, 'kotoba', idx))
  .filter((item): item is StudyItem => item !== null);

export const defaultItems: StudyItem[] = [...kanjiItems, ...kotobaItems];
