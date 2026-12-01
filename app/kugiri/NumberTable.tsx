'use client'

import { numberBreakdown, SYSTEM_LABEL } from '@/lib/kugiri/numbers'
import { FOREIGN_FONT } from './ui'

/** 数字の読み方を位ごとに見せる表（上: 数字、中: ハングル、下: カタカナ） */
export default function NumberTable({ text, spoken, gray = false }: { text: string; spoken?: string; gray?: boolean }) {
  const groups = numberBreakdown(text, spoken)
  if (!groups) return null
  const columns = groups.flatMap((g) => g.columns)
  const systems = groups.map((g) => (groups.length > 1 ? `${g.digits} は${SYSTEM_LABEL[g.system]}` : `${SYSTEM_LABEL[g.system]}で読む`))
  return (
    <figure className={`mt-3 rounded-2xl px-4 pb-3 pt-2.5 ${gray ? 'bg-kg-bg' : 'bg-white'}`} aria-label="数字の読み方">
      <figcaption className="text-[11px] font-bold text-kg-purple">{systems.join('、')}</figcaption>
      <div className="-mx-1 mt-1 overflow-x-auto px-1">
        <table className="w-full min-w-max border-collapse text-left">
          <tbody>
            <tr>
              {columns.map((c, i) => (
                <th key={i} scope="col" className="py-1.5 pr-3.5 text-base font-bold tabular-nums text-kg-ink last:pr-0">
                  {c.label}
                </th>
              ))}
            </tr>
            <tr className="border-t border-kg-line">
              {columns.map((c, i) => (
                <td key={i} className="py-1.5 pr-3.5 text-[15px] text-kg-ink last:pr-0" style={FOREIGN_FONT}>
                  {c.hangul}
                </td>
              ))}
            </tr>
            <tr className="border-t border-kg-line">
              {columns.map((c, i) => (
                <td key={i} className="pt-1.5 pr-3.5 text-sm text-kg-sub last:pr-0">
                  {c.kana}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
    </figure>
  )
}
