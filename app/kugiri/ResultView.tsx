'use client'

import { useState } from 'react'
import { cardFromChunk, cardFromGrammar, cardFromVocab, cardKey } from '@/lib/kugiri/cards'
import type { SegmentPhase } from '@/lib/kugiri/core'
import { speak, useIsSpeaking } from '@/lib/kugiri/speech'
import type { Chunk, GrammarPoint, Sentence, StudyCard, VocabItem } from '@/lib/kugiri/types'
import {
  AddButton,
  ArrowLeftIcon,
  Button,
  CARD,
  CheckIcon,
  FOREIGN_FONT,
  Furigana,
  InfoRow,
  Pill,
  PlusIcon,
  Ruby,
  SectionTitle,
  SpeakButton,
  SpeakText,
  Toggle,
} from './ui'
import NumberTable from './NumberTable'
import { WordCard } from './VocabPreview'

export type ResultBlock =
  | { kind: 'sentences'; sentences: Sentence[] }
  | { kind: 'running'; sentences: Partial<Sentence>[]; phase: SegmentPhase; text: string }
  | { kind: 'pending'; text: string; idle?: boolean }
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
  /** 「保存した文章」に入っているか */
  saved?: boolean
  /** 本文を読み込み中 */
  loading?: boolean
  /** 本文が見つからない */
  missing?: boolean
  /** 途中まで解析した文章 */
  incomplete?: { done: number; total: number }
  onResume?: () => void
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
    <div className="pb-8">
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
          {props.saved && (
            <span className="ml-1 inline-flex items-center gap-0.5 font-medium text-kg-good">
              <CheckIcon className="h-3.5 w-3.5" /> 保存済み
            </span>
          )}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Toggle label="読み" checked={display.showReading} onChange={(v) => setDisplay((d) => ({ ...d, showReading: v }))} />
          <Toggle label="意味を隠す" checked={display.hideMeaning} onChange={(v) => setDisplay((d) => ({ ...d, hideMeaning: v }))} />
          <Toggle label="全文訳" checked={display.showTranslation} onChange={(v) => setDisplay((d) => ({ ...d, showTranslation: v }))} />
        </div>
      </header>

      {isSample && (
        <div className="mb-5 rounded-2xl bg-kg-soft px-4 py-3 text-sm leading-relaxed text-kg-purple">
          サンプルです。区切りをタップすると解説が出ます。
        </div>
      )}

      {props.incomplete && !live && (
        <div className={`${CARD} mb-5 flex flex-wrap items-center gap-3 px-5 py-4`}>
          <div className="mr-auto">
            <p className="text-sm font-bold">途中まで解析しています</p>
            <p className="mt-0.5 text-xs tabular-nums text-kg-muted">
              {props.incomplete.done} / {props.incomplete.total}
            </p>
          </div>
          {props.onResume && (
            <Button variant="primary" onClick={props.onResume} className="px-5 py-2.5">
              続きを解析
            </Button>
          )}
        </div>
      )}

      {props.loading && <p className="py-10 text-center text-sm text-kg-muted">読み込み中…</p>}
      {props.missing && <p className="py-10 text-center text-sm text-kg-muted">本文を読み込めませんでした</p>}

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
          <span className="mr-auto">一部を解析できませんでした{props.saved ? '（できた分は保存済み）' : ''}</span>
          {props.onRetryAll && (
            <Button variant="secondary" onClick={props.onRetryAll} className="px-4 py-2 text-xs">
              再試行
            </Button>
          )}
        </div>
      )}

      <div className="space-y-4">
        {blocks.map((block, i) => {
          if (block.kind === 'pending') {
            return (
              <div key={i} className="rounded-[24px] border-2 border-dashed border-kg-line p-5">
                <p className="mb-2 text-xs font-bold text-kg-muted">{block.idle ? 'まだ解析していません' : '待機中'}</p>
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
                rate={speechRate}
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
              <p className="mt-1 text-sm text-kg-muted">{vocabulary.length}語</p>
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
                  showReading={display.showReading}
                  lang={languageCode}
                  rate={speechRate}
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
                showReading={display.showReading}
                lang={languageCode}
                rate={speechRate}
                onAdd={() => onAddCards([cardFromGrammar(g, ctx)])}
              />
            ))}
          </ul>
        </section>
      )}

    </div>
  )
}

function SentenceCard({
  number,
  sentence,
  display,
  cardKeys,
  ctx,
  rate,
  onSpeak,
  onAddCards,
}: {
  number: number
  sentence: Partial<Sentence>
  display: DisplayOptions
  cardKeys: Set<string>
  ctx: CardContext
  rate: number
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
    literal: sentence.literal ?? '',
  }
  // 数字などが入っている文は、実際の読み方をつないで読み上げる（9개 → 아홉 개）
  const spokenSentence = chunks.some((c) => c.spoken)
    ? chunks.map(spokenOf).join(/^(zh|ja|th)/i.test(ctx.languageCode) ? '' : ' ')
    : full.original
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
          <SpeakButton label="文を読み上げ" onSpeak={() => onSpeak(spokenSentence)} text={spokenSentence} />
        </div>
      </div>

      {chunks.length === 0 && full.original && (
        <p className="text-lg leading-relaxed text-kg-muted" style={FOREIGN_FONT}>
          {full.original}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {chunks.map((c, i) => (
          <ChunkChip
            key={i}
            chunk={c}
            active={selected === i}
            added={complete && isAdded(c)}
            display={display}
            onTap={() => {
              // タップした区切りを読み上げて、解説を開く（もう一度タップで閉じる）
              onSpeak(spokenOf(c))
              setSelected(selected === i ? null : i)
            }}
          />
        ))}
      </div>

      {current && (
        <div className="mt-3 rounded-2xl bg-kg-soft p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 pt-1">
              <SpeakText text={spokenOf(current)} lang={ctx.languageCode} rate={rate} className="text-2xl font-bold leading-relaxed text-kg-ink" style={FOREIGN_FONT}>
                <Ruby text={current.text} reading={current.reading} rtClassName="text-xs text-kg-muted" align="start" />
              </SpeakText>
            </div>
            <SpeakButton label="区切りを読み上げ" onSpeak={() => onSpeak(spokenOf(current))} text={spokenOf(current)} className="-mr-2 -mt-1" />
          </div>
          <p className="mt-1 text-lg font-bold leading-snug text-kg-ink">{current.meaning}</p>
          <NumberTable text={current.text} spoken={current.spoken} />
          <dl className="mt-3 space-y-2">
            {current.spoken && (
              <InfoRow label="読み方">
                <SpeakText text={current.spoken} lang={ctx.languageCode} rate={rate} className="font-bold text-kg-ink" style={FOREIGN_FONT} />
                {current.reading && <span className="ml-1.5 text-kg-muted">{current.reading}</span>}
              </InfoRow>
            )}
            {current.breakdown && (
              <InfoRow label="成り立ち">
                <span style={FOREIGN_FONT}>
                  <Furigana text={current.breakdown} show={display.showReading} />
                </span>
              </InfoRow>
            )}
            {current.hanja && <InfoRow label="漢字">{current.hanja}</InfoRow>}
            {current.note && (
              <InfoRow label="解説">
                <Furigana text={current.note} show={display.showReading} />
              </InfoRow>
            )}
          </dl>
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
              className={`block text-left ${display.hideMeaning && !revealTranslation ? 'select-none blur-[5px]' : ''}`}
            >
              <span className="block text-[15px] leading-relaxed text-kg-muted">{full.translation}</span>
              {full.literal && (
                <span className="mt-1.5 flex items-start gap-2 text-xs leading-relaxed text-kg-faint">
                  <span className="shrink-0 font-bold">直訳</span>
                  <span>{full.literal}</span>
                </span>
              )}
            </button>
          ) : (
            <p className="text-sm text-kg-faint">訳を作成中…</p>
          )}
        </div>
      )}
    </article>
  )
}

/** 読み上げる文字（数字などは実際の読み方） */
function spokenOf(c: Chunk): string {
  return c.spoken?.trim() || c.text
}

/** 区切り1つ。読み上げ中はふちが光る */
function ChunkChip({
  chunk,
  active,
  added,
  display,
  onTap,
}: {
  chunk: Chunk
  active: boolean
  added: boolean
  display: DisplayOptions
  onTap: () => void
}) {
  const speaking = useIsSpeaking(spokenOf(chunk))
  const showReading = display.showReading && !!chunk.reading
  return (
    <button
      type="button"
      onClick={onTap}
      aria-pressed={active}
      className={`relative flex min-w-[3rem] flex-col items-start rounded-2xl px-3.5 pb-2.5 text-left transition ${showReading ? 'pt-1.5' : 'pt-2.5'} ${
        active || speaking ? 'bg-kg-soft ring-2 ring-kg-purple' : 'bg-kg-bg hover:bg-[#eceef3]'
      }`}
    >
      {added && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-kg-good" aria-label="単語帳に追加済み" />}
      <span className="text-xl font-medium leading-tight text-kg-ink" style={FOREIGN_FONT}>
        <Ruby text={chunk.text} reading={chunk.reading} show={showReading} align="start" />
      </span>
      {display.showReading && chunk.spoken && (
        <span className="mt-1 rounded-md bg-white px-1.5 py-px text-[12px] font-medium leading-snug text-kg-blue" style={FOREIGN_FONT}>
          {chunk.spoken}
        </span>
      )}
      <span className={`mt-1 text-[13px] font-medium leading-snug text-kg-purple ${display.hideMeaning && !active ? 'select-none blur-[5px]' : ''}`}>
        {chunk.meaning ?? '…'}
      </span>
    </button>
  )
}

function GrammarCard({
  item,
  added,
  hideMeaning,
  showReading,
  lang,
  rate,
  onAdd,
}: {
  item: GrammarPoint
  added: boolean
  hideMeaning: boolean
  showReading: boolean
  lang: string
  rate: number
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
      <p className="mt-3">
        <SpeakText text={item.pattern} lang={lang} rate={rate} className="text-2xl font-bold text-kg-ink" style={FOREIGN_FONT}>
          <Furigana text={item.pattern} show={showReading} rtClassName="text-xs text-kg-muted" leading="leading-[1.9]" />
        </SpeakText>
      </p>
      <button
        type="button"
        onClick={() => setReveal((v) => !v)}
        className={`mt-1 block text-left text-lg text-kg-sub ${hideMeaning && !reveal ? 'select-none blur-[6px]' : ''}`}
      >
        {item.meaning}
      </button>
      {item.explanation && (
        <p className="mt-2 text-sm leading-relaxed text-kg-muted">
          <Furigana text={item.explanation} show={showReading} rtClassName="text-[10px] text-kg-faint" />
        </p>
      )}
      {item.example && (
        <p className="mt-3 rounded-2xl bg-kg-bg px-4 py-3 text-sm leading-relaxed text-kg-sub">
          <SpeakText text={item.example} lang={lang} rate={rate} style={FOREIGN_FONT} />
        </p>
      )}
    </li>
  )
}
