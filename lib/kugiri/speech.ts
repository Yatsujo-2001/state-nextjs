'use client'

// 読み上げ。押してからすぐ鳴るように:
// - ブラウザ内蔵の音声合成だけを使う（通信が必要な読み上げは使わない）
// - 声の一覧は先に読み込んでおき、端末内の声（localService）を優先する
// - iPhone などは最初の1回が遅いので、最初のタップで無音の読み上げをして準備しておく

let voices: SpeechSynthesisVoice[] = []
const chosen = new Map<string, SpeechSynthesisVoice | null>()
let primed = false
let current: SpeechSynthesisUtterance | null = null
let primer: SpeechSynthesisUtterance | null = null

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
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

/** 最初のタップで呼ぶ。読み上げの準備だけして音は出さない */
export function primeSpeech(): void {
  if (primed || !canSpeak()) return
  primed = true
  try {
    const u = new SpeechSynthesisUtterance(' ')
    u.volume = 0
    primer = u
    current = u
    u.onend = () => {
      if (current === u) current = null
      primer = null
    }
    window.speechSynthesis.speak(u)
  } catch {
    // 準備できなくても読み上げはできる
  }
  loadVoices()
}

/** すぐに読み上げる（クリックの処理の中から呼ぶ） */
export function speak(text: string, lang: string, rate = 0.9): void {
  if (!canSpeak() || !text.trim()) return
  const synth = window.speechSynthesis
  primed = true
  const u = new SpeechSynthesisUtterance(text)
  if (lang) {
    u.lang = lang
    const voice = pickVoice(lang)
    if (voice) u.voice = voice
  }
  u.rate = rate
  // 準備用の無音だけが残っているときは止めずに後ろに並べる（止めた直後の再生が無視される端末がある）
  const onlyPrimer = primer !== null && current === primer
  // 再生中の utterance を参照しておく（参照が切れると途中で止まるブラウザがある）
  current = u
  u.onend = () => {
    if (current === u) current = null
  }
  if (!onlyPrimer && (synth.speaking || synth.pending)) synth.cancel()
  synth.speak(u)
  if (synth.paused) synth.resume()
}
