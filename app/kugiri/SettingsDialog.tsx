'use client'

import { useEffect, useState } from 'react'
import { MODEL_OPTIONS, type Settings } from '@/lib/kugiri/types'
import { Button, CloseIcon, IconButton } from './ui'

/** 「ゆっくり」の速さ（以前の 0.7 より遅くした） */
export const SLOW_RATE = 0.55

const RATES = [
  { value: SLOW_RATE, label: 'ゆっくり' },
  { value: 0.9, label: 'ふつう' },
  { value: 1.1, label: 'はやい' },
]

export default function SettingsDialog({
  open,
  showApiSettings,
  settings,
  onChange,
  onClose,
  cardCount,
  historyCount,
  onClearHistory,
  onClearAll,
  notice,
}: {
  open: boolean
  showApiSettings: boolean
  settings: Settings
  onChange: (settings: Settings) => void
  onClose: () => void
  cardCount: number
  historyCount: number
  onClearHistory: () => void
  onClearAll: () => void
  notice?: string | null
}) {
  const [keyDraft, setKeyDraft] = useState(settings.apiKey)
  const [showKey, setShowKey] = useState(false)
  const [confirming, setConfirming] = useState<'history' | 'all' | null>(null)

  useEffect(() => {
    if (open) setKeyDraft(settings.apiKey)
  }, [open, settings.apiKey])

  useEffect(() => {
    if (!open) setConfirming(null)
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const saveKey = () => onChange({ ...settings, apiKey: keyDraft.trim() })
  const keyChanged = keyDraft.trim() !== settings.apiKey

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(17,18,22,0.4)] sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="kugiri-settings-title"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-[28px] bg-kg-card p-6 pb-[max(24px,env(safe-area-inset-bottom))] text-kg-ink sm:max-w-lg sm:rounded-[28px]"
      >
        <div className="mb-5 flex items-center justify-between">
          <h2 id="kugiri-settings-title" className="text-xl font-bold">
            設定
          </h2>
          <IconButton label="閉じる" onClick={onClose}>
            <CloseIcon className="h-6 w-6" />
          </IconButton>
        </div>

        {notice && <p className="mb-5 rounded-2xl bg-kg-soft px-4 py-3 text-sm leading-relaxed text-kg-purple">{notice}</p>}

        {showApiSettings && (
          <>
            <section>
              <label htmlFor="kugiri-api-key" className="mb-2 block text-sm font-bold">
                Anthropic APIキー
              </label>
              <div className="flex gap-2">
                <input
                  id="kugiri-api-key"
                  type={showKey ? 'text' : 'password'}
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && saveKey()}
                  placeholder="sk-ant-..."
                  autoComplete="off"
                  spellCheck={false}
                  className="min-w-0 flex-1 rounded-2xl border border-kg-line bg-kg-bg px-4 py-3 font-mono text-sm placeholder:text-kg-faint focus:border-kg-purple focus:outline-none"
                />
                <Button variant="ghost" onClick={() => setShowKey((v) => !v)} className="px-4">
                  {showKey ? '隠す' : '表示'}
                </Button>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Button variant="primary" onClick={saveKey} disabled={!keyChanged} className="px-4 py-2 text-xs">
                  保存
                </Button>
                {settings.apiKey && !keyChanged && <span className="text-xs font-bold text-kg-good">保存済み</span>}
              </div>
              <p className="mt-3 text-xs leading-relaxed text-kg-muted">
                キーはこのブラウザの中だけに保存され、解析するときに Anthropic の API へ直接送られます。ほかのサーバーには送信されません。共有のパソコンでは使い終わったら削除してください。キーは{' '}
                <a href="https://platform.claude.com/" target="_blank" rel="noreferrer" className="font-bold text-kg-purple underline underline-offset-2">
                  Claude Console
                </a>{' '}
                で発行できます（API の利用料金がかかります）。
              </p>
            </section>

            <section className="mt-7">
              <p className="mb-2 text-sm font-bold">解析に使うモデル</p>
              <div className="space-y-2">
                {MODEL_OPTIONS.map((m) => (
                  <label
                    key={m.id}
                    className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-4 py-3 transition ${
                      settings.model === m.id ? 'border-kg-purple bg-kg-soft' : 'border-kg-line hover:border-kg-faint'
                    }`}
                  >
                    <input
                      type="radio"
                      name="kugiri-model"
                      checked={settings.model === m.id}
                      onChange={() => onChange({ ...settings, model: m.id })}
                      className="accent-[#a03cf0]"
                    />
                    <span className="text-sm font-medium">{m.label}</span>
                    <span className="ml-auto text-xs text-kg-muted">{m.hint}</span>
                  </label>
                ))}
              </div>
            </section>
          </>
        )}

        <section className={showApiSettings ? 'mt-7' : ''}>
          <p className="mb-2 text-sm font-bold">読み上げの速さ</p>
          <div className="grid grid-cols-3 gap-2 rounded-full bg-kg-pill p-1">
            {RATES.map((r) => (
              <button
                key={r.value}
                type="button"
                onClick={() => onChange({ ...settings, speechRate: r.value })}
                aria-pressed={settings.speechRate === r.value}
                className={`rounded-full py-2.5 text-sm font-bold transition ${
                  settings.speechRate === r.value ? 'bg-white text-kg-ink shadow-[0_1px_3px_rgba(17,18,22,0.12)]' : 'text-kg-muted hover:text-kg-ink'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </section>

        <section className="mt-7 border-t border-kg-line pt-5">
          <p className="mb-1 text-sm font-bold">データ</p>
          <p className="mb-3 text-xs text-kg-muted">
            単語帳 {cardCount}件 ・ 解析履歴 {historyCount}件
          </p>
          {confirming ? (
            <div className="rounded-2xl bg-[#fff3f4] p-4">
              <p className="text-sm leading-relaxed text-kg-again">
                {confirming === 'history'
                  ? '解析履歴をすべて削除します。元に戻せません。'
                  : `単語帳・解析履歴・学習の記録${showApiSettings ? '・APIキー' : ''}をすべて削除します。元に戻せません。`}
              </p>
              <div className="mt-3 flex gap-2">
                <Button
                  variant="danger"
                  className="px-4 py-2 text-xs"
                  onClick={() => {
                    if (confirming === 'history') onClearHistory()
                    else onClearAll()
                    setConfirming(null)
                  }}
                >
                  削除する
                </Button>
                <Button variant="ghost" className="px-4 py-2 text-xs" onClick={() => setConfirming(null)}>
                  やめる
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" className="px-4 py-2 text-xs" disabled={historyCount === 0} onClick={() => setConfirming('history')}>
                履歴を削除
              </Button>
              <Button variant="danger" className="px-4 py-2 text-xs" onClick={() => setConfirming('all')}>
                すべてのデータを削除
              </Button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
