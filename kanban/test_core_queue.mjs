#!/usr/bin/env node
/* What the Offdesk core asks of the board through bench_mcp, applied by the
 * board itself: new tasks from add-queue.json (drainAddQueue() in
 * 10-reference-sections.js), ticks from tick-queue.json that say whose they are
 * (`as`), and a task's `[ref:: ]` drawn as a chip on its card.
 *
 *   scripts/test-board.sh test_core_queue.mjs
 *
 * Written 26 Nov 2026. Both queues are served from a stub, every write is torn
 * out of `fetch`, and the tab is unlocked only for the drain itself, so the run
 * cannot reach todo.md. The runner's settings name a core (core_url), so the
 * chip is a link. The last part reads and saves the runner's throwaway list for
 * real, and reads its queue files (BOARD_DATA_ROOT), to follow a drained
 * request through to the saved file.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { CHROME_BIN } from './test_browser.mjs'

const PORT = Number(process.env.CDP_PORT) || 9495
/* Never the live board: without the test runner's port this refuses to run. */
if (!process.env.BOARD_PORT) {
  console.error('Run it through the test runner, over a throwaway copy: scripts/test-board.sh test_core_queue.mjs')
  process.exit(2)
}
const BOARD = process.env.BOARD_PORT
/* The runner's throwaway data folder, for the checks that read what reached the files. */
const DATA = process.env.BOARD_DATA_ROOT || ''
const checks = []
const check = (name, pass, detail = '') => {
  checks.push(pass)
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`)
}

const until = async (fn, ms = 8000) => {
  const end = Date.now() + ms
  while (Date.now() < end) {
    try { if (await fn()) return true } catch {}
    await new Promise(r => setTimeout(r, 150))
  }
  return false
}

const chrome = spawn(CHROME_BIN, [
  '--headless=new', ...(process.env.BOARD_TEST_CHROME_FLAGS || '').split(' ').filter(Boolean), '--mute-audio', `--remote-debugging-port=${PORT}`, '--no-first-run',
  `--user-data-dir=${process.env.CHROME_PROFILE || '/tmp/todo-core-queue-test-profile'}`, '--window-size=1400,1000',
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

const FIXTURE = [
  '# To-do', '', '## 1. Work', '',
  '### Done', '',
  '### Reviewing', '',
  '### Doing', '',
  '- [ ] **Send the deck** [lead:: acme-studio] [ref:: binder:org/beta-co] [ref:: calls:call/x-1] `id:aa0001`',
  '  - [ ] Draft it [to:: amy@example.com] `id:s00001`',
  '  - [ ] Check it [to:: rui@example.com] `id:s00002`',
  '  - [ ] Ask the digest [to:: agent:digest] `id:s00003`',
  '  - [ ] The owner\'s own `id:s00004`',
  '  - [ ] Also the owner\'s `id:s00005`',
  '',
  '### To do', '',
  '- [ ] **Order badges** `id:bb0001`',
  '- [ ] **Weekly with Rui** [due:: 2026-12-01] `id:mm0001`',
  '  - Agenda:',
  '    - Budget',
  '      - The Q1 numbers.',
  '  - [ ] Prep the slides `id:s00009`',
  '',
  '---', '',
  '## 2. Home', '',
  '### To do', '',
  '- [ ] **Fix the shelf** `id:cc0001`',
  ''
]

/* Loads the fixture once with both queues stubbed, drains once, and locks the
   tab again. Nothing that is not a GET leaves the page. */
async function drain (adds, ticks) {
  await evalJS(`(() => {
    state.locked = true;
    const real = window.__realFetch || (window.__realFetch = window.fetch);
    window.__adds = ${JSON.stringify(adds)};
    window.__ticks = ${JSON.stringify(ticks)};
    window.__posted = window.__posted || [];
    window.fetch = (u, o) => {
      const m = (o && o.method) || 'GET';
      const json = v => Promise.resolve(new Response(JSON.stringify(v), { status: 200 }));
      if (String(u).startsWith('/add-queue.json') && m === 'GET') return json(window.__adds);
      if (String(u).startsWith('/tick-queue.json') && m === 'GET') return json(window.__ticks);
      if (m !== 'GET') { if (m !== 'HEAD') window.__posted.push(m + ' ' + u + ' ' + (o && o.body || '')); return json({}); }
      return real(u, o);
    };
    if (!window.__loaded) {
      load(${JSON.stringify(FIXTURE.join('\n'))}, 'demo.md', {});
      window.__loaded = true;
    }
    state.dirty = false;
    state.locked = false;
  })()`)
  await evalJS(`drainTickQueue()`)
  await new Promise(r => setTimeout(r, 400))
  await evalJS(`state.locked = true`)
}

const LIST = path.join(DATA || '', '_test')
const SAVED = [
  '# To-do', '', '## 1. Work', '',
  '### To do', '',
  '- [ ] **Other task** `id:ot0001`',
  '',
  '- [ ] **Queue target** `id:qq0001`',
  '  - [ ] First step `id:q00001`',
  '  - [ ] Second step `id:q00002`',
  '',
  '### Done', '',
  ''
].join('\n')
const disk = () => fs.readFileSync(path.join(LIST, 'todo.md'), 'utf8')
const queue = name => { try { return JSON.parse(fs.readFileSync(path.join(LIST, name), 'utf8')) } catch { return [] } }
const putQueue = (name, items) => fs.writeFileSync(path.join(LIST, name), JSON.stringify(items, null, 2))
const at = new Date().toISOString().slice(0, 19)
const addEntry = (id, title) => ({ id, by: 'amy@example.com', as: 'amy@example.com', at, title, bucket: 'Work', column: 'To do', due: '', refs: [] })
const tickEntry = (id, sub) => ({ id, sub, by: 'owner@example.com', as: 'owner@example.com', owner: true, at, note: '' })
/* Kept or landed: the request is in todo.md, or it still waits in its queue. */
const kept = (file, name, qid, landed) => landed.test(disk()) || queue(file).some(e => e.id === qid && !e.refused)
const tickedLine = sub => new RegExp('- \\[x\\] .*`id:' + sub + '`')

async function freshTab () {
  await evalJS(`(() => {
    state.locked = true;
    if (window.__realFetch) window.fetch = window.__realFetch;
    watchBusy = true;                           // the test drives the watcher itself
    lastSaveAt = Date.now() + 1e9;              // and every save
  })()`)
  await evalJS(`(async () => { state.locked = false; state.dirty = false; await loadFile(); })()`)
  await until(() => evalJS(`!!state.doc && !tickDraining && !addDraining`))
}

async function savedFileChecks () {
  if (!DATA) { check('the runner says where its throwaway list is (BOARD_DATA_ROOT)', false); return }

  /* Drained, then the tab is gone before it saved. */
  fs.writeFileSync(path.join(LIST, 'todo.md'), SAVED)
  putQueue('add-queue.json', [addEntry('sv0001', 'Kept through a lost tab')])
  putQueue('tick-queue.json', [tickEntry('st0001', 'q00001')])
  await freshTab()
  check('the tab drained both queues and has them unsaved',
    await until(() => evalJS(`state.dirty && !!taskByStableId('sv0001') && !!locateSub('q00001') && locateSub('q00001').step.done`)),
    await evalJS(`state.dirty + ' ' + !!taskByStableId('sv0001')`))
  await evalJS(`state.locked = true`)            // the tab is gone: nothing of it is ever saved
  await new Promise(r => setTimeout(r, 300))
  check('a task drained by a tab that never saved is in todo.md or still queued',
    kept('add-queue.json', 'add', 'sv0001', /Kept through a lost tab/), JSON.stringify(queue('add-queue.json')))
  check('and so is a tick',
    kept('tick-queue.json', 'tick', 'st0001', tickedLine('q00001')), JSON.stringify(queue('tick-queue.json')))

  /* The next tab applies them again, and its save clears them. */
  await freshTab()
  await until(() => evalJS(`state.dirty && !!taskByStableId('sv0001')`))
  await evalJS(`saveFile(false)`)
  check('the next tab\'s save writes them',
    /Kept through a lost tab/.test(disk()) && tickedLine('q00001').test(disk()), disk())
  check('and only then do they leave their queues',
    !queue('add-queue.json').length && !queue('tick-queue.json').length,
    JSON.stringify([queue('add-queue.json'), queue('tick-queue.json')]))

  /* Drained while the watcher was reading the file that somebody else moved. */
  fs.writeFileSync(path.join(LIST, 'todo.md'), SAVED)
  putQueue('add-queue.json', [])
  putQueue('tick-queue.json', [])
  await freshTab()
  putQueue('add-queue.json', [addEntry('sv0002', 'Kept through a watcher reload')])
  putQueue('tick-queue.json', [tickEntry('st0002', 'q00002')])
  fs.writeFileSync(path.join(LIST, 'todo.md'), SAVED.replace('**Other task**', '**Other task, renamed elsewhere**'))
  await evalJS(`(() => {
    const real = window.fetch;
    window.__held = null;
    let release;
    const gate = new Promise(r => (release = r));
    window.__release = release;
    window.fetch = (u, o) => {
      if (String(u).startsWith(FILE_URL + '?') && !(o && o.method && o.method !== 'GET')) {
        window.__held = true;
        return gate.then(() => real(u, o));
      }
      return real(u, o);
    };
    window.__watch = watchOnce();
  })()`)
  check('the watcher is reading the moved file', await until(() => evalJS(`window.__held === true`)))
  await evalJS(`drainTickQueue()`)
  check('a drain lands while it reads',
    await until(() => evalJS(`state.dirty && !!taskByStableId('sv0002') && !tickDraining && !addDraining`)))
  await evalJS(`(async () => { window.__release(); await window.__watch; })()`)
  await evalJS(`(async () => { if (hasOwnChanges()) await saveFile(false); state.locked = true; })()`)
  check('a task drained during a watcher reload is in todo.md or still queued',
    kept('add-queue.json', 'add', 'sv0002', /Kept through a watcher reload/), JSON.stringify(queue('add-queue.json')) + '\n' + disk())
  check('and so is a tick',
    kept('tick-queue.json', 'tick', 'st0002', tickedLine('q00002')), JSON.stringify(queue('tick-queue.json')) + '\n' + disk())
  check('and the watcher saved the tab\'s drain rather than reading the file over it',
    /Kept through a watcher reload/.test(disk()) && tickedLine('q00002').test(disk()) && !queue('add-queue.json').length, disk())
  check('and the other side\'s change is kept', /Other task, renamed elsewhere/.test(disk()), disk())
}

const all = `state.doc.buckets.flatMap(b => b.tiers.flatMap(x => x.tasks.map(t => ({ t, b: b.name, c: x.name }))))`
const posted = route => evalJS(`(window.__posted.filter(p => p.startsWith('POST ${route}')).pop() || '').split(' ').slice(2).join(' ')`)
const lineOf = sid => evalJS(`(() => { const f = ${all}.find(x => x.t.stableId === ${JSON.stringify(sid)}); return f ? [f.b, f.c, serializeTask(f.t)[0]] : null })()`)

try {
  for (let i = 0; i < 120 && !(await evalJS(`document.readyState === 'complete' && typeof state !== 'undefined' && !!state.doc`).catch(() => false)); i++) await new Promise(r => setTimeout(r, 250))
  await new Promise(r => setTimeout(r, 400))
  check('the board loaded', await evalJS(`typeof drainAddQueue === 'function' && typeof refsOf === 'function'`))

  /* ---- adds ---- */

  await drain([
    { id: 'nw0001', by: 'amy@example.com via routine:r1', as: 'amy@example.com', title: 'Call Acme back', bucket: 'work', column: 'Backlog', due: '2026-12-03', refs: ['binder:org/acme-studio', 'nonsense'] },
    { id: 'nw0002', by: 'agent:digest', as: 'agent:digest', title: 'Water the plants', bucket: 'Home', column: 'To do', due: '', refs: [] },
    { id: 'nw0003', by: 'amy@example.com', title: 'Into a gone bucket', bucket: 'Gone', column: 'To do' },
    { id: 'nw0004', by: 'amy@example.com', title: 'Into Doing', bucket: 'Work', column: 'Doing' },
    { id: 'bb0001', by: 'amy@example.com', title: 'Order badges', bucket: 'Work', column: 'To do' }
  ], [])
  check('a new task lands in the bucket and column asked for, written with its date, refs and id',
    JSON.stringify(await lineOf('nw0001')) === JSON.stringify(['Work', 'Backlog',
      '- [ ] **Call Acme back** [due:: 2026-12-03] [ref:: binder:org/acme-studio] `id:nw0001`']),
    JSON.stringify(await lineOf('nw0001')))
  check('a second one too, in another bucket',
    JSON.stringify(await lineOf('nw0002')) === JSON.stringify(['Home', 'To do', '- [ ] **Water the plants** `id:nw0002`']),
    JSON.stringify(await lineOf('nw0002')))
  check('a task the list already carries the id of is not added again',
    await evalJS(`${all}.filter(x => x.t.stableId === 'bb0001').length`) === 1)
  const addPost = JSON.parse(await posted('/add-queue.json') || '{}')
  const held = kind => evalJS(`(state.doc.queued || {})[${JSON.stringify(kind)}] || []`)
  check('what was added, or was there already, waits by id for the save that writes it',
    JSON.stringify(await held('add')) === JSON.stringify(['nw0001', 'nw0002', 'bb0001']) && addPost.done?.length === 0,
    JSON.stringify(await held('add')) + ' ' + JSON.stringify(addPost))
  check('what could not be added is sent back refused, with why',
    /no bucket called Gone/.test(addPost.refused?.nw0003) && /only the owner/.test(addPost.refused?.nw0004),
    JSON.stringify(addPost.refused))
  check('the tab has something to save and says so',
    await evalJS(`state.dirty === true`) && /2 tasks added through Offdesk/.test(await evalJS(`$('#status').textContent`)),
    await evalJS(`$('#status').textContent`))

  await drain([{ id: 'nw0001', by: 'amy@example.com', title: 'Call Acme back', bucket: 'Work', column: 'Backlog' }], [])
  check('the same entry drained again adds nothing (applied once)',
    await evalJS(`${all}.filter(x => x.t.stableId === 'nw0001').length`) === 1)
  check('and is only cleared', (await posted('/add-queue.json')) === '{"done":["nw0001"],"refused":{}}', await posted('/add-queue.json'))

  /* ---- ticks that say whose they are ---- */

  await drain([], [
    { id: 't1', sub: 's00001', by: 'amy@example.com via routine:r1', as: 'amy@example.com' },
    { id: 't2', sub: 's00002', by: 'amy@example.com', as: 'amy@example.com' },
    { id: 't3', sub: 's00003', by: 'agent:digest', as: 'agent:digest' },
    { id: 't4', sub: 's00004', by: 'owner@example.com', as: 'owner@example.com', owner: true },
    { id: 't5', sub: 's00005', by: 'amy@example.com', as: 'amy@example.com' }
  ])
  const subs = await evalJS(`(() => { const t = ${all}.find(x => x.t.stableId === 'aa0001').t; return splitBody(t).steps.map(s => s.done) })()`)
  check('a tick acting for the assignee is applied, by email or as agent:<name>, and the owner\'s through the PA on a sub-task with no assignee',
    JSON.stringify(subs) === '[true,false,true,true,false]', JSON.stringify(subs))
  check('one for someone else\'s sub-task, or for no one\'s without the owner\'s mark, is refused and cleared at once',
    (await posted('/tick-queue.json')) === '{"done":[],"refused":["t2","t5"]}' && /2 requests refused/.test(await evalJS(`$('#status').textContent`)),
    (await posted('/tick-queue.json')) + ' / ' + await evalJS(`$('#status').textContent`))
  check('and the applied ones wait for the save', JSON.stringify(await held('tick')) === '["t1","t3","t4"]', JSON.stringify(await held('tick')))

  /* ---- changes to a task already there, from a person's own PA or key ---- */

  const changes = [
    { id: 'ch0001', op: 'agenda', task: 'mm0001', topic: 'Buy milk', context: 'For the office.', by: 'amy@example.com', as: 'amy@example.com' },
    { id: 'ch0002', op: 'agenda', task: 'mm0001', topic: 'budget', remove: true, by: 'amy@example.com', as: 'amy@example.com' },
    { id: 'ch0003', op: 'note', task: 'mm0001', text: 'Room 2 this week.', by: 'amy@example.com', as: 'amy@example.com' },
    { id: 'sb0001', op: 'sub', task: 'mm0001', title: 'Book the room', to: 'rui@example.com', due: '2026-11-30', by: 'amy@example.com', as: 'amy@example.com' },
    { id: 'ch0004', op: 'sub_edit', sub: 's00002', task: 'aa0001', done: true, by: 'amy@example.com', as: 'amy@example.com' },
    { id: 'ch0005', op: 'edit', task: 'bb0001', title: 'Order the badges', due: '2026-12-05', impact: 'high', column: 'Doing', bucket: 'Work', by: 'amy@example.com', as: 'amy@example.com' },
    { id: 'ch0006', op: 'edit', task: 'cc0001', column: 'Done', bucket: 'Home', by: 'amy@example.com', as: 'amy@example.com' },
    { id: 'ch0007', op: 'delete', task: 'nw0002', by: 'amy@example.com', as: 'amy@example.com' },
    { id: 'ch0008', op: 'note', task: 'zz9999', text: 'Nowhere.', by: 'amy@example.com', as: 'amy@example.com' }
  ]
  await drain(changes, [])
  const body = sid => evalJS(`(() => { const f = ${all}.find(x => x.t.stableId === ${JSON.stringify(sid)}); return f ? f.t.body : null })()`)
  const weekly = await body('mm0001')
  check('a topic goes on the agenda with its context, and one taken off goes with its own',
    JSON.stringify(weekly.slice(0, 3)) === JSON.stringify(['  - Agenda:', '    - Buy milk', '      - For the office.']),
    JSON.stringify(weekly))
  check('a note goes before the sub-tasks', weekly[3] === '  - Room 2 this week.', JSON.stringify(weekly))
  check('a new sub-task goes last, with its date, who it is with and the entry\'s id',
    weekly[weekly.length - 1] === '  - [ ] Book the room [due:: 2026-11-30] [to:: rui@example.com] `id:sb0001`', JSON.stringify(weekly))
  const deck = await evalJS(`(() => { const t = ${all}.find(x => x.t.stableId === 'aa0001').t; return splitBody(t).steps.map(s => s.done) })()`)
  check('anyone\'s sub-task is ticked', deck[1] === true, JSON.stringify(deck))
  check('an edit changes the fields and moves the task, into Doing too',
    JSON.stringify(await lineOf('bb0001')) === JSON.stringify(['Work', 'Doing', '- [ ] **Order the badges** [impact:: high] [due:: 2026-12-05] `id:bb0001`']),
    JSON.stringify(await lineOf('bb0001')))
  const shelf = await lineOf('cc0001')
  check('moved into Done is ticked', shelf && shelf[1] === 'Done' && /^- \[x\]/.test(shelf[2]), JSON.stringify(shelf))
  check('a deleted task is gone', (await lineOf('nw0002')) === null)
  const changePost = JSON.parse(await posted('/add-queue.json') || '{}')
  const heldChanges = (await held('add')).filter(i => changes.some(c => c.id === i))
  check('every change waits for the save, and one for a task not there is refused with why',
    heldChanges.length === 8 && changePost.done?.length === 0 && /no task with id zz9999/.test(changePost.refused?.ch0008 || ''),
    JSON.stringify(heldChanges) + ' ' + JSON.stringify(changePost))
  check('the tab says what it made', /8 changes made through Offdesk/.test(await evalJS(`$('#status').textContent`)),
    await evalJS(`$('#status').textContent`))
  await drain(changes.slice(0, 4), [])
  const again = await body('mm0001')
  check('the same changes drained again write nothing twice', JSON.stringify(again) === JSON.stringify(weekly), JSON.stringify(again))

  /* ---- Cancelled: an edit into it ticks the task dated today, out of it unticks ---- */

  const todayIs = await evalJS(`ymd(today())`)
  await evalJS(`(() => { const f = taskByStableId('cc0001'); f.task.doneOn = '2026-11-01'; })()`)
  await drain([
    { id: 'cx0001', op: 'edit', task: 'mm0001', column: 'Cancelled', by: 'amy@example.com', as: 'amy@example.com' },
    { id: 'cx0002', op: 'edit', task: 'cc0001', column: 'cancelled', bucket: 'Home', by: 'amy@example.com', as: 'amy@example.com' },
    { id: 'nw0009', by: 'amy@example.com', title: 'Straight into Cancelled', bucket: 'Work', column: 'Cancelled' }
  ], [])
  const dropped = await lineOf('mm0001')
  check('an edit into Cancelled ticks the task, dated today, under a Cancelled heading the bucket did not have',
    dropped && dropped[0] === 'Work' && dropped[1] === 'Cancelled' && /^- \[x\]/.test(dropped[2]) &&
      dropped[2].includes('`done:' + todayIs + '`'), JSON.stringify(dropped))
  check('the heading is the first in the bucket, so the board draws it right of Done',
    await evalJS(`state.doc.buckets[0].tiers[0].name`) === 'Cancelled' &&
      JSON.stringify((await evalJS(`boardColumns()`)).slice(-2)) === '["Done","Cancelled"]',
    JSON.stringify(await evalJS(`boardColumns()`)))
  check('and its open sub-task is ticked with it',
    await evalJS(`splitBody(taskByStableId('mm0001').task).steps.every(s => s.done)`))
  const fromDone = await lineOf('cc0001')
  check('one already ticked in Done moves into Cancelled and is dated today, the day it was decided against',
    fromDone && fromDone[1] === 'Cancelled' && fromDone[2].includes('`done:' + todayIs + '`'), JSON.stringify(fromDone))
  const cancelPost = JSON.parse(await posted('/add-queue.json') || '{}')
  check('a new task cannot go straight into Cancelled',
    /only the owner puts a task in Cancelled/.test(cancelPost.refused?.nw0009 || ''), JSON.stringify(cancelPost))
  check('Cancelled tasks do not count as finished work',
    await evalJS(`${all}.filter(x => x.t.done && countsAsFinished(x.t, x.c)).every(x => x.c !== 'Cancelled')`) &&
      await evalJS(`${all}.filter(x => x.c === 'Cancelled').length`) === 2)
  await drain([{ id: 'cx0003', op: 'edit', task: 'mm0001', column: 'To do', by: 'amy@example.com', as: 'amy@example.com' }], [])
  const back = await lineOf('mm0001')
  check('an edit out of Cancelled unticks it, the same as dragging it out',
    back && back[1] === 'To do' && /^- \[ \]/.test(back[2]) && !back[2].includes('`done:'), JSON.stringify(back))

  /* ---- the chips ---- */

  const chips = await evalJS(`(() => {
    state.view = 'board';
    renderView();
    const card = document.querySelector('#board .tenon-card[data-id="' + ${all}.find(x => x.t.stableId === 'aa0001').t.id + '"]');
    return [...(card ? card.querySelectorAll('a.tenon-pill') : [])].map(a => [a.textContent, a.getAttribute('href'), a.getAttribute('title')]);
  })()`)
  check('the lead is still its own chip, to Binder', chips.some(c => c[0] === 'acme-studio' && c[1] === 'https://binder.example.com/o/acme-studio'), JSON.stringify(chips))
  check('each ref is a chip with the module\'s name and the id, opening it through the core',
    chips.some(c => c[0] === 'Binder beta-co' && c[1] === 'https://os.example.com/api/refs/open?ref=binder%3Aorg%2Fbeta-co' && c[2] === 'Linked: binder:org/beta-co') &&
    chips.some(c => c[0] === 'Calls x-1' && c[1] === 'https://os.example.com/api/refs/open?ref=calls%3Acall%2Fx-1'),
    JSON.stringify(chips))

  check('nothing reached todo.md', await evalJS(`window.__posted.every(p => /^POST \\/(add|tick)-queue\\.json/.test(p))`), await evalJS(`window.__posted.join(' | ')`))

  /* ---- through to the saved file ----
     The runner's own throwaway list, read and saved for real. An entry may
     leave a queue only once a save holding it has landed, so however the tab
     loses its document first, each request ends in todo.md or still in its
     queue. */

  await savedFileChecks()
} finally {
  ws.close()
  chrome.kill()
}

const failed = checks.filter(c => !c).length
console.log(failed ? `\n${failed} failed` : `\nall ${checks.length} checks passed`)
process.exit(failed ? 1 : 0)
