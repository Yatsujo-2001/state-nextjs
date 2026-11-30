import type { Metadata } from 'next'
import { Jost } from 'next/font/google'
import KugiriApp from './KugiriApp'

// 単語・数字用のフォント（日本語は Noto Sans JP）
const jost = Jost({
  weight: ['400', '500', '600', '700'],
  subsets: ['latin'],
  variable: '--kg-latin',
})

export const metadata: Metadata = {
  title: 'KUGIRI | 貼り付けて区切って覚える語学ノート',
  description:
    '外国語のテキストを貼り付けるだけで、意味のかたまりごとに区切って読み方・意味・文法を解説。単語はフラッシュカードで練習でき、学習の記録も残ります。',
}

export default function KugiriPage() {
  return (
    <div className={jost.variable}>
      <KugiriApp />
    </div>
  )
}
