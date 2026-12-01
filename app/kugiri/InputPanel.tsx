'use client'

import { useState } from 'react'
import type { SyncStatus } from '@/lib/kugiri/collections.local'
import { splitIntoSegments } from '@/lib/kugiri/core'
import { isComplete } from '@/lib/kugiri/library'
import { SEGMENT_CHARS } from '@/lib/kugiri/platform'
import type { AnalysisMeta } from '@/lib/kugiri/types'
import { ArrowUpIcon, CARD, ChevronRightIcon, CloseIcon, FOREIGN_FONT, GearIcon, IconButton, MinusCircleIcon, PageTitle } from './ui'

function formatDate(ms: number): string {
  const d = new Date(ms)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) {
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
  return d.getFullYear() === now.getFullYear() ? `${d.getMonth() + 1}/${d.getDate()}` : `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`
}

function CloudIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.2 4.7 4.7 0 0 0 7 18.5Z" />
    </svg>
  )
}

/** 保存の状態を1行で（クラウドの同期のように） */
function SyncLine({ sync }: { sync: SyncStatus }) {
  if (!sync.ready) return null
  if (sync.place === 'browser') {
    return <p className="mt-2 px-1 text-xs text-kg-muted">この端末に保存されます</p>
  }
  if (sync.failed > 0) {
    return (
      <p className="mt-2 flex items-center gap-1.5 px-1 text-xs text-kg-again">
        <CloudIcon /> 保存できていないものがあります
        <button type="button" onClick={sync.retry} className="ml-1 font-bold underline underline-offset-2">
          もう一度保存
        </button>
      </p>
    )
  }
  return (
    <p className="mt-2 flex items-center gap-1.5 px-1 text-xs text-kg-muted">
      <CloudIcon className={`h-4 w-4 ${sync.pending > 0 ? 'animate-pulse text-kg-purple' : 'text-kg-good'}`} />
      {sync.pending > 0 ? '保存中…' : 'アカウントに保存済み（スマホとPCで同じ）'}
    </p>
  )
}

/** ホーム: 文章を貼って ↑ を押すだけ。下に保存した文章が並ぶ */
export default function InputPanel({
  text,
  onTextChange,
  onAnalyze,
  onSample,
  hasKey,
  onOpenSettings,
  jobRunning,
  onOpenJob,
  library,
  loaded,
  running,
  sync,
  onOpenHistory,
  onDeleteHistory,
}: {
  text: string
  onTextChange: (text: string) => void
  onAnalyze: () => void
  onSample: () => void
  hasKey: boolean
  onOpenSettings: () => void
  jobRunning: boolean
  onOpenJob: () => void
  library: AnalysisMeta[]
  loaded: boolean
  running: { id: string; done: number; total: number } | null
  sync: SyncStatus
  onOpenHistory: (id: string) => void
  onDeleteHistory: (meta: AnalysisMeta) => void
}) {
  const [editing, setEditing] = useState(false)
  const trimmed = text.trim()
  const segments = trimmed ? splitIntoSegments(trimmed, SEGMENT_CHARS).length : 0
  const canSend = !!trimmed && !jobRunning

  return (
    <div>
      <PageTitle
        title="KUGIRI"
        gradient
        right={
          <IconButton label="設定" onClick={onOpenSettings} className="-mr-2 mt-0.5 text-kg-ink">
            <GearIcon className="h-6 w-6" />
          </IconButton>
        }
      />

      {/* 入力 */}
      <div className={`${CARD} focus-within:ring-2 focus-within:ring-kg-purple/30`}>
        <label htmlFor="kugiri-input" className="sr-only">
          文章
        </label>
        <textarea
          id="kugiri-input"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder="文章を貼り付け"
          rows={5}
          className="block min-h-[7.5rem] w-full resize-none rounded-t-[24px] bg-transparent px-5 pb-1 pt-5 text-lg leading-relaxed text-kg-ink placeholder:text-kg-faint focus:outline-none"
          style={FOREIGN_FONT}
        />
        <div className="flex items-center gap-2 px-3 pb-3 pl-5">
          {text ? (
            <>
              <span className="text-xs tabular-nums text-kg-faint">
                {text.length.toLocaleString()}字{segments > 1 && ` ・ ${segments}回に分けて解析`}
              </span>
              <IconButton label="消去" onClick={() => onTextChange('')} className="h-8 w-8 text-kg-faint">
                <CloseIcon className="h-4 w-4" />
              </IconButton>
            </>
          ) : null}
          <button
            type="button"
            onClick={onAnalyze}
            disabled={!canSend}
            aria-label="解析する"
            title="解析する"
            className="ml-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-kg-purple to-kg-pink text-white shadow-[0_4px_14px_rgba(160,60,240,0.35)] transition active:scale-95 disabled:from-kg-line disabled:to-kg-line disabled:text-kg-faint disabled:shadow-none"
          >
            {jobRunning ? (
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden="true" />
            ) : (
              <ArrowUpIcon className="h-6 w-6" />
            )}
          </button>
        </div>
      </div>

      {!hasKey && (
        <button type="button" onClick={onOpenSettings} className="mt-3 px-1 text-sm font-medium text-kg-purple">
          APIキーを設定する
        </button>
      )}

      {/* 保存した文章 */}
      <section className="mt-10">
        <div className="flex items-baseline justify-between px-1">
          <h2 className="text-xl font-bold">保存した文章</h2>
          {library.length > 0 && (
            <button type="button" onClick={() => setEditing((v) => !v)} className="text-base font-medium text-kg-purple">
              {editing ? '完了' : '編集'}
            </button>
          )}
        </div>
        <SyncLine sync={sync} />

        {!loaded ? (
          <p className="px-1 py-10 text-center text-sm text-kg-muted">読み込み中…</p>
        ) : library.length === 0 ? (
          <div className="px-1 py-10 text-center">
            <p className="text-sm text-kg-muted">解析した文章はここに保存されます</p>
            <button type="button" onClick={onSample} className="mt-3 text-sm font-medium text-kg-purple">
              サンプルを見る
            </button>
          </div>
        ) : (
          <ul className={`${CARD} mt-3 divide-y divide-kg-line overflow-hidden`}>
            {library.map((m) => {
              const isRunning = running?.id === m.id
              const status = isRunning
                ? `解析中 ${running.done}/${running.total}`
                : !isComplete(m)
                  ? `途中まで ${m.doneParts}/${m.parts}`
                  : null
              return (
                <li key={m.id} className="flex items-center">
                  {editing && (
                    <button type="button" onClick={() => onDeleteHistory(m)} aria-label={`「${m.title}」を削除`} className="pl-4 text-kg-again">
                      <MinusCircleIcon className="h-6 w-6" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => !editing && (isRunning ? onOpenJob() : onOpenHistory(m.id))}
                    className="flex min-w-0 flex-1 items-center gap-3 py-3 pl-4 pr-3 text-left active:bg-kg-pill"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-kg-soft text-sm font-bold text-kg-purple" aria-hidden="true">
                      {isRunning ? (
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-kg-purple/30 border-t-kg-purple" />
                      ) : (
                        (m.language || '文').slice(0, 1)
                      )}
                    </span>
                    <span className="min-w-0 flex-1 py-0.5">
                      <span className="block truncate text-[17px] font-medium text-kg-ink" style={FOREIGN_FONT}>
                        {m.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[13px] text-kg-muted">
                        {status ? (
                          <span className="font-medium text-kg-purple">{status}</span>
                        ) : (
                          [m.language, `${m.vocabCount}語`, formatDate(m.createdAt)].filter(Boolean).join(' ・ ')
                        )}
                      </span>
                    </span>
                    {!editing && <ChevronRightIcon className="h-5 w-5 shrink-0 text-kg-faint" />}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
