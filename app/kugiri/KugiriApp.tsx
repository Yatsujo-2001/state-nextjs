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
import { GearIcon, IconButton } from './ui'

type Tab = 'analyze' | 'list' | 'study' | 'records'

const HISTORY_LIMIT = 30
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

const TABS: { id: Tab; label: string }[] = [
  { id: 'analyze', label: '解析' },
  { id: 'list', label: '単語帳' },
  { id: 'study', label: '復習' },
  { id: 'records', label: '記録' },
]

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
  const [toast, setToast] = useState<string | null>(null)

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
    const t = setTimeout(() => setToast(null), 2400)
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
    [cardKeys, setCards],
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

  const saveJob = useCallback(
    (j: Job, onlyDone: boolean) => {
      const segments = onlyDone ? j.segments.filter((s) => s.status === 'done') : j.segments
      if (segments.length === 0) return
      const analysis = buildAnalysis(
        j.id,
        segments.map((s) => s.text).join('\n'),
        segments.map((s) => s.result ?? {}),
      )
      setHistory((h) => [analysis, ...h.filter((a) => a.id !== j.id)].slice(0, HISTORY_LIMIT))
      setJob(null)
      if (segments.some((s) => s.truncated)) setToast('一部の区間は出力が長すぎて途中までになりました')
    },
    [setHistory],
  )

  // すべての区間が終わったら履歴に保存
  useEffect(() => {
    if (job && job.segments.every((s) => s.status === 'done')) saveJob(job, false)
  }, [job, saveJob])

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
    const next: Job = { id: newId(), title: makeTitle(text), sourceText: text, segments }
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
          onSavePartial={doneCount > 0 ? () => saveJob(job, true) : undefined}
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
          />
        )
      }
    }
  }

  const openSettings = (notice: string | null = null) => {
    setSettingsNotice(notice)
    setSettingsOpen(true)
  }

  return (
    <div className="min-h-screen bg-kg-bg font-kg text-kg-ink antialiased">
      <header className="mx-auto max-w-2xl px-4 pt-[max(12px,env(safe-area-inset-top))]">
        <div className="flex h-12 items-center justify-between">
          <button
            type="button"
            onClick={() => {
              setOpenId(null)
              setPreviewOpen(false)
              goto('analyze')
            }}
            className="flex items-baseline gap-2"
          >
            <span className="bg-gradient-to-r from-kg-purple to-kg-pink bg-clip-text text-xl font-bold tracking-[0.14em] text-transparent">
              KUGIRI
            </span>
            <span className="text-xs text-kg-muted">区切って覚える語学ノート</span>
          </button>
          <IconButton label="設定" onClick={() => openSettings()}>
            <GearIcon className="h-[22px] w-[22px]" />
          </IconButton>
        </div>
        <nav className="mt-1 grid grid-cols-4 gap-1 rounded-full bg-[#e9eaf0] p-1" aria-label="メニュー">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => goto(t.id)}
              aria-current={tab === t.id ? 'page' : undefined}
              className={`relative rounded-full py-2 text-sm font-bold transition ${
                tab === t.id ? 'bg-white text-kg-ink shadow-[0_1px_3px_rgba(17,18,22,0.1)]' : 'text-kg-muted hover:text-kg-ink'
              }`}
            >
              {t.label}
              {t.id === 'study' && dueCount > 0 && (
                <span className="ml-1 rounded-full bg-kg-purple px-1.5 py-px align-[1px] text-[10px] font-bold text-white">
                  {dueCount}
                </span>
              )}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-2xl px-4 pb-16 pt-6">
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
                onDeleteHistory={(id) => setHistory((h) => h.filter((a) => a.id !== id))}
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

      {toast && (
        <div
          role="status"
          className="fixed inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-50 mx-auto w-fit max-w-[90vw] rounded-full bg-kg-ink px-5 py-2.5 text-sm font-medium text-white shadow-lg"
        >
          {toast}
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
