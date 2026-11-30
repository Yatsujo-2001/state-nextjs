'use client'

import type { ButtonHTMLAttributes, ReactNode } from 'react'

/** 外国語テキスト用のフォント（ラテン文字は Jost、ハングル・中国語は OS のフォント） */
export const FOREIGN_FONT = {
  fontFamily:
    'var(--kg-latin, "Jost"), "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", "Noto Sans CJK KR", "PingFang SC", var(--font-noto), sans-serif',
}

/** 白い角丸カード（参考画像のカード） */
export const CARD = 'rounded-[24px] bg-kg-card shadow-[0_1px_2px_rgba(17,18,22,0.04),0_6px_20px_rgba(17,18,22,0.05)]'

type IconProps = { className?: string }

const outline = (path: ReactNode) =>
  function Icon({ className = 'h-5 w-5' }: IconProps) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.9}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        {path}
      </svg>
    )
  }

/** 参考画像の、塗りつぶしのスピーカー */
export function SpeakerIcon({ className = 'h-5 w-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M3.5 9.2h3.3L11.4 5v14l-4.6-4.2H3.5z" fill="currentColor" />
      <path d="M15.2 8.7a4.6 4.6 0 0 1 0 6.6M17.9 6.1a8.3 8.3 0 0 1 0 11.8" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  )
}
export const PlusIcon = outline(<path d="M12 5v14M5 12h14" />)
export const CheckIcon = outline(<path d="m5 12.5 4.5 4.5L19 7.5" />)
export const TrashIcon = outline(
  <>
    <path d="M4 7h16M10 11v6M14 11v6" />
    <path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
  </>,
)
export const GearIcon = outline(
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </>,
)
export const ArrowLeftIcon = outline(<path d="M15 5l-7 7 7 7" />)
export const CloseIcon = outline(<path d="M6 6l12 12M18 6 6 18" />)
export const DownloadIcon = outline(<path d="M12 4v11m-5-5 5 5 5-5M5 20h14" />)
export const ListIcon = outline(<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" />)
export const BulbIcon = outline(
  <path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V16h5.2v-.2c0-.8.4-1.5 1-2A6 6 0 0 0 12 3Z" />,
)
export const StarIcon = outline(<path d="M12 3.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />)
export const TimerIcon = outline(
  <>
    <circle cx="12" cy="13.5" r="7.5" />
    <path d="M12 9.5v4l2.5 1.5M10 2.5h4M18.5 6.5l1.5-1.5" />
  </>,
)
export const ChevronIcon = outline(<path d="m6 15 6-6 6 6" />)

type Variant = 'primary' | 'blue' | 'secondary' | 'ghost' | 'danger'

const VARIANT: Record<Variant, string> = {
  primary:
    'bg-gradient-to-r from-kg-purple to-kg-pink text-white shadow-[0_6px_18px_rgba(160,60,240,0.28)] hover:brightness-105 disabled:from-kg-faint disabled:to-kg-faint disabled:shadow-none',
  blue: 'bg-kg-blue text-white shadow-[0_6px_18px_rgba(49,89,232,0.28)] hover:brightness-110 disabled:bg-kg-faint disabled:shadow-none',
  secondary: 'border border-kg-line bg-kg-card text-kg-ink hover:border-kg-faint disabled:opacity-50',
  ghost: 'text-kg-muted hover:bg-kg-pill hover:text-kg-ink disabled:opacity-50',
  danger: 'border border-[#f6c9cf] bg-kg-card text-kg-again hover:bg-[#fff3f4] disabled:opacity-50',
}

export function Button({
  variant = 'secondary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold transition disabled:cursor-not-allowed ${VARIANT[variant]} ${className}`}
    />
  )
}

export function IconButton({
  label,
  className = '',
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-kg-muted transition hover:bg-kg-pill hover:text-kg-ink disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  )
}

/** 参考画像のように薄い色のスピーカー。押すとすぐ読み上げる */
export function SpeakButton({ label, onSpeak, className = '' }: { label: string; onSpeak: () => void; className?: string }) {
  return (
    <IconButton label={label} onClick={onSpeak} className={`text-kg-faint hover:text-kg-blue ${className}`}>
      <SpeakerIcon className="h-6 w-6" />
    </IconButton>
  )
}

/** 単語帳への追加ボタン（追加済みならチェック） */
export function AddButton({ added, onAdd, compact = false }: { added: boolean; onAdd: () => void; compact?: boolean }) {
  if (compact) {
    return (
      <IconButton
        label={added ? '単語帳に追加済み' : '単語帳に追加'}
        onClick={onAdd}
        disabled={added}
        className={added ? 'text-kg-good disabled:opacity-100' : 'text-kg-purple hover:bg-kg-soft hover:text-kg-purple'}
      >
        {added ? <CheckIcon /> : <PlusIcon />}
      </IconButton>
    )
  }
  return (
    <Button variant={added ? 'ghost' : 'secondary'} onClick={onAdd} disabled={added} className="px-4 py-2 text-xs">
      {added ? <CheckIcon className="h-4 w-4 text-kg-good" /> : <PlusIcon className="h-4 w-4 text-kg-purple" />}
      {added ? '単語帳に追加済み' : '単語帳に追加'}
    </Button>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`rounded-full px-4 py-2 text-xs font-bold transition ${
        checked ? 'bg-kg-ink text-white' : 'bg-kg-pill text-kg-muted hover:text-kg-ink'
      }`}
    >
      {label}
    </button>
  )
}

/** 参考画像の「Vocabulary Preview」のような、グラデーションの見出し */
export function PageTitle({ title, subtitle, right }: { title: string; subtitle?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="bg-gradient-to-r from-kg-purple to-kg-pink bg-clip-text text-2xl font-bold leading-tight text-transparent">
          {title}
        </h1>
        {subtitle && <p className="mt-1.5 text-sm leading-relaxed text-kg-muted">{subtitle}</p>}
      </div>
      {right}
    </div>
  )
}

/** 品詞などの灰色の小さなラベル */
export function Pill({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full bg-kg-pill px-3 py-1 text-xs font-medium text-kg-muted ${className}`}>
      {children}
    </span>
  )
}

export function SectionTitle({ children, right }: { children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 className="text-base font-bold text-kg-ink">{children}</h2>
      {right}
    </div>
  )
}
