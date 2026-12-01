'use client'

// このブラウザ（localStorage）に保存する版。Webサイト版と、アカウントに保存できないときに使う。

import { useEffect, useState } from 'react'
import { clearStorage, readStorage, usePersistentState, writeStorage } from './storage'
import type { AnalysisPart } from './types'

export type StoragePlace = 'browser' | 'account'

export type StoredCollection<T> = [
  T[],
  (update: T[] | ((prev: T[]) => T[])) => void,
  { loaded: boolean; place: StoragePlace },
]

/** 保存の状態（ホームに出す） */
export interface SyncStatus {
  place: StoragePlace
  /** 送信中の書き込みの数 */
  pending: number
  /** 保存できなかった書き込みの数 */
  failed: number
  /** 保存先が決まったか */
  ready: boolean
  retry: () => void
}

/**
 * id を持つ記録の一覧を保存する。
 * compare は並び順のヒント（ブラウザ保存では配列の順をそのまま保つので使わない）。
 */
export function useStoredCollection<T extends { id: string }>(
  name: string,
  _compare?: (a: T, b: T) => number,
): StoredCollection<T> {
  const [items, setItems, loaded] = usePersistentState<T[]>(name, [])
  return [items, setItems, { loaded, place: 'browser' }]
}

// ---- 保存した文章の区間 ----

const partsKey = (analysisId: string) => `parts:${analysisId}`
const listeners = new Map<string, Set<() => void>>()

export function readLocalParts(analysisId: string): AnalysisPart[] {
  const list = readStorage<AnalysisPart[]>(partsKey(analysisId), [])
  return Array.isArray(list) ? list : []
}

export function subscribeLocalParts(analysisId: string, cb: () => void): () => void {
  const set = listeners.get(analysisId) ?? new Set()
  set.add(cb)
  listeners.set(analysisId, set)
  return () => {
    set.delete(cb)
  }
}

const emit = (analysisId: string) => listeners.get(analysisId)?.forEach((cb) => cb())

export function saveLocalPart(analysisId: string, part: AnalysisPart): void {
  const list = readLocalParts(analysisId).filter((p) => p.index !== part.index)
  list.push(part)
  list.sort((a, b) => a.index - b.index)
  writeStorage(partsKey(analysisId), list)
  emit(analysisId)
}

export function deleteLocalParts(analysisId: string): void {
  clearStorage([partsKey(analysisId)])
  emit(analysisId)
}

/** 開いている文章の区間を読む（保存されるたびに更新される） */
export function usePartsOf(analysisId: string | null): { parts: AnalysisPart[]; loaded: boolean } {
  const [state, setState] = useState<{ id: string | null; parts: AnalysisPart[] }>({ id: null, parts: [] })
  useEffect(() => {
    if (!analysisId) {
      setState({ id: null, parts: [] })
      return
    }
    const load = () => setState({ id: analysisId, parts: readLocalParts(analysisId) })
    load()
    return subscribeLocalParts(analysisId, load)
  }, [analysisId])
  return { parts: state.id === analysisId ? state.parts : [], loaded: state.id === analysisId }
}

export function savePart(analysisId: string, part: AnalysisPart): void {
  saveLocalPart(analysisId, part)
}

export function deleteParts(analysisId: string, _count: number): void {
  deleteLocalParts(analysisId)
}

const LOCAL_STATUS: SyncStatus = { place: 'browser', pending: 0, failed: 0, ready: true, retry: () => {} }

export function useSyncStatus(): SyncStatus {
  return LOCAL_STATUS
}
