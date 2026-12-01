'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { GRADE_LABEL, KIND_LABEL, findInExample, isDue, nextIntervalLabel, shuffle, type Grade } from '@/lib/kugiri/cards'
import { formatClock, formatDuration } from '@/lib/kugiri/records'
import { speak, useIsSpeaking } from '@/lib/kugiri/speech'
import type { CardKind, StudyCard, StudySession } from '@/lib/kugiri/types'
import NumberTable from './NumberTable'
import { ArrowLeftIcon, BulbIcon, Button, CARD, CheckIcon, ChevronIcon, FOREIGN_FONT, Furigana, PageTitle, SpeakText, SpeakerIcon, StarIcon, TimerIcon } from './ui'

/** 解析した文章の単語など、決まったカードで練習を始めるとき */
export interface PracticePreset {
  ids: string[]
  title: string
  key: number
}

type Scope = 'due' | 'all' | 'weak'
type Direction = 'forward' | 'reverse'

const SESSION_LIMIT = 50
/** 「わからない」のカードを同じ回のうちに出し直す最大回数 */
const MAX_REPEAT = 2

const GRADES: { grade: Grade; emoji: string; ring: string; text: string; key: string }[] = [
  { grade: 'again', emoji: '😞', ring: 'ring-kg-again', text: 'text-kg-again', key: '1' },
  { grade: 'hard', emoji: '🤔', ring: 'ring-kg-hard', text: 'text-kg-hard', key: '2' },
  { grade: 'good', emoji: '😆', ring: 'ring-kg-blue', text: 'text-kg-blue', key: '3' },
]

// 色は記録のグラフと同じ（わかる=青、あいまい=黄、わからない=赤。色覚の違いがあっても見分けやすい組み合わせ）

/** 答えたあとカードが飛んでいく向き */
const LEAVE: Record<Grade, string> = {
  again: 'translate(-125%, 4%) rotate(-16deg)',
  hard: 'translate(0, 70%) rotate(4deg) scale(0.9)',
  good: 'translate(125%, 4%) rotate(16deg)',
}

interface Session {
  title: string
  queue: string[]
  pos: number
  revealed: boolean
  picked: Grade | null
  leaving: Grade | null
  stats: Record<Grade, number>
  repeats: Record<string, number>
  startedAt: number
  endedAt: number | null
}

const isWeak = (c: StudyCard) => c.reviews > 0 && (c.lapses > 0 || c.box <= 1)
const total = (s: Session) => s.stats.again + s.stats.hard + s.stats.good
const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export default function StudyView({
  cards,
  loaded,
  preset,
  onPresetUsed,
  onGrade,
  onSessionEnd,
  onGoList,
  onGoRecords,
  onActiveChange,
  speechRate,
}: {
  cards: StudyCard[]
  loaded: boolean
  preset: PracticePreset | null
  onPresetUsed: () => void
  onGrade: (id: string, grade: Grade) => void
  onSessionEnd: (s: StudySession) => void
  onGoList: () => void
  onGoRecords: () => void
  /** 練習中かどうか（練習中は下のタブを隠す） */
  onActiveChange?: (active: boolean) => void
  speechRate: number
}) {
  const now = Date.now()
  const counts = useMemo(
    () => ({ due: cards.filter((c) => isDue(c)).length, all: cards.length, weak: cards.filter(isWeak).length }),
    [cards],
  )
  const [scope, setScope] = useState<Scope>('due')
  const [direction, setDirection] = useState<Direction>('forward')
  const [kind, setKind] = useState<'all' | CardKind>('all')
  const [autoSpeak, setAutoSpeak] = useState(false)
  const [exampleOpen, setExampleOpen] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [clock, setClock] = useState(now)
  const timers = useRef<number[]>([])

  useEffect(() => {
    if (counts.due === 0 && scope === 'due') setScope('all')
    // 最初に一度だけ、今日の復習がなければ「すべて」を選んでおく
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded])

  const pool = useMemo(() => {
    const byKind = cards.filter((c) => kind === 'all' || c.kind === kind)
    if (scope === 'due') return byKind.filter((c) => isDue(c)).sort((a, b) => a.due - b.due)
    if (scope === 'weak') return shuffle(byKind.filter(isWeak))
    return shuffle(byKind)
  }, [cards, scope, kind])

  const startSession = useCallback((ids: string[], title: string) => {
    timers.current.forEach(clearTimeout)
    setSession({
      title,
      queue: ids.slice(0, SESSION_LIMIT),
      pos: 0,
      revealed: false,
      picked: null,
      leaving: null,
      stats: { again: 0, hard: 0, good: 0 },
      repeats: {},
      startedAt: Date.now(),
      endedAt: null,
    })
    window.scrollTo({ top: 0 })
  }, [])

  // 解析画面の「フラッシュカードで練習」から来たときは、すぐ始める
  useEffect(() => {
    if (!preset || !loaded) return
    const ids = preset.ids.filter((id) => cards.some((c) => c.id === id))
    if (ids.length) startSession(ids, preset.title)
    onPresetUsed()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, loaded])

  const currentId = session && session.pos < session.queue.length ? session.queue[session.pos] : null
  const current = currentId ? cards.find((c) => c.id === currentId) ?? null : null
  const finished = !!session && session.pos >= session.queue.length

  useEffect(() => {
    onActiveChange?.(!!session && !finished)
  }, [session, finished, onActiveChange])
  useEffect(() => () => onActiveChange?.(false), [onActiveChange])

  // 途中で削除されたカードは飛ばす
  useEffect(() => {
    if (session && currentId && !current) setSession((s) => (s ? { ...s, pos: s.pos + 1 } : s))
  }, [session, currentId, current])

  // 最後まで行ったら記録に残す
  useEffect(() => {
    if (!session || !finished || session.endedAt) return
    const endedAt = Date.now()
    onSessionEnd({ at: session.startedAt, title: session.title, total: total(session), ...session.stats, ms: endedAt - session.startedAt })
    setSession({ ...session, endedAt })
  }, [session, finished, onSessionEnd])

  // 練習の途中でほかの画面に移ったときも、それまでの分を記録に残す
  const sessionRef = useRef(session)
  sessionRef.current = session
  const endRef = useRef(onSessionEnd)
  endRef.current = onSessionEnd
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout)
      const s = sessionRef.current
      if (s && !s.endedAt && total(s) > 0) {
        endRef.current({ at: s.startedAt, title: s.title, total: total(s), ...s.stats, ms: Date.now() - s.startedAt })
      }
    },
    [],
  )

  // 経過時間
  useEffect(() => {
    if (!session || session.endedAt) return
    const t = window.setInterval(() => setClock(Date.now()), 1000)
    return () => clearInterval(t)
  }, [session])

  // 表に外国語が出たときの自動読み上げ
  useEffect(() => {
    if (autoSpeak && current && direction === 'forward') speak(current.spoken || current.front, current.languageCode, speechRate)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, session?.pos])

  // カードをタップすると、めくって外国語を読み上げる（日本語→外国語では、答えを出すときに読む）
  const flip = useCallback(() => {
    if (!session || session.picked) return
    setSession((s) => (s ? { ...s, revealed: !s.revealed } : s))
    if (current && (direction === 'forward' || !session.revealed)) speak(current.spoken || current.front, current.languageCode, speechRate)
  }, [session, current, direction, speechRate])

  const grade = useCallback(
    (g: Grade) => {
      if (!session || !current || session.picked) return
      onGrade(current.id, g)
      const id = current.id
      setSession((s) => {
        if (!s) return s
        const repeats = s.repeats[id] ?? 0
        const again = g === 'again' && repeats < MAX_REPEAT
        return {
          ...s,
          picked: g,
          revealed: true,
          stats: { ...s.stats, [g]: s.stats[g] + 1 },
          queue: again ? [...s.queue, id] : s.queue,
          repeats: again ? { ...s.repeats, [id]: repeats + 1 } : s.repeats,
        }
      })
      const fast = reduceMotion()
      timers.current.push(
        window.setTimeout(() => setSession((s) => (s ? { ...s, leaving: g } : s)), fast ? 0 : 200),
        window.setTimeout(
          () => setSession((s) => (s ? { ...s, pos: s.pos + 1, revealed: false, picked: null, leaving: null } : s)),
          fast ? 60 : 520,
        ),
      )
    },
    [session, current, onGrade],
  )

  useEffect(() => {
    if (!session || finished) return
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? ''
      if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON'].includes(tag)) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        flip()
        return
      }
      const hit = GRADES.find((x) => x.key === e.key)
      if (hit) {
        e.preventDefault()
        grade(hit.grade)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [session, finished, flip, grade])

  if (!loaded) return <p className="py-16 text-center text-sm text-kg-muted">読み込み中…</p>

  // ---- 終わった画面 ----
  if (session && finished) {
    const ms = (session.endedAt ?? Date.now()) - session.startedAt
    return (
      <div className="pb-16">
        <PageTitle title="おつかれさまでした" subtitle={`${session.title} ・ ${formatDuration(ms)}`} />
        <div className="grid grid-cols-3 gap-3">
          {GRADES.map((g) => (
            <div key={g.grade} className={`${CARD} flex flex-col items-center px-2 py-5`}>
              <span className="text-4xl" aria-hidden="true">
                {g.emoji}
              </span>
              <span className="mt-2 text-3xl font-bold tabular-nums">{session.stats[g.grade]}</span>
              <span className={`mt-1 text-xs font-bold ${g.text}`}>{GRADE_LABEL[g.grade]}</span>
            </div>
          ))}
        </div>
        <p className="mt-5 flex items-center justify-center gap-1.5 text-sm font-bold text-kg-good">
          <CheckIcon className="h-5 w-5" /> 今回の結果を記録に保存しました
        </p>
        <div className="mt-8 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button variant="primary" onClick={onGoRecords} className="py-3.5 text-base sm:px-8">
            記録を見る
          </Button>
          <Button variant="secondary" onClick={() => setSession(null)} className="py-3.5 sm:px-8">
            もう一度練習する
          </Button>
        </div>
      </div>
    )
  }

  // ---- 練習中 ----
  if (session && current) {
    const progress = session.pos / session.queue.length
    const remaining = session.queue.length - session.pos
    const front = direction === 'forward' ? current.front : current.back
    const label = current.pos || KIND_LABEL[current.kind]
    const hit = findInExample(current)
    const leaving = session.leaving
    return (
      <div className="pb-40 sm:pb-12">
        <style>{`@keyframes kgCardIn { from { transform: translateY(-16px) scale(.95); opacity: .5 } to { transform: none; opacity: 1 } }
.kg-card-in { animation: kgCardIn .32s cubic-bezier(.2,.8,.3,1) backwards }
@media (prefers-reduced-motion: reduce) { .kg-card-in { animation: none } }`}</style>

        <div className="mb-4 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSession((s) => (s ? { ...s, pos: s.queue.length } : s))}
            className="-ml-2 inline-flex h-10 items-center gap-0.5 rounded-full pl-1 pr-3 text-sm font-bold text-kg-ink hover:bg-kg-pill"
          >
            <ArrowLeftIcon className="h-6 w-6" /> 終了
          </button>
          <h1 className="text-lg font-bold">フラッシュカード</h1>
          <span className="w-16 text-right text-sm tabular-nums text-kg-muted">
            {Math.min(session.pos + 1, session.queue.length)}/{session.queue.length}
          </span>
        </div>

        <div className="flex items-center justify-between text-sm text-kg-muted">
          <span className="inline-flex items-center gap-1.5" title="カードの定着度（0〜6）">
            <StarIcon className="h-5 w-5" /> レベル {current.box}
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <TimerIcon className="h-5 w-5" /> {formatClock(clock - session.startedAt)}
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-kg-line">
          <div className="h-full rounded-full bg-kg-good transition-[width] duration-300" style={{ width: `${Math.max(3, progress * 100)}%` }} />
        </div>

        {/* カードの束 */}
        <div className="relative mx-auto mt-6 w-full max-w-[380px]" style={{ height: 318 }}>
          {remaining > 2 && <div className="absolute inset-x-8 bottom-8 top-0 rotate-[2deg] rounded-[30px] bg-kg-blue-3" aria-hidden="true" />}
          {remaining > 1 && <div className="absolute inset-x-4 bottom-4 top-3 -rotate-[1.5deg] rounded-[30px] bg-kg-blue-2" aria-hidden="true" />}
          <div
            key={`${current.id}-${session.pos}`}
            role="button"
            tabIndex={0}
            onClick={flip}
            onKeyDown={(e) => {
              if (e.key === ' ' || e.key === 'Enter') {
                e.preventDefault()
                e.stopPropagation()
                flip()
              }
            }}
            aria-label={session.revealed ? 'カード（答えを表示中）' : 'タップして答えを見る'}
            className="kg-card-in absolute inset-x-0 bottom-0 top-7 flex cursor-pointer select-none flex-col rounded-[30px] bg-kg-blue px-6 pb-6 pt-4 text-white shadow-[0_18px_40px_rgba(49,89,232,0.32)] transition-[transform,opacity] duration-300 ease-in"
            style={leaving ? { transform: LEAVE[leaving], opacity: 0, animation: 'none' } : undefined}
          >
            <div className="flex justify-end">
              <button
                type="button"
                aria-label="読み上げ"
                onClick={(e) => {
                  e.stopPropagation()
                  speak(current.spoken || current.front, current.languageCode, speechRate)
                }}
                className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-full bg-white/20 text-white transition hover:bg-white/30"
              >
                <SpeakerIcon className="h-6 w-6" />
              </button>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center text-center">
              {direction === 'forward' ? (
                <>
                  <p className="text-[34px] font-semibold leading-tight" style={FOREIGN_FONT}>
                    <CardWord text={front} />
                    <sup className="ml-1 align-super text-xs font-medium italic text-white/70">{label}</sup>
                  </p>
                  {current.reading && <p className="mt-2 text-lg text-white/65">{current.reading}</p>}
                </>
              ) : (
                <p className="text-[26px] font-bold leading-snug">{front}</p>
              )}
            </div>
            <div className="min-h-[3.5rem] text-center">
              {session.revealed ? (
                direction === 'forward' ? (
                  <>
                    <p className="text-lg font-bold leading-snug">{current.back}</p>
                    {current.hanja && <p className="mt-1 text-xs text-white/70">漢字 {current.hanja}</p>}
                  </>
                ) : (
                  <>
                    <p className="text-2xl font-semibold" style={FOREIGN_FONT}>
                      <CardWord text={current.front} />
                    </p>
                    {current.reading && <p className="mt-0.5 text-sm text-white/70">{current.reading}</p>}
                  </>
                )
              ) : (
                <p className="pt-3 text-sm text-white/60">タップして答えを見る</p>
              )}
            </div>
          </div>
        </div>

        {(current.example || current.note) && (
          <section className={`${CARD} mt-6 px-5 py-4`}>
            <button type="button" onClick={() => setExampleOpen((v) => !v)} className="flex w-full items-center gap-2 text-left" aria-expanded={exampleOpen}>
              <BulbIcon className="h-5 w-5 text-kg-ink" />
              <span className="font-bold">例文</span>
              <ChevronIcon className={`ml-auto h-5 w-5 text-kg-muted transition-transform ${exampleOpen ? '' : 'rotate-180'}`} />
            </button>
            {exampleOpen && (
              <div className="mt-2">
                {current.example && (
                  <p className="text-[15px] italic leading-relaxed text-kg-sub">
                    <SpeakText text={current.example} lang={current.languageCode} rate={speechRate} style={FOREIGN_FONT}>
                      {hit ? (
                        <>
                          {hit.before}
                          <span className="font-semibold not-italic text-kg-blue">{hit.match}</span>
                          {hit.after}
                        </>
                      ) : (
                        current.example
                      )}
                    </SpeakText>
                  </p>
                )}
                {session.revealed && current.exampleTranslation && <p className="mt-1.5 text-sm leading-relaxed text-kg-muted">{current.exampleTranslation}</p>}
                {session.revealed && current.spoken && <NumberTable text={current.front} spoken={current.spoken} gray />}
                {session.revealed && current.note && (
                  <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-kg-muted">
                    <Furigana text={current.note} />
                  </p>
                )}
              </div>
            )}
          </section>
        )}

        <div className="fixed inset-x-0 bottom-0 z-30 bg-kg-bg/95 backdrop-blur sm:static sm:mt-6 sm:bg-transparent sm:backdrop-blur-none">
          <div className="mx-auto grid max-w-md grid-cols-3 gap-2 px-4 pb-[max(14px,env(safe-area-inset-bottom))] pt-3 sm:p-0">
            {GRADES.map((g) => {
              const picked = session.picked === g.grade
              return (
                <button
                  key={g.grade}
                  type="button"
                  onClick={() => grade(g.grade)}
                  title={`${GRADE_LABEL[g.grade]}（次は${nextIntervalLabel(current, g.grade)}）`}
                  className="group flex flex-col items-center gap-1.5"
                >
                  <span
                    className={`flex h-[68px] w-[68px] items-center justify-center rounded-full text-[34px] transition ${
                      picked ? `bg-white ring-[3px] ${g.ring}` : 'bg-[#e8eaf2] group-hover:bg-[#dfe2ec]'
                    }`}
                    aria-hidden="true"
                  >
                    {g.emoji}
                  </span>
                  <span className={`text-sm font-bold ${picked ? g.text : 'text-kg-muted'}`}>{GRADE_LABEL[g.grade]}</span>
                </button>
              )
            })}
          </div>
        </div>
        <p className="mt-4 hidden text-center text-xs text-kg-faint sm:block">キーボード：スペースで答え、1・2・3 で回答</p>
      </div>
    )
  }

  // ---- 始める前 ----
  if (cards.length === 0) {
    return (
      <div className="py-12 text-center">
        <PageTitle title="復習" />
        <p className="text-sm text-kg-muted">まだ単語がありません</p>
        <Button variant="secondary" onClick={onGoList} className="mt-6">
          単語帳へ
        </Button>
      </div>
    )
  }

  const scopes: { id: Scope; label: string; count: number }[] = [
    { id: 'due', label: '今日の復習', count: counts.due },
    { id: 'all', label: 'すべて', count: counts.all },
    { id: 'weak', label: '苦手だけ', count: counts.weak },
  ]
  const available = Math.min(pool.length, SESSION_LIMIT)

  return (
    <div className="pb-16">
      <PageTitle title="復習" />

      <p className="mb-2 text-xs font-bold text-kg-muted">出題</p>
      <div className="grid grid-cols-3 gap-3">
        {scopes.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setScope(s.id)}
            aria-pressed={scope === s.id}
            className={`${CARD} px-2 py-4 text-center transition ${scope === s.id ? 'ring-2 ring-kg-purple' : 'hover:ring-1 hover:ring-kg-line'}`}
          >
            <span className="block text-3xl font-bold tabular-nums">{s.count}</span>
            <span className="mt-1 block text-xs font-bold text-kg-muted">{s.label}</span>
          </button>
        ))}
      </div>

      <p className="mb-2 mt-6 text-xs font-bold text-kg-muted">向き</p>
      <Segmented
        value={direction}
        onChange={setDirection}
        options={[
          { value: 'forward', label: '外国語 → 日本語' },
          { value: 'reverse', label: '日本語 → 外国語' },
        ]}
      />

      <p className="mb-2 mt-6 text-xs font-bold text-kg-muted">種類</p>
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { value: 'all', label: 'すべて' },
          { value: 'word', label: '単語' },
          { value: 'phrase', label: 'フレーズ' },
          { value: 'grammar', label: '文法' },
        ]}
      />

      <label className="mt-6 flex cursor-pointer items-center gap-2 text-sm text-kg-sub">
        <input type="checkbox" checked={autoSpeak} onChange={(e) => setAutoSpeak(e.target.checked)} className="h-4 w-4 accent-[#a03cf0]" />
        自動で読み上げ
      </label>

      <Button
        variant="primary"
        onClick={() => startSession(pool.map((c) => c.id), scopes.find((s) => s.id === scope)?.label ?? '練習')}
        disabled={available === 0}
        className="mt-8 w-full py-3.5 text-base"
      >
        {available > 0 ? `スタート（${available}枚）` : 'この条件のカードはありません'}
      </Button>
      {scope === 'due' && counts.due === 0 && <p className="mt-3 text-center text-xs text-kg-muted">今日の復習は終わっています</p>}
      <p className="mt-6 text-center text-xs text-kg-faint">わかった単語は、1日後・2日後・4日後…と間をあけて出てきます</p>
    </div>
  )
}

/** カードの上の外国語。読み上げている間は少し明るくなる */
function CardWord({ text }: { text: string }) {
  const speaking = useIsSpeaking(text)
  return <span className={`rounded-lg px-1 transition-colors ${speaking ? 'bg-white/20' : ''}`}>{text}</span>
}

function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
}) {
  return (
    <div className="flex gap-1 rounded-full bg-[#e9eaf0] p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={value === o.value}
          className={`flex-1 rounded-full px-2 py-2.5 text-sm font-bold transition ${
            value === o.value ? 'bg-white text-kg-ink shadow-[0_1px_3px_rgba(17,18,22,0.1)]' : 'text-kg-muted hover:text-kg-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
