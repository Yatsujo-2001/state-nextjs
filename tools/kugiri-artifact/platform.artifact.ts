// claude.ai アーティファクト版の platform。
// 解析は閲覧者自身の Claude アカウントで行う（sample 機能）ので APIキーは不要。

import {
  AnalyzeError,
  SYSTEM_PROMPT,
  buildUserMessage,
  normalizeResult,
  phaseOf,
  safePartialParse,
  type AnalyzeSegmentOptions,
} from '@/lib/kugiri/core'
import type { SegmentResult } from '@/lib/kugiri/types'

interface SampleError {
  code: string
  message: string
  text?: string
}
interface SampleOptions {
  modelTier?: 'default' | 'complex' | 'quick'
  signal?: AbortSignal
  onText?: (u: { text: string; delta: string }) => void
}
interface SampleFn {
  (input: string, opts?: SampleOptions): Promise<{ text: string; truncated: boolean }>
  json(input: string, opts?: SampleOptions): Promise<unknown>
}

export function claudeUse<T = unknown>(name: string): Promise<T | null> {
  const c = (window as unknown as { claude?: { use(n: string): Promise<T | null> } }).claude
  return c?.use ? c.use(name).catch(() => null) : Promise.resolve(null)
}

export const REQUIRES_API_KEY = false

/** 閲覧者の Claude で解析するときは、1回の出力が長くなりすぎないよう短めに区切る（解説が詳しいぶん短めに） */
export const SEGMENT_CHARS = 300

export const INITIAL_DRAFT = ''

/** 同時に解析する区間の数（閲覧者の Claude で同時に動くのは少しだけなので） */
export const ANALYZE_CONCURRENCY = 2

const FORMAT = `返答は次の形の JSON オブジェクト1つだけにしてください。前後に説明文を付けないでください。キーの順番もこの通りにしてください。
{"language":"","languageCode":"","sentences":[{"original":"","chunks":[{"text":"","spoken":"","reading":"","meaning":"","breakdown":"","hanja":"","note":""}],"translation":"","literal":""}],"vocabulary":[{"word":"","lemma":"","reading":"","meaning":"","pos":"","hanja":"","detail":"","example":"","exampleTranslation":""}],"grammar":[{"pattern":"","meaning":"","explanation":"","example":"","exampleTranslation":""}]}`

/** コードブロックなどが前に付いていても、最初の { から読む */
const jsonPart = (text: string) => {
  const i = text.indexOf('{')
  return i < 0 ? '' : text.slice(i)
}

const ERROR_COPY: Record<string, [message: string, stopsAll: boolean]> = {
  cancelled: ['中止しました。', false],
  not_granted: ['Claude の利用が許可されませんでした。もう一度試すにはページを開き直してください。', true],
  sampling_disabled: ['このアカウントでは Claude による解析を利用できません。', true],
  session_expired: ['ログインが切れました。claude.ai にログインし直してください。', true],
  rate_limited: ['Claude の利用上限に達しました。しばらく待ってから再試行してください。', true],
  refused: ['この区間は解析できませんでした。文章を変えてお試しください。', false],
  empty_completion: ['解析結果が空でした。もう一度お試しください。', false],
  invalid_json: ['解析結果を読み取れませんでした。もう一度お試しください。', false],
  prompt_too_large: ['文章が長すぎます。短くしてお試しください。', false],
  not_declared: ['この画面では AI による解析を使えません。', true],
  capability_disabled: ['この画面では AI による解析を使えません。', true],
  capability_removed: ['この画面では AI による解析を使えません。アプリを更新してください。', true],
}

function toAnalyzeError(e: unknown): AnalyzeError {
  const code = (e as SampleError | undefined)?.code ?? ''
  const copy = ERROR_COPY[code]
  if (copy) return new AnalyzeError(copy[0], copy[1])
  return new AnalyzeError('通信が途切れました。もう一度お試しください。')
}

export async function analyzeSegment(
  opts: AnalyzeSegmentOptions,
): Promise<{ result: SegmentResult; truncated: boolean }> {
  const sample = await claudeUse<SampleFn>('sample')
  if (!sample) {
    throw new AnalyzeError('この画面では AI による解析を使えません。claude.ai で開いてください。', true)
  }

  const prompt = `${SYSTEM_PROMPT}\n\n${FORMAT}\n\n${buildUserMessage(opts.text, opts.index, opts.total)}`
  let lastEmit = 0
  opts.onProgress?.({ phase: 'thinking', partial: {} })

  let raw: unknown
  try {
    raw = await sample.json(prompt, {
      modelTier: 'default',
      signal: opts.signal,
      onText: ({ text }) => {
        const now = Date.now()
        if (now - lastEmit < 250) return
        lastEmit = now
        const body = jsonPart(text)
        opts.onProgress?.({ phase: phaseOf(body), partial: safePartialParse(body) })
      },
    })
  } catch (e) {
    // 長さの上限で途中まで: 読めた文だけでも使う
    const text = (e as SampleError | undefined)?.text
    if ((e as SampleError | undefined)?.code === 'invalid_json' && text) {
      const partial = normalizeResult(safePartialParse(jsonPart(text)))
      if (partial.sentences.length > 0) return { result: partial, truncated: true }
    }
    throw toAnalyzeError(e)
  }

  if (!raw || typeof raw !== 'object') {
    throw new AnalyzeError('解析結果を読み取れませんでした。もう一度お試しください。')
  }
  const result = normalizeResult(raw as Partial<SegmentResult>)
  if (result.sentences.length === 0) {
    throw new AnalyzeError('文が見つかりませんでした。別のテキストでお試しください。')
  }
  return { result, truncated: false }
}

interface Downloads {
  save(req: { filename: string; data: string }): Promise<unknown>
}

export async function saveTextFile(filename: string, text: string): Promise<boolean> {
  const downloads = await claudeUse<Downloads>('downloads')
  if (!downloads) return false
  try {
    await downloads.save({ filename, data: text })
    return true
  } catch {
    return false
  }
}


// ---- 読み上げの予備: ブラウザの音声合成で読めなかったときは Claude の声（使える環境だけ） ----

interface Tts {
  speak(text: string, opts?: { rate?: number }): Promise<void>
}

let ttsPromise: Promise<Tts | null> | null = null

export async function speakFallback(text: string, _lang: string, rate: number): Promise<boolean> {
  if (!ttsPromise) ttsPromise = claudeUse<Tts>('tts')
  const tts = await ttsPromise
  if (!tts) return false
  try {
    await tts.speak(text, { rate: Math.min(1.5, Math.max(0.7, rate)) })
    return true
  } catch {
    return false
  }
}

// ---- 保存（クラウド）: claude.ai のアカウント（db）の、その人だけが読み書きできる場所に保存する ----
//
// - 書き込みは、送る前にこのブラウザの「送信待ち」に入れ、保存が確認できたら消す。
//   途中で閉じても、次に開いたときに送り直す
// - 保存できなかった書き込みは「もう一度保存」で送り直せる
// - アカウントに保存できない（ログインしていない等）ときは、このブラウザに保存する

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { readStorage, writeStorage } from '@/lib/kugiri/storage'
import {
  deleteLocalParts,
  readLocalParts,
  saveLocalPart,
  subscribeLocalParts,
  type StoragePlace,
  type StoredCollection,
  type SyncStatus,
} from '@/lib/kugiri/collections.local'
import type { AnalysisPart } from '@/lib/kugiri/types'

interface Snapshot {
  docs: { id: string; data(): Record<string, unknown> | undefined }[]
  metadata: { fromCache: boolean }
}
interface DocRef {
  set(data: Record<string, unknown>): Promise<void>
  delete(): Promise<void>
  collection(path: string): ColRef
}
interface ColRef {
  doc(id: string): DocRef
  onSnapshot(next: (snap: Snapshot) => void, error?: (e: unknown) => void): () => void
}
interface Db {
  doc(path: string): DocRef
}
interface UserCap {
  id(): Promise<string | null>
}

// ---- 保存の状態 ----

interface Op {
  segs: string[]
  op: 'set' | 'delete'
  body?: Record<string, unknown>
  seq: number
}

const syncState = { place: 'browser' as StoragePlace, pending: 0, ready: false }
const failed = new Map<string, Op>()
const syncListeners = new Set<() => void>()
let syncSnapshot: SyncStatus = { place: 'browser', pending: 0, failed: 0, ready: false, retry: retryFailed }

function emitSync() {
  syncSnapshot = { place: syncState.place, pending: syncState.pending, failed: failed.size, ready: syncState.ready, retry: retryFailed }
  syncListeners.forEach((l) => l())
}

export function useSyncStatus(): SyncStatus {
  useEffect(() => {
    void getRoot()
  }, [])
  return useSyncExternalStore(
    (l) => {
      syncListeners.add(l)
      return () => {
        syncListeners.delete(l)
      }
    },
    () => syncSnapshot,
    () => syncSnapshot,
  )
}

// ---- 保存先（その人だけの場所） ----

let rootPromise: Promise<DocRef | null> | null = null
let rootResolved: DocRef | null | undefined

function getRoot(): Promise<DocRef | null> {
  if (!rootPromise) {
    rootPromise = (async () => {
      try {
        const [db, user] = await Promise.all([claudeUse<Db>('db'), claudeUse<UserCap>('user')])
        const uid = user ? await user.id().catch(() => null) : null
        if (!db || !uid) return null
        return db.doc(`data/users/${uid}/kugiri`)
      } catch (e) {
        console.warn('[kugiri] アカウントの保存先に接続できません', e)
        return null
      }
    })().then((root) => {
      rootResolved = root
      syncState.place = root ? 'account' : 'browser'
      syncState.ready = true
      emitSync()
      if (root) replayOutbox()
      return root
    })
  }
  return rootPromise
}

// ---- 送信待ち（このブラウザに置いておき、保存できたら消す） ----

const OUTBOX = 'outbox'

function readOutbox(): Record<string, Op> {
  const o = readStorage<Record<string, Op>>(OUTBOX, {})
  return o && typeof o === 'object' && !Array.isArray(o) ? o : {}
}

function outboxPut(key: string, op: Op) {
  const o = readOutbox()
  o[key] = op
  writeStorage(OUTBOX, o)
}

function outboxDone(key: string, seq: number) {
  const o = readOutbox()
  if (o[key]?.seq !== seq) return
  delete o[key]
  writeStorage(OUTBOX, o)
}

let seqCounter = 0
const chains = new Map<string, Promise<unknown>>()
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

function refFor(root: DocRef, segs: string[]): DocRef {
  let ref = root.collection(segs[0]).doc(segs[1])
  for (let i = 2; i + 1 < segs.length; i += 2) ref = ref.collection(segs[i]).doc(segs[i + 1])
  return ref
}

function enqueueWrite(segs: string[], op: 'set' | 'delete', body?: Record<string, unknown>) {
  const key = segs.join('/')
  const entry: Op = { segs, op, body, seq: Date.now() * 1000 + (seqCounter++ % 1000) }
  outboxPut(key, entry)
  failed.delete(key)
  syncState.pending++
  emitSync()
  const run = async () => {
    const root = await getRoot()
    if (!root) throw new Error('アカウントの保存先に接続できません')
    const ref = refFor(root, segs)
    const write = () => (op === 'set' ? ref.set(body ?? {}) : ref.delete())
    try {
      await write()
    } catch (e) {
      // 一時的なものは、少し待って一度だけやり直す
      const code = (e as { code?: string } | undefined)?.code
      if (code !== 'unavailable' && code !== 'resource_exhausted') throw e
      await sleep(600 + Math.random() * 900)
      await write()
    }
  }
  // 同じ文書への書き込みは1つずつ順番に
  const next = (chains.get(key) ?? Promise.resolve()).catch(() => {}).then(run)
  chains.set(key, next)
  next
    .then(
      () => outboxDone(key, entry.seq),
      (e) => {
        failed.set(key, entry)
        console.warn('[kugiri] 保存できませんでした', key, e)
      },
    )
    .finally(() => {
      syncState.pending--
      emitSync()
    })
}

function retryFailed() {
  const ops = Array.from(failed.values())
  failed.clear()
  emitSync()
  for (const op of ops) enqueueWrite(op.segs, op.op, op.body)
}

let replayed = false
function replayOutbox() {
  if (replayed) return
  replayed = true
  for (const op of Object.values(readOutbox())) {
    if (op && Array.isArray(op.segs) && op.segs.length % 2 === 0 && (op.op === 'set' || op.op === 'delete')) {
      enqueueWrite(op.segs, op.op, op.body)
    }
  }
}

// ---- 一覧（単語帳・保存した文章・記録） ----

/** キーの順番に左右されない比較用の文字列 */
function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>
    return `{${Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(o[k])}`)
      .join(',')}}`
  }
  return JSON.stringify(v ?? null)
}

function mergeById<T extends { id: string }>(base: T[], overlay: T[]): T[] {
  const map = new Map(base.map((x) => [x.id, x]))
  for (const x of overlay) map.set(x.id, x)
  return Array.from(map.values())
}

export function useStoredCollection<T extends { id: string }>(
  name: string,
  compare?: (a: T, b: T) => number,
): StoredCollection<T> {
  const [items, setItems] = useState<T[]>([])
  const [meta, setMeta] = useState<{ loaded: boolean; place: StoragePlace }>({ loaded: false, place: 'browser' })
  const itemsRef = useRef<T[]>([])
  const mode = useRef<'pending' | 'db' | 'local'>('pending')
  /** 読み込みが終わる前に変えたか */
  const dirty = useRef(false)
  const known = useRef(new Map<string, string>())
  const compareRef = useRef(compare)
  compareRef.current = compare
  const sortList = (list: T[]) => (compareRef.current ? [...list].sort(compareRef.current) : list)

  // 変わった記録だけ書き込み、なくなった記録は消す
  const writeDiff = useCallback(
    (value: T[]) => {
      const ids = new Set<string>()
      for (const item of value) {
        ids.add(item.id)
        const s = stable(item)
        if (known.current.get(item.id) === s) continue
        known.current.set(item.id, s)
        enqueueWrite([name, item.id], 'set', JSON.parse(JSON.stringify(item)) as Record<string, unknown>)
      }
      for (const id of Array.from(known.current.keys())) {
        if (ids.has(id)) continue
        known.current.delete(id)
        enqueueWrite([name, id], 'delete')
      }
    },
    [name],
  )

  useEffect(() => {
    let cancelled = false
    let unsub = () => {}
    const useLocal = () => {
      const local = readStorage<T[]>(name, [])
      const list = Array.isArray(local) ? local : []
      const merged = dirty.current ? mergeById(list, itemsRef.current) : list
      if (dirty.current) writeStorage(name, merged)
      dirty.current = false
      mode.current = 'local'
      itemsRef.current = sortList(merged)
      setItems(itemsRef.current)
      setMeta({ loaded: true, place: 'browser' })
    }
    getRoot().then((root) => {
      if (cancelled) return
      if (!root) return useLocal()
      unsub = root.collection(name).onSnapshot(
        (snap) => {
          const list = snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }))
          known.current = new Map(list.map((x) => [x.id, stable(x)]))
          let next = list
          if (mode.current !== 'db') {
            if (snap.metadata.fromCache) {
              // 手元の写しだけのときは表示だけして、確定した中身を待つ
              if (!dirty.current) {
                itemsRef.current = sortList(list)
                setItems(itemsRef.current)
              }
              return
            }
            mode.current = 'db'
            // 以前このブラウザに保存していた分を、最初の1回だけアカウントへ移す
            const flag = `migrated:${name}`
            if (!readStorage<boolean>(flag, false)) {
              writeStorage(flag, true)
              const local = readStorage<T[]>(name, [])
              const missing = (Array.isArray(local) ? local : []).filter((x) => x && typeof x.id === 'string' && !known.current.has(x.id))
              if (missing.length) next = [...next, ...missing]
            }
            // 読み込みが終わる前に変えた分も足す
            if (dirty.current) {
              next = mergeById(next, itemsRef.current)
              dirty.current = false
            }
            if (next !== list) writeDiff(next)
          }
          itemsRef.current = sortList(next)
          setItems(itemsRef.current)
          setMeta({ loaded: true, place: 'account' })
        },
        () => {
          // アカウントの保存先に接続できないときは、このブラウザの分を出す
          if (mode.current === 'pending') useLocal()
          else setMeta((m) => ({ ...m, loaded: true }))
        },
      )
    })
    return () => {
      cancelled = true
      unsub()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, writeDiff])

  const update = useCallback(
    (next: T[] | ((prev: T[]) => T[])) => {
      const value = typeof next === 'function' ? (next as (p: T[]) => T[])(itemsRef.current) : next
      itemsRef.current = value
      setItems(value)
      if (mode.current === 'db') writeDiff(value)
      else if (mode.current === 'local') writeStorage(name, value)
      else dirty.current = true
    },
    [name, writeDiff],
  )

  return [items, update, meta]
}

// ---- 保存した文章の区間（1区間ずつ別の文書にするので、長文でも1件の上限を超えない） ----

const partSegs = (analysisId: string, id: string) => ['library', analysisId, 'parts', id]

/** 送信待ちに残っている区間も合わせる（まだアカウントに届いていなくても表示する） */
function withPendingParts(analysisId: string, parts: AnalysisPart[]): AnalysisPart[] {
  const prefix = `library/${analysisId}/parts/`
  const map = new Map(parts.map((p) => [p.index, p]))
  for (const [key, op] of Object.entries(readOutbox())) {
    if (!key.startsWith(prefix) || op.op !== 'set' || !op.body) continue
    const p = op.body as unknown as AnalysisPart
    if (typeof p.index === 'number') map.set(p.index, p)
  }
  return Array.from(map.values()).sort((a, b) => a.index - b.index)
}

export function usePartsOf(analysisId: string | null): { parts: AnalysisPart[]; loaded: boolean } {
  const [state, setState] = useState<{ id: string | null; parts: AnalysisPart[]; loaded: boolean }>({ id: null, parts: [], loaded: true })
  useEffect(() => {
    if (!analysisId) {
      setState({ id: null, parts: [], loaded: true })
      return
    }
    let cancelled = false
    let unsub = () => {}
    setState({ id: analysisId, parts: [], loaded: false })
    getRoot().then((root) => {
      if (cancelled) return
      if (!root) {
        const load = () => setState({ id: analysisId, parts: readLocalParts(analysisId), loaded: true })
        load()
        unsub = subscribeLocalParts(analysisId, load)
        return
      }
      unsub = root
        .collection('library')
        .doc(analysisId)
        .collection('parts')
        .onSnapshot(
          (snap) => {
            const parts = snap.docs.map((d) => ({ ...(d.data() as unknown as AnalysisPart), id: d.id }))
            const all = withPendingParts(analysisId, parts)
            setState({ id: analysisId, parts: all, loaded: !snap.metadata.fromCache || all.length > 0 })
          },
          () => setState({ id: analysisId, parts: withPendingParts(analysisId, []), loaded: true }),
        )
    })
    return () => {
      cancelled = true
      unsub()
    }
  }, [analysisId])
  return { parts: state.id === analysisId ? state.parts : [], loaded: state.id === analysisId && state.loaded }
}

export function savePart(analysisId: string, part: AnalysisPart): void {
  const body = JSON.parse(JSON.stringify(part)) as Record<string, unknown>
  const route = (root: DocRef | null) => (root ? enqueueWrite(partSegs(analysisId, part.id), 'set', body) : saveLocalPart(analysisId, part))
  if (rootResolved !== undefined) route(rootResolved)
  else void getRoot().then(route)
}

export function deleteParts(analysisId: string, count: number): void {
  const route = (root: DocRef | null) => {
    if (!root) return deleteLocalParts(analysisId)
    for (let i = 0; i < count; i++) enqueueWrite(partSegs(analysisId, String(i)), 'delete')
  }
  if (rootResolved !== undefined) route(rootResolved)
  else void getRoot().then(route)
}
