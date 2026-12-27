/**
 * The focus prompt (FocusPrompt.tsx, kanban/js/10a-focus-prompt.js): the
 * floating prompt to the PA, collapsed as "Ask the PA" on every view, opened
 * on the whole list from there, or on a card, a sub-task or a drawer section
 * by a hold, driven in headless Chrome.
 *
 *   scripts/test-board.sh test_focus_prompt.mjs
 *
 * No Claude is called. Every non-GET is torn out of `fetch` and recorded, the
 * way test_chats.mjs does it, and a POST to /claude answers with a stream this
 * file writes into line by line, so each state of the prompt can be looked at
 * while it lasts. The tab is unlocked, because a locked tab shows no prompt,
 * and nothing can reach disk: saveFile is stubbed and the fetch guard holds
 * every write.
 */

import { spawn } from 'node:child_process'
import { CHROME_BIN } from './test_browser.mjs'

const PORT = Number(process.env.CDP_PORT) || 9471
const BOARD = process.env.BOARD_PORT || 8765
if (!process.env.BOARD_PORT) console.error('Note: this runs against the live board on 8765. For a throwaway copy: scripts/test-board.sh test_focus_prompt.mjs')
const checks = []
const check = (name, pass, detail = '') => {
  checks.push(pass)
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`)
}

const chrome = spawn(CHROME_BIN, [
  '--headless=new', ...(process.env.BOARD_TEST_CHROME_FLAGS || '').split(' ').filter(Boolean), '--mute-audio', `--remote-debugging-port=${PORT}`, '--no-first-run',
  `--user-data-dir=${process.env.CHROME_PROFILE || '/tmp/todo-focus-prompt-test-profile'}`, '--window-size=1500,1000',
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
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (expr, ms = 3000) => {
  for (let t = 0; t < ms; t += 50) { if (await evalJS(expr)) return true; await wait(50) }
  return false
}
const key = async (k, o = {}) => {
  const base = { key: k, code: k, windowsVirtualKeyCode: k === 'Enter' ? 13 : k === 'Escape' ? 27 : 0, modifiers: o.shift ? 8 : 0 }
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, ...(k === 'Enter' ? { text: '\r' } : {}) })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
}
const type = text => send('Input.insertText', { text })

// Poll for the page rather than sleeping: a fixed wait fails when the machine is busy.
for (let i = 0; i < 120 && !(await evalJS(`document.readyState === 'complete' && typeof state !== 'undefined' && !!state.doc`).catch(() => false)); i++) await new Promise(r => setTimeout(r, 250))
await new Promise(r => setTimeout(r, 400))
check('the board loaded', await evalJS(`typeof renderBoard === 'function' && typeof BoardUI.FocusPrompt === 'function'`))

/* ---- nothing docked ---- */
check('no PA bar or docked bar exists on load', await evalJS(`
  !document.querySelector('.aic-docked, .aic-pinned, .aic-minimised, .aic-anchored, [data-ai-chat]') &&
  typeof ensurePaBar === 'undefined' && typeof openPaChat === 'undefined'`))

await evalJS(`(() => {
  const real = window.fetch;
  window.__blocked = [];
  window.__runs = [];
  /* A POST to /claude is a run: its stream stays open until the test ends it,
     so Working can be looked at. Anything else that writes is recorded and
     answered with an empty body. */
  window.fetch = (u, o) => {
    const m = (o && o.method) || 'GET';
    if (m === 'POST' && String(u) === '/claude') {
      const run = { body: JSON.parse(o.body), lines: [] };
      if (window.__failNext) { window.__failNext = false; window.__runs.push(run);
        return Promise.resolve(new Response(JSON.stringify({ error: 'The helper is not running' }), { status: 500 })); }
      const enc = new TextEncoder();
      const stream = new ReadableStream({ start(c) { run.c = c; } });
      run.push = line => run.c.enqueue(enc.encode(JSON.stringify(line) + '\\n'));
      run.end = () => run.c.close();
      window.__runs.push(run);
      return Promise.resolve(new Response(stream, { status: 200 }));
    }
    if (m !== 'GET') { window.__blocked.push(m + ' ' + u); return Promise.resolve(new Response('{}', { status: 200 })); }
    return real(u, o);
  };
  window.__ptr = (type, el, x, y) => (type === 'pointerdown' ? el : window).dispatchEvent(new PointerEvent(type, {
    bubbles: true, cancelable: true, pointerType: 'mouse', button: 0, clientX: x, clientY: y }));
  window.__mid = el => { const r = el.getBoundingClientRect(); return [r.x + Math.min(20, r.width / 2), r.y + Math.min(12, r.height / 2)] };
  window.__eff = el => { let o = 1; for (; el; el = el.parentElement) o *= +getComputedStyle(el).opacity; return o };
  state.view = 'board';
  load([
    '# To-do', '', '## 1. People', '',
    '### To do', '',
    '- [ ] Alpha \`id:bd0001\` [impact:: high] [effort:: S]',
    '  - A note on Alpha.',
    '  - [ ] first step',
    '  - [ ] second step',
    '- [ ] Beta \`id:bd0002\` [impact:: low] [effort:: L]',
    '- [ ] Gamma \`id:bd0003\` [impact:: med] [effort:: M]',
    '',
    '### Doing', '',
    ''
  ].join('\\n'), 'demo.md', {});
  state.locked = false;
  const ids = { Alpha: 'bd0001', Beta: 'bd0002', Gamma: 'bd0003' };
  state.doc.buckets.forEach(b => b.tiers.forEach(t => t.tasks.forEach(k => { if (ids[k.title]) k.id = ids[k.title]; })));
  /* The test server may have no Claude CLI behind it: the board is told there
     is one. Nothing is saved: saveFile is a no-op and the file never moves. */
  /* Headless has no notifications: a stand-in that records them. */
  window.__notes = [];
  window.__opened = [];
  window.Notification = class {
    static permission = 'default';
    static requestPermission () { window.Notification.permission = 'granted'; return Promise.resolve('granted'); }
    constructor (title, o) { this.title = title; this.body = (o && o.body) || ''; window.__notes.push(this); }
    close () { this.closed = true; }
  };
  openTaskByKey = k => { window.__opened.push(k); return true; };
  chat.available = () => true;
  saveFile = async () => { state.dirty = false; };
  diskVersion = async () => ({ stamp: '', hash: '' });
  renderView();
})()`)

const card = idx => `document.querySelector('#board .tenon-card[data-id="${idx}"]')`
const holdOn = async sel => {
  await evalJS(`(() => { const el = ${sel}; window.__pt = __mid(el); __ptr('pointerdown', el, ...__pt); })()`)
  await wait(800)
  await evalJS(`__ptr('pointerup', null, ...__pt)`)
  await wait(100)
}
/* P is the prompt open, on a focus or the whole list; C is the floating Ask Julia button, which is how it opens. */
const P = `document.querySelector('#focusPrompt .focus-prompt')`
const C = `document.querySelector('#askJulia')`
const chipText = () => evalJS(`(${P} && ${P}.querySelector('.focus-prompt__chiptext') && ${P}.querySelector('.focus-prompt__chiptext').textContent) || ''`)
const runs = () => evalJS(`__runs.length`)

/* ---- the way in ---- */
check('with nothing held, the way in is one "Ask Julia" button, floating at the bottom right of the screen', await until(
  `!!${C} && !${P} && ${C}.textContent.trim() === 'Ask Julia' && getComputedStyle(${C}).position === 'fixed' && !${C}.closest('header')`),
  await evalJS(`document.querySelector('#askJulia') ? document.querySelector('#askJulia').outerHTML.slice(0, 200) : 'no button'`))
check('  16px in from the right and bottom edges, not dimmed, and not pressed', await evalJS(`(() => {
  const r = ${C}.getBoundingClientRect();
  return Math.abs(document.documentElement.clientWidth - r.right - 16) < 1.5 && Math.abs(document.documentElement.clientHeight - r.bottom - 16) < 1.5 && r.height >= 31 &&
    __eff(${C}) === 1 && ${C}.getAttribute('aria-expanded') === 'false';
})()`), await evalJS(`JSON.stringify([document.documentElement.clientWidth, document.documentElement.clientHeight, ${C}.getBoundingClientRect()])`))
check('  at the end of the scroll it covers no card and no Add task button', await evalJS(`(() => {
  const m = document.querySelector('main'); m.scrollLeft = m.scrollWidth; window.scrollTo(0, document.documentElement.scrollHeight);
  const r = ${C}.getBoundingClientRect();
  const hit = [...document.querySelectorAll('#board .tenon-card, #board [data-slot=column-add]')].some(e => {
    const b = e.getBoundingClientRect();
    return b.width && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top;
  });
  window.scrollTo(0, 0); m.scrollLeft = 0;
  return !hit;
})()`))
check('  with a solid fill in every theme, so the cards under it never show through', await evalJS(`(() => {
  const root = document.documentElement, was = root.getAttribute('data-theme'), c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const bad = ['light', 'dark', 'offdesk', 'offdesk-dark', '1984'].filter(t => {
    root.setAttribute('data-theme', t);
    const col = getComputedStyle(${C}).backgroundColor;
    c.clearRect(0, 0, 1, 1); c.fillStyle = col; c.fillRect(0, 0, 1, 1);
    return c.getImageData(0, 0, 1, 1).data[3] !== 255;
  });
  if (was === null) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', was);
  return bad.join() === '';
})()`))
check('  and it sits under the menus, the drawer and the dialogs', await evalJS(`(() => {
  const z = +getComputedStyle(${C}).zIndex, hdr = +getComputedStyle(document.querySelector('header#hdr')).zIndex;
  return z > 0 && z < hdr && z < 50;
})()`))
check('  and the prompt itself is not drawn until it is pressed', await evalJS(`!document.querySelector('#focusPrompt .focus-prompt')`))
const onView = async v => {
  await evalJS(`state.view = '${v}'; renderView()`)
  return until(`!!${C} && state.view === '${v}'`)
}
check('  it shows on every view', (await onView('overview')) && (await onView('timeline')) && (await onView('settings')),
  await evalJS(`state.view`))
await onView('board')

/* ---- the phone ---- */

/* Where the bottom tab bar shows, Ask Julia is its last tab and nothing floats; wider, the floating button is the only one. */
for (const w of [360, 390]) {
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 844, deviceScaleFactor: 2, mobile: true })
  await until(`innerWidth === ${w} && getComputedStyle(document.querySelector('.phtabs')).display !== 'none'`)
  check(`at ${w} Ask Julia is the one control, a tab in the bottom bar, with its whole label`, await until(`(() => {
    const tabs = document.querySelector('.phtabs'), all = document.querySelectorAll('#askJulia, [data-slot=assistant-fab]');
    const spans = [...tabs.querySelectorAll('.phtab span')];
    return all.length === 1 && all[0].id === 'askJulia' && tabs.contains(all[0]) && getComputedStyle(all[0]).position !== 'fixed' &&
      all[0].textContent.trim() === 'Ask Julia' && spans.every(sp => sp.scrollWidth <= sp.clientWidth) && all[0].getBoundingClientRect().right <= innerWidth + 0.5;
  })()`), await evalJS(`JSON.stringify([...document.querySelectorAll('.phtab span')].map(s => [s.textContent, s.scrollWidth, s.clientWidth]))`))
  check(`  and the top bar is still one 49px row`, await evalJS(`Math.abs(document.querySelector('[data-slot=app-header]').getBoundingClientRect().height - 49) < 0.5`))
  await evalJS(`${C}.focus(); ${C}.click()`)
  check(`  pressing it opens the prompt above the tab bar, and the tab reads as pressed`, await until(`(() => {
    const p = ${P}; if (!p) return false;
    const r = p.getBoundingClientRect(), bar = document.querySelector('.phtabs').getBoundingClientRect();
    return r.bottom <= bar.top - 8 && ${C}.getAttribute('aria-expanded') === 'true';
  })()`))
  await key('Escape')
  check(`  Esc closes it and focus goes back to the tab`, await until(`!${P} && document.activeElement === ${C}`), await evalJS(`document.activeElement.id || document.activeElement.tagName`))
}
await send('Emulation.clearDeviceMetricsOverride', {})
await until(`innerWidth === 1500`)
check('wider, only the floating button exists, and the tab bar has no Ask Julia', await until(`(() => {
  const all = document.querySelectorAll('#askJulia, [data-slot=assistant-fab]');
  return all.length === 1 && all[0].getAttribute('data-slot') === 'assistant-fab' && !document.querySelector('.phtabs #askJulia');
})()`))
await evalJS(`${C}.focus(); ${C}.click()`)
await until(`!!${P}`)
await key('Escape')
check('  and focus goes back to it after the prompt closes', await until(`!${P} && document.activeElement === ${C}`), await evalJS(`document.activeElement.id || document.activeElement.tagName`))
await wait(200)

/* ---- the whole list ---- */
await evalJS(`${C}.click()`)
check('  pressing it opens the prompt and the button reads as pressed', await until(`!!${P} && ${C}.getAttribute('aria-expanded') === 'true'`))
check('pressing "Ask the PA" opens the prompt on the whole list, with no chip', await until(
  `!!${P} && !${P}.querySelector('.focus-prompt__chip') && !!${P}.querySelector('textarea')`))
check('  the box has keyboard focus, and a suggestion for the list', await until(
  `document.activeElement === ${P}.querySelector('textarea') && ${P}.querySelector('textarea').placeholder === 'What should Julia do?' &&
   ${P}.querySelector('textarea').getAttribute('aria-label') === 'Ask Julia about the whole list'`),
  await evalJS(`${P} && ${P}.querySelector('textarea').placeholder`))
check('  it is 300px wide, where a held card’s prompt is', await evalJS(`Math.abs(${P}.getBoundingClientRect().width - 300) < 1`))
await key('Escape')
check('Esc closes it back to collapsed, and sends nothing', await until(`!${P} && !!${C}`) && (await runs()) === 0)
await evalJS(`${C}.click()`)
await until(`!!${P}`)
await evalJS(`(() => { const el = ${card('bd0003')}; const pt = __mid(el); __ptr('pointerdown', el, ...pt); __ptr('pointerup', null, ...pt); el.click(); })()`)
check('a press outside closes it, and the click still opens the card it landed on', await until(
  `!${P} && !!${C} && $('#drawer').classList.contains('open') && state.openTask === 'bd0003'`))
await evalJS(`closeDrawer()`)
await wait(200)
await evalJS(`${C}.click()`)
await until(`!!${P}`)
await holdOn(card('bd0002'))
check('holding a card while it is open points it at that card', await until(`!!${P} && !!${P}.querySelector('textarea')`) && (await chipText()) === 'Task: "Beta"', await chipText())
await key('Escape')
await until(`!${P} && !!${C}`)

await evalJS(`${C}.click()`)
await until(`!!${P} && document.activeElement === ${P}.querySelector('textarea')`)
await type('What is due this week?')
await key('Enter')
check('Enter sends a message about the whole list', await until(`__runs.length === 1`))
const listSent = await evalJS(`__runs[0].body`)
check('  to the PA, as a new session, with no element named and no card for the second check',
  listSent.owner === 'board-pa' && listSent.session === '' && Array.isArray(listSent.focus) && listSent.focus.length === 0 &&
  listSent.prompt.startsWith('/pa (No focused element: the owner is asking about the whole list.)\n\nWhat is due this week?') &&
  listSent.prompt.includes('"No focused element" line'), JSON.stringify(listSent).slice(0, 240))
check('  Working shows, still with no chip', await until(`!!${P} && !!${P}.querySelector('.focus-prompt__status--working') && !${P}.querySelector('.focus-prompt__chip')`))
await evalJS(`__runs[0].push({ type: 'result', result: 'doing: Reading the list\\nNothing due.\\ndone: Checked the week' }); __runs[0].end()`)
check('  then Done', await until(`!!${P} && !!${P}.querySelector('.focus-prompt__status--done') && ${P}.querySelector('.focus-prompt__line').textContent === 'Checked the week'`))
await evalJS(`__ptr('pointerdown', document.body, 5, 5); __ptr('pointerup', null, 5, 5)`)
check('  a press outside during Done keeps it up until it fades', await evalJS(`!!${P} && !!${P}.querySelector('.focus-prompt__status--done')`))
check('  then it is back to collapsed', await until(`!${P} && !!${C}`, 5500))
await evalJS(`__runs.length = 0`)

/* ---- a card ---- */
await holdOn(card('bd0002'))
check('holding a card brings the prompt up', await until(`!!${P} && !!${P}.querySelector('textarea')`))
check('  its chip names the task', await chipText() === 'Task: "Beta"', await chipText())
check('  the box has keyboard focus and a suggestion for a task', await until(
  `document.activeElement === ${P}.querySelector('textarea') && ${P}.querySelector('textarea').placeholder === 'Move to Doing'`))
check('  it floats 300px wide at the bottom centre, 36px up', await evalJS(`(() => {
  const r = ${P}.getBoundingClientRect();
  return Math.abs(r.width - 300) < 1 && Math.abs(document.documentElement.clientHeight - r.bottom - 36) < 1.5 && Math.abs(r.left + r.width / 2 - document.documentElement.clientWidth / 2) < 1.5;
})()`), await evalJS(`JSON.stringify(${P}.getBoundingClientRect())`))
check('  it is not dimmed with the rest of the page, and takes the pointer', await evalJS(
  `__eff(${P}) === 1 && getComputedStyle(${P}.querySelector('textarea')).pointerEvents === 'auto' && document.body.classList.contains('spotlit')`))
check('  and it is at least 104px tall', await evalJS(`${P}.getBoundingClientRect().height >= 103`),
  await evalJS(`${P}.getBoundingClientRect().height`))
await evalJS(`(() => { const t = ${P}.querySelector('textarea'); __ptr('pointerdown', t, ...__mid(t)); __ptr('pointerup', null, ...__mid(t)); })()`)
check('a press inside the prompt keeps the focus', await evalJS(`${card('bd0002')}.classList.contains('is-held') && !!${P}`))

await key('Escape')
check('Esc in the box ends the focus and the prompt folds back to collapsed', await until(`!${P} && !!${C} && !${card('bd0002')}.classList.contains('is-held')`))
check('  and holding then Esc without sending leaves no session behind', await evalJS(`__runs.length === 0`))

/* ---- a sub-task and a section, in the drawer ---- */
await evalJS(`openDrawer('bd0001')`)
await wait(200)
await holdOn(`document.querySelector('#f-subs .sub .subtext')`)
check('holding a sub-task names it on the chip', await until(`${P} && ${P}.querySelector('.focus-prompt__chiptext').textContent === 'Subtask: "first step"'`), await chipText())
check('  with a suggestion for a sub-task', await evalJS(`${P}.querySelector('textarea').placeholder === 'Start the draft'`))
await key('Escape')
await until(`!${P}`)
await holdOn(`document.querySelector('#dbody .dcol > details[data-collapse="details"] > summary')`)
check('holding a section names the section and its task', await until(`${P} && ${P}.querySelector('.focus-prompt__chiptext').textContent === 'Details: "Alpha"'`), await chipText())
check('  with a suggestion for a section', await evalJS(`${P}.querySelector('textarea').placeholder === 'Add context'`))
await key('Escape')
await until(`!${P}`)
await evalJS(`closeDrawer()`)
await wait(200)

/* ---- sending ---- */
await holdOn(card('bd0002'))
await until(`document.activeElement === ${P}.querySelector('textarea')`)
await key('Enter')
check('Enter on an empty box sends nothing', await evalJS(`__runs.length === 0 && !!${P}.querySelector('textarea')`))
await type('Move it')
await key('Enter', { shift: true })
await type('to Doing please')
check('Shift+Enter is a newline and sends nothing', await evalJS(
  `__runs.length === 0 && ${P}.querySelector('textarea').value === 'Move it\\nto Doing please'`), await evalJS(`JSON.stringify(${P}.querySelector('textarea').value)`))
check('  and the box grows with what is in it', await evalJS(`${P}.querySelector('textarea').getBoundingClientRect().height >= 78`))
await key('Enter')
check('Enter sends', await until(`__runs.length === 1`))
const sent = await evalJS(`__runs[0].body`)
check('  to the PA, under the board’s PA key, as a new session', sent.owner === 'board-pa' && sent.session === '' && sent.mode === 'ask', JSON.stringify({ owner: sent.owner, session: sent.session, mode: sent.mode }))
check('  carrying the held element ahead of the owner’s words',
  sent.prompt.startsWith('/pa (Focused element: task bd0002 "Beta". Its current content: - [ ] Beta') &&
  sent.prompt.includes('.)\n\nMove it\nto Doing please'), sent.prompt.slice(0, 160))
check('  with the preface asking for the doing: and done: lines', sent.prompt.includes('"doing:') && sent.prompt.includes('"done:'))
check('Working replaces the box, and the chip stays', await until(
  `!${P}.querySelector('textarea') && ${P}.querySelector('.focus-prompt__status--working .focus-prompt__line').textContent === 'Working on it…' && !!${P}.querySelector('.focus-prompt__chip')`))
check('  with the PA’s name and the time', await evalJS(
  `/^Julia \\d{1,2}:\\d{2} (AM|PM)$/.test(${P}.querySelector('.focus-prompt__who').textContent)`), await evalJS(`${P}.querySelector('.focus-prompt__who').textContent`))
await evalJS(`__runs[0].push({ type: 'system', subtype: 'init', session_id: 'aaaaaaaa-0000-0000-0000-000000000001' });
  __runs[0].push({ type: 'assistant', message: { id: 'm1', content: [{ type: 'text', text: 'doing: Moving Beta into Doing' }] } })`)
check('Working shows the doing: line as soon as it arrives', await until(
  `${P}.querySelector('.focus-prompt__line').textContent === 'Moving Beta into Doing…'`), await evalJS(`${P}.querySelector('.focus-prompt__line').textContent`))
check('  in orange', await evalJS(`getComputedStyle(${P}.querySelector('.focus-prompt__line')).color === 'rgb(240, 133, 90)'`))
await evalJS(`(() => {
  const fence = String.fromCharCode(96).repeat(3);
  const text = 'Moved it.\\ndone: Moved Beta to Doing\\n' + fence + 'pa-changes\\n' + JSON.stringify([{ kind: 'note', task: 'bd0002', text: 'Moved on request.' }]) + '\\n' + fence;
  __runs[0].push({ type: 'assistant', message: { id: 'm2', content: [{ type: 'text', text }] } });
  __runs[0].push({ type: 'result', result: 'doing: Moving Beta into Doing\\n\\n' + text, session_id: 'aaaaaaaa-0000-0000-0000-000000000001' });
  __runs[0].end();
})()`)
check('Done shows the done: line', await until(`${P}.querySelector('.focus-prompt__status--done .focus-prompt__line') &&
  ${P}.querySelector('.focus-prompt__line').textContent === 'Moved Beta to Doing'`), await evalJS(`${P} && ${P}.querySelector('.focus-prompt__line').textContent`))
const doneAt = Date.now()
/* The outline is on for 4s from the moment the reply settles, so it is read straight after Done shows, not after the checks that follow, which on a slow machine can take longer than that. */
check('  and the card it changed has a green outline', await until(`${card('bd0002')} && ${card('bd0002')}.getAttribute('data-pa-changed') !== null &&
  (() => {
    /* The colour is the theme's green (--tenon-color-green-450, which differs between the light and dark themes), so it is
       compared with what the same token resolves to here, not a fixed value. */
    const probe = document.createElement('i'); probe.style.color = 'var(--tenon-color-green-450, #53a970)'; document.body.appendChild(probe);
    const want = getComputedStyle(probe).color; probe.remove();
    const cs = getComputedStyle(${card('bd0002')});
    return cs.outlineColor === want && cs.outlineStyle === 'solid' && cs.outlineWidth === '1px' && want !== 'rgba(0, 0, 0, 0)';
  })()`), await evalJS(`(() => {
  const els = [...document.querySelectorAll('[data-id="bd0002"]')];
  return JSON.stringify({ sinceDoneMs: Date.now() - ${doneAt}, marked: [...document.querySelectorAll('[data-pa-changed],[data-pa-fading]')].map(e => [e.tagName, e.className.toString().slice(0, 50), e.getAttribute('data-pa-changed'), e.hasAttribute('data-pa-fading')]),
    found: els.map(e => [e.tagName, e.className.toString().slice(0, 70), e.id, e.getAttribute('data-pa-changed'), e.isConnected, getComputedStyle(e).outlineColor, getComputedStyle(e).outlineStyle, getComputedStyle(e).outlineWidth]),
    cardEl: (${card('bd0002')}) ? ${card('bd0002')}.className.toString().slice(0, 120) : null,
    prompt: ${P} ? ${P}.className : null, fpPhase: typeof fp !== 'undefined' && fp ? [fp.phase, fp.fading, fp.id] : null, theme: document.documentElement.getAttribute('data-theme'), cls: document.documentElement.className }) })()`))
check('the first send asked for notification permission', await evalJS(`Notification.permission === 'granted'`))
check('a list-level reply raises "Bench: reply finished" with the words it started from', await evalJS(
  `__notes.length === 2 && __notes[0].title === 'Bench: reply finished' && __notes[0].body === 'What is due this week?'`), await evalJS(`JSON.stringify(__notes.map(n => [n.title, n.body]))`))
check('a finished card reply raises "Bench: reply finished" naming the card', await evalJS(
  `__notes[1].title === 'Bench: reply finished' && __notes[1].body === 'Beta'`))
await evalJS(`window.focus = () => { window.__focused = true }; __notes[1].onclick()`)
check('  clicking it opens that card and closes the notification', await evalJS(`__opened.length === 1 && __opened[0] === 'bd0002' && __notes[1].closed === true && window.__focused === true`), await evalJS(`JSON.stringify(__opened)`))
check('  green, with a check in the avatar', await evalJS(`(() => {
  const s = ${P}.querySelector('.focus-prompt__status');
  return getComputedStyle(s).backgroundColor === 'rgb(4, 41, 19)' &&
    getComputedStyle(${P}.querySelector('.focus-prompt__who')).color === 'rgb(103, 182, 128)' &&
    !!s.querySelector('.focus-prompt__avatar path[stroke]');
})()`))
check('the pa-changes block was applied', await evalJS(`state.doc.buckets[0].tiers.flatMap(t => t.tasks).find(t => t.title === 'Beta').body.some(l => l.includes('Moved on request.'))`))
check('the focus is still on', await evalJS(`${card('bd0002')}.classList.contains('is-held')`))
await wait(4500)
check('after 4s the card and the outline fade, and the prompt is back to Idle for the next message', await until(
  `!!${P} && !!${P}.querySelector('textarea') && !document.querySelector('[data-pa-changed]')`), await evalJS(`${P} ? ${P}.innerHTML.slice(0, 200) : 'gone'`))

/* ---- a second message carries the same session on ---- */
await until(`document.activeElement === ${P}.querySelector('textarea')`)
await type('And date it')
await key('Enter')
await until(`__runs.length === 2`)
const second = await evalJS(`__runs[1].body`)
check('a second message in the same focus carries the same session on', second.session === 'aaaaaaaa-0000-0000-0000-000000000001' &&
  second.prompt.startsWith('(Focused element: task bd0002') && !second.prompt.startsWith('/pa') && second.prompt.includes('As before'), JSON.stringify(second).slice(0, 200))
await evalJS(`__runs[1].push({ type: 'result', result: 'Nothing to do.' }); __runs[1].end()`)
check('  a reply with no done: line says Done', await until(`${P}.querySelector('.focus-prompt__line') && ${P}.querySelector('.focus-prompt__line').textContent === 'Done'`))
await evalJS(`__ptr('pointerdown', document.body, 5, 5); __ptr('pointerup', null, 5, 5)`)
check('  a press outside during Done keeps the prompt until it fades', await evalJS(`!${card('bd0002')}.classList.contains('is-held') && !!${P}`))
check('  and then it goes', await until(`!${P}`, 5500))

/* ---- the focus ends while the PA is still working ---- */
await holdOn(card('bd0003'))
await until(`document.activeElement === ${P}.querySelector('textarea')`)
await type('Anything?')
await key('Enter')
await until(`__runs.length === 3`)
check('a new focus starts a fresh session', await evalJS(`__runs[2].body.session === '' && __runs[2].body.prompt.includes('task bd0003 "Gamma"')`))
await evalJS(`__ptr('pointerdown', document.body, 5, 5); __ptr('pointerup', null, 5, 5)`)
await wait(400)
check('the focus ended mid-run, and the prompt stays, still Working', await evalJS(
  `!${card('bd0003')}.classList.contains('is-held') && !!${P} && !!${P}.querySelector('.focus-prompt__status--working') && ${P}.querySelector('.focus-prompt__chiptext').textContent === 'Task: "Gamma"'`))
await evalJS(`__runs[2].push({ type: 'assistant', message: { id: 'g1', content: [{ type: 'text', text: 'doing: Looking at Gamma\\nAll fine.\\ndone: Looked at Gamma' }] } });
  __runs[2].push({ type: 'result', result: 'doing: Looking at Gamma\\nAll fine.\\ndone: Looked at Gamma' }); __runs[2].end()`)
check('  then shows Done', await until(`${P} && ${P}.querySelector('.focus-prompt__status--done') && ${P}.querySelector('.focus-prompt__line').textContent === 'Looked at Gamma'`))
check('  and fades once Done has shown for 4s', await until(`!${P}`, 5500))

/* ---- a run that fails ---- */
await holdOn(card('bd0003'))
await until(`document.activeElement === ${P}.querySelector('textarea')`)
await evalJS(`window.__failNext = true`)
await type('Try')
await key('Enter')
check('a failed run shows its error in muted red', await until(`${P} && ${P}.querySelector('.focus-prompt__status--error') &&
  ${P}.querySelector('.focus-prompt__line').textContent === 'The helper is not running' &&
  getComputedStyle(${P}.querySelector('.focus-prompt__line')).color === 'rgb(217, 139, 134)'`))
check('a failed run raises "Bench: reply failed" naming the card', await evalJS(
  `__notes.length > 0 && __notes[__notes.length - 1].title === 'Bench: reply failed' && __notes[__notes.length - 1].body === 'Gamma'`), await evalJS(`JSON.stringify(__notes.map(n => [n.title, n.body]))`))
check('with the chime switched off there is no notification either', await evalJS(`(() => {
  const was = chimeAllowed; chimeAllowed = false;
  const n = __notes.length;
  notifyChime('done', 'quiet', () => {});
  chimeAllowed = was;
  return __notes.length === n;
})()`))
check('  and goes back to Idle', await until(`${P} && !!${P}.querySelector('textarea')`, 5500))
await key('Escape')
await until(`!${P}`)

/* ---- a change that redraws the drawer under a held sub-task ---- */
await evalJS(`openDrawer('bd0001')`)
await wait(200)
await holdOn(`document.querySelectorAll('#f-subs .sub .subtext')[1]`)
await until(`${P} && document.activeElement === ${P}.querySelector('textarea')`)
await type('Split this')
await key('Enter')
await until(`__runs.length === 5`)
check('a sub-task’s reference names it, its place and its task', await evalJS(
  `__runs[4].body.prompt.startsWith('/pa (Focused element: subtask 2 of task bd0001 "Alpha": "second step". Its current content: - [ ] second step')`),
  await evalJS(`__runs[4].body.prompt.slice(0, 140)`))
await evalJS(`(() => {
  const fence = String.fromCharCode(96).repeat(3);
  const text = 'doing: Splitting the step\\ndone: Added 1 new subtask\\n' + fence + 'pa-changes\\n' +
    JSON.stringify([{ kind: 'step', action: 'add', task: 'bd0001', text: 'third step' }]) + '\\n' + fence;
  __runs[4].push({ type: 'result', result: text }); __runs[4].end();
})()`)
check('the drawer is redrawn, the focus with it, and the prompt survives to show Done', await until(
  `${P} && ${P}.querySelector('.focus-prompt__status--done') && ${P}.querySelector('.focus-prompt__line').textContent === 'Added 1 new subtask' &&
   BoardUI.focusedElement() === null && !document.body.classList.contains('spotlit')`))
check('  the new sub-task row, found again after the redraw, is outlined green', await evalJS(`(() => {
  const rows = [...document.querySelectorAll('#f-subs .sub')];
  const row = rows.find(r => r.textContent.includes('third step'));
  return rows.length === 3 && !!row && row.hasAttribute('data-pa-changed') && !rows[0].hasAttribute('data-pa-changed');
})()`))
check('  and so is its card', await evalJS(`${card('bd0001')}.hasAttribute('data-pa-changed')`))
check('  then the prompt and the outlines go', await until(`!${P} && !document.querySelector('[data-pa-changed]')`, 5500))
await evalJS(`closeDrawer()`)
await wait(200)

/* ---- locked ---- */
await evalJS(`state.locked = true`)
check('a locked tab shows no prompt and no Ask Julia button', await until(`!${P} && !${C}`))
await holdOn(card('bd0001'))
check('  and the hold still works', await evalJS(`!${P} && !${C} && ${card('bd0001')}.classList.contains('is-held')`))
await key('Escape')
await evalJS(`state.locked = false; chat.available = () => false`)
check('nor does a board with no chat engine', await until(`!${P} && !${C}`))
await holdOn(card('bd0001'))
check('  and the hold still works there too', await evalJS(`!${P} && !${C} && ${card('bd0001')}.classList.contains('is-held')`))
await key('Escape')
await evalJS(`chat.available = () => true`)
check('the Ask Julia button comes back once the PA can be asked again', await until(`!!${C}`))

/* ---- a list with no tasks ---- */
await evalJS(`(() => {
  load(['# To-do', '', '## 1. People', '', '### To do', '', '', '### Doing', '', ''].join('\\n'), 'demo.md', {});
  state.locked = false;
  saveFile = async () => { state.dirty = false; };
  diskVersion = async () => ({ stamp: '', hash: '' });
  renderView();
  __runs.length = 0;
})()`)
await until(`!!${C}`)
await evalJS(`${C}.click()`)
check('on a list with no tasks, the prompt asks what needs doing this week', await until(
  `!!${P} && ${P}.querySelector('textarea').placeholder === 'What needs doing this week?'`), await evalJS(`${P} && ${P}.querySelector('textarea').placeholder`))
await until(`document.activeElement === ${P}.querySelector('textarea')`)
await type('Book the offsite venue')
await key('Enter')
await until(`__runs.length === 1`)
await evalJS(`(() => {
  const fence = String.fromCharCode(96).repeat(3);
  const text = 'doing: Adding the first task\\ndone: Added 1 task\\n' + fence + 'pa-changes\\n' +
    JSON.stringify([{ kind: 'add', title: 'Book the offsite venue', bucket: 'People', impact: 'low', effort: 'S' }]) + '\\n' + fence;
  __runs[0].push({ type: 'result', result: text }); __runs[0].end();
})()`)
check('  and the PA can write the first task from it', await until(
  `state.doc.buckets.some(b => b.tiers.some(t => t.tasks.some(k => k.title === 'Book the offsite venue')))`))
check('  after which, back at Idle, the suggestion is the one for a list with tasks', await until(
  `!!${P} && !!${P}.querySelector('textarea') && ${P}.querySelector('textarea').placeholder === 'What should Julia do?'`, 6000),
  await evalJS(`${P} ? ${P}.innerHTML.slice(0, 200) : 'gone'`))
await key('Escape')
await until(`!${P} && !!${C}`)

check('nothing reached disk', await evalJS(`window.__blocked.every(b => /^(PUT|HEAD) \\/data\\/todo\\.md|^POST \\/chat-viewed/.test(b))`), await evalJS(`window.__blocked.join(' | ')`))

ws.close()
chrome.kill()
const failed = checks.filter(c => !c).length
console.log(failed ? `\n${failed} failed` : `\nall ${checks.length} checks passed`)
process.exit(failed ? 1 : 0)
