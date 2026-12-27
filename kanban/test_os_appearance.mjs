#!/usr/bin/env node
/* Appearance from the OFFDESK OS (kanban/js/00-os-appearance.js).
 *
 *   python3 kanban/server.py &          # or BOARD_PORT=... at one already up
 *   node kanban/test_os_appearance.mjs
 *
 * The board is opened in a frame of its own page, so window.parent is a real
 * parent. Checked: ?theme= on load, each valid message and the theme classes
 * it draws, the invalid ones, a message from the wrong source or origin, and
 * `system` clearing the attribute. Nothing here writes to the board.
 */
import { spawn } from 'node:child_process'
import { CHROME_BIN } from './test_browser.mjs'

const PORT = Number(process.env.CDP_PORT) || 9459
const BOARD = process.env.BOARD_PORT || 8765
if (!process.env.BOARD_PORT) console.error('Note: this runs against the live board on 8765. For a throwaway copy: scripts/test-board.sh test_os_appearance.mjs')
const checks = []
const check = (name, pass, detail = '') => {
  checks.push(pass)
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`)
}

const chrome = spawn(CHROME_BIN, [
  '--headless=new', ...(process.env.BOARD_TEST_CHROME_FLAGS || '').split(' ').filter(Boolean), '--mute-audio', `--remote-debugging-port=${PORT}`, '--no-first-run',
  `--user-data-dir=${process.env.CHROME_PROFILE || '/tmp/todo-os-appearance-test-profile'}`, '--window-size=1400,1000',
  `http://127.0.0.1:${BOARD}/kanban/index.html`
], { stdio: ['ignore', 'pipe', 'pipe'] })

async function page () {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const t = (await r.json()).find(t => t.type === 'page' && t.url.includes('index.html'))
      if (t?.webSocketDebuggerUrl) return t.webSocketDebuggerUrl
    } catch {}
    await new Promise(r => setTimeout(r, 250))
  }
  throw new Error('no page')
}

const ws = new WebSocket(await page())
await new Promise(r => (ws.onopen = r))
let id = 0
const pending = new Map()
ws.onmessage = e => {
  const m = JSON.parse(e.data)
  if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
}
const send = (method, params) => new Promise(res => {
  const n = ++id
  pending.set(n, res)
  ws.send(JSON.stringify({ id: n, method, params }))
})
async function evalJS (expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500))
  return r.result?.result?.value
}

// Poll for the page rather than sleeping: a fixed wait fails when the machine is busy.
for (let i = 0; i < 120 && !(await evalJS(`document.readyState === 'complete' && typeof state !== 'undefined' && !!state.doc`).catch(() => false)); i++) await new Promise(r => setTimeout(r, 250))
await new Promise(r => setTimeout(r, 400))
check('the board loaded', await evalJS(`typeof renderSections === 'function'`))


const frameTheme = () => evalJS(`document.getElementById('f').contentDocument.documentElement.getAttribute('data-theme')`)
const openFrame = q => evalJS(`new Promise(res => {
  document.getElementById('f')?.remove();
  const f = document.createElement('iframe'); f.id = 'f';
  f.onload = () => res(true);
  f.src = '/kanban/index.html${q}';
  document.body.appendChild(f);
})`)
const post = (data) => evalJS(`(async () => {
  document.getElementById('f').contentWindow.postMessage(${JSON.stringify(data)}, '*');
  await new Promise(r => setTimeout(r, 100));
})()`)
const forged = (data, origin, fromParent) => evalJS(`(async () => {
  const w = document.getElementById('f').contentWindow;
  w.dispatchEvent(new MessageEvent('message', { data: ${JSON.stringify(data)}, origin: ${JSON.stringify(origin)}, source: ${fromParent ? 'w.parent' : 'w'} }));
  await new Promise(r => setTimeout(r, 50));
})()`)

await evalJS(`document.body.innerHTML = ''; true`)

await openFrame('?theme=1984')
check('?theme=1984 on load applies', await frameTheme() === '1984', String(await frameTheme()))
await openFrame('?theme=light')
check('?theme=light on load applies', await frameTheme() === 'light')
await openFrame('?theme=dark')
check('?theme=dark on load applies', await frameTheme() === 'dark')
await openFrame('?theme=offdesk')
check('?theme=offdesk on load applies', await frameTheme() === 'offdesk')
await openFrame('?theme=offdesk-dark')
check('?theme=offdesk-dark on load applies', await frameTheme() === 'offdesk-dark')
await openFrame('?theme=purple')
check('?theme=purple on load is ignored', await frameTheme() === null)

await openFrame('')
check('no parameter, no message: no attribute', await frameTheme() === null)
/* Each value, and the classes on <html> the theme is drawn by (the script at
   the top of index.html). */
const frameClasses = () => evalJS(`[...document.getElementById('f').contentDocument.documentElement.classList]
  .filter(c => ['theme-offdesk', 'theme-1984', 'light', 'dark'].includes(c)).sort().join(' ')`)
const CLASSES = { offdesk: 'light theme-offdesk', 'offdesk-dark': 'dark theme-offdesk', light: 'light', dark: 'dark', 1984: 'dark theme-1984' }
for (const t of ['offdesk', 'offdesk-dark', 'light', 'dark', '1984']) {
  await post({ type: 'offdesk:theme', theme: t })
  check(`message ${t} from the parent applies`, await frameTheme() === t)
  check(`and draws ${CLASSES[t]}`, await frameClasses() === CLASSES[t], await frameClasses())
}
await post({ type: 'offdesk:theme', theme: 'system' })
check('system removes the attribute', await frameTheme() === null)
check('and draws the OFFDESK theme', /^(dark|light) theme-offdesk$/.test(await frameClasses()), await frameClasses())

await post({ type: 'offdesk:theme', theme: 'dark' })
await post({ type: 'offdesk:theme', theme: 'neon' })
check('an unknown value is ignored', await frameTheme() === 'dark')
await post({ type: 'offdesk:theme', theme: 42 })
check('a non-string value is ignored', await frameTheme() === 'dark')
await post({ type: 'something-else', theme: 'light' })
check('another message type is ignored', await frameTheme() === 'dark')
await post('light')
check('a bare string is ignored', await frameTheme() === 'dark')

await forged({ type: 'offdesk:theme', theme: 'light' }, `http://127.0.0.1:${BOARD}`, false)
check('a message whose source is not the parent is ignored', await frameTheme() === 'dark')
await forged({ type: 'offdesk:theme', theme: 'light' }, 'https://evil.example', true)
check('a message from the parent but another origin is ignored', await frameTheme() === 'dark')
await forged({ type: 'offdesk:theme', theme: 'light' }, `http://127.0.0.1:${BOARD}`, true)
check('the same message from the parent and its origin applies', await frameTheme() === 'light')

await openFrame('')
await evalJS(`(async () => { const f = document.getElementById('f'); f.contentWindow.postMessage({type:'offdesk:theme', theme:'dark'}, '*'); await new Promise(r => setTimeout(r, 100)) })()`)
check('the board still renders after a change', await evalJS(`typeof document.getElementById('f').contentWindow.renderSections === 'function'`))

// Top level, not framed, no parameter: untouched even if a message arrives.
await evalJS(`window.postMessage({ type: 'offdesk:theme', theme: 'dark' }, '*'); new Promise(r => setTimeout(r, 100))`)
check('unframed with no parameter: nothing happens', await evalJS(`document.documentElement.getAttribute('data-theme')`) === null)

// --- the account menu's Appearance, saved on the device -----------------------
const inFrame = expr => evalJS(`(async () => { const d = document.getElementById('f').contentDocument, w = document.getElementById('f').contentWindow; const wait = ms => new Promise(r => setTimeout(r, ms)); ${expr} })()`)
const openMenu = async () => inFrame(`
  for (let i = 0; i < 40 && !d.querySelector('[data-slot=app-header] [data-slot=dropdown-menu-trigger]'); i++) await wait(150)
  d.querySelector('[data-slot=app-header] [data-slot=dropdown-menu-trigger]').click(); await wait(300); return true`)
await evalJS(`localStorage.removeItem('bench-appearance'); true`)
await openFrame('')
await openMenu()
check('the account menu offers the six values in order, with Appearance first and no name or Sign out inside the OS', await inFrame(`
  const items = [...d.querySelectorAll('[data-slot=dropdown-menu-content] [role=menuitemradio]')]
  const all = [...d.querySelectorAll('[data-slot=dropdown-menu-content] [data-slot$=label], [data-slot=dropdown-menu-content] [role^=menuitem]')].map(e => e.textContent.trim())
  return items.map(e => e.textContent.trim()).join() === 'System,OFFDESK light,OFFDESK dark,Light,Dark,1984' &&
    all.join() === 'Appearance,System,OFFDESK light,OFFDESK dark,Light,Dark,1984' &&
    d.querySelector('[data-slot=app-header] [data-slot=dropdown-menu-trigger]').getAttribute('aria-label') === 'Appearance'`))
await inFrame(`[...d.querySelectorAll('[role=menuitemradio]')].find(e => e.textContent.trim() === 'Dark').click(); await wait(300); return true`)
check('choosing Dark applies it and closes the menu', await frameTheme() === 'dark' && await inFrame(`return !d.querySelector('[role=menuitemradio]')`))
check('and saves it on the device', await evalJS(`localStorage.getItem('bench-appearance')`) === 'dark')
await openFrame('')
check('a saved choice applies on the next load', await frameTheme() === 'dark' && await frameClasses() === 'dark')
await openFrame('?theme=1984')
check('?theme= still wins over the saved choice', await frameTheme() === '1984')
check('and does not overwrite it', await evalJS(`localStorage.getItem('bench-appearance')`) === 'dark')
await post({ type: 'offdesk:theme', theme: 'light' })
check('the OS message wins too', await frameTheme() === 'light' && await evalJS(`localStorage.getItem('bench-appearance')`) === 'dark')
await openFrame('')
await openMenu()
await inFrame(`[...d.querySelectorAll('[role=menuitemradio]')].find(e => e.textContent.trim() === 'System').click(); await wait(300); return true`)
check('System clears the attribute and is saved', await frameTheme() === null && await evalJS(`localStorage.getItem('bench-appearance')`) === 'system')
await openFrame('')
check('a saved System leaves the OFFDESK theme following the computer', await frameTheme() === null && /^(dark|light) theme-offdesk$/.test(await frameClasses()))
await evalJS(`localStorage.removeItem('bench-appearance'); true`)

ws.close()
chrome.kill()
const failed = checks.filter(c => !c).length
console.log(failed ? `\n${failed} failed` : `\nall ${checks.length} checks passed`)
process.exit(failed ? 1 : 0)
