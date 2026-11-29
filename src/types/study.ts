export type StudyType = 'kanji' | 'kotoba';
export type KanaRow = 'あ' | 'か' | 'さ' | 'た' | 'な' | 'は' | 'ま' | 'や' | 'ら' | 'わ';

export interface StudyItem {
  id: string;
  type: StudyType;
  kanji: string;
  hiragana: string;
  romaji: string;
  meaning: string;
  kanaRow?: KanaRow;
  bab?: number;
}

export interface ProgressState {
  memorized: string[];
  starred: string[];
  lastScope: string;
}

export interface RollQuestion {
  itemId: string;
  direction: 'jp-id' | 'id-jp';
  inputType: 'choice' | 'hiragana' | 'romaji';
}
