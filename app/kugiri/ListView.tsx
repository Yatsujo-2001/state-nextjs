'use client'

import { useMemo, useState } from 'react'
import { KIND_LABEL, MAX_BOX, cardsToCsv, isDue, statusOf } from '@/lib/kugiri/cards'
import { saveTextFile } from '@/lib/kugiri/platform'
import { speak } from '@/lib/kugiri/speech'
import type { CardKind, StudyCard } from '@/lib/kugiri/types'
import { Button, CARD, DownloadIcon, FOREIGN_FONT, IconButton, PageTitle, Pill, SpeakButton, SpeakText, TrashIcon } from './ui'

type Filter = 'all' | CardKind

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'すべて' },
  { id: 'word', label: '単語' },
  { id: 'phrase', label: 'フレーズ' },
  { id: 'grammar', label: '文法' },
]

const STATUS = {
  new: { label: '新規', className: 'bg-kg-pill text-kg-muted' },
  learning: { label: '学習中', className: 'bg-[#fff4e0] text-[#a86500]' },
  mastered: { label: '覚えた', className: 'bg-[#e5f8ea] text-[#16813a]' },
} as const

export default function ListView({
  cards,
  loaded,
  onDelete,
  onStudy,
  onGoAnalyze,
  speechRate,
}: {
  cards: StudyCard[]
  loaded: boolean
  onDelete: (id: string) => void
  onStudy: () => void
  onGoAnalyze: () => void
  speechRate: number
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(false)

  const dueCount = cards.filter((c) => isDue(c)).length
  const masteredCount = cards.filter((c) => statusOf(c) === 'mastered').length

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return [...cards]
      .filter((c) => filter === 'all' || c.kind === filter)
      .filter((c) => !q || c.front.toLowerCase().includes(q) || c.back.toLowerCase().includes(q) || c.reading.toLowerCase().includes(q))
      .sort((a, b) => b.createdAt - a.createdAt)
  }, [cards, filter, query])

  if (!loaded) return <p className="py-16 text-center text-sm text-kg-muted">読み込み中…</p>

  if (cards.length === 0) {
    return (
      <div className="py-12 text-center">
        <PageTitle title="単語帳" />
        <p className="text-sm text-kg-muted">単語の「＋」を押すと、ここに入ります</p>
        <Button variant="primary" onClick={onGoAnalyze} className="mt-6">
          文章を解析する
        </Button>
      </div>
    )
  }

  return (
    <div className="pb-16">
      <PageTitle
        title="単語帳"
        right={
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-pressed={editing}
            className={`mt-1 shrink-0 rounded-full px-4 py-2 text-sm font-bold transition ${editing ? 'bg-kg-ink text-white' : 'bg-kg-pill text-kg-muted hover:text-kg-ink'}`}
          >
            {editing ? '完了' : '編集'}
          </button>
        }
      />

      <div className="mb-4 grid grid-cols-3 gap-3">
        <Stat label="単語帳" value={cards.length} />
        <Stat label="今日の復習" value={dueCount} highlight={dueCount > 0} />
        <Stat label="覚えた" value={masteredCount} />
      </div>

      <Button variant="primary" onClick={onStudy} className="mb-8 w-full py-3.5 text-base">
        {dueCount > 0 ? `今日の復習を始める（${dueCount}枚）` : 'フラッシュカードで練習する'}
      </Button>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilter(f.id)}
            aria-pressed={filter === f.id}
            className={`rounded-full px-4 py-2 text-xs font-bold transition ${filter === f.id ? 'bg-kg-ink text-white' : 'bg-kg-card text-kg-muted hover:text-kg-ink'}`}
          >
            {f.label}
          </button>
        ))}
        <Button
          variant="ghost"
          onClick={() => void saveTextFile('kugiri-cards.csv', '﻿' + cardsToCsv(cards), 'text/csv;charset=utf-8')}
          className="ml-auto px-3 py-2 text-xs"
        >
          <DownloadIcon className="h-4 w-4" /> CSV
        </Button>
      </div>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="検索（外国語・意味・読み）"
        aria-label="単語帳を検索"
        className="mb-4 w-full rounded-full border border-kg-line bg-kg-card px-5 py-3 text-sm placeholder:text-kg-faint focus:border-kg-purple focus:outline-none"
      />

      {visible.length === 0 ? (
        <p className="py-8 text-center text-sm text-kg-muted">該当するカードがありません</p>
      ) : (
        <ul className="space-y-4">
          {visible.map((c) => {
            const status = STATUS[statusOf(c)]
            return (
              <li key={c.id} className={`${CARD} px-6 pb-5 pt-5`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Pill>{c.pos || KIND_LABEL[c.kind]}</Pill>
                    {c.hanja && <Pill className="bg-kg-soft text-kg-purple">漢字 {c.hanja}</Pill>}
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${status.className}`}>{status.label}</span>
                  </div>
                  <div className="-mr-3 -mt-2 flex items-center">
                    <SpeakButton label={`${c.front} を読み上げ`} onSpeak={() => speak(c.spoken || c.front, c.languageCode, speechRate)} text={c.spoken || c.front} />
                    {editing && (
                      <IconButton label={`${c.front} を削除`} onClick={() => onDelete(c.id)} className="text-kg-again hover:bg-[#fff3f4] hover:text-kg-again">
                        <TrashIcon />
                      </IconButton>
                    )}
                  </div>
                </div>
                <p className="mt-3">
                  <SpeakText text={c.spoken || c.front} lang={c.languageCode} rate={speechRate} className="text-[28px] font-bold leading-tight tracking-tight" style={FOREIGN_FONT}>
                    {c.front}
                  </SpeakText>
                </p>
                {c.reading && <p className="mt-1 text-sm text-kg-muted">{c.reading}</p>}
                <p className="mt-2 text-lg text-kg-sub">{c.back}</p>
                <div className="mt-3 flex items-center gap-1" aria-label={`定着度 ${c.box} / ${MAX_BOX}`}>
                  {Array.from({ length: MAX_BOX }, (_, i) => (
                    <span key={i} className={`h-1.5 flex-1 rounded-full ${i < c.box ? 'bg-kg-good' : 'bg-kg-line'}`} />
                  ))}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

function Stat({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) {
  return (
    <div className={`${CARD} px-3 py-4 text-center`}>
      <p className={`text-3xl font-bold leading-none tabular-nums ${highlight ? 'text-kg-purple' : 'text-kg-ink'}`}>{value}</p>
      <p className="mt-1.5 text-xs font-bold text-kg-muted">{label}</p>
    </div>
  )
}
