// ハングルにカタカナのふりがなを付ける（解説文の中の韓国語用）。
// 連音化・激音化・鼻音化・流音化・濃音化・ㅎの弱化・口蓋音化など、よく出る発音の変化だけを反映する。

const ONSETS = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']
const VOWELS = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ']
const FINALS = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']

interface Syllable {
  on: string
  vo: string
  fi: string
}

/** 二重パッチム: 母音の前で [残る音, 次に移る音] */
const COMPOUND: Record<string, [string, string]> = {
  ㄳ: ['ㄱ', 'ㅆ'],
  ㄵ: ['ㄴ', 'ㅈ'],
  ㄶ: ['ㄴ', 'ㅎ'],
  ㄺ: ['ㄹ', 'ㄱ'],
  ㄻ: ['ㄹ', 'ㅁ'],
  ㄼ: ['ㄹ', 'ㅂ'],
  ㄽ: ['ㄹ', 'ㅆ'],
  ㄾ: ['ㄹ', 'ㅌ'],
  ㄿ: ['ㄹ', 'ㅍ'],
  ㅀ: ['ㄹ', 'ㅎ'],
  ㅄ: ['ㅂ', 'ㅆ'],
}

/** 子音の前の二重パッチム */
const SIMPLE: Record<string, string> = {
  ㄳ: 'ㄱ', ㄵ: 'ㄴ', ㄶ: 'ㄴ', ㄺ: 'ㄱ', ㄻ: 'ㅁ', ㄼ: 'ㄹ', ㄽ: 'ㄹ', ㄾ: 'ㄹ', ㄿ: 'ㅂ', ㅀ: 'ㄹ', ㅄ: 'ㅂ',
}

/** パッチムの代表音（ㄱ・ㄷ・ㅂ にまとめる） */
const NEUTRAL: Record<string, string> = {
  ㄲ: 'ㄱ', ㅋ: 'ㄱ', ㅅ: 'ㄷ', ㅆ: 'ㄷ', ㅈ: 'ㄷ', ㅊ: 'ㄷ', ㅌ: 'ㄷ', ㅎ: 'ㄷ', ㅍ: 'ㅂ',
}

const TENSE: Record<string, string> = { ㄱ: 'ㄲ', ㄷ: 'ㄸ', ㅂ: 'ㅃ', ㅅ: 'ㅆ', ㅈ: 'ㅉ' }
const ASPIRATE: Record<string, string> = { ㄱ: 'ㅋ', ㄷ: 'ㅌ', ㅈ: 'ㅊ' }
const OBSTRUENT = new Set(['ㄱ', 'ㄷ', 'ㅂ'])

// 行ごとのカナ: a i u e o ya yu yo wa wi we wo
type VowelKey = 'a' | 'i' | 'u' | 'e' | 'o' | 'ya' | 'yu' | 'yo' | 'wa' | 'wi' | 'we' | 'wo' | 'ye'
const KEYS: VowelKey[] = ['a', 'i', 'u', 'e', 'o', 'ya', 'yu', 'yo', 'wa', 'wi', 'we', 'wo']
const row = (s: string) => Object.fromEntries(s.split(' ').map((k, i) => [KEYS[i], k])) as Record<VowelKey, string>
const ROWS: Record<string, Record<VowelKey, string>> = {
  V: row('ア イ ウ エ オ ヤ ユ ヨ ワ ウィ ウェ ウォ'),
  K: row('カ キ ク ケ コ キャ キュ キョ クァ クィ クェ クォ'),
  G: row('ガ ギ グ ゲ ゴ ギャ ギュ ギョ グァ グィ グェ グォ'),
  N: row('ナ ニ ヌ ネ ノ ニャ ニュ ニョ ヌァ ヌィ ヌェ ヌォ'),
  T: row('タ ティ トゥ テ ト ティャ ティュ ティョ トゥァ トゥィ トゥェ トゥォ'),
  D: row('ダ ディ ドゥ デ ド ディャ ディュ ディョ ドゥァ ドゥィ ドゥェ ドゥォ'),
  R: row('ラ リ ル レ ロ リャ リュ リョ ルァ ルィ ルェ ルォ'),
  M: row('マ ミ ム メ モ ミャ ミュ ミョ ムァ ムィ ムェ ムォ'),
  P: row('パ ピ プ ペ ポ ピャ ピュ ピョ プァ プィ プェ プォ'),
  B: row('バ ビ ブ ベ ボ ビャ ビュ ビョ ブァ ブィ ブェ ブォ'),
  S: row('サ シ ス セ ソ シャ シュ ショ スァ シュィ スェ スォ'),
  C: row('チャ チ チュ チェ チョ チャ チュ チョ チュァ チュィ チュェ チュォ'),
  J: row('ジャ ジ ジュ ジェ ジョ ジャ ジュ ジョ ジュァ ジュィ ジュェ ジュォ'),
  H: row('ハ ヒ フ ヘ ホ ヒャ ヒュ ヒョ ファ フィ フェ フォ'),
}

const VOWEL_KEY: Record<string, VowelKey> = {
  ㅏ: 'a', ㅐ: 'e', ㅑ: 'ya', ㅒ: 'ye', ㅓ: 'o', ㅔ: 'e', ㅕ: 'yo', ㅖ: 'ye', ㅗ: 'o', ㅘ: 'wa', ㅙ: 'we', ㅚ: 'we',
  ㅛ: 'yo', ㅜ: 'u', ㅝ: 'wo', ㅞ: 'we', ㅟ: 'wi', ㅠ: 'yu', ㅡ: 'u', ㅢ: 'i', ㅣ: 'i',
}

function decompose(ch: string): Syllable | null {
  const code = ch.charCodeAt(0) - 0xac00
  if (code < 0 || code > 11171) return null
  return { on: ONSETS[Math.floor(code / 588)], vo: VOWELS[Math.floor((code % 588) / 28)], fi: FINALS[code % 28] }
}

/** 音の変化を当てはめる（1語の中だけ） */
function applyRules(s: Syllable[]): void {
  for (let i = 0; i < s.length - 1; i++) {
    const a = s[i]
    const b = s[i + 1]
    if (!a.fi) continue

    if (b.on === 'ㅇ') {
      // 連音化
      if (a.fi === 'ㅇ') continue
      if (a.fi === 'ㅎ') {
        a.fi = ''
        continue
      }
      const pair = COMPOUND[a.fi]
      const [stay, move] = pair ?? ['', a.fi]
      if (move === 'ㅎ') {
        // 많이 → 마니、싫어 → 시러（ㅎ は消えて、残りが移る）
        a.fi = ''
        b.on = stay
        continue
      }
      a.fi = stay
      b.on = move
      // 口蓋音化: 같이 → 가치
      if (b.vo === 'ㅣ' && b.on === 'ㄷ') b.on = 'ㅈ'
      if (b.vo === 'ㅣ' && b.on === 'ㅌ') b.on = 'ㅊ'
      continue
    }

    if (b.on === 'ㅎ') {
      // 激音化・ㅎの弱化
      const f = SIMPLE[a.fi] && a.fi !== 'ㄶ' && a.fi !== 'ㅀ' ? SIMPLE[a.fi] : a.fi
      const rest = a.fi === 'ㄺ' || a.fi === 'ㄼ' ? 'ㄹ' : a.fi === 'ㄵ' ? 'ㄴ' : ''
      if (['ㄱ', 'ㄲ', 'ㅋ'].includes(f)) {
        a.fi = rest
        b.on = 'ㅋ'
      } else if (['ㄷ', 'ㅅ', 'ㅆ', 'ㅌ'].includes(f)) {
        a.fi = rest
        b.on = 'ㅌ'
      } else if (['ㅈ', 'ㅊ'].includes(f) || a.fi === 'ㄵ') {
        a.fi = rest
        b.on = 'ㅊ'
      } else if (['ㅂ', 'ㅍ'].includes(f)) {
        a.fi = rest
        b.on = 'ㅍ'
      } else if (['ㄴ', 'ㄹ', 'ㅁ'].includes(f)) {
        // 전화 → 저놔、잘하다 → 자라다
        b.on = f
        a.fi = ''
      } else if (f === 'ㅎ' || f === 'ㄶ' || f === 'ㅀ') {
        a.fi = f === 'ㄶ' ? 'ㄴ' : f === 'ㅀ' ? 'ㄹ' : ''
      }
      continue
    }

    if (a.fi === 'ㅎ' || a.fi === 'ㄶ' || a.fi === 'ㅀ') {
      const rest = a.fi === 'ㄶ' ? 'ㄴ' : a.fi === 'ㅀ' ? 'ㄹ' : ''
      if (ASPIRATE[b.on]) {
        // 좋다 → 조타、많다 → 만타
        b.on = ASPIRATE[b.on]
        a.fi = rest
      } else if (b.on === 'ㅅ') {
        // 좋습니다 → 조씀니다
        b.on = 'ㅆ'
        a.fi = rest
      } else if (b.on === 'ㄴ') {
        a.fi = rest || 'ㄴ'
      } else {
        a.fi = rest || 'ㄷ'
      }
    }

    a.fi = SIMPLE[a.fi] ?? a.fi
    a.fi = NEUTRAL[a.fi] ?? a.fi

    // 流音化・ㄹの鼻音化
    if (b.on === 'ㄹ') {
      if (a.fi === 'ㄴ') a.fi = 'ㄹ'
      else if (a.fi !== 'ㄹ') b.on = 'ㄴ'
    } else if (b.on === 'ㄴ' && a.fi === 'ㄹ') {
      b.on = 'ㄹ'
    }
    // 鼻音化: 합니다 → 함니다、한국말 → 한궁말
    if (b.on === 'ㄴ' || b.on === 'ㅁ') {
      if (a.fi === 'ㄱ') a.fi = 'ㅇ'
      else if (a.fi === 'ㄷ') a.fi = 'ㄴ'
      else if (a.fi === 'ㅂ') a.fi = 'ㅁ'
    }
    // 濃音化: 학교 → 학꾜
    if (OBSTRUENT.has(a.fi) && TENSE[b.on]) b.on = TENSE[b.on]
  }
  const last = s[s.length - 1]
  if (last) {
    last.fi = SIMPLE[last.fi] ?? last.fi
    last.fi = NEUTRAL[last.fi] ?? last.fi
  }
}

const ROW_OF: Record<string, [initial: string, medial: string, tense?: boolean]> = {
  ㅇ: ['V', 'V'],
  ㄱ: ['K', 'G'],
  ㄲ: ['K', 'K', true],
  ㅋ: ['K', 'K'],
  ㄴ: ['N', 'N'],
  ㄷ: ['T', 'D'],
  ㄸ: ['T', 'T', true],
  ㅌ: ['T', 'T'],
  ㄹ: ['R', 'R'],
  ㅁ: ['M', 'M'],
  ㅂ: ['P', 'B'],
  ㅃ: ['P', 'P', true],
  ㅍ: ['P', 'P'],
  ㅅ: ['S', 'S'],
  ㅆ: ['S', 'S', true],
  ㅈ: ['C', 'J'],
  ㅉ: ['C', 'C', true],
  ㅊ: ['C', 'C'],
  ㅎ: ['H', 'H'],
}

function vowelKana(rowName: string, vo: string, initial: boolean): string {
  let key = VOWEL_KEY[vo]
  if (rowName === 'V') {
    if (vo === 'ㅢ') return initial ? 'ウィ' : 'イ'
    if (key === 'ye') return initial ? 'イェ' : 'エ'
  }
  if (key === 'ye') key = 'e'
  return ROWS[rowName][key]
}

/** 前の語の最後のパッチム（代表音）。パッチムがなければ '' */
function finalOf(text: string): string {
  const last = decompose(text.slice(-1))
  if (!last) return ''
  const f = SIMPLE[last.fi] ?? last.fi
  return NEUTRAL[f] ?? f
}

/**
 * ハングルだけの1語（空白・記号を含まない）をカタカナにする。
 * medial: 語の途中から始まる（語尾など）。after: すぐ前に続けて読む語（数字の「천」＋「구백」など）。
 */
export function hangulWordToKana(word: string, opts: { medial?: boolean; after?: string } = {}): string {
  if (word === '의' && !opts.after) return 'エ'
  const syl = [...word].map(decompose)
  if (syl.some((x) => !x)) return ''
  const s = syl as Syllable[]
  const medial = !!opts.medial || !!opts.after
  const before = opts.after ? finalOf(opts.after) : ''
  // 前の語がㄱ・ㄷ・ㅂで終わるなら濃音になる（삼백＋개 → 삼백깨）
  if (OBSTRUENT.has(before) && TENSE[s[0].on]) s[0].on = TENSE[s[0].on]
  applyRules(s)
  let out = ''
  s.forEach((x, i) => {
    const initial = i === 0 && !medial
    const prev = i > 0 ? s[i - 1].fi : medial ? before : null
    const [ini, med, tense] = ROW_OF[x.on]
    const rowName = initial ? ini : med
    if (tense && (i > 0 || !!opts.after) && (prev === '' || prev === null || !OBSTRUENT.has(prev))) out += 'ッ'
    out += vowelKana(rowName, x.vo, initial)
    const next = s[i + 1]
    switch (x.fi) {
      case 'ㄱ':
        out += next && (next.on === 'ㄲ' || next.on === 'ㅋ') ? 'ッ' : 'ク'
        break
      case 'ㄷ':
        out += 'ッ'
        break
      case 'ㅂ':
        out += next && (next.on === 'ㅃ' || next.on === 'ㅍ') ? 'ッ' : 'プ'
        break
      case 'ㄴ':
      case 'ㅇ':
        out += 'ン'
        break
      case 'ㅁ':
        out += 'ム'
        break
      case 'ㄹ':
        out += 'ル'
        break
    }
  })
  return out
}

export interface FuriganaPart {
  text: string
  reading?: string
}

const HANGUL_RUN = /[가-힣]+/g

/** 文の中のハングルの語にふりがなを付けて分ける */
export function furiganaParts(text: string): FuriganaPart[] {
  const parts: FuriganaPart[] = []
  let last = 0
  for (const m of text.matchAll(HANGUL_RUN)) {
    const start = m.index ?? 0
    if (start > last) parts.push({ text: text.slice(last, start) })
    // 「-는데」「-(으)면」のような語尾は、前に何か付く形なので語の途中として読む
    const before = text[start - 1]
    const medial = before === '-' || before === ')' || before === '‐'
    parts.push({ text: m[0], reading: hangulWordToKana(m[0], { medial }) || undefined })
    last = start + m[0].length
  }
  if (last < text.length) parts.push({ text: text.slice(last) })
  return parts
}

export function hasHangul(text: string): boolean {
  return /[가-힣]/.test(text)
}
