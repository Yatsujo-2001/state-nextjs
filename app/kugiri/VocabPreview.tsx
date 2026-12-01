'use client'

import { useEffect, useRef, useState } from 'react'
import { cardFromVocab, cardKey } from '@/lib/kugiri/cards'
import { speak } from '@/lib/kugiri/speech'
import type { StudyCard, VocabItem } from '@/lib/kugiri/types'
import { AddButton, Button, CARD, CloseIcon, FOREIGN_FONT, IconButton, ListIcon, PageTitle, Pill, Furigana, Ruby, SpeakButton, SpeakText } from './ui'

/** 参考画像のような単語カード（品詞・単語・読み・意味・くわしい解説・例文） */
export function WordCard({
  item,
  added,
  hideMeaning = false,
  showReading = true,
  lang,
  rate,
  onAdd,
}: {
  item: VocabItem
  added?: boolean
  hideMeaning?: boolean
  showReading?: boolean
  lang: string
  rate: number
  onAdd?: () => void
}) {
  const [reveal, setReveal] = useState(false)
  const lemma = item.lemma || item.word
  const hidden = hideMeaning && !reveal
  const blur = hidden ? 'select-none blur-[6px]' : ''
  return (
    <article className={`${CARD} px-6 pb-6 pt-5`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Pill>{item.pos || '単語'}</Pill>
          {item.hanja && <Pill className="bg-kg-soft text-kg-purple">漢字 {item.hanja}</Pill>}
        </div>
        <div className="-mr-3 -mt-2 flex items-center">
          <SpeakButton label={`${lemma} を読み上げ`} onSpeak={() => speak(lemma, lang, rate)} text={lemma} />
          {onAdd && <AddButton compact added={!!added} onAdd={onAdd} />}
        </div>
      </div>
      <p className="mt-3">
        <SpeakText text={lemma} lang={lang} rate={rate} className="text-[30px] font-bold leading-snug tracking-tight text-kg-ink" style={FOREIGN_FONT}>
          <Ruby text={lemma} reading={item.reading} show={showReading} rtClassName="text-[13px] text-kg-muted" align="start" />
        </SpeakText>
      </p>
      <button type="button" onClick={() => setReveal((v) => !v)} className={`mt-1 block text-left text-lg font-medium text-kg-ink ${blur}`}>
        {item.meaning}
      </button>
      {item.word && item.word !== lemma && (
        <p className="mt-1 text-xs text-kg-muted">
          本文では「
          <span style={FOREIGN_FONT}>
            <Furigana text={item.word} show={showReading} leading="leading-[2.1]" />
          </span>
          」
        </p>
      )}
      {item.detail && (
        <p className={`mt-2.5 text-sm leading-relaxed text-kg-sub ${blur}`}>
          <Furigana text={item.detail} show={showReading} />
        </p>
      )}
      {item.example && (
        <div className="mt-3 rounded-2xl bg-kg-bg px-4 py-3">
          <p className="text-[15px] leading-relaxed text-kg-ink">
            <SpeakText text={item.example} lang={lang} rate={rate} style={FOREIGN_FONT} />
          </p>
          {item.exampleTranslation && <p className={`mt-1 text-xs leading-relaxed text-kg-muted ${blur}`}>{item.exampleTranslation}</p>}
        </div>
      )}
    </article>
  )
}

/** 単語プレビュー（参考画像1）。下のバーで何語目まで見たかがわかる */
export default function VocabPreview({
  title,
  languageCode,
  vocabulary,
  cardKeys,
  speechRate,
  context,
  onAddCards,
  onBack,
  onPractice,
}: {
  title: string
  languageCode: string
  vocabulary: VocabItem[]
  cardKeys: Set<string>
  speechRate: number
  context: { language: string; languageCode: string; source: string }
  onAddCards: (cards: StudyCard[]) => void
  onBack: () => void
  onPractice: () => void
}) {
  const refs = useRef<(HTMLLIElement | null)[]>([])
  const [index, setIndex] = useState(0)
  const total = vocabulary.length

  // 画面の上の方に来ているカードの番号を、下のバーに出す
  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4
      if (atBottom) return setIndex(total - 1)
      const line = window.innerHeight * 0.35
      let current = 0
      refs.current.forEach((el, i) => {
        if (el && el.getBoundingClientRect().top < line) current = i
      })
      setIndex(current)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [total])

  return (
    <div className="pb-32">
      <PageTitle
        title="単語プレビュー"
        gradient
        subtitle={<>「{title}」の単語</>}
        right={
          <IconButton label="閉じる" onClick={onBack} className="-mr-2 -mt-1 text-kg-ink">
            <CloseIcon className="h-7 w-7" />
          </IconButton>
        }
      />

      {total === 0 ? (
        <p className="py-12 text-center text-sm text-kg-muted">この文章から取り出した単語はありません。</p>
      ) : (
        <ul className="space-y-4">
          {vocabulary.map((v, i) => (
            <li key={`${v.lemma}-${i}`} ref={(el) => { refs.current[i] = el }}>
              <WordCard
                item={v}
                added={cardKeys.has(cardKey('word', v.lemma || v.word))}
                lang={languageCode}
                rate={speechRate}
                onAdd={() => onAddCards([cardFromVocab(v, context)])}
              />
            </li>
          ))}
        </ul>
      )}

      {total > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-kg-line bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3">
            <IconButton label="解析結果に戻る" onClick={onBack} className="-ml-2 text-kg-ink">
              <ListIcon className="h-6 w-6" />
            </IconButton>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-kg-line" aria-hidden="true">
              <div
                className="h-full rounded-full bg-kg-purple transition-[width] duration-300"
                style={{ width: `${Math.max(6, ((index + 1) / total) * 100)}%` }}
              />
            </div>
            <span className="w-12 text-right text-sm tabular-nums text-kg-muted" aria-label={`${total}語中 ${index + 1}語目`}>
              <b className="text-kg-ink">{index + 1}</b>/{total}
            </span>
            <Button variant="primary" onClick={onPractice} className="px-4 py-2 text-xs">
              練習する
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
