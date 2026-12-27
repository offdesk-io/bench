#!/usr/bin/env node
/* Timeline — the title column's drag handle.
 *
 *   scripts/test-board.sh test_timeline_resize.mjs
 *
 * Written 14 Dec 2026. The handle used to live only in the header's label cell,
 * and that cell scrolled away with the dates, so a board scrolled sideways had
 * nothing to grab. There is now one in every sticky label cell. These checks
 * drag it with real mouse events from the header, a lane header and a task row,
 * at scroll 0 and scrolled sideways.
 */

import { spawn } from 'node:child_process'
import { CHROME_BIN } from './test_browser.mjs'

const PORT = Number(process.env.CDP_PORT) || 9459
const BOARD = process.env.BOARD_PORT || 8765
if (!process.env.BOARD_PORT) console.error('Note: this runs against the live board on 8765. For a throwaway copy: scripts/test-board.sh test_timeline_resize.mjs')
const checks = []
const check = (name, pass, detail = '') => {
  checks.push(pass)
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`)
}

const chrome = spawn(CHROME_BIN, [
  '--headless=new', ...(process.env.BOARD_TEST_CHROME_FLAGS || '').split(' ').filter(Boolean), '--mute-audio', `--remote-debugging-port=${PORT}`, '--no-first-run',
  `--user-data-dir=${process.env.CHROME_PROFILE || '/tmp/todo-timeline-test-profile'}`, '--window-size=1400,1000',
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

try {
// Poll for the page rather than sleeping: a fixed wait fails when the machine is busy.
for (let i = 0; i < 120 && !(await evalJS(`document.readyState === 'complete' && typeof state !== 'undefined' && !!state.doc`).catch(() => false)); i++) await new Promise(r => setTimeout(r, 250))
await new Promise(r => setTimeout(r, 400))
check('the board loaded', await evalJS(`typeof timelineSection === 'function'`))
await evalJS(`(() => {
  const real = window.fetch;
  lastSaveAt = Date.now() + 10 * 60 * 1000;
  window.fetch = (u, o) => {
    const m = (o && o.method) || 'GET';
    if (m !== 'GET') return Promise.resolve(new Response('{}', { status: 200 }));
    return real(u, o);
  };
  localStorage.removeItem('bench-tl-label'); state.tlLabelWidth = 200;
  state.view = 'timeline'; renderView();
})()`)
const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', {
  type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...extra,
})
/* The centre of the title column's edge handle in one kind of row. */
const gripAt = which => evalJS(`(() => {
  const row = ${which};
  row.scrollIntoView({ block: 'center', inline: 'nearest' });
  const r = row.querySelector('.tlresize').getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
})()`)
const drag = async (g, dx) => {
  await mouse('mousePressed', g.x, g.y)
  for (let k = 1; k <= 5; k++) await mouse('mouseMoved', g.x + dx * k / 5, g.y)
  await mouse('mouseReleased', g.x + dx, g.y)
}
const width = () => evalJS(`document.querySelector('.tlheader .tllabel').getBoundingClientRect().width`)
const weekLeft = () => evalJS(`document.querySelector('.tlweekline').getBoundingClientRect().left`)
const trackLeft = () => evalJS(`document.querySelector('.tlbody .tlrow:not(.tlheader) .tltrack').getBoundingClientRect().left`)
const kinds = {
  'the header': `document.querySelector('.tlheader .tllabel')`,
  'a lane header': `document.querySelector('.tlrow.tllane .tllabel')`,
  'a task row': `document.querySelector('.tlrow[data-tlreorder] .tllabel')`,
}

await evalJS(`state.view = 'timeline'; renderView(); localStorage.removeItem('bench-tl-label'); setTlLabelWidth(200)`)
check('the label column starts at 200', await width() === 200)
check('every label cell has a handle', await evalJS(`(() => {
  const labels = document.querySelectorAll('.tlbody .tllabel');
  return labels.length > 3 && [...labels].every(l => l.querySelector('.tlresize'));
})()`))
check('the header cell stays sticky, so its handle survives a sideways scroll', await evalJS(
  `getComputedStyle(document.querySelector('.tlheader .tllabel')).position`) === 'sticky')

const order = () => evalJS(`[...document.querySelectorAll('.tlrow[data-tlreorder]')].map(e => e.dataset.tlreorder).join(',')`)
const laneOpen = () => evalJS(`[...document.querySelectorAll('.tllanegroup')].map(d => d.open).join(',')`)
const before = { order: await order(), open: await laneOpen() }

for (const scrolled of [false, true]) {
  for (const [name, expr] of Object.entries(kinds)) {
    const tag = `${name}${scrolled ? ', scrolled sideways' : ''}`
    await evalJS(`setTlLabelWidth(200); document.querySelector('.tlscroll').scrollLeft = ${scrolled ? 600 : 0}`)
    const g = await gripAt(expr)
    const w0 = await width(), wk0 = await weekLeft(), t0 = await trackLeft()
    await drag(g, 60)
    const w1 = await width()
    check(`dragging ${tag} widens the column live`, w1 === w0 + 60, `${w0} -> ${w1}`)
    check(`and the gridlines and track move with it (${tag})`,
      Math.round(await weekLeft() - wk0) === 60 && Math.round(await trackLeft() - t0) === 60)
    check(`and it did not reorder a row or toggle a lane (${tag})`,
      (await order()) === before.order && (await laneOpen()) === before.open)
  }
}

await evalJS(`document.querySelector('.tlscroll').scrollLeft = 0; setTlLabelWidth(200)`)
let g = await gripAt(kinds['a task row'])
await drag(g, -500)
check('the width stops at 120', await width() === 120)
g = await gripAt(kinds['the header'])
await drag(g, 900)
check('and at 400', await width() === 400)
check('the width is saved for the next load', await evalJS(`localStorage.getItem('bench-tl-label')`) === '400')
check('and read back from there', await evalJS(`(+localStorage.getItem('bench-tl-label')) || 200`) === 400)

g = await gripAt(kinds['a task row'])
await mouse('mousePressed', g.x, g.y, { clickCount: 1 })
await mouse('mouseReleased', g.x, g.y, { clickCount: 1 })
await mouse('mousePressed', g.x, g.y, { clickCount: 2 })
await mouse('mouseReleased', g.x, g.y, { clickCount: 2 })
check('a double-click resets it to 200', await width() === 200, String(await width()))
await evalJS(`localStorage.removeItem('bench-tl-label')`)

} finally {
  ws.close()
  chrome.kill()
}
const failed = checks.filter(c => !c).length
console.log(failed ? `\n${failed} failed` : `\nall ${checks.length} checks passed`)
process.exit(failed ? 1 : 0)
