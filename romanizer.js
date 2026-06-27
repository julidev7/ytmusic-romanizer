// Hangeul -> Revised Romanization (simplified, good enough for sing-along pronunciation)
// Based on standard jamo decomposition + RR mapping tables.

const CHO = [
  "g",
  "kk",
  "n",
  "d",
  "tt",
  "r",
  "m",
  "b",
  "pp",
  "s",
  "ss",
  "",
  "j",
  "jj",
  "ch",
  "k",
  "t",
  "p",
  "h",
];
const JUNG = [
  "a",
  "ae",
  "ya",
  "yae",
  "eo",
  "e",
  "yeo",
  "ye",
  "o",
  "wa",
  "wae",
  "oe",
  "yo",
  "u",
  "wo",
  "we",
  "wi",
  "yu",
  "eu",
  "ui",
  "i",
];
const JONG = [
  "",
  "g",
  "kk",
  "gs",
  "n",
  "nj",
  "nh",
  "d",
  "l",
  "lg",
  "lm",
  "lb",
  "ls",
  "lt",
  "lp",
  "lh",
  "m",
  "b",
  "bs",
  "s",
  "ss",
  "ng",
  "j",
  "ch",
  "k",
  "t",
  "p",
  "h",
];

// Simplified linking-sound (받침 연음) handling: if a syllable has a final consonant
// and the next syllable starts with a vowel (null initial 'ㅇ'), the final consonant
// sound carries over. We approximate this for natural pronunciation.
const JONG_CARRY = {
  g: "g",
  kk: "k",
  gs: "k",
  n: "n",
  nj: "n",
  nh: "n",
  d: "d",
  l: "l",
  lg: "lg",
  lm: "lm",
  lb: "lb",
  ls: "l",
  lt: "l",
  lp: "lp",
  lh: "l",
  m: "m",
  b: "b",
  bs: "b",
  s: "s",
  ss: "ss",
  ng: "ng",
  j: "j",
  ch: "ch",
  k: "k",
  t: "t",
  p: "p",
  h: "h",
};

function decomposeSyllable(code) {
  const SBase = 0xac00;
  const LCount = 19,
    VCount = 21,
    TCount = 28;
  const SIndex = code - SBase;
  const L = Math.floor(SIndex / (VCount * TCount));
  const V = Math.floor((SIndex % (VCount * TCount)) / TCount);
  const T = SIndex % TCount;
  return { cho: CHO[L], jung: JUNG[V], jong: JONG[T] };
}

function isHangeulSyllable(ch) {
  const code = ch.codePointAt(0);
  return code >= 0xac00 && code <= 0xd7a3;
}

// Romanize a string, syllable by syllable, with basic linking-sound handling.
function romanize(text) {
  const chars = Array.from(text);
  let result = [];
  let pendingCarry = null; // jong consonant carried from previous syllable

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];

    if (!isHangeulSyllable(ch)) {
      pendingCarry = null;
      result.push(ch);
      continue;
    }

    const code = ch.codePointAt(0);
    const { cho, jung, jong } = decomposeSyllable(code);
    let choRoman = cho;

    // If previous syllable had a final consonant and this syllable's initial is null (ㅇ),
    // the consonant sound links over (e.g., 사랑이 -> sa-rang-i sounds like "sarangi" naturally,
    // but e.g. 좋아 -> jo-h-a sounds like "joa" with linking).
    if (pendingCarry && cho === "") {
      choRoman = pendingCarry;
    } else if (cho === "") {
      choRoman = "";
    }

    if (jong !== "") {
      result.push(choRoman + jung + jong);
      pendingCarry = JONG_CARRY[jong] || jong;
    } else {
      result.push(choRoman + jung);
      pendingCarry = null;
    }
  }

  return result.join("").replace(/\s+/g, " ").trim();
}

// Expose as a service object, same pattern as SongService/LyricsService.
const RomanizationService = {
  CHO,
  JUNG,
  JONG,

  isHangeulSyllable,

  // True if the string has at least one Hangul syllable — used to skip
  // adding a romanized line under lyric lines that are already plain
  // English (or punctuation-only lines, blank lines, etc).
  containsHangeul(text) {
    return Array.from(text || "").some((ch) => isHangeulSyllable(ch));
  },

  // Romanize a single line. English words, numbers, and punctuation inside
  // the line pass through untouched — romanize() only transforms Hangul
  // syllable characters, character by character, so mixed lines like
  // "I love 사랑해 you" come out as "I love saranghae you".
  romanizeLine(line) {
    return romanize(line);
  },

  // Romanize a full lyrics block, line by line, returning one entry per
  // line: the original text, the romanized text, and whether romanization
  // actually changed anything (i.e. the line had Hangul in it at all).
  romanizeLyrics(text) {
    return (text || "").split("\n").map((line) => {
      const hasHangeul = this.containsHangeul(line);

      return {
        original: line,
        romanized: hasHangeul ? this.romanizeLine(line) : null,
        hasHangeul,
      };
    });
  },
};

window.RomanizationService = RomanizationService;
