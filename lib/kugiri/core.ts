import { partialParse } from '@anthropic-ai/sdk/_vendor/partial-json-parser/parser'
import type {
  Analysis,
  GrammarPoint,
  ModelId,
  SegmentResult,
  Sentence,
  VocabItem,
} from './types'

// 解析バックエンドに依存しない部分（プロンプト・出力形式・長文の分割・結果のまとめ）

/** 1回の解析で送る最大文字数の既定値。長文はこれ以下の区間に分けて並列に解析する */
export const DEFAULT_SEGMENT_CHARS = 450
const CONCURRENCY = 3

const str = { type: 'string' } as const

export const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['language', 'languageCode', 'sentences', 'vocabulary', 'grammar'],
  properties: {
    language: str,
    languageCode: str,
    sentences: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['original', 'chunks', 'translation', 'literal'],
        properties: {
          original: str,
          chunks: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['text', 'spoken', 'reading', 'meaning', 'breakdown', 'hanja', 'note'],
              properties: { text: str, spoken: str, reading: str, meaning: str, breakdown: str, hanja: str, note: str },
            },
          },
          translation: str,
          literal: str,
        },
      },
    },
    vocabulary: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['word', 'lemma', 'reading', 'meaning', 'pos', 'hanja', 'detail', 'example', 'exampleTranslation'],
        properties: {
          word: str,
          lemma: str,
          reading: str,
          meaning: str,
          pos: str,
          hanja: str,
          detail: str,
          example: str,
          exampleTranslation: str,
        },
      },
    },
    grammar: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['pattern', 'meaning', 'explanation', 'example', 'exampleTranslation'],
        properties: {
          pattern: str,
          meaning: str,
          explanation: str,
          example: str,
          exampleTranslation: str,
        },
      },
    },
  },
}

export const SYSTEM_PROMPT = `あなたは日本語話者のための外国語チューターです。ユーザーが貼り付けた外国語のテキストを、学習者が「区切りごと」に理解し、暗記できるように、ていねいに分解して解説します。説明はすべて日本語で書きます。意味と解説は省略せず、初級者にもわかるように具体的に書いてください。

各フィールドの書き方:

- language: テキストの言語名を日本語で（例: 韓国語）
- languageCode: 読み上げに使う BCP 47 コード（例: ko-KR, zh-CN, en-US, es-ES）
- sentences: テキストのすべての文を、原文の順番どおりに、一文も省略せずに並べる
  - original: 原文の文をそのまま（改変・要約しない）
  - chunks: 文を意味のまとまり（文節・句）ごとに区切ったもの。学習者が一度に覚えられる長さ（おおむね1〜3語）にする。すべての chunk の text を順番につなげると original になるようにし、句読点は直前の chunk に含める
    - text: その区切りの原文
    - spoken: 数字・記号・略語・アルファベットなど、書いてある形と読み方が違うときに、実際の読み方をその言語の文字で書く（例: 9개 → 아홉 개、2024년 → 이천이십사 년、3시 30분 → 세 시 삼십 분、10% → 십 퍼센트、5월 → 오월）。書いてある形のとおりに読むなら空文字
    - reading: 実際の発音。韓国語は、連音化・濃音化・鼻音化などを反映したカタカナで（数字は spoken の読みで）。中国語は声調記号つきピンイン。それ以外の言語は難しい語だけカタカナで、なければ空文字
    - meaning: その区切りの、文脈に合った自然な日本語の意味
    - breakdown: 語の成り立ち。単語と助詞・語尾・活用に分けて「날씨（天気）＋가（〜が）」「보다（見る）＋-는데（〜けど）」のように。分ける必要がなければ空文字
    - hanja: 漢字語なら、もとの漢字（例: 도시 → 都市、주요 → 主要、공부 → 工夫）。漢字語でなければ空文字
    - note: 解説。助詞・語尾・活用の働き、ニュアンス、似た表現との違い、数字の読み方（漢数詞か固有数詞か、なぜそうなるか）などを1〜3文で具体的に。特になければ空文字
  - translation: 文全体の自然な日本語訳
  - literal: 区切りの順に沿った直訳。語順と文の組み立てがわかるように「／」で区切る
- vocabulary: 学習者が覚える価値のある語（数詞・助数詞も含める）。助詞と固有名詞は除き、同じ語は1回だけ
  - word: テキストに出てきた形
  - lemma: 辞書形（韓国語の用言は「-다」の形、英語の動詞は原形）
  - reading: lemma の発音（reading と同じルール）
  - meaning: 主な日本語訳を1〜3個、「、」区切りで
  - pos: 品詞を日本語で（名詞、動詞、形容詞、副詞、数詞、助数詞 など）
  - hanja: 漢字語なら、もとの漢字。なければ空文字
  - detail: 使い方・ニュアンス・よく一緒に使う語・活用の例などを1〜2文で具体的に
  - example: その語を含む、テキスト中の文
  - exampleTranslation: example の日本語訳
- grammar: テキストに出てくる、覚える価値のある文法・表現パターン（数字の読み方のルールや助数詞の使い方も含める）。同じものは1回だけ
  - pattern: 形（例: -는데, -(으)ㄹ 수 있다, 固有数詞＋개）
  - meaning: 日本語での意味（例: 〜けど、〜のに）
  - explanation: 使い方と接続のしかたを2〜3文で具体的に
  - example: その表現を含む、テキスト中の文
  - exampleTranslation: example の日本語訳`

export function buildUserMessage(text: string, index: number, total: number): string {
  const position =
    total > 1 ? `これは長い文章を${total}つに分けたうちの${index + 1}番目の部分です。\n\n` : ''
  return `${position}次のテキストを解析してください。\n\n<text>\n${text}\n</text>`
}

/** 長文を文・段落の切れ目で maxChars 以下の区間に分ける */
export function splitIntoSegments(input: string, maxChars = DEFAULT_SEGMENT_CHARS): string[] {
  const text = input.replace(/\r\n?/g, '\n').trim()
  if (!text) return []
  if (text.length <= maxChars) return [text]

  const pieces: string[] = []
  for (const paragraph of text.split(/\n+/)) {
    const p = paragraph.trim()
    if (!p) continue
    if (p.length <= maxChars) {
      pieces.push(p)
      continue
    }
    // 文末記号のあとで区切る
    const sentences = p.match(/[^.!?。！？…]+(?:[.!?。！？…]+["'”’」』)]*\s*|$)/g) ?? [p]
    pieces.push(...sentences.map((s) => s.trim()).filter(Boolean))
  }

  const segments: string[] = []
  let current = ''
  for (const piece of pieces) {
    const joiner = current ? '\n' : ''
    if (current && current.length + joiner.length + piece.length > maxChars) {
      segments.push(current)
      current = piece
    } else {
      current += joiner + piece
    }
  }
  if (current) segments.push(current)
  return segments
}

export class AnalyzeError extends Error {
  /** true のとき、残りの区間も同じ理由で失敗するので解析全体を止める（APIキー不正など） */
  constructor(
    message: string,
    readonly stopsAll: boolean = false,
  ) {
    super(message)
    this.name = 'AnalyzeError'
  }
}

export type SegmentPhase = 'thinking' | 'sentences' | 'vocabulary' | 'grammar'

export interface SegmentProgress {
  phase: SegmentPhase
  partial: Partial<SegmentResult>
}

export interface AnalyzeSegmentOptions {
  apiKey: string
  model: ModelId
  text: string
  index: number
  total: number
  signal?: AbortSignal
  onProgress?: (progress: SegmentProgress) => void
}

export function safePartialParse(text: string): Partial<SegmentResult> {
  try {
    const value = partialParse(text)
    return value && typeof value === 'object' ? (value as Partial<SegmentResult>) : {}
  } catch {
    return {}
  }
}

export function phaseOf(text: string): SegmentPhase {
  if (!text) return 'thinking'
  if (text.includes('"grammar"')) return 'grammar'
  if (text.includes('"vocabulary"')) return 'vocabulary'
  return 'sentences'
}

export function normalizeResult(raw: Partial<SegmentResult>): SegmentResult {
  return {
    language: raw.language ?? '',
    languageCode: raw.languageCode ?? '',
    sentences: (raw.sentences ?? []).filter((s) => s && typeof s.original === 'string'),
    vocabulary: (raw.vocabulary ?? []).filter((v) => v && typeof v.meaning === 'string'),
    grammar: (raw.grammar ?? []).filter((g) => g && typeof g.meaning === 'string'),
  }
}

/** 複数のタスクを同時実行数を制限して実行する */
export async function runWithConcurrency(
  count: number,
  task: (index: number) => Promise<void>,
  limit = CONCURRENCY,
): Promise<void> {
  let next = 0
  const workers = Array.from({ length: Math.min(limit, count) }, async () => {
    while (next < count) {
      const i = next++
      await task(i)
    }
  })
  await Promise.all(workers)
}

const keyOf = (s: string) => s.trim().toLowerCase()

/** 区間ごとの結果を1つにまとめる（単語・文法は重複を除く） */
export function mergeResults(results: Partial<SegmentResult>[]): SegmentResult {
  const sentences: Sentence[] = []
  const vocabulary: VocabItem[] = []
  const grammar: GrammarPoint[] = []
  const seenVocab = new Set<string>()
  const seenGrammar = new Set<string>()
  let language = ''
  let languageCode = ''

  for (const r of results) {
    if (!language && r.language) language = r.language
    if (!languageCode && r.languageCode) languageCode = r.languageCode
    sentences.push(...(r.sentences ?? []))
    for (const v of r.vocabulary ?? []) {
      const k = keyOf(v.lemma || v.word || '')
      if (!k || seenVocab.has(k)) continue
      seenVocab.add(k)
      vocabulary.push(v)
    }
    for (const g of r.grammar ?? []) {
      const k = keyOf(g.pattern || '')
      if (!k || seenGrammar.has(k)) continue
      seenGrammar.add(k)
      grammar.push(g)
    }
  }
  return { language, languageCode, sentences, vocabulary, grammar }
}

export function makeTitle(text: string): string {
  const firstLine = text.trim().split(/\n/)[0] ?? ''
  return firstLine.length > 28 ? `${firstLine.slice(0, 28)}…` : firstLine || '無題のテキスト'
}

export function buildAnalysis(
  id: string,
  sourceText: string,
  results: Partial<SegmentResult>[],
  createdAt: number = Date.now(),
): Analysis {
  const merged = mergeResults(results)
  return {
    id,
    title: makeTitle(sourceText),
    createdAt,
    sourceText,
    ...merged,
  }
}
