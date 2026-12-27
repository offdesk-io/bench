#!/usr/bin/env node
/* A column's Add button, end to end: it opens the drawer on a draft, and the
 * card exists only once the draft has a title and the drawer closes (or ⌘S).
 *
 *   scripts/test-board.sh test_add_draft.mjs
 *
 * Written 23 Dec 2026, when Add stopped making a "New task" card the moment it
 * was pressed (addTask() and settleDraft() in 18-timeline.js). What it pins is
 * what an empty Add must leave behind, which is nothing: no card, no undo step,
 * no save. So it runs on the runner's throwaway list with the real save and the
 * real watcher, and reads the file itself (BOARD_DATA_ROOT) to see that an Add
 * closed empty leaves it byte for byte as it was. Without the runner it refuses
 * to start.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { CHROME_BIN } from './test_browser.mjs'

const PORT = Number(process.env.CDP_PORT) || 9497
if (!process.env.BOARD_PORT || !process.env.BOARD_DATA_ROOT) {
  console.error('Run it through the test runner, over a throwaway copy: scripts/test-board.sh test_add_draft.mjs')
  process.exit(2)
}
const BOARD = process.env.BOARD_PORT
const LIST = path.join(process.env.BOARD_DATA_ROOT, '_test')
const checks = []
const check = (name, pass, detail = '') => {
  checks.push(pass)
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`)
}
const wait = ms => new Promise(r => setTimeout(r, ms))
const until = async (fn, ms = 8000) => {
  const end = Date.now() + ms
  while (Date.now() < end) {
    try { if (await fn()) return true } catch {}
    await wait(150)
  }
  return false
}

const chrome = spawn(CHROME_BIN, [
  '--headless=new', ...(process.env.BOARD_TEST_CHROME_FLAGS || '').split(' ').filter(Boolean), '--mute-audio', `--remote-debugging-port=${PORT}`, '--no-first-run',
  `--user-data-dir=${process.env.CHROME_PROFILE || '/tmp/todo-add-draft-test-profile'}`, '--window-size=1400,1000',
  `http://127.0.0.1:${BOARD}/kanban/index.html#board`
], { stdio: ['ignore', 'pipe', 'pipe'] })

async function page () {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`)
      const t = (await r.json()).find(t => t.type === 'page' && t.url.includes('index.html'))
      if (t?.webSocketDebuggerUrl) return t.webSocketDebuggerUrl
    } catch {}
    await wait(250)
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
/* A real key press, so the button's own Enter and Space and the page's Escape
   are what answer it. */
async function press (key, opts = {}) {
  const codes = { Enter: 13, Escape: 27, ' ': 32, s: 83 }
  const base = { key, code: key === ' ' ? 'Space' : key.length === 1 ? 'Key' + key.toUpperCase() : key,
    windowsVirtualKeyCode: codes[key], modifiers: opts.modifiers || 0 }
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, text: key === 'Enter' ? '\r' : key === ' ' ? ' ' : undefined })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
}
const type = text => send('Input.insertText', { text })

const FIXTURE = [
  '# To-do', '', '## 1. Work', '',
  '### To do', '',
  '- [ ] **Order badges** `id:bb0001`',
  '',
  '### Doing', '',
  '- [ ] **Send the deck** `id:aa0001`',
  '',
  '---', '',
  '## 2. Home', '',
  '### To do', '',
  '- [ ] **Fix the shelf** `id:cc0001`',
  ''
].join('\n')
const disk = () => fs.readFileSync(path.join(LIST, 'todo.md'), 'utf8')
const titles = (bucket, col) => evalJS(`(() => {
  const b = state.doc.buckets.find(b => b.name === ${JSON.stringify(bucket)});
  const t = b && b.tiers.find(t => t.name === ${JSON.stringify(col)});
  return t ? t.tasks.map(x => x.title) : [];
})()`)
// Every bucket's cards, under the All tab.
const cards = col => evalJS(`[...document.querySelectorAll('#board .tenon-column[data-tier=${JSON.stringify(col)}] .tenon-card')].length`)
const addBtn = col => `document.querySelector('#board [data-add=${JSON.stringify(col)}]')`
const quiet = () => evalJS(`JSON.stringify({ dirty: state.dirty, undo: undoStack.length, draft: state.draft, open: $('#drawer').classList.contains('open') })`)

async function freshTab (text) {
  fs.writeFileSync(path.join(LIST, 'todo.md'), text)
  await evalJS(`(async () => { state.locked = false; state.dirty = false; closeDrawer(); await loadFile(); state.view = 'board'; state.bucketFilter = new Set(); renderView(); })()`)
  await until(() => evalJS(`!!state.doc && !state.dirty && state.view === 'board' && !!${addBtn('To do')}`))
}

try {
  for (let i = 0; i < 120 && !(await evalJS(`document.readyState === 'complete' && typeof state !== 'undefined' && !!state.doc`).catch(() => false)); i++) await wait(250)
  await wait(400)
  await freshTab(FIXTURE)
  const before = disk()
  check('the throwaway list loaded clean', await evalJS(`!state.dirty && !state.locked && undoStack.length === 0`), await quiet())

  /* ---- Add, then close with nothing typed ---- */

  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  check('Add opens the drawer with focus in an empty Title', await evalJS(`
    $('#drawer').classList.contains('open') && document.activeElement && document.activeElement.id === 'f-title' && document.activeElement.value === ''`))
  check('the head reads New task, and says when it saves', await evalJS(`$('#drawerTitle').textContent === 'New task' && /when you close/.test($('#dheadHelp').textContent)`),
    await evalJS(`$('#dheadHelp').textContent`))
  check('no card is in the column while the drawer is open', await cards('To do') === 2, String(await cards('To do')))
  check('and nothing is unsaved or on the undo stack', await evalJS(`!state.dirty && undoStack.length === 0`), await quiet())
  await evalJS(`$('#closeDrawer').click()`)
  await wait(150)
  check('closing with nothing typed leaves no card', JSON.stringify(await titles('Work', 'To do')) === '["Order badges"]' && await cards('To do') === 2,
    JSON.stringify(await titles('Work', 'To do')))
  check('no undo step and nothing to save', await evalJS(`!state.dirty && undoStack.length === 0 && state.draft === null`), await quiet())
  check('the document is the file it was loaded from', await evalJS(`serializeDoc(state.doc) === state.originalText`))
  check('focus is back on that column\'s Add button', await evalJS(`document.activeElement && document.activeElement.dataset.add === 'To do'`))
  await wait(5000)   // past the four-second autosave
  check('the list file is byte-identical after the autosave window', disk() === before)

  /* ---- the keyboard: Enter or Space opens, Escape closes ---- */

  await evalJS(`${addBtn('Doing')}.focus()`)
  await press('Enter')
  await wait(200)
  check('Enter on the Add button opens the drawer with focus in Title', await evalJS(`$('#drawer').classList.contains('open') && document.activeElement.id === 'f-title'`))
  await press('Escape')
  await wait(150)
  check('Escape closes it and focus goes back to the button', await evalJS(`!$('#drawer').classList.contains('open') && document.activeElement.dataset.add === 'Doing'`))
  await press(' ')
  await wait(200)
  check('Space opens it too', await evalJS(`$('#drawer').classList.contains('open') && document.activeElement.id === 'f-title'`))
  await press('Escape')
  await wait(150)
  check('and nothing was made by either', JSON.stringify(await titles('Work', 'Doing')) === '["Send the deck"]' && await evalJS(`!state.dirty && undoStack.length === 0`), await quiet())

  /* ---- another card opening ends an empty draft ---- */

  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  await evalJS(`openDrawer(state.doc.buckets[0].tiers[1].tasks[0].id)`)
  await wait(200)
  check('opening another card drops an empty draft and opens that card', await evalJS(`state.draft === null && locate(state.openTask).task.title === 'Send the deck'`) &&
    JSON.stringify(await titles('Work', 'To do')) === '["Order badges"]' && await evalJS(`!state.dirty && undoStack.length === 0`), await quiet())
  await evalJS(`closeDrawer()`)
  await wait(100)
  check('the file is still byte-identical', disk() === before)

  /* ---- Add, type a title, close ---- */

  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  await type('Book the van')
  await wait(100)
  check('typing a title still makes no card behind the drawer', await cards('To do') === 2 && await evalJS(`!state.dirty`), await quiet())
  await press('Escape')
  await wait(200)
  check('closing with a title makes exactly one card, in that column and bucket',
    JSON.stringify(await titles('Work', 'To do')) === '["Order badges","Book the van"]' && await cards('To do') === 3 &&
    JSON.stringify(await titles('Home', 'To do')) === '["Fix the shelf"]', JSON.stringify(await titles('Work', 'To do')))
  check('as one undo step, marked to save', await evalJS(`state.dirty && undoStack.length === 1`), await quiet())
  check('focus goes back to the Add button', await evalJS(`document.activeElement && document.activeElement.dataset.add === 'To do'`))
  check('the autosave writes it once, under Work / To do', await until(() => (disk().match(/\*\*Book the van\*\*/g) || []).length === 1 && !disk().includes('**New task**'), 9000) &&
    /## 1\. Work[\s\S]*### To do[\s\S]*\*\*Book the van\*\*[\s\S]*### Doing/.test(disk()), disk())
  await evalJS(`undo()`)
  check('one undo takes the card back off', await until(async () => JSON.stringify(await titles('Work', 'To do')) === '["Order badges"]' && await evalJS(`undoStack.length === 0`)), JSON.stringify(await titles('Work', 'To do')))

  /* The heading follows the title, and a second Add after that undo starts on "New task" again. */
  await evalJS(`document.querySelector('[data-add="To do"]').click()`)
  check('a fresh draft reads "New task"', await until(async () => await evalJS(`document.querySelector('#drawerTitle').textContent`) === 'New task'))
  await evalJS(`(() => { const e = document.querySelector('#f-title'); e.value = 'Second van'; e.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  check('  and "Edit task" once it has a title', await until(async () => await evalJS(`document.querySelector('#drawerTitle').textContent`) === 'Edit task'))
  await evalJS(`closeDrawer()`)
  await evalJS(`undo()`)
  await evalJS(`document.querySelector('[data-add="To do"]').click()`)
  check('  and an Add after the undo reads "New task" again', await until(async () => await evalJS(`document.querySelector('#drawerTitle').textContent`) === 'New task'),
    await evalJS(`document.querySelector('#drawerTitle').textContent`))
  /* A draft is not a task yet: nothing to delete, and no headline to make of it. */
  const ctl = `(() => { const vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    return JSON.stringify({ del: vis(document.querySelector('#del')), head: [...document.querySelectorAll('#drawerHead button, #drawer button')].some(b => vis(b) && /headline|the one thing/i.test(b.textContent)) }) })()`
  check('  and the draft has no Delete task and no Make headline', await evalJS(ctl) === '{"del":false,"head":false}', await evalJS(ctl))
  await evalJS(`(() => { const e = document.querySelector('#f-title'); e.value = 'Third van'; e.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(150)
  check('  nor once it has a title, until it is saved', await evalJS(ctl) === '{"del":false,"head":false}', await evalJS(ctl))
  await evalJS(`closeDrawer()`)
  await evalJS(`undo()`)
  await evalJS(`document.querySelector('[data-add="To do"]').click()`)
  await until(async () => await evalJS(`document.querySelector('#drawerTitle').textContent`) === 'New task')
  check('  after Escape and undo the next Add is bare again', await evalJS(ctl) === '{"del":false,"head":false}', await evalJS(ctl))
  await evalJS(`closeDrawer()`)
  await evalJS(`openDrawer(locate(state.doc.buckets[0].tiers[0].tasks[0].id) ? state.doc.buckets[0].tiers[0].tasks[0].id : null)`)
  await wait(150)
  check('  while a saved task keeps both', await evalJS(ctl) === '{"del":true,"head":true}', await evalJS(ctl))
  await evalJS(`closeDrawer()`)

  /* ---- with a bucket tab on, closed from the faded area ---- */

  await evalJS(`state.bucketFilter = new Set(['Home']); renderView()`)
  await wait(200)
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  await type('Fix the gate')
  await evalJS(`$('#scrim').click()`)
  await wait(200)
  check('it lands in the bucket the tab names', JSON.stringify(await titles('Home', 'To do')) === '["Fix the shelf","Fix the gate"]', JSON.stringify(await titles('Home', 'To do')))
  await evalJS(`state.bucketFilter = new Set(); renderView()`)
  await wait(200)

  /* ---- ⌘S on a draft with a title ---- */

  await evalJS(`${addBtn('Doing')}.click()`)
  await wait(200)
  await type('Call Sam')
  await press('s', { modifiers: 4 })   // meta
  await wait(300)
  check('⌘S makes the card and the drawer stays on it, Title still focused', await evalJS(`state.draft === null && $('#drawer').classList.contains('open') &&
    locate(state.openTask).task.title === 'Call Sam' && document.activeElement.id === 'f-title' && $('#drawerTitle').textContent === 'Edit task'`) &&
    (await titles('Work', 'Doing')).includes('Call Sam'), await quiet())
  await evalJS(`closeDrawer()`)
  check('and it saves', await until(() => disk().includes('**Call Sam**'), 9000), disk())

  /* ---- other work while a draft is open ----
     Every case below starts from the fixture on disk and a clean tab. A draft
     is never in what is saved (docText()), so nothing done meanwhile waits for
     it or goes with it. */

  const EMPTY_LINE = /^- \[ \] \*\*\s*\*\*/m      // a task with no title, which only a leaked draft could write
  const edit = (from, to) => evalJS(`(() => {
    const t = state.doc.buckets.flatMap(b => b.tiers.flatMap(x => x.tasks)).find(t => t.title === ${JSON.stringify(from)});
    t.title = ${JSON.stringify(to)}; t.dirty = true; markDirty(); refreshView(); return true;
  })()`)

  /* (1) an edit on the board while a draft is open, then the draft dropped */
  await freshTab(FIXTURE)
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  await type('Never made')
  await edit('Send the deck', 'Send the deck v2')
  check('an edit made while a draft is open is marked and is one undo step', await evalJS(`state.dirty && undoStack.length === 1`), await quiet())
  check('and the autosave writes it, without the draft', await until(() => disk().includes('**Send the deck v2**'), 9000) &&
    !disk().includes('Never made') && !EMPTY_LINE.test(disk()), disk())
  check('the draft is still open through the save', await evalJS(`!!state.draft && $('#drawer').classList.contains('open') && draftTask().title === 'Never made'`), await quiet())
  await evalJS(`document.querySelector('#f-title').value = ''; document.querySelector('#f-title').dispatchEvent(new Event('input', { bubbles: true }))`)
  await press('Escape')
  await wait(200)
  check('dropping the draft keeps the edit, in the tab and on disk', JSON.stringify(await titles('Work', 'Doing')) === '["Send the deck v2"]' &&
    disk().includes('**Send the deck v2**') && JSON.stringify(await titles('Work', 'To do')) === '["Order badges"]', disk())
  check('and leaves the undo stack as it was', await evalJS(`undoStack.length === 1 && state.draft === null`), await quiet())
  await evalJS(`undo()`)
  await wait(150)
  check('undo then takes back the edit, and no draft card comes back', JSON.stringify(await titles('Work', 'Doing')) === '["Send the deck"]' &&
    JSON.stringify(await titles('Work', 'To do')) === '["Order badges"]', JSON.stringify([await titles('Work', 'Doing'), await titles('Work', 'To do')]))
  check('which saves the file back to the fixture', await until(() => disk() === FIXTURE, 9000), disk())

  /* (1c) QA's case: a card dragged to Done while a draft is open, then the
     draft closed empty, or another card opened over it */
  const deckId = `state.doc.buckets[0].tiers.find(x => x.name === 'Doing').tasks[0].id`
  const isDone = title => evalJS(`state.doc.buckets.flatMap(b => b.tiers.flatMap(x => x.tasks)).some(t => t.title === ${JSON.stringify(title)} && t.done)`)
  await until(() => evalJS(`!state.dirty`), 9000)
  await freshTab(FIXTURE)
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  await evalJS(`dropTask(${deckId}, DONE_COL)`)
  await wait(100)
  await press('Escape')
  await wait(200)
  check('a card dragged to Done during a draft stays done when the draft closes empty', await isDone('Send the deck') &&
    JSON.stringify(await titles('Work', 'To do')) === '["Order badges"]' && await evalJS(`undoStack.length === 1`), await quiet())
  check('and is saved ticked', await until(() => /- \[x\] \*\*Send the deck\*\*/.test(disk()), 9000) && !EMPTY_LINE.test(disk()), disk())
  await freshTab(FIXTURE)
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  await evalJS(`dropTask(${deckId}, DONE_COL)`)
  await wait(100)
  await evalJS(`openDrawer(state.doc.buckets[0].tiers[0].tasks[0].id)`)
  await wait(200)
  check('the same when another card opens over the draft', await isDone('Send the deck') && await evalJS(`state.draft === null && undoStack.length === 1`) &&
    JSON.stringify(await titles('Work', 'To do')) === '["Order badges"]', await quiet())
  await evalJS(`closeDrawer()`)
  await freshTab(FIXTURE)
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  await evalJS(`dropTask(${deckId}, DONE_COL)`)
  await type('Typed after the drag')
  await press('Escape')
  await wait(200)
  check('kept with a title straight after the drag, the card and the drag are two undo steps', await evalJS(`undoStack.length === 2`) && await isDone('Send the deck'), await quiet())
  await evalJS(`undo()`)
  await wait(150)
  check('the first undo takes the new card and leaves the drag', !(await titles('Work', 'To do')).includes('Typed after the drag') && await isDone('Send the deck'))
  await evalJS(`undo()`)
  await wait(150)
  check('the second takes the drag', !(await isDone('Send the deck')) && JSON.stringify(await titles('Work', 'Doing')) === '["Send the deck"]')

  /* (1b) the same, with the draft kept: two steps, the card first */
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  await edit('Send the deck', 'Send the deck v3')
  await type('Made after an edit')
  await press('Escape')
  await wait(200)
  check('kept after an edit, the card and the edit are two undo steps', await evalJS(`undoStack.length === 2`) &&
    (await titles('Work', 'To do')).includes('Made after an edit'), await quiet())
  await evalJS(`undo()`)
  await wait(150)
  check('the first undo takes the card, the edit stays', !(await titles('Work', 'To do')).includes('Made after an edit') &&
    JSON.stringify(await titles('Work', 'Doing')) === '["Send the deck v3"]')
  await evalJS(`undo()`)
  await wait(150)
  check('the second takes the edit', JSON.stringify(await titles('Work', 'Doing')) === '["Send the deck"]')

  /* (2) the list changes from outside while a draft is open */
  await freshTab(FIXTURE)
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  await type('Keep me')
  await evalJS(`document.activeElement.blur()`)    // nobody typing, so the watcher may redraw
  fs.writeFileSync(path.join(LIST, 'todo.md'), FIXTURE.replace('**Order badges**', '**Order badges, renamed elsewhere**'))
  check('the watcher brings an outside change in while a draft is open', await until(() => evalJS(`state.doc.buckets[0].tiers[0].tasks.some(t => t.title === 'Order badges, renamed elsewhere')`), 9000))
  check('and carries the draft across, still open with its title and no card', await evalJS(`!!state.draft && $('#drawer').classList.contains('open') &&
    draftTask().title === 'Keep me' && document.querySelector('#f-title').value === 'Keep me'`) && await cards('To do') === 2 && await evalJS(`!state.dirty`), await quiet())
  await evalJS(`closeDrawer()`)
  await wait(200)
  check('closed, the draft is a card beside the outside change', JSON.stringify(await titles('Work', 'To do')) === '["Order badges, renamed elsewhere","Keep me"]',
    JSON.stringify(await titles('Work', 'To do')))
  check('and both are on disk', await until(() => /\*\*Order badges, renamed elsewhere\*\*[\s\S]*\*\*Keep me\*\*/.test(disk()), 9000), disk())

  /* (2b) an outside change and an edit here, both while a draft is open: the save merges them */
  await until(() => evalJS(`!state.dirty`), 9000)
  await freshTab(FIXTURE)
  await evalJS(`${addBtn('Doing')}.click()`)
  await wait(200)
  await evalJS(`document.activeElement.blur()`)
  fs.writeFileSync(path.join(LIST, 'todo.md'), FIXTURE.replace('**Fix the shelf**', '**Fix the shelf, from the PA**'))
  await edit('Send the deck', 'Send the deck, from here')
  check('the save merges this tab\'s edit with the outside one', await until(() =>
    disk().includes('**Fix the shelf, from the PA**') && disk().includes('**Send the deck, from here**'), 12000) && !EMPTY_LINE.test(disk()), disk())
  check('and the tab catches up to both with the draft still open', await until(() => evalJS(`!!state.draft && !state.dirty &&
    state.doc.buckets[1].tiers[0].tasks[0].title === 'Fix the shelf, from the PA'`), 9000), await quiet())
  await press('Escape')
  await wait(200)
  check('dropped, nothing of it is left and the file is unchanged by it', !EMPTY_LINE.test(disk()) && JSON.stringify(await titles('Work', 'Doing')) === '["Send the deck, from here"]')
  /* Catching up redraws from the merged file, and a redraw starts undo afresh
     (load() calls resetUndo()), draft or no draft. */
  await evalJS(`undo()`)
  await wait(150)
  check('undo after the merge changes nothing, and brings back no draft card', JSON.stringify(await titles('Work', 'Doing')) === '["Send the deck, from here"]' &&
    JSON.stringify(await titles('Home', 'To do')) === '["Fix the shelf, from the PA"]' && JSON.stringify(await titles('Work', 'To do')) === '["Order badges"]',
    JSON.stringify([await titles('Work', 'Doing'), await titles('Home', 'To do'), await titles('Work', 'To do')]))

  /* (3) the tab reloads with a draft open */
  await until(() => evalJS(`!state.dirty`), 9000)
  await freshTab(FIXTURE)
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  await type('Lost on reload')
  await evalJS(`document.querySelector('#f-title').value = ''; document.querySelector('#f-title').dispatchEvent(new Event('input', { bubbles: true }))`)   // a titled draft warns on leave, (3b)
  await edit('Order badges', 'Order badges, kept')
  await until(() => disk().includes('**Order badges, kept**'), 9000)
  await send('Page.reload', {})
  await wait(500)
  for (let i = 0; i < 120 && !(await evalJS(`document.readyState === 'complete' && typeof state !== 'undefined' && !!state.doc`).catch(() => false)); i++) await wait(250)
  await wait(400)
  check('after a reload the edit made beside the draft is there, the draft is not', await evalJS(`(() => {
    const all = state.doc.buckets.flatMap(b => b.tiers.flatMap(x => x.tasks.map(t => t.title)));
    return all.includes('Order badges, kept') && !all.includes('Lost on reload') && !all.includes('') && state.draft === null;
  })()`) && !disk().includes('Lost on reload') && !EMPTY_LINE.test(disk()), disk())
  check('and nothing is left to undo or save', await evalJS(`undoStack.length === 0 && !state.dirty`), await quiet())
  await evalJS(`state.view = 'board'; renderView()`)
  await wait(200)

  /* (3b) leaving with a titled draft open: the page warns, a board switch
     saves it first, and the board moved elsewhere asks rather than reloading */
  await until(() => evalJS(`!state.dirty`), 9000)
  await freshTab(FIXTURE)
  const warns = () => evalJS(`(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented })()`)
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  check('leaving the page with an empty draft open does not warn', !(await warns()))
  await type('Do not lose me')
  check('with a titled draft open it warns, though nothing else is unsaved', await warns() && await evalJS(`!state.dirty`), await quiet())
  await evalJS(`(() => {
    window.__reloads = 0;
    window.__realPost = window.__realPost || postJSON;
    window.reloadPage = () => { window.__reloads++; };
    window.postJSON = (u, b) => u === '/dataset/select' ? Promise.resolve({}) : window.__realPost(u, b);
  })()`)
  await evalJS(`switchDataset('elsewhere')`)
  check('switching boards saves a titled draft as its card before the page goes', disk().includes('**Do not lose me**') &&
    await evalJS(`window.__reloads === 1 && state.draft === null && !state.dirty`), await quiet() + '\n' + disk())
  await evalJS(`state.switching = false`)
  await freshTab(FIXTURE)
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  await evalJS(`switchDataset('elsewhere')`)
  check('an empty one is dropped, and nothing is written', disk() === FIXTURE && await evalJS(`window.__reloads === 2 && state.draft === null`), await quiet())
  await evalJS(`state.switching = false`)
  await freshTab(FIXTURE)
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(200)
  await type('Switched elsewhere')
  await evalJS(`boardMoved('elsewhere', true)`)
  await wait(100)
  check('the board moved elsewhere: a titled draft is made a card and the question asked, no reload', await evalJS(`window.__reloads === 2 && !!modalEl && state.dirty &&
    state.doc.buckets[0].tiers[0].tasks.some(t => t.title === 'Switched elsewhere')`), await quiet())
  await evalJS(`closeModal(); state.boardMoved = ''; window.reloadPage = () => location.reload(); window.postJSON = window.__realPost`)
  await until(() => disk().includes('**Switched elsewhere**'), 9000)

  /* ---- the phone ---- */

  await freshTab(FIXTURE)

  await send('Emulation.setDeviceMetricsOverride', { width: 400, height: 800, deviceScaleFactor: 1, mobile: true })
  await wait(400)
  await evalJS(`renderView()`)
  await wait(300)
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(300)
  check('on a phone Add opens the drawer full width, focus in Title', await evalJS(`(() => {
    const r = $('#drawer').getBoundingClientRect();
    return $('#drawer').classList.contains('open') && Math.round(r.width) === innerWidth && document.activeElement.id === 'f-title';
  })()`), await evalJS(`JSON.stringify([innerWidth, $('#drawer').getBoundingClientRect().width])`))
  await evalJS(`$('#closeDrawer').click()`)
  await wait(200)
  check('closed empty on a phone, nothing is made', (await titles('Work', 'To do')).length === 1 && await evalJS(`!state.dirty && state.draft === null`), await quiet())
  await evalJS(`${addBtn('To do')}.click()`)
  await wait(300)
  await type('Phone task')
  await evalJS(`$('#closeDrawer').click()`)
  await wait(200)
  check('and with a title, one card', JSON.stringify(await titles('Work', 'To do')) === '["Order badges","Phone task"]', JSON.stringify(await titles('Work', 'To do')))
  await send('Emulation.clearDeviceMetricsOverride', {})
} finally {
  ws.close()
  chrome.kill()
}

const failed = checks.filter(c => !c).length
console.log(failed ? `\n${failed} failed` : `\nall ${checks.length} checks passed`)
process.exit(failed ? 1 : 0)
