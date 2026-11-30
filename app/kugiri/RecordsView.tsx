'use client'

import { useMemo, useState } from 'react'
import { GRADE_LABEL, statusOf, type Grade } from '@/lib/kugiri/cards'
import type { StoragePlace } from '@/lib/kugiri/collections.local'
import { dayKey, dayTotal, formatDuration, lastNDays, streak } from '@/lib/kugiri/records'
import { speak } from '@/lib/kugiri/speech'
import type { DayLog, StudyCard, StudySession } from '@/lib/kugiri/types'
import { Button, CARD, FOREIGN_FONT, PageTitle, SpeakButton } from './ui'

const WEEK = ['日', '月', '火', '水', '木', '金', '土']
const CHART_DAYS = 14

/** 下から積む順。色はフラッシュカードのボタンと同じ（色覚の違いでも見分けられる組み合わせを検証済み） */
const SERIES: { grade: Grade; color: string }[] = [
  { grade: 'good', color: '#3159e8' },
  { grade: 'hard', color: '#ec9a12' },
  { grade: 'again', color: '#ec4b5b' },
]

const md = (id: string) => {
  const [, m, d] = id.split('-').map(Number)
  return `${m}/${d}`
}
const weekday = (id: string) => {
  const [y, m, d] = id.split('-').map(Number)
  return WEEK[new Date(y, m - 1, d).getDay()]
}
const time = (ms: number) => {
  const d = new Date(ms)
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export default function RecordsView({
  days,
  cards,
  loaded,
  place,
  speechRate,
  onStudy,
}: {
  days: DayLog[]
  cards: StudyCard[]
  loaded: boolean
  place: StoragePlace
  speechRate: number
  onStudy: () => void
}) {
  const today = dayKey()
  const recent = useMemo(() => lastNDays(days, CHART_DAYS), [days])
  const todayLog = recent[recent.length - 1]
  const streakDays = useMemo(() => streak(days), [days])
  const mastered = cards.filter((c) => statusOf(c) === 'mastered').length
  const sessions = useMemo(
    () =>
      days
        .flatMap((d) => d.sessions ?? [])
        .sort((a, b) => b.at - a.at)
        .slice(0, 10),
    [days],
  )
  const weak = useMemo(
    () =>
      cards
        .filter((c) => c.lapses > 0)
        .sort((a, b) => b.lapses - a.lapses || (b.lastReviewed ?? 0) - (a.lastReviewed ?? 0))
        .slice(0, 5),
    [cards],
  )
  const everStudied = days.some((d) => dayTotal(d) > 0)

  if (!loaded) return <p className="py-16 text-center text-sm text-kg-muted">読み込み中…</p>

  return (
    <div className="pb-16">
      <PageTitle
        title="学習の記録"
        subtitle={
          place === 'account'
            ? 'claude.ai のアカウントに自動で保存しています。スマホとPCで同じ記録を見られます。'
            : 'このブラウザに自動で保存しています。'
        }
      />

      <div className="grid grid-cols-3 gap-3">
        <Tile value={streakDays} unit="日" label="連続で学習" />
        <Tile value={dayTotal(todayLog)} unit="枚" label="今日答えた" />
        <Tile value={mastered} unit="語" label="覚えた" />
      </div>

      {!everStudied ? (
        <div className={`${CARD} mt-6 px-6 py-10 text-center`}>
          <p className="text-base font-bold">まだ記録がありません</p>
          <p className="mt-2 text-sm leading-relaxed text-kg-muted">
            フラッシュカードで「わかる・あいまい・わからない」を押すと、
            <br className="hidden sm:inline" />
            ここに毎日の記録がたまっていきます。
          </p>
          <Button variant="primary" onClick={onStudy} className="mt-6">
            フラッシュカードを始める
          </Button>
        </div>
      ) : (
        <>
          <DailyChart days={recent} today={today} />

          {sessions.length > 0 && (
            <section className="mt-8">
              <h2 className="mb-3 text-base font-bold">最近の練習</h2>
              <ul className={`${CARD} divide-y divide-kg-line`}>
                {sessions.map((s, i) => (
                  <SessionRow key={`${s.at}-${i}`} s={s} />
                ))}
              </ul>
            </section>
          )}

          {weak.length > 0 && (
            <section className="mt-8">
              <h2 className="mb-1 text-base font-bold">苦手な単語</h2>
              <p className="mb-3 text-xs text-kg-muted">「わからない」を押した回数が多い順</p>
              <ul className="space-y-3">
                {weak.map((c) => (
                  <li key={c.id} className={`${CARD} flex items-center gap-3 px-5 py-4`}>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xl font-bold" style={FOREIGN_FONT}>
                        {c.front}
                      </p>
                      <p className="truncate text-sm text-kg-sub">{c.back}</p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#fff0f1] px-3 py-1 text-xs font-bold text-[#c22c3c]">わからない {c.lapses}回</span>
                    <SpeakButton label={`${c.front} を読み上げ`} onSpeak={() => speak(c.front, c.languageCode, speechRate)} className="-mr-2" />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}

function Tile({ value, unit, label }: { value: number; unit: string; label: string }) {
  return (
    <div className={`${CARD} px-2 py-4 text-center`}>
      <p className="text-3xl font-bold leading-none tabular-nums">
        {value}
        <span className="ml-0.5 text-sm font-bold text-kg-muted">{unit}</span>
      </p>
      <p className="mt-1.5 text-xs font-bold text-kg-muted">{label}</p>
    </div>
  )
}

function SessionRow({ s }: { s: StudySession }) {
  return (
    <li className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:gap-3">
      <div className="min-w-0 sm:flex-1">
        <p className="truncate text-sm font-bold" style={FOREIGN_FONT}>
          {s.title}
        </p>
        <p className="mt-0.5 text-xs text-kg-muted">
          {time(s.at)} ・ {s.total}枚 ・ {formatDuration(s.ms)}
        </p>
      </div>
      <div className="flex gap-1.5 text-xs font-bold tabular-nums">
        <span className="rounded-full bg-[#eaf0ff] px-2.5 py-1 text-[#2346c4]">わかる {s.good}</span>
        <span className="rounded-full bg-[#fff4e0] px-2.5 py-1 text-[#9a5b00]">あいまい {s.hard}</span>
        <span className="rounded-full bg-[#fff0f1] px-2.5 py-1 text-[#c22c3c]">わからない {s.again}</span>
      </div>
    </li>
  )
}

/** この2週間に答えた枚数（わかる・あいまい・わからないの積み上げ） */
function DailyChart({ days, today }: { days: DayLog[]; today: string }) {
  const [active, setActive] = useState<number | null>(null)
  const [showTable, setShowTable] = useState(false)
  const max = Math.max(4, ...days.map(dayTotal))
  // 目盛りはきりのいい数に
  const step = max <= 8 ? 2 : max <= 20 ? 5 : max <= 50 ? 10 : max <= 100 ? 25 : 50
  const top = Math.ceil(max / step) * step
  const ticks = [0, top / 2, top]
  const sum = days.reduce((n, d) => n + dayTotal(d), 0)
  const good = days.reduce((n, d) => n + d.good, 0)
  const shown = active !== null ? days[active] : null

  return (
    <section className={`${CARD} mt-6 px-5 pb-4 pt-5`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-bold">この2週間</h2>
        <p className="text-xs text-kg-muted">
          合計 <b className="text-kg-ink tabular-nums">{sum}</b>枚 ・ わかる率 <b className="text-kg-ink tabular-nums">{sum ? Math.round((good / sum) * 100) : 0}%</b>
        </p>
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-kg-sub">
        {SERIES.map((s) => (
          <li key={s.grade} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px]" style={{ background: s.color }} aria-hidden="true" />
            {GRADE_LABEL[s.grade]}
          </li>
        ))}
      </ul>

      <div className="relative mt-4 h-44 pl-7" onMouseLeave={() => setActive(null)}>
        {/* 目盛り線 */}
        {ticks.map((t) => (
          <div key={t} className="pointer-events-none absolute left-7 right-0 border-t border-kg-line" style={{ bottom: `${(t / top) * 100}%` }}>
            <span className="absolute -left-7 -top-2 w-6 text-right text-[10px] tabular-nums text-kg-muted">{t}</span>
          </div>
        ))}
        <div className="relative flex h-full items-end gap-1">
          {days.map((d, i) => {
            const n = dayTotal(d)
            const isToday = d.id === today
            const parts = SERIES.filter((s) => d[s.grade] > 0)
            return (
              <button
                key={d.id}
                type="button"
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                onClick={() => setActive(active === i ? null : i)}
                aria-label={`${md(d.id)}（${weekday(d.id)}）: わかる ${d.good}、あいまい ${d.hard}、わからない ${d.again}`}
                className="group relative flex h-full flex-1 flex-col justify-end"
              >
                {isToday && n > 0 && (
                  <span className="absolute inset-x-0 text-center text-[10px] font-bold tabular-nums text-kg-ink" style={{ bottom: `calc(${(n / top) * 100}% + 3px)` }}>
                    {n}
                  </span>
                )}
                <span
                  className={`mx-auto flex w-[62%] max-w-[22px] flex-col-reverse gap-[2px] transition-opacity ${active !== null && active !== i ? 'opacity-45' : ''}`}
                  style={{ height: `${(n / top) * 100}%` }}
                >
                  {parts.map((s, k) => (
                    <span
                      key={s.grade}
                      className={k === parts.length - 1 ? 'rounded-t-[4px]' : ''}
                      style={{ background: s.color, flexGrow: d[s.grade], flexBasis: 0, minHeight: 2 }}
                    />
                  ))}
                </span>
              </button>
            )
          })}
        </div>
        {shown && (
          <div
            role="status"
            className="pointer-events-none absolute -top-2 z-10 w-36 -translate-x-1/2 rounded-xl bg-kg-ink px-3 py-2 text-xs text-white shadow-lg"
            style={{ left: `calc(28px + (100% - 28px) * ${(active! + 0.5) / days.length})` }}
          >
            <p className="font-bold">
              {md(shown.id)}（{weekday(shown.id)}） {dayTotal(shown)}枚
            </p>
            {SERIES.map((s) => (
              <p key={s.grade} className="mt-0.5 flex items-center gap-1.5 tabular-nums">
                <span className="h-2 w-2 rounded-[2px]" style={{ background: s.color }} aria-hidden="true" />
                {GRADE_LABEL[s.grade]} {shown[s.grade]}
              </p>
            ))}
          </div>
        )}
      </div>

      <div className="mt-1.5 flex gap-1 pl-7 text-center text-[10px] tabular-nums text-kg-muted" aria-hidden="true">
        {days.map((d, i) => (
          <span key={d.id} className={`flex-1 whitespace-nowrap ${d.id === today ? 'font-bold text-kg-ink' : ''}`}>
            {d.id === today ? '今日' : i % 2 === (days.length - 1) % 2 ? md(d.id).split('/')[1] : ''}
          </span>
        ))}
      </div>

      <button type="button" onClick={() => setShowTable((v) => !v)} className="mt-3 text-xs font-bold text-kg-purple hover:underline" aria-expanded={showTable}>
        {showTable ? '表を閉じる' : '表で見る'}
      </button>
      {showTable && (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-xs tabular-nums">
            <thead className="text-kg-muted">
              <tr>
                <th className="py-1.5 pr-2 font-bold">日付</th>
                <th className="py-1.5 pr-2 text-right font-bold">わかる</th>
                <th className="py-1.5 pr-2 text-right font-bold">あいまい</th>
                <th className="py-1.5 pr-2 text-right font-bold">わからない</th>
                <th className="py-1.5 text-right font-bold">時間</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-kg-line">
              {[...days].reverse().map((d) => (
                <tr key={d.id}>
                  <td className="py-1.5 pr-2">
                    {md(d.id)}（{weekday(d.id)}）
                  </td>
                  <td className="py-1.5 pr-2 text-right">{d.good}</td>
                  <td className="py-1.5 pr-2 text-right">{d.hard}</td>
                  <td className="py-1.5 pr-2 text-right">{d.again}</td>
                  <td className="py-1.5 text-right">{d.ms ? formatDuration(d.ms) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
