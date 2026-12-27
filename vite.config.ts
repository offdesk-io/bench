import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import fs from 'node:fs'

/* The board is 28 classic <script src> tags in source order, and that ordering
 * is load-bearing: index.html says so, and so does core/CLAUDE.md. A module
 * would be deferred past every one of them, so the bundle this config writes is
 * an IIFE that hangs one global, `BoardUI`, and is loaded with an ordinary
 * <script src> like everything else. Nothing about the existing page changes.
 *
 * It was a lib build until the shadcn parts came in, 23 Dec 2026. A lib build
 * inlines every file its CSS points at, so each font would have gone into
 * board-ui.css as base64, every subset of every weight. An application build
 * with one entry and an IIFE output writes the same one script and one
 * stylesheet, and the fonts as files beside them.
 *
 * Output goes to kanban/dist/, which the server already serves as a static path
 * under the repo root — so there is no route to add and no server restart in
 * the loop while this is being worked on.
 */
/* Tenon's built CSS, out of node_modules and into the same folder the bundle
 * goes to. The page links it from there, which means one route rather than two:
 * server.py serves kanban/dist/ already, and so does the Vercel deployment,
 * where node_modules does not exist and a server route could not have reached
 * it. It is a build output like board-ui.js beside it, not a copy kept in the
 * repo — the package is still the only place the file comes from, and the
 * version is stamped into its first line. */
function tenonCss() {
  const dir = path.resolve(__dirname, 'node_modules/@tiagopedras/tenon/dist')
  /* tenon.css is the tokens, tenon-react.css is the components. Both are
   * page-level stylesheets rather than something the bundle carries, because
   * half the board is still HTML strings from kanban/js/09-columns.js and
   * that half draws .tenon-card and .tenon-column too. A lib build would put
   * the component CSS inside board-ui.js where the string half cannot reach
   * it, which is the whole reason these are copied out instead. */
  const files = ['tenon.css', 'tenon-react.css']
  return {
    name: 'tenon-css',
    closeBundle() {
      for (const f of files) {
        const from = path.join(dir, f)
        if (!fs.existsSync(from)) {
          console.warn(`@tiagopedras/tenon is not installed, so the board will have no ${f === 'tenon.css' ? 'colours' : 'cards'}. Run npm install.`)
          continue
        }
        fs.writeFileSync(path.resolve(__dirname, 'kanban/dist', f), inLegacyLayer(stepAside(fs.readFileSync(from, 'utf8'))))
      }
    },
  }
}

/* Each copy goes into the `legacy` cascade layer, the one board.css is in
 * (kanban/index.html names the order), so the theme's bridge and the shadcn
 * parts' classes outrank Tenon 0's the way they outrank the board's. An
 * @import cannot sit inside a layer block, so any leading @import moves in
 * front of it and names the layer itself, except Google's Inter, which
 * tenon.css asks for and nothing draws in any more: the faces come with
 * Tenon 1, from the bundle. */
function inLegacyLayer(css: string): string {
  /* The address is matched whole, quotes included, because Google's font
     addresses carry semicolons of their own (wght@400;500). */
  const lead = /^\s*@import\s+(url\((?:'[^']*'|"[^"]*"|[^)]*)\)|'[^']*'|"[^"]*")\s*;/
  const imports: string[] = []
  let rest = css
  for (let m = lead.exec(rest); m; m = lead.exec(rest)) {
    if (!m[1].includes('fonts.googleapis.com')) imports.push(`@import ${m[1]} layer(legacy);\n`)
    rest = rest.slice(m[0].length)
  }
  return `${imports.join('')}@layer legacy{\n${rest.trim()}\n}\n`
}

/* A part drawn from the shadcn set carries `data-slot`, and some of them keep
 * Tenon's class names as hooks, which the suites and kanban/js find them by
 * (the board's `tenon-column` and `tenon-card`). Tenon 0's rules for a class
 * step aside from any element with a data-slot, so such a part is drawn by its
 * own classes alone and none of Tenon's padding or shadows is left on it.
 * Each `.tenon-x` in a selector gains `:where(:not([data-slot]))`, which
 * weighs nothing, so the order Tenon's rules win in among themselves and
 * against board.css is unchanged. Only selectors are touched: a declaration
 * block is skipped whole. */
function stepAside(css: string): string {
  /* Each open block is either one that holds rules (@media, @supports,
     @layer and the like) or one that holds declarations (a style rule,
     @font-face, @keyframes and its steps). Only a prelude opened outside any
     declaration block can be a selector. */
  const stack: ('rules' | 'decls')[] = []
  let out = ''
  let i = 0
  while (i < css.length) {
    if (css.startsWith('/*', i)) {
      const end = css.indexOf('*/', i + 2)
      const stop = end < 0 ? css.length : end + 2
      out += css.slice(i, stop)
      i = stop
      continue
    }
    const found = css.slice(i).search(/[{};]|\/\*/)
    const stop = found < 0 ? css.length : i + found
    let chunk = css.slice(i, stop)
    const ch = css[stop]
    if (ch === '{') {
      const head = chunk.trim()
      if (stack.includes('decls')) stack.push('decls')
      else if (/^@(media|supports|layer|container|document|scope|starting-style)\b/.test(head)) stack.push('rules')
      else if (head.startsWith('@')) stack.push('decls')
      else {
        chunk = chunk.replace(/\.tenon-[\w-]+(?![\w-])/g, m => m + ':where(:not([data-slot]))')
        stack.push('decls')
      }
    } else if (ch === '}') stack.pop()
    out += chunk
    if (ch === undefined) break
    if (css.startsWith('/*', stop)) { i = stop; continue }
    out += ch
    i = stop + 1
  }
  return out
}

/* The Agents view is PACKAGES/agents-engine/react, the same component the
 * agents dashboard is, reached by folder path the way server.py reaches the
 * engine's Python half. On Vercel that folder does not exist, so the name
 * points at a stand-in that says there are no agents there, and the build
 * still passes. */
const AGENTS_UI = path.resolve(__dirname, '../PACKAGES/agents-engine/react')
const agentsUi = fs.existsSync(path.join(AGENTS_UI, 'index.ts'))
  ? AGENTS_UI
  : path.resolve(__dirname, 'kanban/ui/AgentsStub.tsx')

/* BENCH_BASE=/bench, as on os.offdesk.io, where the site serves Bench under
 * that path: the build is given it the way the server is (scripts/
 * deploy-on-server.sh reads it from Bench's env file). Unset is the root. The
 * board's own requests take the base from the server at run time (benchUrl()
 * in kanban/js/01-markdown-model.js); this is for any address the script itself
 * would write, and it writes none. The stylesheet's are relative to it, below. */
const BENCH_BASE = process.env.BENCH_BASE || ''

const SHADCN_UI = path.resolve(__dirname, 'kanban/ui')

export default defineConfig({
  base: BENCH_BASE ? BENCH_BASE + '/' : '/',
  plugins: [react(), tailwindcss(), tenonCss()],
  /* No public/ folder to copy into kanban/dist/: everything there is built. */
  publicDir: false,
  /* Where board-ui.css finds the fonts and anything else it points at: beside
     itself, by a relative address. kanban/dist/ is served at /kanban/dist/ here
     and at BENCH_BASE/kanban/dist/ on the server, and neither is the base, so
     an address built from the base would miss. server.py serves files directly
     in kanban/dist/ and no deeper, which is why assets get no folder of their
     own. */
  experimental: {
    renderBuiltUrl: (_file, { hostType }) => (hostType === 'css' ? { relative: true } : undefined),
  },
  resolve: {
    /* `@/` is kanban/ui/, the path the shadcn parts in kanban/ui/components/ui/
       import from (components.json names it), so a part copied from Binder
       needs no edit to its imports. */
    alias: { '@tiagopedras/agents-engine/react': agentsUi, '@': SHADCN_UI },
    /* That folder has no node_modules, so its imports of React and Tenon are
     * resolved from here, which also keeps the bundle to one copy of each. */
    dedupe: ['react', 'react-dom', '@tiagopedras/tenon'],
  },
  /* Vite substitutes process.env.NODE_ENV for an application build, which this
     is again, but left it alone while this was a lib build, and the bundle
     then carried React's *development* build and ten live references to
     `process` — which does not exist in a browser, so the board would throw on
     load rather than degrade. Kept so a return to lib mode cannot bring that
     back. Checked by kanban/ui/test_primitives.mjs, which greps the built file. */
  define: {
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  build: {
    outDir: path.resolve(__dirname, 'kanban/dist'),
    emptyOutDir: true,
    /* A predictable filename rather than a hashed one. The page references it
       by a literal src, and a hash would mean index.html changing on every
       build — which is exactly the kind of churn that makes a diff unreadable.
       Cache-busting is the board's own '?t=' + Date.now() convention. */
    /* React is bundled in rather than left external. The alternative is two
       more <script> tags in a fixed order before this one, which is one more
       ordering rule for a page that already depends on 28 of them. */
    sourcemap: true,
    /* One stylesheet for the whole bundle: Tailwind, the shadcn parts' needs
       and the Agents view's rules. Split per chunk, an IIFE build would inject
       its CSS from the script instead of writing a file the page can link. */
    cssCodeSplit: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'kanban/ui/index.ts'),
      /* Keep every export: an application build drops an entry's exports by
         default, and those exports are BoardUI. A lib build did this itself. */
      preserveEntrySignatures: 'strict',
      output: {
        format: 'iife',
        name: 'BoardUI',
        entryFileNames: 'board-ui.js',
        /* An IIFE is one file, so anything imported lazily goes into it. */
        inlineDynamicImports: true,
        /* The stylesheet at a fixed name beside board-ui.js for the same
           reason the script has one; fonts and the rest by their own names. */
        assetFileNames: (info) => (info.name?.endsWith('.css') ? 'board-ui.css' : '[name][extname]'),
      },
    },
  },
})
