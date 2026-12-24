#!/usr/bin/env node
/* Overview — the seven columns `renderSections('overview')` draws.
 *
 *   python3 kanban/server.py &          # or BOARD_PORT=... at one already up
 *   node kanban/test_overview.mjs
 *
 * Written 14 Sep 2026, alongside the port of the view's own shell — the split
 * grid and the Column wrappers — to kanban/ui/SectionsView.tsx. What each
 * section actually decides to show (byPriority, capCards, the Quick wins
 * groups) is untouched by that port and stays covered by inspection rather
 * than by this suite; what this suite pins is the shell: the titles and
 * hints, the count beside each, the split grid's track count, and — the one
 * real risk the port carries — that capMsgCards() still measures the real,
 * painted DOM rather than racing React's own schedule. mountFlushed() (see
 * kanban/ui/index.ts) is what that risk turns on, so the check below reads the
 * .capped class in the same synchronous pass as the render call, with no
 * setTimeout to paper over a race if one existed.
 *
 * Five columns until 19 Sep 2026, then seven, then three when Context and
 * Delegate to Claude went and Reports became a tab. Four now: Tasks finished
 * is back, and Written reports stays on the Reports tab. Since 24 Dec 2026
 * This week leads at twice a reference panel's width and Tasks finished ends
 * the row. Since 23 Dec 2026 they are panels of one
 * grid in a sheet, under a row of figures, in Binder's Overview look. What
 * they hold is kanban/test_reports.mjs's; what this suite adds about them is
 * that they are there, that they fold like the rest, and that the row's tracks
 * counted them.
 */
import { spawn } from 'node:child_process'
import { CHROME_BIN } from './test_browser.mjs'

const PORT = Number(process.env.CDP_PORT) || 9458
const BOARD = process.env.BOARD_PORT || 8765
if (!process.env.BOARD_PORT) console.error('Note: this runs against the live board on 8765. For a throwaway copy: scripts/test-board.sh test_overview.mjs')
const checks = []
const check = (name, pass, detail = '') => {
  checks.push(pass)
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`)
}

const chrome = spawn(CHROME_BIN, [
  '--headless=new', '--mute-audio', `--remote-debugging-port=${PORT}`, '--no-first-run',
  `--user-data-dir=${process.env.CHROME_PROFILE || '/tmp/todo-overview-test-profile'}`, '--window-size=1400,1000',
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

// LOCK FIRST, then the fixture. Nothing below can write anything.
await evalJS(`(() => {
  state.locked = true; state.lockedLabel = 'test';
  const real = window.fetch;
  window.__blocked = [];
  window.fetch = (u, o) => {
    const m = (o && o.method) || 'GET';
    if (m !== 'GET') { window.__blocked.push(m + ' ' + u); return Promise.resolve(new Response('{}', { status: 200 })) }
    /* The plans folder is real and private, so the orphan-plan line is fed from here. */
    if (String(u).startsWith('/plans.json')) return Promise.resolve(new Response(JSON.stringify({ plans: window.__plans || [] }), { status: 200 }))
    return real(u, o);
  };

  /* One task per section, so a failure names the section rather than a card.
     The message on the quick win is long enough to overrun the four-line clamp
     .ref .msg carries (see board.css), which is what proves capMsgCards() ran
     against real layout rather than an unpainted node. */
  const longMessage = Array(12).fill('This is one long suggested message, written to run well past the four lines the card clamps to before anything trims it.').join(' ');
  load([
    '# To-do', '', '## 1. Tasks', '',
    '### To do', '',
    '- [ ] Ship the redesign \`id:ov0001\` [bucket:: People] [impact:: high] [effort:: L]',
    '- [ ] Standup notes \`id:ov0002\` [bucket:: People] [impact:: med] [effort:: S] \`week\`',
    '- [ ] Reply to Sam \`id:ov0003\` [bucket:: People] [impact:: med] [effort:: S]',
    '  - Suggested message: "' + longMessage + '"',
    '- [ ] Export the report \`id:ov0004\` [bucket:: People] [impact:: high] [effort:: M] [to:: Implement agent] \`rank:1\`',
    '',
    '## Context', '',
    '- The team runs a fortnightly retro.',
    ''
  ].join('\\n'), 'demo.md', {});
  state.locked = true;
})()`)
check('the tab is locked', await evalJS(`state.locked === true`))

/* No setTimeout before this read — mountFlushed() is what makes that safe,
   and the point of the check is that it stays safe. */
await evalJS(`state.view = 'overview'; renderView()`)

/* ---- the shell: Tasks finished, then three columns, in reading order ---- */

check('the four panels are drawn, This week first and Tasks finished last', await evalJS(`
  [...document.querySelectorAll('.tenon-board .tenon-column h3')].map(h => h.textContent).join('|')
`) === 'This week|Quick wins|Big rocks|Tasks finished',
  await evalJS(`[...document.querySelectorAll('.tenon-board .tenon-column h3')].map(h => h.textContent).join('|')`))

/* Since 23 Dec 2026 the row is one grid of four panels in Overview's sheet,
   under a row of figures, as Binder's Overview is. It was Tenon's fill board,
   four flex columns sharing the width by their grow. */
await evalJS(`window.__cols = () => [...document.querySelectorAll('.tenon-board > .tenon-column')]`)
check('the row is one grid of four panels, in the sheet under the figures', await evalJS(`(() => {
  const row = document.querySelector('.tenon-board'), sheet = row?.closest('[data-sheet]');
  const figs = sheet?.querySelector('[aria-label="Figures"]');
  return __cols().length === 4 && getComputedStyle(row).display === 'grid' && !!figs &&
    figs.compareDocumentPosition(row) === Node.DOCUMENT_POSITION_FOLLOWING;
})()`))
check('the figures are the four the panels do not show', await evalJS(`
  [...document.querySelectorAll('[aria-label="Figures"] [data-slot="stat"]')].map(s => s.firstElementChild.textContent).join('|')
`) === 'Late|Due in 7 days|Waiting|Doing now', await evalJS(`
  [...document.querySelectorAll('[aria-label="Figures"] [data-slot="stat"]')].map(s => s.firstElementChild.textContent).join('|')`))
check('and This week takes two of the first row\'s four tracks at desktop width', await evalJS(`(() => {
  const row = document.querySelector('.tenon-board');
  return getComputedStyle(row).gridTemplateColumns.split(' ').length + '/' +
    __cols().map(c => getComputedStyle(c).gridColumnEnd).join(',');
})()`) === '4/span 2,auto,auto,auto', await evalJS(`(() => {
  const row = document.querySelector('.tenon-board');
  return getComputedStyle(row).gridTemplateColumns + ' / ' + __cols().map(c => getComputedStyle(c).gridColumnEnd).join(',');
})()`))
/* Tiago, 23 Dec 2026: a grid with no space between its cards, as the rest. In
   the OFFDESK theme, the one this page opens in, the panels' shared edge is
   the row's 1px gap over the line colour. */
check('in the OFFDESK theme the panels share one hairline: a 1px gap and no edge of their own', await evalJS(`(() => {
  const row = document.querySelector('.tenon-board'), cs = getComputedStyle(row);
  return document.documentElement.classList.contains('theme-offdesk') && cs.columnGap === '1px' && cs.rowGap === '1px' &&
    __cols().every(c => getComputedStyle(c).boxShadow === 'none');
})()`), await evalJS(`(() => { const cs = getComputedStyle(document.querySelector('.tenon-board'));
  return document.documentElement.className + ' / ' + cs.columnGap + ' / ' + __cols().map(c => getComputedStyle(c).boxShadow).join(' | ') })()`))

/* Context lives on the Memory page and Delegate to Claude is not drawn. */
check('Overview has no Context column and no Delegate to Claude panel', await evalJS(`
  !/Context|Delegate to Claude/.test([...document.querySelectorAll('#lists h3')].map(h => h.textContent).join('|')) &&
  !document.querySelector('#lists .ctxgroup, #lists .ref.ctx')
`))
check('Written reports is not here, it has the Reports page', await evalJS(`
  !/Written reports/.test(document.querySelector('#lists').textContent)
`))

/* Two reference panels and the gap between them, so the wide panel lines up
   with the pair beside it. Since 24 Dec 2026 the pair is Quick wins and Big
   rocks, and Tasks finished has the row under it to itself. */
check('This week is exactly two reference panels and the gap between them wide', await evalJS(`
  (() => { const w = __cols().map(c => c.getBoundingClientRect().width);
    const gap = parseFloat(getComputedStyle(document.querySelector('.tenon-board')).columnGap);
    return Math.abs(w[0] - (2 * w[1] + gap)) < 1 && Math.abs(w[1] - w[2]) < 1 && w[1] > 200 })()
`), await evalJS(`__cols().map(c => c.getBoundingClientRect().width.toFixed(1)).join(',')`))
check('Tasks finished has its own row under the other three, the width of the sheet', await evalJS(`(() => {
  const c = __cols(), rows = [...document.querySelectorAll('.tenon-board')];
  const last = c[3].getBoundingClientRect(), first = rows[0].getBoundingClientRect();
  return rows.length === 2 && rows[1].contains(c[3]) && rows[0].contains(c[2]) &&
    last.top >= first.bottom - 1 && Math.abs(last.width - first.width) < 1;
})()`), await evalJS(`__cols().map(c => JSON.stringify(c.getBoundingClientRect())).join(' ')`))
check('the two rows share one hairline between them, as the figures and the first row do', await evalJS(`(() => {
  const stack = document.querySelector('[data-sheet-stack]');
  const rows = [...stack.children];
  return rows.length === 3 && getComputedStyle(rows[2]).borderTopWidth === '1px' && getComputedStyle(stack).rowGap === '0px';
})()`), await evalJS(`[...document.querySelector('[data-sheet-stack]').children].map(r => getComputedStyle(r).borderTopWidth).join()`))
check('its three reports sit side by side in it: By bucket, Weekly pace, Recent accomplishments', await evalJS(`(() => {
  const b = [...document.querySelectorAll('#countedOut > .repblock')].map(x => x.getBoundingClientRect());
  return b.length === 3 && Math.abs(b[0].top - b[1].top) < 1 && Math.abs(b[1].top - b[2].top) < 1 &&
    b[0].right <= b[1].left + 1 && b[1].right <= b[2].left + 1;
})()`), await evalJS(`[...document.querySelectorAll('#countedOut > .repblock')].map(x => JSON.stringify(x.getBoundingClientRect())).join(' ')`))

check('a hint with a tag in it renders the tag as code, not literal backticks', await evalJS(`
  document.querySelector('.tenon-board .tenon-column:nth-child(1) .tenon-column__desc code')?.textContent
`) === 'week', await evalJS(`document.querySelector('.tenon-board .tenon-column:nth-child(1) .tenon-column__desc')?.innerHTML`))

/* ---- each section counts what it holds ---- */

const countOf = title => evalJS(`(() => {
  const h = [...document.querySelectorAll('.tenon-board .tenon-column h3')].find(h => h.textContent === ${JSON.stringify(title)});
  return h?.closest('.tenon-column')?.querySelector('.tenon-column__head-end .tenon-column__count')?.textContent;
})()`)

check('Big rocks counts the one L task', await countOf('Big rocks') === '1')
check('This week counts the one week-tagged task', await countOf('This week') === '1')
/* The S task with nobody named is the owner's, so it counts beside the message task.
   Until 21 Sep 2026 an untagged task was skipped for having no `ai:`. */
check('Quick wins counts the message task and the small one', await countOf('Quick wins') === '2')

/* ---- the four figures: late, due in 7 days, waiting, doing now ---- */

/* Dates are written relative to today, since the figures count from it. The
   late sub-step, the done task and the day-8 task are the ones that must not
   count. The fixture is put back for what follows. */
await evalJS(`(() => {
  const ymd = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  load([
    '# To-do', '', '## 1. Tasks', '',
    '### To do', '',
    '- [ ] Late one \`id:fg0001\` [bucket:: People] [due:: ' + ymd(-3) + ']',
    '- [ ] Due today \`id:fg0002\` [bucket:: People] [due:: ' + ymd(0) + ']',
    '- [ ] Due on day seven \`id:fg0003\` [bucket:: People] [due:: ' + ymd(7) + ']',
    '- [ ] Due on day eight \`id:fg0004\` [bucket:: People] [due:: ' + ymd(8) + ']',
    '- [ ] Held by the late one \`id:fg0005\` \`blocked-by:late-one\` [bucket:: People]',
    '- [ ] Parent of a late step \`id:fg0006\` [bucket:: People]',
    '  - [ ] Late step [due:: ' + ymd(-2) + ']',
    '- [x] Done and late \`id:fg0007\` [bucket:: People] [due:: ' + ymd(-5) + ']',
    '',
    '### Doing', '',
    '- [ ] In hand \`id:fg0008\` [bucket:: People] [due:: ' + ymd(-1) + ']',
    '',
    '### Reviewing', '',
    '- [ ] With Sam \`id:fg0009\` [bucket:: People]',
    ''
  ].join('\\n'), 'demo.md', {});
  state.locked = true; state.view = 'overview'; renderView();
})()`)
check('Late counts open tasks past their date, and not a step, a done task or one due today',
  await evalJS(`overviewFigures(allItems()).late`) === 2, await evalJS(`JSON.stringify(overviewFigures(allItems()))`))
check('Due in 7 days runs from today to the seventh day, and leaves out day eight',
  await evalJS(`overviewFigures(allItems()).soon`) === 2)
check('Waiting counts Reviewing and a task held by an open blocker',
  await evalJS(`overviewFigures(allItems()).waiting`) === 2)
check('Doing now counts the Doing column', await evalJS(`overviewFigures(allItems()).doing`) === 1)
check('the figures on the page show the same four numbers, plain (no filter exists for them)', await evalJS(`
  [...document.querySelectorAll('[aria-label="Figures"] [data-slot="stat"]')].map(s => s.children[1].textContent).join('|')
`) === '2|2|2|1' && await evalJS(`
  !document.querySelector('[aria-label="Figures"] [data-slot="stat"] :is(a, button), [aria-label="Figures"] [data-slot="stat"][role="button"]')`))
await evalJS(`(() => {
  const longMessage = Array(12).fill('This is one long suggested message, written to run well past the four lines the card clamps to before anything trims it.').join(' ');
  load([
    '# To-do', '', '## 1. Tasks', '',
    '### To do', '',
    '- [ ] Ship the redesign \`id:ov0001\` [bucket:: People] [impact:: high] [effort:: L]',
    '- [ ] Standup notes \`id:ov0002\` [bucket:: People] [impact:: med] [effort:: S] \`week\`',
    '- [ ] Reply to Sam \`id:ov0003\` [bucket:: People] [impact:: med] [effort:: S]',
    '  - Suggested message: "' + longMessage + '"',
    '- [ ] Export the report \`id:ov0004\` [bucket:: People] [impact:: high] [effort:: M] [to:: Implement agent] \`rank:1\`',
    '',
    '## Context', '',
    '- The team runs a fortnightly retro.',
    ''
  ].join('\\n'), 'demo.md', {});
  state.locked = true; state.view = 'overview'; renderView();
})()`)

/* ---- Tasks finished, the lead column of the row ---- */

check('Tasks finished carries the window picker first in its body', await evalJS(`(() => {
  const c = [...document.querySelectorAll('.tenon-board .tenon-column')].find(c => c.querySelector('h3')?.textContent === 'Tasks finished');
  const body = c?.querySelector('.tenon-column__body');
  return !!body && body.querySelector('#reportWindow') !== null && !c.querySelector('summary #reportWindow') &&
    body.querySelector('#reportWindow').closest('.repwindow') === body.querySelector('.repwindow') &&
    body.querySelector('.repwindow').compareDocumentPosition(body.querySelector('#countedOut')) & Node.DOCUMENT_POSITION_FOLLOWING;
})()`))
/* The report columns carry `.reportsview`, which styles the folds inside the
   Completed report — and those rules caught the column's own head the moment
   the column became a <details> with a <summary> for one: 12.5px type and a
   second chevron on a line of its own. They are scoped under `.tenon-column__body` now,
   so the head is the same object as any other column's. */
check('and its head is drawn exactly like a reference column\'s', await evalJS(`(() => {
  const at = t => [...document.querySelectorAll('.tenon-board .tenon-column')].find(c => c.querySelector('h3')?.textContent === t);
  const shape = el => { const s = el.querySelector('.tenon-column__head'), cs = getComputedStyle(s);
    return [cs.fontSize, cs.padding, getComputedStyle(s, '::before').content,
            s.querySelectorAll('.tenon-column__chevron').length].join('/') };
  return shape(at('Tasks finished')) === shape(at('Big rocks')) ? 'same' : shape(at('Tasks finished')) + ' vs ' + shape(at('Big rocks'));
})()`) === 'same', await evalJS(`(() => {
  const at = t => [...document.querySelectorAll('.tenon-board .tenon-column')].find(c => c.querySelector('h3')?.textContent === t);
  const s = at('Tasks finished').querySelector('.tenon-column__head'), cs = getComputedStyle(s);
  return cs.fontSize + '/' + getComputedStyle(s, '::before').content;
})()`))

/* The head, used the way every other column on this row uses it: a count of
   the thing the column holds, and one line saying what that is. */
check('and a count and a description, like every other column here', await evalJS(`(() => {
  const c = [...document.querySelectorAll('.tenon-board .tenon-column')].find(c => c.querySelector('h3')?.textContent === 'Tasks finished');
  return c.querySelector('.tenon-column__head-end .tenon-column__count')?.textContent + '|' +
    (c.querySelector('.tenon-column__desc')?.textContent || '').slice(0, 24);
})()`) === '0|Everything ticked off in', await evalJS(`(() => {
  const c = [...document.querySelectorAll('.tenon-board .tenon-column')].find(c => c.querySelector('h3')?.textContent === 'Tasks finished');
  return c.querySelector('.tenon-column__head-end .tenon-column__count')?.textContent + '|' + c.querySelector('.tenon-column__desc')?.textContent;
})()`))
/* Reports tab hidden (e6f23f5); page not reachable, tests removed until it returns. */
await evalJS(`state.view = 'overview'; renderView()`)

/* ---- capMsgCards() against real, painted layout ---- */

check('the long message is clamped and marked capped by measuring the real box, not guessed', await evalJS(`(() => {
  const msg = document.querySelector('.ref .msg');
  if (!msg) return false;
  return msg.classList.contains('capped') && msg.scrollHeight > msg.clientHeight;
})()`))

/* ---- no column on Overview folds ---- */

check('no Overview column is a <details> or carries a chevron', await evalJS(`
  [...document.querySelectorAll('.tenon-board .tenon-column')].length >= 4 &&
  [...document.querySelectorAll('.tenon-board .tenon-column')].every(c => c.tagName !== 'DETAILS' && !c.querySelector('.tenon-column__chevron'))
`))

/* ---- Quick wins' own sort control ---- */

check('Quick wins carries its own sort toggle, not the board\'s', await evalJS(`
  !!document.querySelector('.tenon-board .tenon-column:nth-child(2) [data-quicksort]')
`))

/* ---- the cards: Tenon's Card, with the attributes the delegated listener reads ---- */

/* A reference card is Tenon's Card with the board's `ref` class kept on it. Its
   tick box and its Dismiss and Not this week button are Card's own (onDoneChange,
   onDismiss), calling refActions in 25-archiving.js. Its title is still an
   attribute, read by the one listener on #lists. */
/* The file's own \`id:\` tokens are not honoured at load, so a card is found by
   its title rather than by an id the fixture wrote. */
await evalJS(`window.__ref = t => [...document.querySelectorAll('.tenon-board article.ref')]
  .find(a => a.querySelector('.reftitle')?.textContent === t)`)
check('a reference card is a Tenon card that keeps the ref class', await evalJS(`
  !!document.querySelector('.tenon-board article.tenon-card.ref[style*="--bc"]')
`))
check('its tick box is Tenon\'s checkbox, unticked', await evalJS(`(() => {
  const b = __ref('Ship the redesign')?.querySelector('input.tenon-card__tick');
  return !!b && b.type === 'checkbox' && b.checked === false && b.getAttribute('aria-label') === 'Mark as done';
})()`))
check('its title opens the task', await evalJS(`
  !!__ref('Ship the redesign')?.querySelector('.reftitle[data-open]')
`))
check('where it lives is spelled out above the title, the bucket then the column', await evalJS(`(() => {
  const c = __ref('Ship the redesign'), w = c.querySelector('.refwhere');
  return w.textContent.replace(/\\s*·\\s*/, ' · ') === 'Tasks · To do' && w.dataset.slot === 'item-card-eyebrow' && c.firstElementChild === w &&
    !!(w.compareDocumentPosition(c.querySelector('.reftitle')) & Node.DOCUMENT_POSITION_FOLLOWING);
})()`), await evalJS(`__ref('Ship the redesign').querySelector('.refwhere').outerHTML`))
/* 24 Dec 2026: the pair is the board card's own (theme/board-looks.css): a dot in the bucket's colour before its name,
   or in the stripe version no dot and the card's stripe instead. */
check('its bucket is drawn as a board card draws it: a 7px dot in the bucket colour and a semibold name, in the dot version', await evalJS(`(() => {
  document.documentElement.dataset.cardmark = 'dot';
  const c = __ref('Ship the redesign'), b = c.querySelector('.refwhere .bucket');
  const d = getComputedStyle(b, '::before');
  return d.content !== 'none' && parseFloat(d.width) === 7 && d.borderRadius.indexOf('50%') === 0 &&
    d.backgroundColor === getComputedStyle(b).color && getComputedStyle(b).fontWeight === '600' &&
    getComputedStyle(c, '::before').content === 'none';
})()`))
check('and in the stripe version, no dot and the stripe down the card', await evalJS(`(() => {
  document.documentElement.dataset.cardmark = 'stripe';
  const c = __ref('Ship the redesign'), b = c.querySelector('.refwhere .bucket');
  const ok = getComputedStyle(b, '::before').content === 'none' && getComputedStyle(c, '::before').content !== 'none';
  document.documentElement.dataset.cardmark = 'dot';
  return ok;
})()`))
check('This week offers Not this week', await evalJS(`
  __ref('Standup notes')?.querySelector('.tenon-card__dismiss')?.textContent
`) === 'Not this week')
await evalJS(`window.__quickDismiss = () => [...document.querySelectorAll('.tenon-board .tenon-card__dismiss')]
  .find(b => b.textContent === 'Dismiss')`)
check('Quick wins offers Dismiss, and says what was left out', await evalJS(`
  !!__quickDismiss() && !!document.querySelector('.tenon-board .refheld, .tenon-board .refgroup')
`))

/* Dismissing is a preference about the list, kept in localStorage, and the
   note that says so carries the way back. Both go through the delegated
   listener, and the suite puts it back so it leaves no mark. */
await evalJS(`__quickDismiss().click()`)
await new Promise(r => setTimeout(r, 150))
check('Dismiss takes the card out and says how many are dismissed', await evalJS(`
  /^1 dismissed\\./.test(document.querySelector('.tenon-board .refmore')?.textContent || '') &&
  !!document.querySelector('.tenon-board [data-quickrestore]')
`))
await evalJS(`document.querySelector('.tenon-board [data-quickrestore]').click()`)
await new Promise(r => setTimeout(r, 150))
check('and Show them again puts it back', await evalJS(`
  !document.querySelector('.tenon-board [data-quickrestore]') && !!__quickDismiss()
`))
/* This tab is locked, so a tick reaches setDone() and writes nothing: the card
   stays open and unticked, which is also what a controlled box does when the
   write is refused. */
await evalJS(`__ref('Ship the redesign').querySelector('input.tenon-card__tick').click()`)
await new Promise(r => setTimeout(r, 150))
check('ticking a card on a locked tab changes nothing', await evalJS(`
  allItems().find(i => i.title === 'Ship the redesign')?.done === false &&
  __ref('Ship the redesign')?.querySelector('input.tenon-card__tick')?.checked === false
`))
/* Unlocked for a moment, the tick is a real write: the card goes ticked and
   struck through, and its task is done. Fetch is still the stub above, so
   the save the write queues goes nowhere. The tab is locked again straight after. */
await evalJS(`state.locked = false`)
await evalJS(`__ref('Ship the redesign').querySelector('input.tenon-card__tick').click()`)
await new Promise(r => setTimeout(r, 150))
check('ticking a card on an open tab marks its task done', await evalJS(`
  allItems().find(i => i.title === 'Ship the redesign')?.done === true
`))
await evalJS(`(() => { setDone(allItems().find(i => i.title === 'Ship the redesign').task, false); state.locked = true; renderView(); })()`)
/* A sub-step is a card of its own, and its line is what the tick and Not this
   week send back. Line zero is a real line, so it must not be dropped as empty. */
await evalJS(`(() => {
  load([
    '# To-do', '', '## 1. Tasks', '', '### To do', '',
    '- [ ] Parent \`id:ov0010\` [bucket:: People]',
    '  - [ ] Step one \`week\`',
    ''
  ].join('\\n'), 'demo.md', {});
  state.locked = true;
  state.view = 'overview'; renderView();
})()`)
check('a sub-step card sends its line, zero included, from the tick and Not this week', await evalJS(`(() => {
  const seen = [], real = { tick: refActions.tick, unweek: refActions.unweek };
  refActions.tick = (id, sub) => seen.push('tick:' + sub);
  refActions.unweek = (id, sub) => seen.push('unweek:' + sub);
  const card = __ref('Step one');
  card.querySelector('input.tenon-card__tick').click();
  card.querySelector('.tenon-card__dismiss').click();
  Object.assign(refActions, real);
  return seen.join(',');
})()`) === 'tick:0,unweek:0', await evalJS(`__ref('Step one')?.outerHTML.slice(0, 300)`))

/* ---- delegation still opens a card from a React-rendered section ---- */

await evalJS(`document.querySelector('.tenon-board [data-open]').click()`)
await new Promise(r => setTimeout(r, 400))
check('clicking a card opens it, the same #lists delegation every other view uses', await evalJS(`
  !!document.querySelector('#drawer:not(.hidden)')
`))
await evalJS(`closeDrawer()`)

/* ---- the bucket tabs narrow every panel, chart and figure ---- */

/* Two buckets, each with a late task, a Doing task, a task this week, a big
   rock and two things finished. Tasks finished (its by-bucket rows, weekly pace
   and recent list) read their own copy of the list, which is where the filter
   leaked until 24 Dec 2026. */
await evalJS(`(() => {
  const ymd = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const lines = ['# To-do', ''];
  ['Alpha', 'Beta'].forEach((b, i) => {
    const k = i + 1;
    lines.push('## ' + k + '. ' + b, '', '### To do', '');
    lines.push('- [ ] ' + b + ' late \`id:bf' + k + '01\` [due:: ' + ymd(-3) + ']');
    lines.push('- [ ] ' + b + ' week \`id:bf' + k + '02\` [impact:: med] [effort:: S] \`week\`');
    lines.push('- [ ] ' + b + ' rock \`id:bf' + k + '03\` [impact:: high] [effort:: L]');
    lines.push('- [x] ' + b + ' finished one \`id:bf' + k + '04\` [effort:: S] \`done:' + ymd(-1) + '\`');
    lines.push('- [x] ' + b + ' finished two \`id:bf' + k + '05\` [effort:: M] \`done:' + ymd(-8) + '\`');
    lines.push('', '### Doing', '', '- [ ] ' + b + ' in hand \`id:bf' + k + '06\`', '');
  });
  load(lines.join('\\n'), 'demo.md', {});
  state.locked = true; state.view = 'overview'; state.bucketFilter = new Set(['Alpha']); renderView();
})()`)
const onlyAlpha = await evalJS(`(() => {
  const text = document.querySelector('.tenon-board')?.innerText || '';
  const trend = buildWeeklyTrend();
  return JSON.stringify({
    beta: /Beta/.test(document.querySelector('#lists').innerText),
    alpha: /Alpha/.test(document.querySelector('#lists').innerText),
    finished: completedRecently().map(it => it.bucketName).filter((v, i, a) => a.indexOf(v) === i),
    rows: buildCompletedByCategory().rows ? buildCompletedByCategory().rows.map(r => r.name) : 'no rows',
    recent: buildRecentAccomplishments().rows.length,
    series: trend.series.map(s => s.name),
    figures: Object.values(overviewFigures(allItems().filter(i => i.bucket === 'Alpha'))).join(','),
    shown: [...document.querySelectorAll('[aria-label="Figures"] [data-slot="stat"]')].map(s => s.children[1].textContent).join(','),
  });
})()`)
const A = JSON.parse(onlyAlpha)
check('with one bucket on, nothing on Overview names the other one', A.alpha === true && A.beta === false, onlyAlpha)
check('Tasks finished counts only that bucket: its rows, its recent list and its weekly series',
  JSON.stringify(A.finished) === '["Alpha"]' && A.rows !== 'no rows' && JSON.stringify(A.rows) === '["Alpha"]' && A.recent === 2 && JSON.stringify(A.series) === '["Alpha"]', onlyAlpha)
check('the four figures on the page are that bucket\'s own', A.shown === A.figures, onlyAlpha)
await evalJS(`state.bucketFilter = new Set(); renderView()`)
check('with every bucket on again, both are back in the panels and the chart',
  await evalJS(`/Beta/.test(document.querySelector('#lists').innerText) && buildWeeklyTrend().series.map(s => s.name).join() === 'Alpha,Beta'`))
await evalJS(`state.bucketFilter = new Set(['Alpha']); renderView()`)

/* ---- nothing tagged week: the panel gives up its track ---- */

await evalJS(`(() => {
  load([
    '# To-do', '', '## 1. Tasks', '',
    '### To do', '',
    '- [ ] Ship the redesign \`id:nw0001\` [impact:: high] [effort:: L]',
    '- [ ] Reply to Sam \`id:nw0002\` [impact:: med] [effort:: S]',
    ''
  ].join('\\n'), 'demo.md', {});
  state.locked = true; state.view = 'overview'; state.bucketFilter = new Set(); renderView();
})()`)
check('with no task tagged week there is no This week panel: Quick wins and Big rocks, then Tasks finished',
  await evalJS(`[...document.querySelectorAll('.tenon-board .tenon-column h3')].map(h => h.textContent).join('|')`) === 'Quick wins|Big rocks|Tasks finished',
  await evalJS(`[...document.querySelectorAll('.tenon-board .tenon-column h3')].map(h => h.textContent).join('|')`))
check('and a one-line note stands in for it, at the top of the row', await evalJS(`(() => {
  const row = document.querySelector('.tenon-board'), note = row.querySelector('[data-slot="week-note"]');
  return row.dataset.week === 'empty' && !!note && /Nothing due this week/.test(note.textContent) && row.firstElementChild === note &&
    note.getBoundingClientRect().height < 50;
})()`))
check('Quick wins and Big rocks share that row in two equal tracks', await evalJS(`(() => {
  const c = __cols().slice(0, 2).map(x => x.getBoundingClientRect());
  return Math.abs(c[0].width - c[1].width) < 1 && Math.abs(c[0].top - c[1].top) < 1 && c[0].width > 400;
})()`), await evalJS(`__cols().slice(0, 2).map(c => c.getBoundingClientRect().width.toFixed(1)).join(',')`))

/* ---- any empty panel in the first row gives up its track (24 Dec 2026) ---- */

const loadRow = lines => evalJS(`(() => {
  load(['# To-do', '', '## 1. Tasks', '', '### To do', ''].concat(${JSON.stringify(lines)}, ['']).join('\\n'), 'demo.md', {});
  state.locked = true; state.view = 'overview'; state.bucketFilter = new Set(); renderView();
})()`)
const rowTitles = () => evalJS(`[...document.querySelectorAll('.tenon-board .tenon-column h3')].map(h => h.textContent).join('|')`)
await loadRow(['- [ ] Standup notes `id:ep0001` [impact:: med] [effort:: S] `week`'])
check('with no big rock, This week and Quick wins share the row and Big rocks is gone', await rowTitles() === 'This week|Quick wins|Tasks finished', await rowTitles())
check('  and they are two equal tracks, with no note', await evalJS(`(() => {
  const c = __cols().slice(0, 2).map(x => x.getBoundingClientRect());
  return Math.abs(c[0].width - c[1].width) < 1 && Math.abs(c[0].top - c[1].top) < 1 && !document.querySelector('.tenon-board [data-slot="week-note"]');
})()`))
await loadRow(['- [ ] Ship the redesign `id:ep0002` [impact:: high] [effort:: L] `week`'])
check('with no quick win, This week and Big rocks share the row', await rowTitles() === 'This week|Big rocks|Tasks finished', await rowTitles())
await loadRow(['- [ ] Ship the redesign `id:ep0003` [impact:: high] [effort:: L]'])
check('with only a big rock, it has the row to itself, under the note about This week', await evalJS(`(() => {
  const row = document.querySelector('.tenon-board'), c = row.querySelector('.tenon-column');
  return row.dataset.panels === '1' && row.querySelectorAll('.tenon-column').length === 1 && !!row.querySelector('[data-slot="week-note"]') &&
    Math.abs(c.getBoundingClientRect().width - row.getBoundingClientRect().width) < 1;
})()`), await rowTitles())
await loadRow(['- [ ] A medium task `id:ep0004` [impact:: med] [effort:: M]'])
check('with all three empty the row is one short line and no panel', await evalJS(`(() => {
  const row = document.querySelector('.tenon-board');
  return row.dataset.panels === '0' && row.querySelectorAll('.tenon-column').length === 0 && row.children.length === 1 &&
    row.getBoundingClientRect().height < 60;
})()`), await evalJS(`document.querySelector('.tenon-board').innerText.slice(0, 200)`))

/* ---- the point of the guard ---- */

check('overview wrote nothing, which is all it should ever do',
  await evalJS(`window.__blocked.length === 0`), await evalJS(`window.__blocked.join(' | ')`))

ws.close()
chrome.kill()
const failed = checks.filter(c => !c).length
console.log(failed ? `\n${failed} failed` : `\nall ${checks.length} checks passed`)
process.exit(failed ? 1 : 0)
