#!/usr/bin/env node
/* The phone. The things the board does only at 400px, and nothing above it.
 *
 *   python3 kanban/server.py &          # or BOARD_PORT=... at one already up
 *   node kanban/test_phone.mjs
 *
 * Written 15 Sep 2026, alongside the three entries in IMPROVEMENTS.md it
 * covers. Drag and drop does not fire on touch and a touch screen never
 * hovers, so a board that is only ever checked at desktop width quietly ships
 * controls a phone cannot reach:
 *
 *   1. The one thing sits above <main>, which is what swipes sideways, and on
 *      a phone it stacks (label, title, then chips and Remove). This asserts
 *      the bar stays put while the columns move and the page never scrolls
 *      sideways.
 *   2. Moving a card means the drawer's Column field, and six .stepstop labels
 *      across 340px is not a target anyone can hit. It is a native <select>
 *      under 640px and the slider above it — both halves are asserted, at both
 *      widths, because a rule that showed neither or both would pass a test
 *      that only ever looked at one.
 *   3. .sortbtn sits at 55% opacity until .tenon-column:hover, which on a phone means
 *      always, so the control reads as disabled.
 *
 *   4. Below 640px the bucket bar gives way to one sticky filter row and a bottom
 *      tab bar, with sheets for the buckets and the filters (HeaderBars.tsx
 *      PhoneChrome), under the shared top bar, which draws no tabs there. Added
 *      31 Oct 2026; it reverses the 15 Sep call that nothing is pinned on a
 *      phone, for the filter row only.
 *
 * Both widths run the same checks, so the CSS breakpoint is what is under test
 * rather than one side of it. Same two guards as every other board test: the
 * tab is locked before any fixture is loaded, and every non-GET is torn out of
 * fetch and recorded instead of sent.
 */
import { spawn } from 'node:child_process'
import { CHROME_BIN } from './test_browser.mjs'

const BOARD = process.env.BOARD_PORT || 8765
if (!process.env.BOARD_PORT) console.error('Note: this runs against the live board on 8765. For a throwaway copy: scripts/test-board.sh test_phone.mjs')
const checks = []
const check = (name, pass, detail = '') => {
  checks.push(pass)
  console.log(`${pass ? '  ok  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`)
}

/* The fixture's tier is To do rather than Done: a bucket whose only tier is
   called Done gives the board two columns of that name, since Done is also one
   of the fixed ones, and the board would then draw two columns of that name. */
const FIXTURE = [
  '# To-do', '', '## 1. People', '', '### To do', '',
  '- [ ] Alpha [impact:: high] [effort:: M]',
  '- [ ] Beta [impact:: low] [effort:: S]', '', '### Doing', ''
].join('\n')

async function run (label, width, height) {
  const port = (Number(process.env.CDP_PORT) || 9480) + (width < 700 ? 0 : 1)
  const chrome = spawn(CHROME_BIN, [
    '--headless=new', ...(process.env.BOARD_TEST_CHROME_FLAGS || '').split(' ').filter(Boolean), '--mute-audio', `--remote-debugging-port=${port}`, '--no-first-run',
    `--user-data-dir=${process.env.CHROME_PROFILE || '/tmp/todo-phone-test-'}${width}`, `--window-size=${width},${height}`,
    `http://127.0.0.1:${BOARD}/kanban/index.html`
  ], { stdio: ['ignore', 'pipe', 'pipe'] })

  const target = async () => {
    for (let i = 0; i < 60; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${port}/json/list`)
        const t = (await r.json()).find(t => t.type === 'page' && t.url.includes('index.html'))
        if (t?.webSocketDebuggerUrl) return t.webSocketDebuggerUrl
      } catch {}
      await new Promise(r => setTimeout(r, 250))
    }
    throw new Error('no page')
  }
  const ws = new WebSocket(await target())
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
  const evalJS = async expr => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })
    if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 500))
    return r.result?.result?.value
  }

  const phone = width < 700
  const at = s => `${label}: ${s}`

  // Poll for the page rather than sleeping: a fixed wait fails when the machine is busy.
  for (let i = 0; i < 120 && !(await evalJS(`document.readyState === 'complete' && typeof state !== 'undefined' && !!state.doc`).catch(() => false)); i++) await new Promise(r => setTimeout(r, 250))
  await new Promise(r => setTimeout(r, 400))
  check(at('the board loaded'), await evalJS(`typeof renderBoard === 'function'`))

  // LOCK FIRST, then the fixture. Nothing below can write anything.
  await evalJS(`(() => {
    state.locked = true; state.lockedLabel = 'test';
    const real = window.fetch;
    window.__blocked = [];
    window.fetch = (u, o) => {
      const m = (o && o.method) || 'GET';
      if (m !== 'GET') { window.__blocked.push(m + ' ' + u); return Promise.resolve(new Response('{}', { status: 200 })) }
      return real(u, o);
    };
    load(${JSON.stringify(FIXTURE)}, 'demo.md', {});
    state.locked = true;
  })()`)
  check(at('the tab is locked'), await evalJS(`state.locked === true`))

  await evalJS(`document.querySelector('#main').scrollLeft = 0; state.view = 'board'; renderView()`)
  await new Promise(r => setTimeout(r, 300))

  /* ---- 1. the one thing ----

     The bar sits above <main>, which is what swipes sideways, so it stays put
     while the columns move. On a phone it stacks: the label, the title across
     the full width, then the chips with the age and Remove below. A locked tab
     hides the bar, so it is unlocked for these checks only: every non-GET is
     torn out of fetch. */

  await evalJS(`(() => {
    const t = state.doc.buckets[0].tiers[0].tasks[0];
    t.title = 'Book the January dates with the whole family and the venue';
    state.locked = false; setHeadline(t.id); renderView();
  })()`)
  await new Promise(r => setTimeout(r, 300))
  const hl = () => evalJS(`(() => {
    const r = s => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width } };
    return JSON.stringify({ bar: r('#headline'), label: r('#headline .hllabel'), title: r('#headline .hltitle'), meta: r('#headline .hlmeta'), right: r('#headline .hlright') });
  })()`).then(JSON.parse)
  const h = await hl()
  check(at('the bar is not inside the scrolling <main>'), await evalJS(`!document.querySelector('#main').contains(document.querySelector('#headline'))`))
  if (phone) {
    check(at('the label has a line to itself, the title below it'), h.title.t >= h.label.b - 1, JSON.stringify(h))
    check(at('the title has the full width of the bar'), h.title.w > h.bar.w - 40, JSON.stringify(h))
    check(at('the chips and the right-hand group share one line below the title'),
      h.meta.t >= h.title.b - 1 && h.right.t >= h.title.b - 1 && Math.abs(h.meta.b - h.right.b) < 40, JSON.stringify(h))
    await evalJS(`document.querySelector('#main').scrollLeft = document.querySelector('#board').children[1].offsetLeft`)
    await new Promise(r => setTimeout(r, 200))
    const h2 = await hl()
    check(at('the bar stays put while the columns swipe'), h2.bar.l === h.bar.l && h2.bar.w === h.bar.w, JSON.stringify([h.bar, h2.bar]))
    check(at('and the page itself does not scroll sideways'), await evalJS(`document.documentElement.scrollWidth <= innerWidth`))
    await evalJS(`document.querySelector('#main').scrollLeft = 0`)
  } else {
    check(at('the title and the right-hand group sit on one row'), h.title.t < h.right.b && h.right.l > h.title.l, JSON.stringify(h))
  }
  await evalJS(`clearHeadline(false); state.locked = true; renderView()`)

  /* ---- 2. the Column field ---- */

  const firstId = await evalJS(`state.doc.buckets[0].tiers[0].tasks[0].id`)
  await evalJS(`openDrawer(${JSON.stringify(firstId)})`)
  await new Promise(r => setTimeout(r, 200))

  if (phone) check(at('the drawer\'s title and Close share its first row, the buttons wrap beneath'), await evalJS(`(() => {
    const t = document.querySelector('#drawer .dhead [data-slot="sheet-title"]').getBoundingClientRect();
    const c = document.querySelector('#closeDrawer').getBoundingClientRect();
    return Math.abs(t.top - c.top) < 12 && t.width > 150 && c.right <= innerWidth;
  })()`), await evalJS(`JSON.stringify(document.querySelector('#drawer .dhead [data-slot="sheet-title"]').getBoundingClientRect())`))
  check(at('the Column field carries both a slider and a select'),
    await evalJS(`!!document.querySelector('#f-tier .tenon-step-slider') && !!document.querySelector('#f-tier .tenon-step-slider__select')`))
  check(at('and the width picks which one shows'),
    await evalJS(`getComputedStyle(document.querySelector('#f-tier .tenon-step-slider__select')).display`) === (phone ? 'block' : 'none') &&
    (await evalJS(`getComputedStyle(document.querySelector('#f-tier .tenon-step-slider')).display`) === 'none') === phone)
  check(at('the select offers the same stops as the slider, in the same order'),
    await evalJS(`
      [...document.querySelectorAll('#f-tier .tenon-step-slider__select option')].map(o => o.textContent).join('|') ===
      [...document.querySelectorAll('#f-tier .tenon-step-slider__stop')].map(o => o.textContent).join('|')
    `))
  check(at('and it opens on the column the task is in'),
    await evalJS(`document.querySelector('#f-tier .tenon-step-slider__select').selectedOptions[0].textContent`) === 'To do')
  // A read-only tab disables both halves, the same as every other field.
  check(at('a locked tab disables it'), await evalJS(`document.querySelector('#f-tier .tenon-step-slider__select').disabled === true`))
  /* Impact and Effort are scales rather than picks from a list, so they keep
     their sliders at every width and get no select of their own. */
  check(at('Impact and Effort keep their sliders and gain no select'),
    await evalJS(`!document.querySelector('#f-impact .tenon-step-slider__select') && !document.querySelector('#f-effort .tenon-step-slider__select')`))
  await evalJS(`closeDrawer()`)

  /* ---- what is pinned ----

     The 15 Sep decision was that neither the header nor the bucket strip is
     pinned on a phone: stacked, they took half the screen. The phone now has
     its own chrome and the shared top bar, one 49px row, which is pinned like
     the desktop's with the filter row (57px) pinned right under it. Asserted at both widths,
     since the breakpoint is what is under test. */

  const pinned = sel => evalJS(`getComputedStyle(document.querySelector(${JSON.stringify(sel)})).position`)
  check(at('the shared top bar is pinned at both widths'),
    await pinned('#hdr') === 'sticky' && await pinned('[data-slot=app-header]') === 'sticky', await pinned('#hdr'))
  if (phone) {
    check(at('the filter row stays pinned'), await pinned('#phFilters') === 'sticky')
    check(at('scrolled, the bar keeps the Data menu in view and the filter row sits right under it'), await evalJS(`(async () => {
      document.body.style.minHeight = '4000px'; window.scrollTo(0, 1500); await new Promise(r => setTimeout(r, 300))
      const bar = document.querySelector('[data-slot=app-header]').getBoundingClientRect()
      const btn = document.querySelector('#dataMenuBtn').getBoundingClientRect()
      const row = document.querySelector('#phFilters').getBoundingClientRect()
      window.scrollTo(0, 0); document.body.style.minHeight = ''
      return Math.abs(bar.top) < 1 && btn.top >= 0 && btn.bottom <= bar.bottom && Math.abs(row.top - bar.bottom) < 1
    })()`))
  } else {
    check(at('the bucket strip is pinned where it costs nothing'), await pinned('.bucketbar') === 'sticky')
  }

  /* ---- 4. the phone's chrome ---- */

  const shown = sel => evalJS(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return !!e && getComputedStyle(e).display !== 'none'; })()`)
  if (!phone) {
    check(at('none of the phone chrome is drawn, and the header is'),
      !(await shown('#phTabs')) && !(await shown('#phFilters')) && await shown('#hdr'))
  } else {
    check(at('the bucket bar gives way and the shared top bar stays'), !(await shown('#bucketBar')) && await shown('#hdr'))
    check(at('the top bar is one 49px row with the wordmark and no tabs of its own'), await evalJS(`(() => {
      const bar = document.querySelector('[data-slot=app-header]')
      return !!bar && Math.abs(bar.getBoundingClientRect().height - 49) < 0.5 && !!bar.querySelector('svg.wordmark') && !bar.querySelector('nav')
    })()`))
    const defs = await evalJS(`viewDefs().filter(d => !d.sep).map(d => d.id).join('|')`)
    check(at('the tab bar holds every view, with labels and icons, at the bottom'),
      await evalJS(`[...document.querySelectorAll('#phTabs .phtab')].map(b => b.dataset.view).join('|')`) === defs &&
      await evalJS(`[...document.querySelectorAll('#phTabs .phtab')].every(b => b.querySelector('svg') && b.textContent.trim())`) &&
      await pinned('#phTabs') === 'fixed')
    check(at('the current view carries aria-current'), await evalJS(`
      [...document.querySelectorAll('#phTabs .phtab')].filter(b => b.getAttribute('aria-current') === 'page').map(b => b.dataset.view).join() === state.view`))
    await evalJS(`document.querySelector('#phTabs [data-view="overview"]').click()`)
    await new Promise(r => setTimeout(r, 300))
    check(at('a tab switches the view and moves aria-current'), await evalJS(`state.view === 'overview' &&
      document.querySelector('#phTabs [aria-current="page"]').dataset.view === 'overview'`))
    await evalJS(`document.querySelector('#phTabs [data-view="board"]').click()`)
    await new Promise(r => setTimeout(r, 300))

    check(at('every target is at least 44px tall'), await evalJS(`
      [...document.querySelectorAll('#phFilters button, #phTabs button')].every(b => b.getBoundingClientRect().height >= 44)`))
    check(at('the bars pad for the notch and the home bar'), await evalJS(`
      (() => { const all = []; const walk = rs => { for (const r of rs) { all.push(r.cssText || ''); if (r.cssRules) walk(r.cssRules) } };
        [...document.styleSheets].forEach(s => { try { walk(s.cssRules) } catch {} });
        return all.some(t => t.includes('phtabs') && t.includes('safe-area-inset-bottom')); })()`))

    const wait = ms => new Promise(r => setTimeout(r, ms))
    const sheetOpen = () => evalJS(`!!document.querySelector('[role="dialog"].phonesheet')`)
    const key = k => send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code: k })

    // The bucket sheet.
    check(at('the bucket button says what is showing'), await evalJS(`document.querySelector('#phBucket').textContent.replace('▾', '').trim()`) === 'All · 2')
    await evalJS(`document.querySelector('#phBucket').click()`)
    await wait(300)
    check(at('it opens a dialog that takes focus'), await sheetOpen() &&
      await evalJS(`document.querySelector('[role="dialog"].phonesheet').contains(document.activeElement)`))
    check(at('listing All and every bucket, with counts, All being current'), await evalJS(`
      [...document.querySelectorAll('.phonesheet [data-bucket]')].map(b => b.dataset.bucket + ':' + b.querySelector('.phcount').textContent).join() === '__all__:2,People:2' &&
      document.querySelector('.phonesheet [data-bucket="__all__"]').getAttribute('aria-current') === 'true' &&
      !document.querySelector('.phonesheet [data-bucket="People"]').hasAttribute('aria-current')`))
    await evalJS(`document.querySelector('.phonesheet [data-bucket="People"]').click()`)
    await wait(300)
    check(at('picking a bucket filters the board and moves aria-current'), await evalJS(`
      state.bucketFilter.has('People') && document.querySelector('.phonesheet [data-bucket="People"]').getAttribute('aria-current') === 'true' &&
      !document.querySelector('.phonesheet [data-bucket="__all__"]').hasAttribute('aria-current')`))
    await key('Escape')
    await wait(300)
    check(at('Escape closes the sheet'), !(await sheetOpen()))
    check(at('and the button now names the bucket'), await evalJS(`document.querySelector('#phBucket').textContent.replace('▾', '').trim()`) === 'People · 2')
    await evalJS(`state.bucketFilter.clear(); renderTabs(); refreshView()`)

    // A swipe down closes a sheet too.
    await evalJS(`document.querySelector('#phBucket').click()`)
    await wait(300)
    await evalJS(`(() => {
      const el = document.querySelector('.phonesheet__inner');
      const t = y => new Touch({ identifier: 1, target: el, clientX: 100, clientY: y });
      const fire = (type, y) => el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches: type === 'touchend' ? [] : [t(y)], changedTouches: [t(y)] }));
      fire('touchstart', 400); fire('touchmove', 520); fire('touchend', 520);
    })()`)
    await wait(300)
    check(at('a swipe down closes the sheet'), !(await sheetOpen()))

    // The Filters sheet.
    check(at('Filters has no badge while nothing is on'), await evalJS(`!document.querySelector('#phFilterBtn .phbadge')`))
    await evalJS(`document.querySelector('#phFilterBtn').click()`)
    await wait(300)
    check(at('it no longer offers need scoring'), await evalJS(`
      !document.querySelector('.phonesheet [data-filter="score"]')`))
    await key('Escape')
    await wait(200)
    // The count, with one on: Mine is the one toggle left, and it is a signed-in one.
    await evalJS(`state.who = { email: 'me@example.com', name: 'Me' }; state.mineFilter = true; refreshView()`)
    await wait(300)
    check(at('Filters carries a badge counting what is on'), await evalJS(`document.querySelector('#phFilterBtn .phbadge')?.textContent === '1'`))
    await evalJS(`state.mineFilter = false; state.who = null; refreshView()`)
    await wait(200)

    // A sheet's grip and Close, on the bucket sheet.
    await evalJS(`document.querySelector('#phBucket').click()`)
    await wait(300)
    check(at('the sheet\'s grip is on its top edge, above the title'), await evalJS(`(() => {
      const g = document.querySelector('.phonesheet__grip').getBoundingClientRect();
      const t = document.querySelector('.phonesheet .tenon-modal__title').getBoundingClientRect();
      const box = document.querySelector('.phonesheet').getBoundingClientRect();
      return g.bottom <= t.top && g.top - box.top < 12;
    })()`))
    check(at('its Close is a 44px target on the title\'s row'), await evalJS(`(() => {
      const c = document.querySelector('.phonesheet .tenon-modal__head > .tenon-button').getBoundingClientRect();
      const t = document.querySelector('.phonesheet .tenon-modal__title').getBoundingClientRect();
      return c.width >= 44 && c.height >= 44 && Math.abs((c.top + c.bottom) / 2 - (t.top + t.bottom) / 2) < 12;
    })()`))
    await key('Escape')
    await wait(300)
    check(at('and Escape closes it'), !(await sheetOpen()))

    // The Data menu, opened from its visible button in the pinned bar.
    // The tab stays locked, so nothing can save; the menu is only unhidden, as an unlocked board has it.
    await evalJS(`document.querySelector('#dataMenu').classList.remove('hidden'); document.querySelector('#datasetMenu').classList.remove('hidden')`)
    await wait(200)
    await evalJS(`document.querySelector('#dataMenuBtn').click()`)
    await wait(300)
    const inView = sel => `(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return false; const b = e.getBoundingClientRect();
      return getComputedStyle(e).display !== 'none' && b.width > 0 && b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth })()`
    check(at('the Data button is on screen and opens its menu'), await evalJS(inView('#dataMenuBtn')) &&
      await evalJS(`document.querySelector('#dataMenuBtn').getAttribute('aria-expanded') === 'true' && !document.querySelector('#dataMenuPanel').classList.contains('hidden')`))
    check(at('the menu\'s top shows, with its Lists section'), await evalJS(`(() => { const p = document.querySelector('#dataMenuPanel').getBoundingClientRect(); return p.top >= document.querySelector('[data-slot=app-header]').getBoundingClientRect().bottom - 8 })()`) &&
      await evalJS(inView('#datasetList')))
    check(at('it offers Undo, Download copy, Settings and Run the bucket agents now, in that order, all on screen'), await evalJS(`
      [...document.querySelectorAll('#dataMenuPanel .dropdown-item:not([data-dataset])')].map(b => b.textContent.trim()).join('|') === 'Undo|Download copy|Settings|Run the bucket agents now'`) &&
      (await Promise.all(['#undo', '#download', '#settingsBtn', '#runAgentBtn'].map(sel => evalJS(inView(sel))))).every(Boolean),
      await evalJS(`[...document.querySelectorAll('#dataMenuPanel .dropdown-item')].map(b => b.textContent.trim() + ':' + Math.round(b.getBoundingClientRect().top) + '/' + innerHeight).join('|')`))
    // Scrolled, with the menu open, nothing else may sit over its top: the filter row is pinned right under the bar.
    check(at('nothing covers the menu: its corners, its middle and the Lists label are the topmost thing there'), await evalJS(`(async () => {
      document.body.style.minHeight = '4000px'; window.scrollTo(0, 1500); await new Promise(r => setTimeout(r, 300))
      const panel = document.querySelector('#dataMenuPanel'), p = panel.getBoundingClientRect()
      const bar = document.querySelector('[data-slot=app-header]').getBoundingClientRect()
      const y = Math.max(p.top, bar.bottom) + 4
      const hit = (x, yy) => { const e = document.elementFromPoint(x, yy); return !!e && panel.contains(e) }
      const label = document.querySelector('#datasetMenu .dropdown-label').getBoundingClientRect()
      const lx = label.left + label.width / 2, ly = label.top + label.height / 2
      const top = document.elementFromPoint(lx, ly)
      const ok = hit(p.left + 4, y) && hit(p.left + p.width / 2, y) && hit(p.right - 4, y) && !!top && top.closest('.dropdown-label') === document.querySelector('#datasetMenu .dropdown-label')
      window.scrollTo(0, 0); document.body.style.minHeight = ''
      return ok
    })()`))
    await evalJS(`document.querySelector('#dataMenuBtn').click()`)
    await wait(200)
    check(at('pressing the button again closes it'), await evalJS(`document.querySelector('#dataMenuPanel').classList.contains('hidden')`))
    await evalJS(`document.querySelector('#dataMenu').classList.add('hidden')`)

    // Appearance, from the account menu in the bar.
    const accountTrigger = `document.querySelector('[data-slot=app-header] [data-slot=dropdown-menu-trigger]')`
    await evalJS(`${accountTrigger}.click()`)
    await wait(300)
    check(at('the account menu lists the six Appearance values'), await evalJS(`
      [...document.querySelectorAll('[data-slot=dropdown-menu-content] [role=menuitemradio]')].map(e => e.textContent.trim()).join('|') === 'System|OFFDESK light|OFFDESK dark|Light|Dark|1984'`))
    for (const [name, attr] of [['Dark', 'dark'], ['1984', '1984'], ['OFFDESK dark', 'offdesk-dark'], ['Light', 'light']]) {
      await evalJS(`[...document.querySelectorAll('[data-slot=dropdown-menu-content] [role=menuitemradio]')].find(e => e.textContent.trim() === ${JSON.stringify(name)}).click()`)
      await wait(300)
      check(at(`picking ${name} sets data-theme and is remembered`), await evalJS(`document.documentElement.getAttribute('data-theme') === ${JSON.stringify(attr)} && localStorage.getItem('bench-appearance') === ${JSON.stringify(attr)}`))
      await evalJS(`${accountTrigger}.click()`)
      await wait(300)
      check(at(`and ${name} is the one marked in the menu`), await evalJS(`
        [...document.querySelectorAll('[data-slot=dropdown-menu-content] [role=menuitemradio]')].filter(e => e.getAttribute('aria-checked') === 'true').map(e => e.textContent.trim()).join() === ${JSON.stringify(name)}`))
    }
    await evalJS(`[...document.querySelectorAll('[data-slot=dropdown-menu-content] [role=menuitemradio]')].find(e => e.textContent.trim() === 'System').click()`)
    await wait(300)
    check(at('System takes the attribute off again'), await evalJS(`!document.documentElement.hasAttribute('data-theme')`))

    // Search.
    await evalJS(`document.querySelector('#phSearchBtn').click()`)
    await wait(200)
    check(at('the search icon widens to a full bar with Cancel'), await evalJS(`
      !!document.querySelector('#phSearch') && !!document.querySelector('#phCancel') && !document.querySelector('#phBucket')`))
    await evalJS(`(() => {
      const el = document.querySelector('#phSearch');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, 'Alpha');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    })()`)
    await wait(300)
    check(at('typing searches through the desktop box'), await evalJS(`state.query === 'Alpha' && document.querySelector('#q').value === 'Alpha'`))
    await evalJS(`document.querySelector('#phCancel').click()`)
    await wait(300)
    check(at('Cancel clears it and puts the row back'), await evalJS(`state.query === '' && !!document.querySelector('#phBucket')`))
  }

  /* ---- 3. the sort control on a touch screen ---- */

  check(at('.sortbtn is at full opacity where nothing can hover'), await evalJS(`
    (() => {
      const all = [];
      const walk = rs => { for (const r of rs) { all.push(r.cssText || ''); if (r.cssRules) walk(r.cssRules) } };
      [...document.styleSheets].forEach(s => { try { walk(s.cssRules) } catch {} });
      return all.some(t => /hover:\\s*none/.test(t) && t.includes('sortbtn') && t.includes('opacity: 1'));
    })()
  `))

  check(at('nothing was written'), await evalJS(`window.__blocked.length === 0`),
    await evalJS(`window.__blocked.join(' | ')`))

  ws.close()
  chrome.kill()
}

await run('phone', 400, 900)
await run('desktop', 1400, 1000)

const failed = checks.filter(c => !c).length
console.log(failed ? `\n${failed} failed` : `\nall ${checks.length} checks passed`)
process.exit(failed ? 1 : 0)
