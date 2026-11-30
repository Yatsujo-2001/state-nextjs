import type { Grade } from './cards'
import type { DayLog, StudySession } from './types'

const pad = (n: number) => String(n).padStart(2, '0')

/** その日の記録の id（YYYY-MM-DD） */
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export const emptyDay = (id: string): DayLog => ({ id, good: 0, hard: 0, again: 0, ms: 0, sessions: [] })

export const dayTotal = (d?: DayLog) => (d ? d.good + d.hard + d.again : 0)

const KEEP_DAYS = 400

export function upsertDay(days: DayLog[], id: string, fn: (d: DayLog) => DayLog): DayLog[] {
  const i = days.findIndex((d) => d.id === id)
  const next = fn(i >= 0 ? days[i] : emptyDay(id))
  const out = i >= 0 ? days.map((d, k) => (k === i ? next : d)) : [...days, next]
  return out.sort((a, b) => a.id.localeCompare(b.id)).slice(-KEEP_DAYS)
}

/** 1枚答えるたびに、その日の数を増やす */
export function addGrade(days: DayLog[], grade: Grade, now = new Date()): DayLog[] {
  return upsertDay(days, dayKey(now), (d) => ({ ...d, [grade]: d[grade] + 1 }))
}

/** フラッシュカード1回分を、その日の記録に足す */
export function addSession(days: DayLog[], s: StudySession): DayLog[] {
  return upsertDay(days, dayKey(new Date(s.at)), (d) => ({
    ...d,
    ms: d.ms + s.ms,
    sessions: [...d.sessions, s].slice(-30),
  }))
}

/** 今日（今日まだなら昨日）から何日続けて学習しているか */
export function streak(days: DayLog[], now = new Date()): number {
  const studied = new Set(days.filter((d) => dayTotal(d) > 0).map((d) => d.id))
  const cur = new Date(now)
  if (!studied.has(dayKey(cur))) cur.setDate(cur.getDate() - 1)
  let n = 0
  while (studied.has(dayKey(cur))) {
    n++
    cur.setDate(cur.getDate() - 1)
  }
  return n
}

/** 直近 n 日分（記録のない日は 0 件として埋める）。古い順 */
export function lastNDays(days: DayLog[], n: number, now = new Date()): DayLog[] {
  const map = new Map(days.map((d) => [d.id, d]))
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now)
    d.setDate(d.getDate() - (n - 1 - i))
    const id = dayKey(d)
    return map.get(id) ?? emptyDay(id)
  })
}

export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  const m = Math.floor(s / 60)
  if (m >= 60) return `${Math.floor(m / 60)}時間${m % 60}分`
  if (m > 0) return `${m}分${pad(s % 60)}秒`
  return `${s}秒`
}

export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`
}
