// KUGIRI を claude.ai アーティファクト用の1つの HTML にまとめる
// 使い方: このフォルダで npm install してから node build.mjs（dist/kugiri.html ができる）
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const repo = path.resolve(here, '../..')
const out = path.join(here, 'dist')

// React は cdnjs の UMD 版をグローバルとして使う
const reactGlobals = {
  name: 'react-globals',
  setup(b) {
    b.onResolve({ filter: /^react(-dom)?(\/client)?$/ }, (args) => ({ path: args.path, namespace: 'globals' }))
    b.onLoad({ filter: /.*/, namespace: 'globals' }, (args) => ({
      contents: `module.exports = window.${args.path.startsWith('react-dom') ? 'ReactDOM' : 'React'}`,
      loader: 'js',
    }))
  },
}

// 実行環境ごとの部分をアーティファクト版に差し替える
const platformSwap = {
  name: 'platform-swap',
  setup(b) {
    b.onResolve({ filter: /^@\/lib\/kugiri\/platform$/ }, (args) => ({
      path: path.join(here, `${args.path.split('/').pop()}.artifact.ts`),
    }))
  },
}

const result = await build({
  entryPoints: [path.join(here, 'entry.tsx')],
  bundle: true,
  write: false,
  format: 'iife',
  minify: true,
  target: 'es2019',
  jsx: 'transform',
  jsxFactory: 'React.createElement',
  jsxFragment: 'React.Fragment',
  tsconfig: path.join(repo, 'tsconfig.json'),
  nodePaths: [path.join(repo, 'node_modules')],
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [reactGlobals, platformSwap],
  logOverride: { 'unsupported-directive': 'silent' },
})
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')

execFileSync(
  path.join(repo, 'node_modules/.bin/tailwindcss'),
  ['-c', path.join(here, 'tailwind.config.cjs'), '-i', path.join(here, 'input.css'), '-o', path.join(out, 'app.css'), '--minify'],
  { stdio: 'inherit', cwd: repo },
)
const css = readFileSync(path.join(out, 'app.css'), 'utf8')

const html = `<title>KUGIRI</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jost:wght@400;500;600;700&family=Noto+Sans+JP:wght@400;500;700&display=swap">
<style>${css}</style>
<div id="root"></div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.3.1/umd/react.production.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.3.1/umd/react-dom.production.min.js"></script>
<script>${js}</script>
`
writeFileSync(path.join(out, 'kugiri.html'), html)
console.log(`kugiri.html: ${(html.length / 1024).toFixed(1)} KB (js ${(js.length / 1024).toFixed(1)} KB, css ${(css.length / 1024).toFixed(1)} KB)`)
