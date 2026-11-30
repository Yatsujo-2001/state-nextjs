'use client'

import { splitIntoSegments } from '@/lib/kugiri/core'
import { SEGMENT_CHARS } from '@/lib/kugiri/platform'
import type { Analysis } from '@/lib/kugiri/types'
import { Button, CARD, CloseIcon, FOREIGN_FONT, IconButton, PageTitle, Pill } from './ui'

const PLACEHOLDER = `例）저는 요즘 한국어를 공부하고 있어요. 한국 드라마를 보는데 자막 없이 이해하고 싶거든요.

韓国語・英語・中国語など、覚えたい言語の文章をそのまま貼り付けてください。長文でもOKです。`

function formatDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export default function InputPanel({
  text,
  onTextChange,
  onAnalyze,
  onSample,
  hasKey,
  onOpenSettings,
  jobRunning,
  onOpenJob,
  history,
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
  history: Analysis[]
  onOpenHistory: (id: string) => void
  onDeleteHistory: (id: string) => void
}) {
  const trimmed = text.trim()
  const segments = trimmed ? splitIntoSegments(trimmed, SEGMENT_CHARS).length : 0

  return (
    <div>
      <PageTitle
        title="貼り付けて、区切って覚える"
        subtitle="外国語の文章を意味のかたまりごとに区切って、読み方・意味・文法を解説します。単語はそのままフラッシュカードで練習できます。"
      />

      {jobRunning && (
        <button
          type="button"
          onClick={onOpenJob}
          className="mb-4 flex w-full items-center gap-2 rounded-2xl bg-kg-soft px-4 py-3 text-left text-sm font-bold text-kg-purple"
        >
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-kg-purple" />
          解析中のテキストがあります
          <span className="ml-auto text-xs">表示する →</span>
        </button>
      )}

      <div className={`${CARD} overflow-hidden focus-within:ring-2 focus-within:ring-kg-purple/40`}>
        <label htmlFor="kugiri-input" className="sr-only">
          解析するテキスト
        </label>
        <textarea
          id="kugiri-input"
          value={text}
          onChange={(e) => onTextChange(e.target.value)}
          placeholder={PLACEHOLDER}
          rows={8}
          className="block w-full resize-y bg-transparent px-5 py-5 text-lg leading-relaxed text-kg-ink placeholder:text-sm placeholder:text-kg-faint focus:outline-none"
          style={FOREIGN_FONT}
        />
        <div className="flex items-center justify-between border-t border-kg-line px-5 py-2.5 text-xs text-kg-muted">
          <span>
            {text.length.toLocaleString()} 文字
            {segments > 1 && ` ・ ${segments}区間に分けて解析`}
          </span>
          {text && (
            <button type="button" onClick={() => onTextChange('')} className="font-bold hover:text-kg-ink">
              クリア
            </button>
          )}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Button variant="primary" onClick={onAnalyze} disabled={!trimmed || jobRunning} className="py-3.5 text-base sm:flex-1">
          {jobRunning ? '解析中…' : '区切って解析する'}
        </Button>
        <Button variant="secondary" onClick={onSample} className="py-3.5">
          サンプルを見る
        </Button>
      </div>

      {!hasKey && (
        <p className="mt-3 text-xs leading-relaxed text-kg-muted">
          解析には Anthropic の APIキーが必要です。
          <button type="button" onClick={onOpenSettings} className="ml-1 font-bold text-kg-purple underline underline-offset-2">
            設定する
          </button>
        </p>
      )}

      {history.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-base font-bold">最近の解析</h2>
          <ul className="space-y-3">
            {history.map((a) => (
              <li key={a.id} className={`${CARD} flex items-center`}>
                <button type="button" onClick={() => onOpenHistory(a.id)} className="min-w-0 flex-1 px-5 py-4 text-left">
                  <p className="truncate text-base font-bold" style={FOREIGN_FONT}>
                    {a.title}
                  </p>
                  <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-kg-muted">
                    {a.language && <Pill className="py-0.5">{a.language}</Pill>}
                    <span>{a.sentences.length}文</span>
                    <span>・ 単語 {a.vocabulary.length}</span>
                    <span>・ {formatDate(a.createdAt)}</span>
                  </p>
                </button>
                <IconButton label="履歴から削除" onClick={() => onDeleteHistory(a.id)} className="mr-3 text-kg-faint">
                  <CloseIcon />
                </IconButton>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
