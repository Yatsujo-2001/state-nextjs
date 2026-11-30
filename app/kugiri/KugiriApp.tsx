'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AnalyzeError,
  buildAnalysis,
  makeTitle,
  mergeResults,
  runWithConcurrency,
  splitIntoSegments,
  type SegmentPhase,
} from '@/lib/kugiri/core'
import {
  INITIAL_DRAFT,
  REQUIRES_API_KEY,
  SEGMENT_CHARS,
  analyzeSegment,
  useStoredCollection,
} from '@/lib/kugiri/platform'
import { cardFromVocab, cardKey, gradeCard, isDue, newId, type Grade } from '@/lib/kugiri/cards'
import { addGrade, addSession } from '@/lib/kugiri/records'
import { SAMPLE_ANALYSIS } from '@/lib/kugiri/sample'
import { primeSpeech } from '@/lib/kugiri/speech'
import { clearStorage, usePersistentState } from '@/lib/kugiri/storage'
import {
  DEFAULT_SETTINGS,
  type Analysis,
  type DayLog,
  type GrammarPoint,
  type SegmentResult,
  type Settings,
  type StudyCard,
  type StudySession,
  type VocabItem,
} from '@/lib/kugiri/types'
import InputPanel from './InputPanel'
import ListView from './ListView'
import RecordsView from './RecordsView'
import ResultView, { type ResultBlock } from './ResultView'
import SettingsDialog, { SLOW_RATE } from './SettingsDialog'
import StudyView, { type PracticePreset } from './StudyView'
import VocabPreview from './VocabPreview'
import { BookIcon, CardsIcon, ChartIcon, HomeIcon } from './ui'

type Tab = 'analyze' | 'list' | 'study' | 'records'

/** 保存しておく解析の数（古いものから消える） */
const HISTORY_LIMIT = 200
/** 以前の「ゆっくり」の速さ。新しい「ゆっくり」に読み替える */
const OLD_SLOW_RATE = 0.7

interface SegmentState {
  text: string
  status: 'pending' | 'running' | 'done' | 'error'
  phase: SegmentPhase
  partial?: Partial<SegmentResult>
  result?: SegmentResult
  error?: string
  truncated?: boolean
}

interface Job {
  id: string
  createdAt: number
  title: string
  sourceText: string
  segments: SegmentState[]
}

/** 画面に出している解析結果（単語プレビュー・練習で使う） */
interface Shown {
  id: string
  title: string
  language: string
  languageCode: string
  vocabulary: VocabItem[]
  grammar: GrammarPoint[]
  isSample?: boolean
}

/** ストリーミング途中の結果から、書き終わった単語・文法だけを取り出す */
function completedPartial(partial?: Partial<SegmentResult>): Partial<SegmentResult> {
  if (!partial) return {}
  return {
    ...partial,
    sentences: [],
    vocabulary: (partial.vocabulary ?? []).filter((v) => typeof v?.exampleTranslation === 'string'),
    grammar: (partial.grammar ?? []).filter((g) => typeof g?.exampleTranslation === 'string'),
  }
}

const byCreated = (a: StudyCard, b: StudyCard) => a.createdAt - b.createdAt
const byNewest = (a: Analysis, b: Analysis) => b.createdAt - a.createdAt
const byDay = (a: DayLog, b: DayLog) => a.id.localeCompare(b.id)

const TABS: { id: Tab; label: string; Icon: typeof HomeIcon }[] = [
  { id: 'analyze', label: 'ホーム', Icon: HomeIcon },
  { id: 'list', label: '単語帳', Icon: BookIcon },
  { id: 'study', label: '復習', Icon: CardsIcon },
  { id: 'records', label: '記録', Icon: ChartIcon },
]

interface Toast {
  text: string
  action?: { label: string; run: () => void }
}

export default function KugiriApp() {
  const [storedSettings, setSettings] = usePersistentState<Settings>('settings', DEFAULT_SETTINGS)
  const settings = useMemo(() => {
    const s = { ...DEFAULT_SETTINGS, ...storedSettings }
    if (s.speechRate === OLD_SLOW_RATE) s.speechRate = SLOW_RATE
    return s
  }, [storedSettings])
  const [cards, setCards, cardsMeta] = useStoredCollection<StudyCard>('cards', byCreated)
  const [history, setHistory] = useStoredCollection<Analysis>('history', byNewest)
  const [days, setDays, daysMeta] = useStoredCollection<DayLog>('days', byDay)
  const [draft, setDraft] = usePersistentState<string>('draft', INITIAL_DRAFT)

  const [tab, setTab] = useState<Tab>('analyze')
  const [openId, setOpenId] = useState<string | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [job, setJob] = useState<Job | null>(null)
  const [preset, setPreset] = useState<PracticePreset | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsNotice, setSettingsNotice] = useState<string | null>(null)
  const [toast, setToastState] = useState<Toast | null>(null)
  const setToast = useCallback((t: string | Toast | null) => setToastState(typeof t === 'string' ? { text: t } : t), [])
  const [studyActive, setStudyActive] = useState(false)

  const controllers = useRef(new Set<AbortController>())
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const cardKeys = useMemo(() => new Set(cards.map((c) => cardKey(c.kind, c.front))), [cards])
  const dueCount = cards.filter((c) => isDue(c)).length

  // このページだけ明るい背景にする（サイト全体は暗い配色のため）
  useEffect(() => {
    const html = document.documentElement
    const body = document.body
    const prev = [html.style.backgroundColor, body.style.backgroundColor, body.style.color, html.style.colorScheme]
    html.style.backgroundColor = '#f4f5f8'
    body.style.backgroundColor = '#f4f5f8'
    body.style.color = '#111216'
    html.style.colorScheme = 'light'
    return () => {
      ;[html.style.backgroundColor, body.style.backgroundColor, body.style.color, html.style.colorScheme] = prev
    }
  }, [])

  // 最初のタップで読み上げの準備をしておく（スピーカーを押したときの遅れをなくす）
  useEffect(() => {
    const onFirst = () => primeSpeech()
    window.addEventListener('pointerup', onFirst, { once: true, capture: true })
    window.addEventListener('keydown', onFirst, { once: true, capture: true })
    return () => {
      window.removeEventListener('pointerup', onFirst, { capture: true })
      window.removeEventListener('keydown', onFirst, { capture: true })
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToastState(null), toast.action ? 5000 : 2400)
    return () => clearTimeout(t)
  }, [toast])

  const goto = (next: Tab) => {
    setTab(next)
    window.scrollTo({ top: 0 })
  }

  // ---- 単語帳と記録 ----

  const addCards = useCallback(
    (incoming: StudyCard[]) => {
      const seen = new Set(cardKeys)
      const fresh = incoming.filter((c) => {
        const k = cardKey(c.kind, c.front)
        if (seen.has(k)) return false
        seen.add(k)
        return true
      })
      if (fresh.length === 0) {
        setToast('すでに単語帳にあります')
        return
      }
      setCards((prev) => [...prev, ...fresh])
      setToast(fresh.length === 1 ? `「${fresh[0].front}」を単語帳に追加しました` : `${fresh.length}件を単語帳に追加しました`)
    },
    [cardKeys, setCards, setToast],
  )

  const onGrade = useCallback(
    (id: string, grade: Grade) => {
      setCards((prev) => prev.map((c) => (c.id === id ? gradeCard(c, grade) : c)))
      setDays((prev) => addGrade(prev, grade))
    },
    [setCards, setDays],
  )

  const onSessionEnd = useCallback(
    (s: StudySession) => {
      if (s.total > 0) setDays((prev) => addSession(prev, s))
    },
    [setDays],
  )

  /** 解析した文章の単語を（単語帳になければ追加して）フラッシュカードで練習する */
  const practiceWords = (a: Shown) => {
    const ctx = { language: a.language, languageCode: a.languageCode, source: a.title }
    const idByKey = new Map(cards.map((c) => [cardKey(c.kind, c.front), c.id]))
    const fresh: StudyCard[] = []
    const ids: string[] = []
    for (const v of a.vocabulary) {
      const card = cardFromVocab(v, ctx)
      const k = cardKey(card.kind, card.front)
      let id = idByKey.get(k)
      if (!id) {
        fresh.push(card)
        idByKey.set(k, card.id)
        id = card.id
      }
      if (!ids.includes(id)) ids.push(id)
    }
    if (ids.length === 0) return
    if (fresh.length) {
      setCards((prev) => [...prev, ...fresh])
      setToast(`${fresh.length}語を単語帳に追加しました`)
    }
    setPreset({ ids, title: a.title, key: Date.now() })
    setPreviewOpen(false)
    goto('study')
  }

  // ---- 解析ジョブ ----

  const updateSegment = useCallback((jobId: string, index: number, patch: Partial<SegmentState>) => {
    setJob((j) =>
      j && j.id === jobId
        ? { ...j, segments: j.segments.map((s, k) => (k === index ? { ...s, ...patch } : s)) }
        : j,
    )
  }, [])

  const runSegments = useCallback(
    async (target: Job, indices: number[]) => {
      const controller = new AbortController()
      controllers.current.add(controller)
      const { apiKey, model } = settingsRef.current
      let fatal: string | null = null

      for (const i of indices) updateSegment(target.id, i, { status: 'pending', error: undefined })

      await runWithConcurrency(indices.length, async (n) => {
        const i = indices[n]
        if (fatal || controller.signal.aborted) {
          updateSegment(target.id, i, { status: 'error', error: fatal ?? '中止しました。' })
          return
        }
        updateSegment(target.id, i, { status: 'running', phase: 'thinking', partial: undefined })
        try {
          const { result, truncated } = await analyzeSegment({
            apiKey,
            model,
            text: target.segments[i].text,
            index: i,
            total: target.segments.length,
            signal: controller.signal,
            onProgress: (p) => updateSegment(target.id, i, { phase: p.phase, partial: p.partial }),
          })
          updateSegment(target.id, i, { status: 'done', result, truncated, partial: undefined })
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          if (err instanceof AnalyzeError && err.stopsAll) fatal = message
          updateSegment(target.id, i, { status: 'error', error: message, partial: undefined })
        }
      })
      controllers.current.delete(controller)
    },
    [updateSegment],
  )

  /** 解析できた分を「保存した文章」に入れる（同じ解析は上書き） */
  const persistJob = useCallback(
    (j: Job) => {
      const segments = j.segments.filter((s) => s.status === 'done')
      if (segments.length === 0) return
      const analysis = buildAnalysis(
        j.id,
        segments.map((s) => s.text).join('\n'),
        segments.map((s) => s.result ?? {}),
        j.createdAt,
      )
      setHistory((h) => [analysis, ...h.filter((a) => a.id !== j.id)].slice(0, HISTORY_LIMIT))
    },
    [setHistory],
  )

  // 解析が終わったら（一部失敗していても、できた分を）自動で保存する
  useEffect(() => {
    if (!job || job.segments.some((s) => s.status === 'running' || s.status === 'pending')) return
    persistJob(job)
    if (job.segments.every((s) => s.status === 'done')) {
      setJob(null)
      setDraft('')
      if (job.segments.some((s) => s.truncated)) setToast('一部は長すぎて途中までになりました')
    }
  }, [job, persistJob, setDraft, setToast])

  const startAnalysis = () => {
    const text = draft.trim()
    if (!text) return
    if (REQUIRES_API_KEY && !settings.apiKey) {
      setSettingsNotice('自分のテキストを解析するには、Anthropic の APIキーを登録してください。')
      setSettingsOpen(true)
      return
    }
    const segments: SegmentState[] = splitIntoSegments(text, SEGMENT_CHARS).map((t) => ({
      text: t,
      status: 'pending',
      phase: 'thinking',
    }))
    const next: Job = { id: newId(), createdAt: Date.now(), title: makeTitle(text), sourceText: text, segments }
    setJob(next)
    setOpenId(next.id)
    setPreviewOpen(false)
    goto('analyze')
    void runSegments(
      next,
      segments.map((_, i) => i),
    )
  }

  const cancelJob = () => {
    controllers.current.forEach((c) => c.abort())
  }

  // ---- 表示 ----

  const jobRunning = !!job && job.segments.some((s) => s.status === 'running' || s.status === 'pending')

  let shown: Shown | null = null
  let resultView: React.ReactNode = null
  if (tab === 'analyze' && openId) {
    if (job && job.id === openId) {
      const blocks: ResultBlock[] = job.segments.map((s, i) => {
        if (s.status === 'done' && s.result) return { kind: 'sentences', sentences: s.result.sentences }
        if (s.status === 'running')
          return { kind: 'running', sentences: (s.partial?.sentences ?? []).filter(Boolean), phase: s.phase, text: s.text }
        if (s.status === 'error') return { kind: 'error', text: s.text, message: s.error ?? 'エラー', segmentIndex: i }
        return { kind: 'pending', text: s.text }
      })
      const merged = mergeResults(job.segments.map((s) => s.result ?? completedPartial(s.partial)))
      const errorIndices = job.segments.flatMap((s, i) => (s.status === 'error' ? [i] : []))
      const doneCount = job.segments.filter((s) => s.status === 'done').length
      shown = { id: job.id, title: job.title, ...merged }
      const current = shown
      resultView = (
        <ResultView
          title={job.title}
          language={merged.language}
          languageCode={merged.languageCode}
          blocks={blocks}
          vocabulary={merged.vocabulary}
          grammar={merged.grammar}
          live={jobRunning ? { done: doneCount, total: job.segments.length } : undefined}
          hasErrors={errorIndices.length > 0}
          cardKeys={cardKeys}
          speechRate={settings.speechRate}
          onAddCards={addCards}
          onBack={() => setOpenId(null)}
          onPreview={() => setPreviewOpen(true)}
          onPractice={jobRunning ? undefined : () => practiceWords(current)}
          onRetry={(i) => void runSegments(job, [i])}
          onRetryAll={() => void runSegments(job, errorIndices)}
          onCancel={cancelJob}
          saved={!jobRunning && history.some((a) => a.id === job.id)}
        />
      )
    } else {
      const analysis = openId === SAMPLE_ANALYSIS.id ? SAMPLE_ANALYSIS : history.find((a) => a.id === openId)
      if (analysis) {
        shown = analysis
        const current = analysis
        resultView = (
          <ResultView
            title={analysis.title}
            language={analysis.language}
            languageCode={analysis.languageCode}
            blocks={[{ kind: 'sentences', sentences: analysis.sentences }]}
            vocabulary={analysis.vocabulary}
            grammar={analysis.grammar}
            isSample={analysis.isSample}
            cardKeys={cardKeys}
            speechRate={settings.speechRate}
            onAddCards={addCards}
            onBack={() => setOpenId(null)}
            onPreview={() => setPreviewOpen(true)}
            onPractice={() => practiceWords(current)}
            saved={!analysis.isSample}
          />
        )
      }
    }
  }

  // 単語プレビューと練習中は、下のタブを隠して画面を広く使う
  const immersive = (tab === 'analyze' && !!shown && previewOpen) || (tab === 'study' && studyActive)

  const openSettings = (notice: string | null = null) => {
    setSettingsNotice(notice)
    setSettingsOpen(true)
  }

  return (
    <div className="min-h-screen bg-kg-bg font-kg text-kg-ink antialiased">
      <main
        className={`mx-auto max-w-2xl px-4 pt-[max(20px,env(safe-area-inset-top))] ${
          immersive ? 'pb-16' : 'pb-[calc(96px+env(safe-area-inset-bottom))]'
        }`}
      >
        {tab === 'analyze' &&
          (shown && previewOpen ? (
            <VocabPreview
              title={shown.title}
              languageCode={shown.languageCode}
              vocabulary={shown.vocabulary}
              cardKeys={cardKeys}
              speechRate={settings.speechRate}
              onAddCards={addCards}
              context={{ language: shown.language, languageCode: shown.languageCode, source: shown.title }}
              onBack={() => setPreviewOpen(false)}
              onPractice={() => shown && practiceWords(shown)}
            />
          ) : (
            resultView ?? (
              <InputPanel
                text={draft}
                onTextChange={setDraft}
                onAnalyze={startAnalysis}
                onSample={() => {
                  setOpenId(SAMPLE_ANALYSIS.id)
                  setPreviewOpen(false)
                  window.scrollTo({ top: 0 })
                }}
                hasKey={!REQUIRES_API_KEY || !!settings.apiKey}
                onOpenSettings={() => openSettings()}
                jobRunning={jobRunning}
                onOpenJob={() => job && setOpenId(job.id)}
                history={history}
                onOpenHistory={(id) => {
                  setOpenId(id)
                  setPreviewOpen(false)
                  window.scrollTo({ top: 0 })
                }}
                onDeleteHistory={(a) => {
                  setHistory((h) => h.filter((x) => x.id !== a.id))
                  setToast({
                    text: '削除しました',
                    action: { label: '元に戻す', run: () => setHistory((h) => [a, ...h].sort(byNewest)) },
                  })
                }}
              />
            )
          ))}
        {tab === 'list' && (
          <ListView
            cards={cards}
            loaded={cardsMeta.loaded}
            onDelete={(id) => setCards((prev) => prev.filter((c) => c.id !== id))}
            onStudy={() => goto('study')}
            onGoAnalyze={() => {
              setOpenId(null)
              goto('analyze')
            }}
            speechRate={settings.speechRate}
          />
        )}
        {tab === 'study' && (
          <StudyView
            cards={cards}
            loaded={cardsMeta.loaded}
            preset={preset}
            onPresetUsed={() => setPreset(null)}
            onGrade={onGrade}
            onSessionEnd={onSessionEnd}
            onGoList={() => goto('list')}
            onGoRecords={() => goto('records')}
            onActiveChange={setStudyActive}
            speechRate={settings.speechRate}
          />
        )}
        {tab === 'records' && (
          <RecordsView
            days={days}
            cards={cards}
            loaded={daysMeta.loaded && cardsMeta.loaded}
            place={daysMeta.place}
            speechRate={settings.speechRate}
            onStudy={() => goto('study')}
          />
        )}
      </main>

      {!immersive && (
        <nav
          className="fixed inset-x-0 bottom-0 z-40 border-t border-black/[0.06] bg-white/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
          aria-label="メニュー"
        >
          <div className="mx-auto grid max-w-2xl grid-cols-4">
            {TABS.map(({ id, label, Icon }) => {
              const active = tab === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    // ホームを押し直したら、開いている文章を閉じてホームに戻る
                    if (id === 'analyze' && tab === 'analyze') {
                      setOpenId(null)
                      setPreviewOpen(false)
                    }
                    goto(id)
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex flex-col items-center gap-0.5 pb-1.5 pt-2 text-[10px] font-medium transition ${
                    active ? 'text-kg-purple' : 'text-[#8e8e93] hover:text-kg-ink'
                  }`}
                >
                  <span className="relative">
                    <Icon className={`h-[26px] w-[26px] ${active ? '[stroke-width:2.2]' : ''}`} />
                    {id === 'study' && dueCount > 0 && (
                      <span className="absolute -right-2.5 -top-1 min-w-[18px] rounded-full bg-kg-again px-1 text-center text-[11px] font-bold leading-[18px] text-white">
                        {dueCount > 99 ? '99+' : dueCount}
                      </span>
                    )}
                  </span>
                  {label}
                </button>
              )
            })}
          </div>
        </nav>
      )}

      {toast && (
        <div
          role="status"
          className={`fixed inset-x-0 z-50 mx-auto flex w-fit max-w-[90vw] items-center gap-3 rounded-full bg-kg-ink py-2.5 pl-5 text-sm font-medium text-white shadow-lg ${
            toast.action ? 'pr-2' : 'pr-5'
          } ${immersive ? 'bottom-[calc(120px+env(safe-area-inset-bottom))]' : 'bottom-[calc(92px+env(safe-area-inset-bottom))]'}`}
        >
          {toast.text}
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action?.run()
                setToastState(null)
              }}
              className="rounded-full px-3 py-1 font-bold text-[#c9a4ff] hover:bg-white/10"
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}

      <SettingsDialog
        open={settingsOpen}
        showApiSettings={REQUIRES_API_KEY}
        settings={settings}
        onChange={setSettings}
        onClose={() => setSettingsOpen(false)}
        notice={settingsNotice}
        cardCount={cards.length}
        historyCount={history.length}
        onClearHistory={() => setHistory([])}
        onClearAll={() => {
          clearStorage(['settings', 'cards', 'history', 'draft', 'days'])
          setSettings(DEFAULT_SETTINGS)
          setCards([])
          setHistory([])
          setDays([])
          setDraft('')
          setOpenId(null)
          setSettingsOpen(false)
          setToast('すべてのデータを削除しました')
        }}
      />
    </div>
  )
}
