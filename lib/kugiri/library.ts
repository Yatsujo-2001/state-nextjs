// 「保存した文章」の組み立て。一覧用の情報（AnalysisMeta）と区間（AnalysisPart）を行き来する。

import { mergeResults } from './core'
import type { Analysis, AnalysisMeta, AnalysisPart, SegmentResult } from './types'

export const byNewestMeta = (a: AnalysisMeta, b: AnalysisMeta) => b.createdAt - a.createdAt

export function makePart(index: number, text: string, result: SegmentResult | null = null): AnalysisPart {
  return { id: String(index), index, text, result }
}

const sortParts = (parts: AnalysisPart[]) => [...parts].sort((a, b) => a.index - b.index)

/** 区間の状態から一覧用の情報を作る */
export function metaFrom(base: { id: string; title: string; createdAt: number }, parts: AnalysisPart[]): AnalysisMeta {
  const done = sortParts(parts).filter((p) => p.result)
  const merged = mergeResults(done.map((p) => p.result as SegmentResult))
  return {
    id: base.id,
    title: base.title,
    createdAt: base.createdAt,
    updatedAt: Date.now(),
    language: merged.language,
    languageCode: merged.languageCode,
    parts: parts.length,
    doneParts: done.length,
    sentenceCount: merged.sentences.length,
    vocabCount: merged.vocabulary.length,
  }
}

/** 一覧の情報と区間から、画面に出す解析結果を組み立てる */
export function materialize(meta: AnalysisMeta, parts: AnalysisPart[]): Analysis {
  const sorted = sortParts(parts)
  const merged = mergeResults(sorted.filter((p) => p.result).map((p) => p.result as SegmentResult))
  return {
    id: meta.id,
    title: meta.title,
    createdAt: meta.createdAt,
    sourceText: sorted.map((p) => p.text).join('\n'),
    language: merged.language || meta.language,
    languageCode: merged.languageCode || meta.languageCode,
    sentences: merged.sentences,
    vocabulary: merged.vocabulary,
    grammar: merged.grammar,
  }
}

export const isComplete = (meta: AnalysisMeta) => meta.doneParts >= meta.parts

const SENTENCES_PER_PART = 12

/** 以前の形式（1件にすべて入った解析）を、区間に分け直す */
export function splitLegacy(a: Analysis): { meta: AnalysisMeta; parts: AnalysisPart[] } {
  const base = { language: a.language ?? '', languageCode: a.languageCode ?? '' }
  const sentences = Array.isArray(a.sentences) ? a.sentences : []
  const parts: AnalysisPart[] = []
  for (let i = 0; i < sentences.length; i += SENTENCES_PER_PART) {
    const group = sentences.slice(i, i + SENTENCES_PER_PART)
    parts.push(
      makePart(parts.length, group.map((s) => s.original).join(' '), { ...base, sentences: group, vocabulary: [], grammar: [] }),
    )
  }
  // 単語と文法は最後の区間にまとめる
  parts.push(
    makePart(parts.length, '', {
      ...base,
      sentences: [],
      vocabulary: Array.isArray(a.vocabulary) ? a.vocabulary : [],
      grammar: Array.isArray(a.grammar) ? a.grammar : [],
    }),
  )
  const meta = metaFrom({ id: a.id, title: a.title || '無題のテキスト', createdAt: a.createdAt || Date.now() }, parts)
  return { meta, parts }
}
