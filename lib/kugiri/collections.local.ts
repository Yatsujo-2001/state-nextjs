'use client'

import { usePersistentState } from './storage'

export type StoragePlace = 'browser' | 'account'

export type StoredCollection<T> = [
  T[],
  (update: T[] | ((prev: T[]) => T[])) => void,
  { loaded: boolean; place: StoragePlace },
]

/**
 * id を持つ記録の一覧を保存する。Webサイト版はこのブラウザ（localStorage）に保存する。
 * compare は並び順のヒント（ブラウザ保存では配列の順をそのまま保つので使わない）。
 */
export function useStoredCollection<T extends { id: string }>(
  name: string,
  _compare?: (a: T, b: T) => number,
): StoredCollection<T> {
  const [items, setItems, loaded] = usePersistentState<T[]>(name, [])
  return [items, setItems, { loaded, place: 'browser' }]
}
