import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        bg: '#0a0a0a',
        text: '#f0ede8',
        accent: '#4a7fc1',
        'text-muted': '#8a8580',
        'border': '#1e1e1e',
        // KUGIRI（/kugiri）の明るい配色
        kg: {
          bg: '#f4f5f8',
          card: '#ffffff',
          ink: '#111216',
          sub: '#3c3d45',
          muted: '#6f717c',
          faint: '#c3c5ce',
          pill: '#f1f2f6',
          line: '#e7e8ee',
          soft: '#f4edff',
          purple: '#a03cf0',
          pink: '#f0437a',
          blue: '#3159e8',
          'blue-2': '#6283f0',
          'blue-3': '#aebdf8',
          good: '#25b84a',
          hard: '#ec9a12',
          again: '#ec4b5b',
        },
      },
      fontFamily: {
        kg: ['var(--kg-latin)', 'var(--font-noto)', 'Hiragino Sans', 'sans-serif'],
        bebas: ['var(--font-bebas)', 'sans-serif'],
        barlow: ['var(--font-barlow)', 'sans-serif'],
        noto: ['var(--font-noto)', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
export default config
