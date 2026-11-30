'use client'

import { useState } from 'react'
import { cardFromChunk, cardFromGrammar, cardFromVocab, cardKey } from '@/lib/kugiri/cards'
import type { SegmentPhase } from '@/lib/kugiri/core'
import { REQUIRES_API_KEY } from '@/lib/kugiri/platform'
import { speak } from '@/lib/kugiri/speech'
import type { Chunk, GrammarPoint, Sentence, StudyCard, VocabItem } from '@/lib/kugiri/types'
import {
  AddButton,
  ArrowLeftIcon,
  Button,
  CARD,
  FOREIGN_FONT,
  Pill,
  PlusIcon,
  SectionTitle,
  SpeakButton,
  Toggle,
} from './ui'
import { WordCard } from './VocabPreview'

export type ResultBlock =
  | { kind: 'sentences'; sentences: Sentence[] }
  | { kind: 'running'; sentences: Partial<Sentence>[]; phase: SegmentPhase; text: string }
  | { kind: 'pending'; text: string }
  | { kind: 'error'; text: string; message: string; segmentIndex: number }

const PHASE_LABEL: Record<SegmentPhase, string> = {
  thinking: '文の構造を読み解いています',
  sentences: '区切っています',
  vocabulary: '単語を抜き出しています',
  grammar: '文法をまとめています',
}

/** 結果画面に先に見せておく単語の数（残りは単語プレビューで） */
const PREVIEW_COUNT = 3

interface CardContext {
  language: string
  languageCode: string
  source: string
}

interface DisplayOptions {
  showReading: boolean
  hideMeaning: boolean
  showTranslation: boolean
}

interface ResultViewProps {
  title: string
  language: string
  languageCode: string
  blocks: ResultBlock[]
  vocabulary: VocabItem[]
  grammar: GrammarPoint[]
  isSample?: boolean
  live?: { done: number; total: number }
  hasErrors?: boolean
  cardKeys: Set<string>
  speechRate: number
  onAddCards: (cards: StudyCard[]) => void
  onBack: () => void
  onPreview: () => void
  onPractice?: () => void
  onRetry?: (segmentIndex: number) => void
  onRetryAll?: () => void
  onCancel?: () => void
  onSavePartial?: () => void
}

export default function ResultView(props: ResultViewProps) {
  const { title, language, languageCode, blocks, vocabulary, grammar, isSample, live, hasErrors, cardKeys, speechRate, onAddCards } = props
  const [display, setDisplay] = useState<DisplayOptions>({ showReading: true, hideMeaning: false, showTranslation: true })
  const ctx: CardContext = { language, languageCode, source: title }
  const say = (text: string) => speak(text, languageCode, speechRate)

  const sentenceCount = blocks.reduce(
    (n, b) => n + (b.kind === 'sentences' || b.kind === 'running' ? b.sentences.length : 0),
    0,
  )
  const newGrammar = grammar.filter((g) => !cardKeys.has(cardKey('grammar', g.pattern)))

  let sentenceNo = 0

  return (
    <div className="pb-28">
      <button type="button" onClick={props.onBack} className="-ml-1 mb-4 inline-flex items-center gap-1 text-sm font-bold text-kg-muted hover:text-kg-ink">
        <ArrowLeftIcon className="h-5 w-5" /> 戻る
      </button>

      <header className="mb-5">
        <h1 className="text-2xl font-bold leading-snug" style={FOREIGN_FONT}>
          {title}
        </h1>
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-kg-muted">
          {language && <Pill>{language}</Pill>}
          <span>{sentenceCount}文</span>
          <span>・ 単語 {vocabulary.length}</span>
          <span>・ 文法 {grammar.length}</span>
        </p>
      </header>

      {isSample && (
        <div className="mb-5 rounded-2xl bg-kg-soft px-4 py-3 text-sm leading-relaxed text-kg-purple">
          これはサンプルです。区切りをタップすると解説が出ます。下の「フラッシュカードで練習」で単語の練習もできます。
          {REQUIRES_API_KEY ? '自分のテキストを解析するには、右上の設定から APIキーを登録してください。' : '自分のテキストは「解析」画面に貼り付けて試せます。'}
        </div>
      )}

      {live && (
        <div className={`${CARD} mb-5 px-5 py-4`}>
          <div className="flex items-center justify-between gap-3 text-sm text-kg-muted">
            <span>
              解析中… {live.done} / {live.total} 区間
            </span>
            {props.onCancel && (
              <button type="button" onClick={props.onCancel} className="font-bold text-kg-again hover:underline">
                中止
              </button>
            )}
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-kg-line">
            <div className="h-full rounded-full bg-kg-purple transition-all duration-500" style={{ width: `${Math.max(6, (live.done / live.total) * 100)}%` }} />
          </div>
        </div>
      )}

      {hasErrors && !live && (
        <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl bg-[#fff3f4] px-4 py-3 text-sm text-kg-again">
          <span className="mr-auto">一部の区間を解析できませんでした。</span>
          {props.onRetryAll && (
            <Button variant="secondary" onClick={props.onRetryAll} className="px-4 py-2 text-xs">
              エラー区間を再試行
            </Button>
          )}
          {props.onSavePartial && (
            <Button variant="ghost" onClick={props.onSavePartial} className="px-4 py-2 text-xs">
              完了分だけ保存
            </Button>
          )}
        </div>
      )}

      <div className="space-y-4">
        {blocks.map((block, i) => {
          if (block.kind === 'pending') {
            return (
              <div key={i} className="rounded-[24px] border-2 border-dashed border-kg-line p-5">
                <p className="mb-2 text-xs font-bold text-kg-muted">待機中</p>
                <p className="line-clamp-3 text-base leading-relaxed text-kg-faint" style={FOREIGN_FONT}>
                  {block.text}
                </p>
              </div>
            )
          }
          if (block.kind === 'error') {
            return (
              <div key={i} className="rounded-[24px] bg-[#fff3f4] p-5">
                <p className="mb-2 text-sm font-bold text-kg-again">{block.message}</p>
                <p className="mb-3 line-clamp-3 text-base leading-relaxed text-kg-muted" style={FOREIGN_FONT}>
                  {block.text}
                </p>
                {props.onRetry && (
                  <Button variant="secondary" onClick={() => props.onRetry?.(block.segmentIndex)} className="px-4 py-2 text-xs">
                    この区間を再試行
                  </Button>
                )}
              </div>
            )
          }
          const items = block.sentences.map((s, k) => {
            sentenceNo += 1
            return (
              <SentenceCard
                key={`${i}-${k}`}
                number={sentenceNo}
                sentence={s}
                display={display}
                cardKeys={cardKeys}
                ctx={ctx}
                onSpeak={say}
                onAddCards={onAddCards}
              />
            )
          })
          if (block.kind === 'running') {
            return (
              <div key={i} className="space-y-4">
                {items}
                <div className="rounded-[24px] bg-kg-soft p-5">
                  <p className="flex items-center gap-2 text-sm font-bold text-kg-purple">
                    <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-kg-purple" />
                    {PHASE_LABEL[block.phase]}…
                  </p>
                  {block.sentences.length === 0 && (
                    <p className="mt-2 line-clamp-3 text-base leading-relaxed text-kg-muted" style={FOREIGN_FONT}>
                      {block.text}
                    </p>
                  )}
                </div>
              </div>
            )
          }
          return items
        })}
      </div>

      {vocabulary.length > 0 && (
        <section className="mt-12">
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h2 className="bg-gradient-to-r from-kg-purple to-kg-pink bg-clip-text text-xl font-bold text-transparent">単語プレビュー</h2>
              <p className="mt-1 text-sm text-kg-muted">この文章で覚えたい単語 {vocabulary.length}語</p>
            </div>
            <button type="button" onClick={props.onPreview} className="shrink-0 text-sm font-bold text-kg-purple hover:underline">
              すべて見る →
            </button>
          </div>
          <ul className="space-y-4">
            {vocabulary.slice(0, PREVIEW_COUNT).map((v, i) => (
              <li key={i}>
                <WordCard
                  item={v}
                  added={cardKeys.has(cardKey('word', v.lemma || v.word))}
                  hideMeaning={display.hideMeaning}
                  onSpeak={() => say(v.lemma || v.word)}
                  onAdd={() => onAddCards([cardFromVocab(v, ctx)])}
                />
              </li>
            ))}
          </ul>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            {props.onPractice && (
              <Button variant="primary" onClick={props.onPractice} className="py-3.5 text-base sm:flex-1">
                {vocabulary.length}語をフラッシュカードで練習
              </Button>
            )}
            {vocabulary.length > PREVIEW_COUNT && (
              <Button variant="secondary" onClick={props.onPreview} className="py-3.5">
                すべての単語を見る（{vocabulary.length}）
              </Button>
            )}
          </div>
        </section>
      )}

      {grammar.length > 0 && (
        <section className="mt-12">
          <SectionTitle
            right={
              newGrammar.length > 0 && (
                <Button variant="secondary" className="px-4 py-2 text-xs" onClick={() => onAddCards(newGrammar.map((g) => cardFromGrammar(g, ctx)))}>
                  <PlusIcon className="h-4 w-4 text-kg-purple" /> すべて追加（{newGrammar.length}）
                </Button>
              )
            }
          >
            文法・表現
          </SectionTitle>
          <ul className="space-y-4">
            {grammar.map((g, i) => (
              <GrammarCard
                key={i}
                item={g}
                added={cardKeys.has(cardKey('grammar', g.pattern))}
                hideMeaning={display.hideMeaning}
                onAdd={() => onAddCards([cardFromGrammar(g, ctx)])}
              />
            ))}
          </ul>
        </section>
      )}

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-kg-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-center gap-2 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
          <Toggle label="読み" checked={display.showReading} onChange={(v) => setDisplay((d) => ({ ...d, showReading: v }))} />
          <Toggle label="意味を隠す" checked={display.hideMeaning} onChange={(v) => setDisplay((d) => ({ ...d, hideMeaning: v }))} />
          <Toggle label="全文訳" checked={display.showTranslation} onChange={(v) => setDisplay((d) => ({ ...d, showTranslation: v }))} />
        </div>
      </div>
    </div>
  )
}

function SentenceCard({
  number,
  sentence,
  display,
  cardKeys,
  ctx,
  onSpeak,
  onAddCards,
}: {
  number: number
  sentence: Partial<Sentence>
  display: DisplayOptions
  cardKeys: Set<string>
  ctx: CardContext
  onSpeak: (text: string) => void
  onAddCards: (cards: StudyCard[]) => void
}) {
  const [selected, setSelected] = useState<number | null>(null)
  const [revealTranslation, setRevealTranslation] = useState(false)
  const chunks = (sentence.chunks ?? []).filter((c): c is Chunk => !!c && typeof c.text === 'string')
  const complete = typeof sentence.translation === 'string'
  const full: Sentence = {
    original: sentence.original ?? chunks.map((c) => c.text).join(' '),
    chunks,
    translation: sentence.translation ?? '',
  }
  const isAdded = (c: Chunk) => cardKeys.has(cardKey('phrase', cardFromChunk(c, full, ctx).front))
  const notAdded = complete ? chunks.filter((c) => c.meaning && !isAdded(c)) : []
  const current = selected !== null ? chunks[selected] : null

  return (
    <article className={`${CARD} p-5`}>
      <div className="mb-3 flex items-center justify-between">
        <span className="text-sm font-bold tabular-nums text-kg-purple">{String(number).padStart(2, '0')}</span>
        <div className="-mr-2 -mt-1 flex items-center">
          {notAdded.length > 0 && (
            <button
              type="button"
              onClick={() => onAddCards(notAdded.map((c) => cardFromChunk(c, full, ctx)))}
              className="mr-1 rounded-full px-3 py-1.5 text-xs font-bold text-kg-muted hover:bg-kg-pill hover:text-kg-ink"
            >
              ＋ 区切りを全部追加
            </button>
          )}
          <SpeakButton label="文を読み上げ" onSpeak={() => onSpeak(full.original)} />
        </div>
      </div>

      {chunks.length === 0 && full.original && (
        <p className="text-lg leading-relaxed text-kg-muted" style={FOREIGN_FONT}>
          {full.original}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {chunks.map((c, i) => {
          const active = selected === i
          const added = complete && isAdded(c)
          return (
            <button
              key={i}
              type="button"
              onClick={() => setSelected(active ? null : i)}
              aria-pressed={active}
              className={`relative flex min-w-[3rem] flex-col items-start rounded-2xl px-3.5 py-2.5 text-left transition ${
                active ? 'bg-kg-soft ring-2 ring-kg-purple' : 'bg-kg-bg hover:bg-[#eceef3]'
              }`}
            >
              {added && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-kg-good" aria-label="単語帳に追加済み" />}
              <span className="text-xl font-medium leading-tight text-kg-ink" style={FOREIGN_FONT}>
                {c.text}
              </span>
              {display.showReading && c.reading && <span className="mt-0.5 text-[11px] leading-tight text-kg-muted">{c.reading}</span>}
              <span className={`mt-1 text-[13px] font-medium leading-snug text-kg-purple ${display.hideMeaning && !active ? 'select-none blur-[5px]' : ''}`}>
                {c.meaning ?? '…'}
              </span>
            </button>
          )
        })}
      </div>

      {current && (
        <div className="mt-3 rounded-2xl bg-kg-soft p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-2xl font-bold text-kg-ink" style={FOREIGN_FONT}>
                {current.text}
              </p>
              {current.reading && <p className="mt-0.5 text-xs text-kg-muted">{current.reading}</p>}
            </div>
            <SpeakButton label="区切りを読み上げ" onSpeak={() => onSpeak(current.text)} className="-mr-2 -mt-1" />
          </div>
          <p className="mt-2 text-base font-bold text-kg-ink">{current.meaning}</p>
          {current.note && (
            <p className="mt-2 text-sm leading-relaxed text-kg-sub">
              <span className="mr-1.5 rounded-full bg-white px-2 py-0.5 text-[10px] font-bold text-kg-purple">ポイント</span>
              {current.note}
            </p>
          )}
          {complete && current.meaning && (
            <div className="mt-3">
              <AddButton added={isAdded(current)} onAdd={() => onAddCards([cardFromChunk(current, full, ctx)])} />
            </div>
          )}
        </div>
      )}

      {display.showTranslation && (
        <div className="mt-4 border-t border-kg-line pt-3">
          {complete ? (
            <button
              type="button"
              onClick={() => setRevealTranslation((v) => !v)}
              className={`text-left text-[15px] leading-relaxed text-kg-muted ${display.hideMeaning && !revealTranslation ? 'select-none blur-[5px]' : ''}`}
            >
              {full.translation}
            </button>
          ) : (
            <p className="text-sm text-kg-faint">訳を作成中…</p>
          )}
        </div>
      )}
    </article>
  )
}

function GrammarCard({
  item,
  added,
  hideMeaning,
  onAdd,
}: {
  item: GrammarPoint
  added: boolean
  hideMeaning: boolean
  onAdd: () => void
}) {
  const [reveal, setReveal] = useState(false)
  return (
    <li className={`${CARD} px-6 pb-6 pt-5`}>
      <div className="flex items-start justify-between gap-2">
        <Pill>文法</Pill>
        <div className="-mr-3 -mt-2">
          <AddButton compact added={added} onAdd={onAdd} />
        </div>
      </div>
      <p className="mt-3 text-2xl font-bold text-kg-ink" style={FOREIGN_FONT}>
        {item.pattern}
      </p>
      <button
        type="button"
        onClick={() => setReveal((v) => !v)}
        className={`mt-1 block text-left text-lg text-kg-sub ${hideMeaning && !reveal ? 'select-none blur-[6px]' : ''}`}
      >
        {item.meaning}
      </button>
      {item.explanation && <p className="mt-2 text-sm leading-relaxed text-kg-muted">{item.explanation}</p>}
      {item.example && (
        <p className="mt-3 rounded-2xl bg-kg-bg px-4 py-3 text-sm leading-relaxed text-kg-sub" style={FOREIGN_FONT}>
          {item.example}
        </p>
      )}
    </li>
  )
}
