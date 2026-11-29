const ROMAJI_MAP: Record<string, string> = {
  // 3-char combos
  kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ',
  sha: 'しゃ', shu: 'しゅ', sho: 'しょ',
  sya: 'しゃ', syu: 'しゅ', syo: 'しょ',
  cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ',
  tya: 'ちゃ', tyu: 'ちゅ', tyo: 'ちょ',
  nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ',
  hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ',
  mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
  rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ',
  gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
  jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ',
  bya: 'びゃ', byu: 'びゅ', byo: 'びょ',
  pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ',
  tsu: 'つ', shi: 'し', chi: 'ち',
  // 2-char combos
  ja: 'じゃ', ju: 'じゅ', jo: 'じょ',
  fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ',
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ',
  sa: 'さ', si: 'し', su: 'す', se: 'せ', so: 'そ',
  ta: 'た', ti: 'ち', tu: 'つ', te: 'て', to: 'と',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', fu: 'ふ', hu: 'ふ', he: 'へ', ho: 'ほ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
  wa: 'わ', wi: 'うぃ', we: 'うぇ', wo: 'を',
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  za: 'ざ', zi: 'じ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  nn: 'ん',
  // 1-char vowels
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
};

const SORTED_KEYS = Object.keys(ROMAJI_MAP).sort((a, b) => b.length - a.length);
const VOWELS = new Set(['a', 'i', 'u', 'e', 'o', 'y']);

/**
 * Real-time Romaji to Hiragana converter.
 * Handles double consonants (kk/tt/ss/pp -> っ), nn -> ん, and n before consonants.
 */
export function romajiToHiragana(input: string): string {
  const lower = input.toLowerCase();
  let out = '';
  let i = 0;

  while (i < lower.length) {
    const ch = lower[i];
    const next = lower[i + 1] ?? '';

    // Double consonant -> っ (except 'n')
    if (ch >= 'a' && ch <= 'z' && ch === next && ch !== 'n' && !VOWELS.has(ch)) {
      out += 'っ';
      i += 1;
      continue;
    }

    // 'n' followed by a non-vowel consonant (not 'n' or 'y') -> ん
    if (ch === 'n' && next && next >= 'a' && next <= 'z' && !VOWELS.has(next) && next !== 'n') {
      out += 'ん';
      i += 1;
      continue;
    }

    let matched = false;
    for (const key of SORTED_KEYS) {
      if (lower.startsWith(key, i)) {
        out += ROMAJI_MAP[key];
        i += key.length;
        matched = true;
        break;
      }
    }

    if (!matched) {
      out += lower[i];
      i += 1;
    }
  }

  return out;
}

/** Convert Katakana characters to Hiragana for pronunciation-tolerant comparison. */
export function katakanaToHiragana(input: string): string {
  return input.replace(/[\u30a1-\u30f6]/g, (ch) =>
    String.fromCharCode(ch.charCodeAt(0) - 0x60)
  );
}

/** Normalize kana for answer comparison (handles trailing 'n', spaces, punctuation, katakana). */
export function normalizeKana(input: string): string {
  const hira = katakanaToHiragana(input.trim())
    .replace(/[\s・\-〜~。、]/g, '')
    .replace(/n$/i, 'ん');
  return hira;
}

/** Normalize Romaji for flexible validation (case, spaces, hyphens, common spelling variants). */
export function normalizeRomaji(input: string): string {
  return input
    .toLowerCase()
    .replace(/[\s\-〜~・/]+/g, '')
    .replace(/shi/g, 'si')
    .replace(/chi/g, 'ti')
    .replace(/tsu/g, 'tu')
    .replace(/fu/g, 'hu')
    .replace(/ou/g, 'o')
    .replace(/oo/g, 'o')
    .replace(/uu/g, 'u');
}

export function isRomajiMatch(userInput: string, expectedRomaji: string): boolean {
  const normUser = normalizeRomaji(userInput);
  if (!normUser) return false;
  const variants = expectedRomaji.split('/').map((v) => normalizeRomaji(v));
  return variants.some((v) => v === normUser);
}

export function isKanaMatch(userInput: string, expectedKana: string): boolean {
  const normUser = normalizeKana(romajiToHiragana(userInput));
  if (!normUser) return false;
  const variants = expectedKana.split(/[・/]/).map((v) => normalizeKana(v));
  return variants.some((v) => v === normUser);
}

function cleanMeaningSegment(text: string): string {
  return text
    .replace(/\([^)]*\)/g, '')
    .toLowerCase()
    .replace(/[.,!?;:'"~〜-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isMeaningMatch(userInput: string, expectedMeaning: string): boolean {
  const normUser = cleanMeaningSegment(userInput);
  if (!normUser) return false;
  const synonyms = expectedMeaning
    .split(/[/,;]+/)
    .map(cleanMeaningSegment)
    .filter(Boolean);
  return synonyms.some((syn) => syn === normUser);
}

export function getMeaningHintChar(expectedMeaning: string): string {
  const firstSyn = expectedMeaning.split(/[/,;]+/)[0] ?? expectedMeaning;
  const cleaned = cleanMeaningSegment(firstSyn);
  return cleaned.slice(0, 1);
}
