'use client'

// 読み上げ。
// - ブラウザ内蔵の音声合成を、タップした処理の中ですぐに呼ぶ（通信が必要な読み上げは使わない）
// - 声は端末内の声（localService）を優先する
// - 毎回、前の読み上げを止めてから読む（iPhone で読み上げが詰まって鳴らなくなるのを防ぐ）
// - 始まらなかったら一度だけ出し直し、それでもだめならほかの方法（使える環境なら Claude の声）で読む

import { useSyncExternalStore } from 'react'
import { speakFallback } from '@/lib/kugiri/platform'

let voices: SpeechSynthesisVoice[] = []
const chosen = new Map<string, SpeechSynthesisVoice | null>()
let current: SpeechSynthesisUtterance | null = null
let attempt = 0

export function canSpeak(): boolean {
  // プロパティはあっても中身が空の環境がある（アプリ内ブラウザなど）ので、中身まで確かめる
  return typeof window !== 'undefined' && !!(window as { speechSynthesis?: SpeechSynthesis }).speechSynthesis
}

function loadVoices() {
  try {
    voices = window.speechSynthesis.getVoices()
    chosen.clear()
  } catch {
    voices = []
  }
}

if (canSpeak()) {
  loadVoices()
  try {
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices)
  } catch {
    window.speechSynthesis.onvoiceschanged = loadVoices
  }
}

const norm = (lang: string) => lang.toLowerCase().replace('_', '-')

function pickVoice(lang: string): SpeechSynthesisVoice | undefined {
  const key = norm(lang)
  if (chosen.has(key)) return chosen.get(key) ?? undefined
  if (!voices.length) loadVoices()
  const base = key.split('-')[0]
  const candidates = voices.filter((v) => {
    const l = norm(v.lang)
    return l === key || l === base || l.startsWith(`${base}-`)
  })
  const best =
    candidates.find((v) => v.localService && norm(v.lang) === key) ??
    candidates.find((v) => v.localService) ??
    candidates.find((v) => norm(v.lang) === key) ??
    candidates[0] ??
    null
  if (voices.length) chosen.set(key, best)
  return best ?? undefined
}

// ---- いま読み上げている文字（タップした文字を光らせる） ----

let speakingText: string | null = null
let clearTimer = 0
const listeners = new Set<() => void>()

function setSpeaking(text: string | null) {
  speakingText = text
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** その文字を読み上げている間 true */
export function useIsSpeaking(text: string): boolean {
  const key = text.trim()
  return useSyncExternalStore(
    subscribe,
    () => speakingText === key,
    () => false,
  )
}

function finish(myAttempt: number) {
  if (myAttempt !== attempt) return
  clearTimeout(clearTimer)
  setSpeaking(null)
}

function speakAnotherWay(text: string, lang: string, rate: number, myAttempt: number) {
  void speakFallback(text, lang, rate).finally(() => finish(myAttempt))
}

/** すぐに読み上げる（タップの処理の中から呼ぶ） */
export function speak(text: string, lang: string, rate = 0.9): void {
  const t = text.trim()
  if (!t || typeof window === 'undefined') return
  const myAttempt = ++attempt
  setSpeaking(t)
  clearTimeout(clearTimer)
  // 終わりの合図が来ない環境でも、光は一定時間で消す
  clearTimer = window.setTimeout(() => finish(myAttempt), Math.min(20000, 1500 + (t.length * 220) / rate))

  if (!canSpeak()) {
    speakAnotherWay(t, lang, rate, myAttempt)
    return
  }

  const synth = window.speechSynthesis
  let started = false
  const make = () => {
    const u = new SpeechSynthesisUtterance(t)
    if (lang) {
      u.lang = lang
      const voice = pickVoice(lang)
      if (voice) u.voice = voice
    }
    u.rate = rate
    u.onstart = () => {
      started = true
    }
    u.onend = () => {
      if (current === u) current = null
      finish(myAttempt)
    }
    u.onerror = (e) => {
      if (current === u) current = null
      // 止めたことによるエラーは無視。それ以外はほかの方法で読む
      if (myAttempt === attempt && e.error !== 'interrupted' && e.error !== 'canceled') {
        speakAnotherWay(t, lang, rate, myAttempt)
      }
    }
    return u
  }

  const u = make()
  current = u
  synth.cancel()
  synth.speak(u)
  if (synth.paused) synth.resume()

  // 止めた直後の読み上げが無視される端末があるので、始まっていなければ一度だけ出し直す
  window.setTimeout(() => {
    if (myAttempt !== attempt || started || synth.speaking || synth.pending) return
    const again = make()
    current = again
    synth.speak(again)
  }, 350)

  // それでも始まらなければ、ほかの方法で読む
  window.setTimeout(() => {
    if (myAttempt !== attempt || started || synth.speaking) return
    synth.cancel()
    current = null
    speakAnotherWay(t, lang, rate, myAttempt)
  }, 1800)
}
