// KUGIRI — テキストを区切って覚える言語学習アプリの型定義

/** 文の中の「区切り」（意味のまとまり） */
export interface Chunk {
  text: string
  /** 数字・記号などの実際の読み方（その言語の文字）。書いてあるとおりに読むなら空 */
  spoken?: string
  reading: string
  meaning: string
  /** 語の成り立ち（例: 날씨（天気）＋가（〜が）） */
  breakdown?: string
  /** 漢字語のもとの漢字 */
  hanja?: string
  note: string
}

export interface Sentence {
  original: string
  chunks: Chunk[]
  translation: string
  /** 区切りの順に沿った直訳 */
  literal?: string
}

export interface VocabItem {
  word: string
  lemma: string
  reading: string
  meaning: string
  pos: string
  /** 漢字語のもとの漢字 */
  hanja?: string
  /** 使い方・ニュアンスなど */
  detail?: string
  example: string
  exampleTranslation: string
}

export interface GrammarPoint {
  pattern: string
  meaning: string
  explanation: string
  example: string
  exampleTranslation: string
}

/** 1回のAPI呼び出し（長文の1区間）で返ってくる結果 */
export interface SegmentResult {
  language: string
  languageCode: string
  sentences: Sentence[]
  vocabulary: VocabItem[]
  grammar: GrammarPoint[]
}

/** 保存される解析結果 */
export interface Analysis {
  id: string
  title: string
  createdAt: number
  sourceText: string
  language: string
  languageCode: string
  sentences: Sentence[]
  vocabulary: VocabItem[]
  grammar: GrammarPoint[]
  isSample?: boolean
}

export type CardKind = 'word' | 'phrase' | 'grammar'

/** 暗記リストのカード */
export interface StudyCard {
  id: string
  kind: CardKind
  front: string
  reading: string
  back: string
  note: string
  example: string
  exampleTranslation: string
  language: string
  languageCode: string
  source: string
  createdAt: number
  /** Leitner box 0〜6。大きいほど定着している */
  box: number
  /** 次に復習する時刻 (ms) */
  due: number
  reviews: number
  lapses: number
  /** 品詞（単語カードのとき） */
  pos?: string
  /** 漢字語のもとの漢字 */
  hanja?: string
  /** 数字などの実際の読み方（読み上げにも使う） */
  spoken?: string
  /** 本文に出てきた形（活用形など）。例文の中で目印をつけるのに使う */
  form?: string
  lastGrade?: 'again' | 'hard' | 'good'
  lastReviewed?: number
}

/**
 * 「保存した文章」の一覧に出す情報。
 * 本文と解析結果は区間ごとに AnalysisPart として別に保存する（長文でも1件の上限を超えないように）。
 */
export interface AnalysisMeta {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  language: string
  languageCode: string
  /** 区間の数 */
  parts: number
  /** 解析が終わった区間の数 */
  doneParts: number
  sentenceCount: number
  vocabCount: number
}

/** 保存した文章の1区間（原文と、その解析結果。まだなら null） */
export interface AnalysisPart {
  /** 区間の番号を文字列にしたもの（"0", "1", …） */
  id: string
  index: number
  text: string
  result: SegmentResult | null
}

/** フラッシュカード1回分の記録 */
export interface StudySession {
  at: number
  title: string
  total: number
  good: number
  hard: number
  again: number
  ms: number
}

/** 1日分の学習記録（id は YYYY-MM-DD） */
export interface DayLog {
  id: string
  good: number
  hard: number
  again: number
  ms: number
  sessions: StudySession[]
}

export type ModelId = 'claude-opus-5-5' | 'claude-sonnet-5-5' | 'claude-haiku-5-5'

export interface Settings {
  apiKey: string
  model: ModelId
  speechRate: number
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: '',
  model: 'claude-opus-5-5',
  speechRate: 0.9,
}

export const MODEL_OPTIONS: { id: ModelId; label: string; hint: string }[] = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', hint: '高精度（おすすめ）' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', hint: 'バランス型' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', hint: '高速・低コスト' },
]
