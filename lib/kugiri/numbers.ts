// 数字の読み方を、位ごとの表にする（1945년 → 1000/900/40/5/年 ・ 천/구백/사십/오/년 ・ チョン/グベク/サシプ/オ/ニョン）。
// 漢数詞・固有数詞のどちらで読むかは、Claude が書いた読み方（spoken）と突き合わせて決める。
// 読み方がない（以前の解析）ときは、助数詞から推測する。

import { hangulWordToKana } from './hangul'

export type NumberSystem = 'sino' | 'native' | 'mixed'

export interface NumberColumn {
  /** 上の段（1000、900、年 など） */
  label: string
  hangul: string
  kana: string
  /** 助数詞の列 */
  counter?: boolean
}

export interface NumberGroup {
  digits: string
  system: NumberSystem
  columns: NumberColumn[]
}

interface Part {
  label: string
  hangul: string
}

const SINO_DIGIT = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구']
const NATIVE_UNIT = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉']
const NATIVE_UNIT_COUNTER = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉']
const NATIVE_TEN = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔']

/** 助数詞 → 日本語の表記と、ふつう使う数詞 */
const COUNTERS: Record<string, [ja: string, system: 'sino' | 'native']> = {
  개: ['個', 'native'],
  명: ['人', 'native'],
  사람: ['人', 'native'],
  시간: ['時間', 'native'],
  시: ['時', 'native'],
  살: ['歳', 'native'],
  마리: ['匹', 'native'],
  권: ['冊', 'native'],
  잔: ['杯', 'native'],
  병: ['本', 'native'],
  장: ['枚', 'native'],
  대: ['台', 'native'],
  번: ['回', 'native'],
  달: ['か月', 'native'],
  가지: ['種類', 'native'],
  군데: ['か所', 'native'],
  곳: ['か所', 'native'],
  켤레: ['足', 'native'],
  벌: ['着', 'native'],
  송이: ['輪', 'native'],
  그릇: ['杯', 'native'],
  개월: ['か月', 'sino'],
  년: ['年', 'sino'],
  월: ['月', 'sino'],
  일: ['日', 'sino'],
  분: ['分', 'sino'],
  초: ['秒', 'sino'],
  원: ['ウォン', 'sino'],
  층: ['階', 'sino'],
  호: ['号', 'sino'],
  주: ['週', 'sino'],
  학년: ['年生', 'sino'],
  세: ['歳', 'sino'],
  인분: ['人前', 'sino'],
  도: ['度', 'sino'],
  회: ['回', 'sino'],
  퍼센트: ['%', 'sino'],
  킬로: ['キロ', 'sino'],
  미터: ['メートル', 'sino'],
  페이지: ['ページ', 'sino'],
  쪽: ['ページ', 'sino'],
}
const COUNTER_KEYS = Object.keys(COUNTERS).sort((a, b) => b.length - a.length)

/** 1〜9999 を位ごとに（1의 位の「일」は 천・백・십 の前では読まない） */
function sinoBelow10000(n: number): Part[] {
  const parts: Part[] = []
  for (const [place, name] of [
    [1000, '천'],
    [100, '백'],
    [10, '십'],
    [1, ''],
  ] as const) {
    const d = Math.floor(n / place) % 10
    if (!d) continue
    parts.push({ label: String(d * place), hangul: (d === 1 && place > 1 ? '' : SINO_DIGIT[d]) + name })
  }
  return parts
}

function sinoParts(n: number): Part[] {
  if (n === 0) return [{ label: '0', hangul: '영' }]
  const parts: Part[] = []
  for (const [unit, name, ja] of [
    [1e12, '조', '兆'],
    [1e8, '억', '億'],
    [1e4, '만', '万'],
  ] as const) {
    const g = Math.floor(n / unit) % 10000
    if (!g) continue
    const word = g === 1 && unit === 1e4 ? '' : sinoBelow10000(g).map((p) => p.hangul).join('')
    parts.push({ label: `${g}${ja}`, hangul: word + name })
  }
  parts.push(...sinoBelow10000(n % 10000))
  return parts
}

/** 固有数詞（1〜99）。助数詞の前では 한・두・세・네・스무 になる */
function nativeParts(n: number, beforeCounter: boolean): Part[] | null {
  if (n < 1 || n > 99) return null
  const t = Math.floor(n / 10)
  const u = n % 10
  const parts: Part[] = []
  if (t) parts.push({ label: String(t * 10), hangul: beforeCounter && t === 2 && !u ? '스무' : NATIVE_TEN[t] })
  if (u) parts.push({ label: String(u), hangul: (beforeCounter ? NATIVE_UNIT_COUNTER : NATIVE_UNIT)[u] })
  return parts
}

interface Token {
  start: number
  end: number
  digits: string
  value: number
  counter: string | null
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = []
  for (const m of text.matchAll(/\d[\d,]*/g)) {
    const digits = m[0].replace(/,+$/, '')
    const value = Number(digits.replace(/,/g, ''))
    if (!Number.isSafeInteger(value)) continue
    const start = m.index ?? 0
    const after = text.slice(start + digits.length).replace(/^\s+/, '')
    const counter = after.startsWith('%') ? '퍼센트' : (COUNTER_KEYS.find((k) => after.startsWith(k)) ?? null)
    tokens.push({ start, end: start + digits.length, digits, value, counter })
  }
  return tokens
}

interface Candidate {
  system: NumberSystem
  parts: Part[]
}

function candidatesFor(t: Token): Candidate[] {
  const list: Candidate[] = []
  // 6월 → 유월、10월 → 시월
  if (t.counter === '월' && (t.value === 6 || t.value === 10)) {
    list.push({ system: 'sino', parts: [{ label: String(t.value), hangul: t.value === 6 ? '유' : '시' }] })
  }
  list.push({ system: 'sino', parts: sinoParts(t.value) })
  const counterForm = nativeParts(t.value, true)
  if (counterForm) list.push({ system: 'native', parts: counterForm })
  const plain = nativeParts(t.value, false)
  if (plain && plain.map((p) => p.hangul).join() !== counterForm?.map((p) => p.hangul).join()) {
    list.push({ system: 'native', parts: plain })
  }
  // 100 以上で固有数詞の助数詞: 백스무 개 のように下2けただけ固有数詞
  if (t.value >= 100 && t.value < 10000 && t.value % 100) {
    const low = nativeParts(t.value % 100, true)
    if (low) list.push({ system: 'mixed', parts: [...sinoParts(t.value - (t.value % 100)), ...low] })
  }
  return list
}

const squash = (s: string) => s.replace(/[\s.,!?;:。、，！？…'"“”‘’「」『』()（）[\]\-~〜]/g, '')

function build(text: string, tokens: Token[], chosen: Candidate[]): string {
  let out = ''
  let last = 0
  tokens.forEach((t, i) => {
    out += text.slice(last, t.start) + chosen[i].parts.map((p) => p.hangul).join('')
    last = t.end
  })
  return (out + text.slice(last)).replace(/%/g, '퍼센트')
}

function* combos(lists: Candidate[][], i = 0, acc: Candidate[] = []): Generator<Candidate[]> {
  if (i === lists.length) {
    yield acc
    return
  }
  for (const c of lists[i]) yield* combos(lists, i + 1, [...acc, c])
}

/**
 * 区切りの中の数字を、位ごとの表にする。
 * spoken（実際の読み方）と合わないとき、数字がないときは null。
 */
export function numberBreakdown(text: string, spoken?: string): NumberGroup[] | null {
  const tokens = tokenize(text)
  if (!tokens.length || tokens.length > 4) return null
  const lists = tokens.map(candidatesFor)

  let chosen: Candidate[] | null = null
  if (spoken?.trim()) {
    const target = squash(spoken)
    for (const c of combos(lists)) {
      if (squash(build(text, tokens, c)) === target) {
        chosen = c
        break
      }
    }
  } else {
    // 読み方がわからないときは、助数詞から推測する（助数詞がなければ出さない）
    if (tokens.some((t) => !t.counter)) return null
    chosen = tokens.map((t, i) => {
      const want = COUNTERS[t.counter as string][1]
      return lists[i].find((c) => (want === 'native' ? c.system !== 'sino' : c.system === 'sino')) ?? lists[i][0]
    })
  }
  if (!chosen) return null

  return tokens.map((t, i) => {
    const c = chosen![i]
    const columns: NumberColumn[] = c.parts.map((p, k) => ({
      label: p.label,
      hangul: p.hangul,
      kana: hangulWordToKana(p.hangul, k > 0 ? { after: c.parts[k - 1].hangul } : {}),
    }))
    if (t.counter) {
      columns.push({ label: COUNTERS[t.counter][0], hangul: t.counter, kana: hangulWordToKana(t.counter), counter: true })
    }
    return { digits: t.digits, system: c.system, columns }
  })
}

export const SYSTEM_LABEL: Record<NumberSystem, string> = {
  sino: '漢数詞',
  native: '固有数詞',
  mixed: '漢数詞＋固有数詞',
}
