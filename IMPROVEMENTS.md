# Board improvements

The standing list of what is still wrong with this app and what should be built
next. It does the same job for the board that `DS-KNOWN-ISSUES.md` does for the
design system: it holds the state of the tool, not the work.

Deliberately separate from `data/todo.md`. That file is the owner's actual work and it
is private. This one is about the code, it holds no names and no dates, so it is
tracked in git alongside the thing it describes.

Read it before diagnosing anything here. If a problem is already written down,
what is wanted is progress on the fix, not another report of the symptom. When
something lands or something new turns up, edit this file rather than only saying
so in chat.

Split below into Small — a sitting change, no new data model or view — and Big —
needs a decision, a new tag, or a new piece of the board before it can be built.

## Small

- **The top bar scrolls away after about one screen on a phone, so the Data menu and the account menu go with it.** `html,body{height:100%}` at `kanban/board.css:34` makes the body exactly one screen tall, and the sticky `header#hdr` can only stick inside its parent, so it unsticks once the page scrolls past that. At 390 wide on `#board`, `window.scrollTo(0,1e6)` leaves the header at top -99 on the Board, -1052 on Overview and -322 on Settings; at 1280 it stays at 0, and Timeline and Matrix, which are short, stay pinned. `origin/main` carries the same rule, so this is not new, but the release notes called the phone bar pinned. `min-height:100%` in place of `height:100%` is the likely fix, and the suites that measure the header's position (`test_phone.mjs`, `test_header_bars.mjs`) need a check at the end of scroll.
  Build: Sonnet. Id `top-bar-pins-on-phone`.
  Files: `kanban/board.css`, `kanban/test_phone.mjs`.
  Tests: `scripts/test-board.sh test_phone.mjs test_header_bars.mjs`.
  Open: none.

- **The Settings and Memory pages show the board's search and All/Filters row on a phone.** `renderPhoneChrome()` at `kanban/js/30-phone-chrome.js:48` sets `filterable` whenever `#bucketFilters` is not hidden (line 51), and the Settings page un-hides that element to hold its own tabs, so the phone draws a filter row that filters nothing on those pages. Steps: 390 wide, open `#settings/settings`. `origin/main` does the same. The row should follow the view, not the element's visibility.
  Build: Sonnet. Id `phone-filter-row-only-on-board-views`.
  Files: `kanban/js/30-phone-chrome.js`, `kanban/test_phone.mjs`.
  Tests: `scripts/test-board.sh test_phone.mjs test_settings.mjs`.
  Open: none.

- **The drawer of a read-only backup preview shows a Delete task button.** `#drawer.readonly #del{display:none}` at `kanban/board.css:1794` loses to the button's own display class, the same clash that showed Delete on a draft until `#drawer.drafting #del { display: none; }` at `kanban/ui/theme/overview-looks.css:144` was added. QA loaded a backup through `loadBackupPreview()` (`kanban/js/16-backup-preview.js:16`) and `#del` computed to `display:flex` with a box. The same fix, a rule next to the drafting one, covers it, with a check in `test_backups.mjs`.
  Build: Sonnet. Id `backup-preview-no-delete`.
  Files: `kanban/ui/theme/overview-looks.css`, `kanban/test_backups.mjs`.
  Tests: `scripts/test-board.sh test_backups.mjs test_add_draft.mjs`.
  Open: none.

- **Overview's checkboxes draw as solid dark squares in the Light theme on a Mac in dark mode.** QA saw it at `#overview` with Bench's Light theme and macOS in dark mode, where `color-scheme` resolves to `light dark` and the browser paints its own dark control; OFFDESK light is fine. The cause was not traced and the rule that styles these boxes was not located, so the entry names no file yet. A `color-scheme: light` on the Light theme's root, or a styled checkbox from Tenon's `Checkbox`, are the two likely fixes.
  Build: Sonnet. Id `overview-checkbox-light-on-dark-mac`.
  Files: `kanban/board.css`.
  Tests: `scripts/test-board.sh test_overview.mjs`.
  Open: set `color-scheme` on the theme, or use Tenon's Checkbox? Default: `color-scheme`, since it is one line and fixes every native control.

- **A drop can leave the card where it was, and a drop with a single `dragover` is the case that showed it.** In QA's real-mouse runs on the All view, a Learning card dropped on Done with one `dragover` did not move twice in about 40 runs (once the ghost sat at the end of Done, once no ghost showed) and was never saved anywhere else; the same drop passed 9 of 9 on its own. Both failures came right after a page reload and a data restore, with the `dragover` sent 80 ms before the drop, so the test's own timing is the likelier cause. It is unproven, so it needs a run of the same drop with a longer settle before it counts as a Bench or Tenon fault. The drag code is `useCardDrag` in `kanban/ui/BoardView.tsx` and `dropTask()` in `kanban/js/18-timeline.js`.
  Build: Opus. Id `single-dragover-drop-no-move`.
  Files: `kanban/ui/BoardView.tsx`, `kanban/js/18-timeline.js`, `kanban/test_board.mjs`.
  Tests: `scripts/test-board.sh test_board.mjs`.
  Open: none.

- **The Tenon gaps Bench worked around, to hand to Tenon.** The plan reader keeps a CSS `resize: both` (`.boardmodal--resizable` in `kanban/board.css`) because Tenon's `Modal` has no resizable option, and the box is centered by a translate, so the handle moves at half speed. The drawer's `FormFieldLabel` is larger than Bench's small labels (Impact, Column) and "Due time" is bolder than "Can start" and "Due". Unchosen segments in the bucket strip have no hover change in the OFFDESK themes. Bench patches none of these; each is a Tenon change.
  Build: Sonnet. Id `tenon-gaps-modal-labels-hover`.
  Files: `kanban/board.css`, `kanban/ui/BoardModal.tsx`, `kanban/ui/DrawerFields.tsx`.
  Tests: `scripts/test-board.sh test_drawer_fields.mjs test_settings.mjs`.
  Open: none.

- **The board's browser tests check exact colors, pixel sizes and effect timing, and fail on details nobody would notice.** Release PR 38 (27 Dec 2026) failed three GitHub runs on one check in `kanban/test_focus_prompt.mjs:359`, which compared a card's outline with an exact green: the worker's dark-mode Mac and GitHub's light theme resolve it to different shades. That one check cost an afternoon. Calls to `getComputedStyle`, `offsetWidth`, `offsetHeight` and `getBoundingClientRect` run 39 deep in `kanban/test_board.mjs`, 30 in `test_overview.mjs`, 28 in `test_focus_prompt.mjs` and 25 in `test_phone.mjs`, and seven checks compare against a literal `rgb(...)`. Tiago, 27 Dec: "We need to loosen up these tests deeply!" Each such check should test behavior and presence (marked, shown, saved, in the right place) and drop exact colors, pixel widths, shadows and animation timing, keeping only the size checks that guard a layout that broke before (the 390px phone width).
  Build: Opus. Id `loosen-visual-tests`.
  Files: `kanban/test_board.mjs`, `kanban/test_overview.mjs`, `kanban/test_focus_prompt.mjs`, `kanban/test_phone.mjs`, `kanban/test_timeline.mjs`, `kanban/test_drawer_fields.mjs`.
  Tests: the board suites in Chrome, as GitHub's workflow runs them.
  Open: delete the loosened checks or rewrite them? Default: rewrite each to a presence check, delete only where presence is already checked elsewhere.

- **A meeting card can show a "last time" agenda that is weeks old.** The roll in `kanban/js/04-tier-two-the-one-thing.js:236` only replaces `Previous agenda` when the card was ticked and has an agenda, so on 21 Dec the weekly still showed 23 Nov. On every roll, any `Previous agenda` older than the occurrence just passed is cut from the card and filed to `agenda-history.md`. A ticked week then shows last week's agenda, and an unticked week shows only the current one, carried topics included, with no "last time" card. The wording about `Previous agenda` in `CONVENTIONS.md` and `README.md` changes with it.
  Build: Sonnet. Id `stale-previous-agenda`.
  Files: `kanban/js/04-tier-two-the-one-thing.js`, `kanban/test_recurring_roll.mjs`, `CONVENTIONS.md`, `README.md`.
  Tests: `scripts/test-board.sh test_recurring_roll.mjs`.
  Open: none.

- **On a phone "The one thing" card squeezes its title into a few characters and the board scrolls sideways under it.** `.headline` (`kanban/board.css:418`) is one flex row: `.hllabel` is `flex:none`, `.hlmain` takes what is left, and `.hlright` (the "set today" age and the Remove button, drawn by `HeadlineBar` in `kanban/ui/HeaderBars.tsx:30`) sits beside it, so at a phone's width the title gets about a third of the row and wraps every two words (seen in `/Users/tiagopedras/Code/TEMP/Bench.png`: "Book / January / dates with…"). On a phone the card should stack: the label on its own line, the title across the full width, then the meta chips and the right-hand group on one line below. The sideways scroll in the same screenshot has no cause found yet. The next column shows at the right edge, which means the page or the card's parent scrolls horizontally, and the headline should stay put while the columns swipe. The build reproduces it at phone width, finds which element overflows, and fixes that along with the stacking.
  Build: Sonnet. With `remove-phone-coltabs`. Id `headline-phone-layout`.
  Files: `kanban/board.css`, `kanban/ui/HeaderBars.tsx`, `kanban/test_phone.mjs`.
  Tests: `scripts/test-board.sh test_phone.mjs test_header_bars.mjs`, then `scripts/test-board.sh --all`.
  Open: none.

- **The assistant on the board is called "PA", and it is to be called Julia.** The name is on screen in `AGENT_CARDS` (`kanban/js/02-state.js:450`), the Agents page (`kanban/js/27-agents.js:74`, which finds the card by the name `'PA'`), the chat title "The board · PA", the status line, toast and "Apply the PA's changes?" modal in `kanban/js/10-reference-sections.js` (lines 947, 1182, 1631 to 1640), two settings hints in `kanban/js/29-settings.js:69` and the prompt's aria-label in `kanban/ui/FocusPrompt.tsx:104`. Only what a person reads changes: `board-pa`, `pa-changes`, `pa_save.py`, `agents/pa_agent` and the `/pa` skills are keys and paths that saved chats, the server and other repos depend on.
  Build: Sonnet. Id `pa-named-julia`.
  Files: `kanban/js/02-state.js`, `kanban/js/27-agents.js`, `kanban/js/10-reference-sections.js`, `kanban/js/29-settings.js`, `kanban/ui/FocusPrompt.tsx`.
  Tests: `npm run check && npm test && npm run build`, `node kanban/test_agents.mjs`, `node kanban/test_board.mjs`.
  Open: do the internal names change too? Default: no. Does the README say Julia? Default: yes, where it describes what is on screen. Is the local board's PA Julia as well as the shared one? Default: yes, one name everywhere.

- **On a signed-in board, ticking a sub-task in the drawer reloads the whole board a few seconds later, because the server's author tags make the autosave look like a merge.** `saveFile()` at `kanban/js/21-datasets.js:790` PUTs the text about four seconds after the tick. `stamp_authors()` at `core/todo.py:1750` adds an edited-by tag to the ticked sub-task's line when `write_tags` is on, which it is only when someone is signed in, so the reply carries `text` different from what was sent. `saveFile()` reads that as `written` and calls `settleMerged()` at `:959`, which calls `reloadInPlace()` at `kanban/js/24-autosave-watching.js:38`: `closeDrawer()`, `load()`, then `openDrawer()` again. The Mac board never signs in, so it never shows this. The fix is in `settleMerged()`: when `info.merged` is false and the only lines that differ are author tags, adopt the server's text into `state.originalText` and the matching body lines in place, with no reload and no drawer close. Separately, the tick handler at `kanban/js/19-drawer.js:1183` runs `refreshView()` and `openDrawer(id)`, a full redraw that resets the drawer's scroll; updating only the ticked row would stop that too.
  Build: Opus. Id `tick-author-tags-reload`.
  Files: `kanban/js/21-datasets.js`, `kanban/js/24-autosave-watching.js`, `kanban/js/19-drawer.js`, `core/todo.py`.
  Tests: `node kanban/test_authorship.mjs`, `python3 kanban/test_authorship.py`.
  Open: should the instant redraw on tick be fixed in the same build? Default: yes, since it is the same handler and the same drawer. Should an author-tag-only reply also skip the glow on changed cards? Default: yes, it already does through `quiet`.

- **The bucket agent writes in British English whatever the owner's profile says, so the owner's plans and reports come out in the spelling he dropped on 22 Nov 2026.** `WRITING.md` says spelling is the owner's own, set in the profile, and `agents/pa_agent/profile.example.md:31` already has a `Spelling:` line under `## Writing`. Nothing reads it: the tone sections in `agents/bucket-agent/bucket-agent.md:66` and `agents/bucket-agent/PLAN-BRIEF.md:261` say "British English" in their own text, and `RULES` in `agents/bucket-agent/report.py:55` puts it into every report prompt it formats at `:167`. `core/owner_profile.py` already reads the profile for every Python caller, through `section_texts()` at `:281` and the `- Key: value` readers such as `workspace_folder()` at `:230`. The fix is a small `spelling()` reader there, used by `report.py` to fill `RULES`, and the two Markdown files pointing at the profile's Writing section instead of naming a spelling. The test fixture at `agents/bucket-agent/test_bucket_agent.py:86` uses "British English" only as sample bucket-brief text, so it can stay.
  Build: Sonnet. Id `bucket-spelling-from-profile`.
  Files: `core/owner_profile.py`, `agents/bucket-agent/report.py`, `agents/bucket-agent/bucket-agent.md`, `agents/bucket-agent/PLAN-BRIEF.md`.
  Tests: `python3 agents/bucket-agent/test_bucket_agent.py`.
  Open: what to write when the profile has no spelling set? Default: leave the spelling clause out of the prompt rather than fall back to a named variety.

- **The board can be pinch-zoomed and double-tap-zoomed on a phone, which breaks the layout.** The viewport tag at `kanban/index.html:5` is `width=device-width, initial-scale=1, viewport-fit=cover`, with no scale limit, so the browser is free to zoom the whole page. Adding `maximum-scale=1, user-scalable=no` to that tag blocks it on Android and in most browsers, and `touch-action: manipulation` on `body` in `kanban/board.css` stops the double-tap zoom. iOS Safari ignores `user-scalable=no` for pinch, so blocking that there would take a `gesturestart` listener calling `preventDefault()` in a file under `kanban/js/`. Blocking zoom also takes away a way for low-vision users to read the board, which is worth a decision before it ships. Logged 30 Nov 2026, same change as Binder's `block-mobile-zoom`.
  Build: Sonnet. Id `block-mobile-zoom`.
  Files: `kanban/index.html`, `kanban/board.css`.
  Tests: `scripts/test-board.sh --all`.
  Open: block pinch on iOS with a script too? Default: no, meta tag and `touch-action` only. Keep the Bench and Binder tags identical? Default: yes.

- **The Meeting agenda cards in the drawer cut off long agendas and cannot be resized.** `.sugg .msg{max-height:116px; overflow-y:auto}` at `kanban/board.css:2760` caps every suggestion card in the drawer side panel at 116px, and `agendaHTML()` (`kanban/js/11-chat-cards.js:285`), called from `agendaSection()` (`kanban/js/19-drawer.js:1096`), puts the dated agenda inside one of them. A weekly meeting agenda with nested topics shows about four lines and scrolls. Adding `resize:vertical` to that rule lets a card be dragged taller, but the same rule covers the message and prompt cards, and a resized height is lost on every re-render of the drawer. The small version resizes every card in the panel; keeping a chosen height per card needs somewhere to store it. Logged 30 Nov 2026 from a screenshot of the 30 Nov agenda.
  Build: Sonnet. Id `resizable-agenda-cards`. With `editable-agendas`.
  Files: `kanban/board.css`.
  Tests: `scripts/test-board.sh --all`.
  Open: should only the agenda cards resize, or every suggestion card? Default: only agenda cards, with `.sugg .msg.agenda` as the selector.
  Open: should a dragged height survive a re-render? Default: no, it resets when the drawer redraws.

- **The phone's column strip (Backlog, To do, Doing, Reviewing, Done) is not wanted on Bench.** `renderColTabs()` in `kanban/js/18-timeline.js` fills `#colTabs` (`kanban/index.html:163`) and `.coltabs` in `kanban/board.css:1015` pins it under the sticky filter row at `top:57px`. It was added on 15 Sep 2026 to show which column is on screen, and the owner now sees it as a second row of pills that duplicates the swipe. Removing it means dropping the element and its render call, the `top:57px` offset that other sticky rows may be computed from (`board.css:1019`), and the checks in `kanban/test_phone.mjs` (lines 122 to 146, 188, 219 to 226) and `kanban/test_header_bars.mjs:192`. With the strip gone nothing shows which column is on screen, and the owner decided on 17 Dec 2026 that the swipe stands alone, since the column is on screen and needs no label saying where it is. Logged 29 Nov 2026 from a phone screenshot.
  Build: Sonnet. With `headline-phone-layout`. Id `remove-phone-coltabs`.
  Files: `kanban/js/18-timeline.js`, `kanban/index.html`, `kanban/board.css`, `kanban/test_phone.mjs`, `kanban/test_header_bars.mjs`.
  Tests: `scripts/test-board.sh --all`.
  Open: none.

- **The "your move" count under a column's title should not exist.** `renderBoard()` in `kanban/js/18-timeline.js:1074` builds `note` for each column ("2 your move"), `BoardView` in `kanban/ui/BoardView.tsx:147` draws it in `.yourmovecount`, and the style sits at `kanban/board.css:1967`. The card-level `.tag.yourmove` chip is a separate thing and stays. Removing the note means dropping `note` from `BoardColumn`, the line in `renderBoard()`, the `desc` prop and the CSS rule, and changing the two checks in `kanban/test_one_board.mjs:171` that read it. The column's `desc` slot stays free for a one-line description.
  Build: Sonnet. Id `remove-column-yourmove-note`.
  Files: `kanban/js/18-timeline.js`, `kanban/ui/BoardView.tsx`, `kanban/board.css`, `kanban/test_one_board.mjs`.
  Tests: `scripts/test-board.sh --all`, `node kanban/ui/test_primitives.mjs`.
  Open: none.

- **The 52 `test_*.mjs` and `test_*.py` files in `kanban/` sit among the source, so the folder is hard to scan.** Thirty-six of the `.mjs` suites import `./test_browser.mjs`, and the Python ones find `server.py` and its siblings through `__file__` (fifteen use it), so a move to `kanban/tests/` means rewriting those imports and paths to `../` and nothing else in the files. `scripts/test-board.sh` globs `kanban/test_*.mjs` for `--all`, and `.github/workflows/deploy.yml` and `package.json` name test paths too. `CLAUDE.md` and `README.md` each name one `kanban/test_` path (`CLAUDE.md` also cites `test_board.mjs` and `kanban/ui/test_primitives.mjs` for markup parity). `core/`, `agents/`, `companion/` and `scripts/` stay as they are, because `core/test_todo.py` and `core/test_todo.mjs` check the two copies of the same rules and belong beside `todo.py` and `todo.js`.
  Build: Sonnet. Id `kanban-tests-folder`. With `test-browser-path`.
  Files: `kanban/test_*.mjs`, `kanban/test_*.py`, `scripts/test-board.sh`, `.github/workflows/deploy.yml`, `CLAUDE.md`, `README.md`.
  Tests: `scripts/test-board.sh --all`, then the `kanban/` Python suites by hand (`python3 kanban/tests/test_<name>.py`).
  Open: does `kanban/ui/test_primitives.mjs` move too? Default: no, it stays beside the UI it checks, since `npm test` runs it.

- **The Agents page is not used and two of its checks fail, so it is hollowed out instead of repaired.** The check at `kanban/test_settings.mjs:194`, "Agents holds Token Session and the clock card as panels", looks for `#usageOut` inside `#refSpendRoot` and `#schedOut` inside `#refSchedRoot` on `#agentsPage`; the Spending and Schedules sections in `kanban/js/27-agents.js:80-83` still carry both roots, but neither id is drawn into them any more. The second is `agentSwitch()` at `kanban/test_settings.mjs:373`, which reads `#agentsPage [data-board-agents]` after `openAgentsTab()` (line 408) and gets null, and that one crashes the suite so nothing after it runs. The page is meant to hold something else in future, so nothing is repaired: the stale checks and the sections nobody draws are removed, the empty page and its tab stay, and the suite runs through again (`scripts/test-board.sh test_settings.mjs` gave 110 ok, 2 failed on main). `kanban/js/28-agent-runs.js` and the agent switch in `kanban/js/29-settings.js` are read by other parts of the board, so the build checks who reads each piece before it deletes it. Found 16 Nov 2026 during `memory-default-custom`, hollow-out decided 17 Dec 2026.
  Build: Sonnet. Id `agents-page-tests`.
  Files: `kanban/test_settings.mjs`, `kanban/js/27-agents.js`, `kanban/js/29-settings.js`.
  Tests: `npm run build && scripts/test-board.sh test_settings.mjs`, then `scripts/test-board.sh --all`.
  Open: does the Agents tab itself stay? Default: yes, empty, since the space is kept for something else.

- ~~**A new task opens a drawer with bucket, due date and Delegate to hidden, and under the All tab it is filed in the first bucket without asking.**~~ Built on branch first-view-board, 14 Nov 2026, not merged. `addTask()` in `kanban/js/18-timeline.js:1303` takes its bucket from `defaultAddBucket()` (`kanban/js/07-render-board.js:39`), which falls back to `buckets[0]` when no bucket tab is on, so an invoice task lands in Making. The drawer it opens is titled "Edit task" (`kanban/js/19-drawer.js:1266`) and the three fields a new task needs sit inside the Details section (`kanban/ui/DrawerPanel.tsx:154`), closed by default. Bucket, Due and Delegate to would show under the title on a task still called "New task", the bucket would show as chips with none picked when no tab is on, and the head would read "New task" until it has a title. From the UX review of 9 Nov 2026, step 4 in `~/Code/ux_agent_work/03-reviews/2026-11-09-bench-new-owner/journey.md`.
  Build: Sonnet. Id `new-task-fields`. With `first-view-board`.
  Files: `kanban/js/18-timeline.js`, `kanban/js/07-render-board.js`, `kanban/js/19-drawer.js`, `kanban/ui/DrawerPanel.tsx`.
  Tests: `scripts/test-board.sh test_drawer_fields.mjs test_board.mjs`.
  Open: does the task stay unfiled until a chip is picked? Default: no, it is filed in the first bucket as today and the chips show that one picked, so the format never holds a task with no bucket.

- ~~**The PA can only be reached by holding a card for 600 ms, which nothing on screen says, and an empty board has no card to hold.**~~ Built on branch pa-prompt-visible (93a82c9), 14 Nov 2026, not merged. The prompt is `fpRender()` in `kanban/js/10a-focus-prompt.js:109`, mounted only while a hold from `kanban/ui/hold.ts` is in focus, and the PA's card on the Agents tab tells the owner to "tell it in the chat" (`AGENT_CARDS`, `kanban/js/02-state.js:440`). The same prompt would sit collapsed at the bottom centre as "Ask the PA" on every view, open with no chip to talk about the whole list, and keep the hold as the way to point it at one card. On a list with no tasks its placeholder would ask what needs doing this week, so the PA can write the first tasks. The docked PA bar this replaced went on 13 Oct 2026, so this is the focus prompt made visible, not the bar coming back. From the UX review of 9 Nov 2026, step 5 in the same `journey.md`.
  Build: Opus. Id `pa-prompt-visible`.
  Files: `kanban/js/10a-focus-prompt.js`, `kanban/ui/FocusPrompt.tsx`, `kanban/ui/hold.ts`.
  Tests: `scripts/test-board.sh test_focus_prompt.mjs`.
  Open: does the collapsed prompt show on the phone, where the tab bar holds the bottom edge? Default: yes, above the tab bar.

- ~~**A new list opens on Overview, a report of zeros with no way to add a task.**~~ Built on branch first-view-board, 14 Nov 2026, not merged. `state.view` starts as `'overview'` (`kanban/js/02-state.js:154`), so the first screen after the welcome is Tasks finished 0 and an empty Weekly pace chart, and the owner has to guess that Board is where a task goes. A list with nothing ticked off would open on Board, and a returning owner would get the view they last used. On a board with no tasks the first column would hold one input, "What's on your plate?", that makes one task per line through `addTask()` (`kanban/js/18-timeline.js:1303`). From the UX review of 9 Nov 2026, step 3 in the same `journey.md`.
  Build: Sonnet. Id `first-view-board`. With `new-task-fields`.
  Files: `kanban/js/02-state.js`, `kanban/js/18-timeline.js`.
  Tests: `scripts/test-board.sh test_board.mjs test_overview.mjs`.
  Open: none.

- **A chat retried with the Retry button finishes in silence, with no chime and no notification.** `retry()` in `~/Code/PACKAGES/ai_chat_engine/src/controller.ts:561` calls `startRun()` directly and never fires the `onSend` hook that `send()` fires at `:535`. The board's chat window (`makeChatWin()` in `kanban/js/10-reference-sections.js`) sets `wasRunning` and `lastTitle` only from `onSend`, so a retried run is never seen starting, its end plays nothing, and the notification title stays on the previous ask. Found by QA on branch `chime-notify`, and it was already so before that branch. The fix is in the engine: have `retry()` call `onSend` with the retried turn (or add an `onRunStart` hook both paths call), then rebuild the engine's `dist/`, and add a retry case to the chime check in `kanban/test_chats.mjs`.
  Build: Opus. Id `retry-chime`.
  Files: `~/Code/PACKAGES/ai_chat_engine/src/controller.ts`, `kanban/js/10-reference-sections.js`, `kanban/test_chats.mjs`.
  Tests: `npm test` in `~/Code/PACKAGES/ai_chat_engine`; `scripts/test-board.sh test_chats.mjs` in bench.
  Open: reuse `onSend` or add a new hook? Default: reuse `onSend`, since the board already treats it as "a run is starting".

- ~~**Due-task banners arrive in silence, so most of them go straight to Notification Centre unseen.**~~ **Done, 30 Oct 2026.** Merged to main from branch notify-sound (77e2012). `post()` in `core/notify_due.py:385` builds the `terminal-notifier` call with `-title`, `-message`, `-open` and `-group`, and never `-sound`. With no sound and macOS's default banner style, a 09:00 banner shows for about five seconds and then sits in Notification Centre, which is how two "Schedule the post in LinkedIn" reminders on Content offdesk went unnoticed on 30 Oct 2026. The fix is to add `-sound default` to the args, with a `BENCH_NOTIFY_SOUND` environment variable beside the existing `BENCH_NOTIFY` (`:382`) to name another sound or set `0` to mute. Making banners stay on screen is a macOS setting (Notifications › terminal-notifier › Persistent), outside the code.
  Build: Sonnet. Id `notify-sound`.
  Files: `core/notify_due.py`, `core/test_notify_due.py`.
  Tests: `python3 core/test_notify_due.py`.
  Open: one sound for every banner, or a louder one for overdue? Default: `default` for all.

- ~~**Reload with unsaved changes still asks which whole copy wins, where a save or the watcher would merge.**~~ **Done, 1 Nov 2026.** Merged in e483cce (0162cb0). `reload()` at
  `kanban/js/23-conflict-modal.js:53` fetches the file and hands it straight to `offerReload()`, the "Two versions of this
  list" box, whenever `hasOwnChanges()` is true. The watcher (`watchOnce()` in `kanban/js/24-autosave-watching.js`) and the
  save path in `kanban/js/21-datasets.js` instead merge with `mergeSaves()` from `core/todo.js` and only stop for
  `offerMerge()` when the same field changed in both places. `reload()` is also what a PA chat reply calls
  (`kanban/js/10-reference-sections.js:1214`) and what a save that is refused but not merged falls back to
  (`kanban/js/21-datasets.js:837`), so the whole-copy box still shows up there. The fix is to run
  `mergeSaves(state.originalText, serializeDoc(state.doc), diskText)` first, apply a clean result through
  `reloadInPlace()`, send conflicts to `offerMerge()`, and keep `offerReload()` for a file that won't parse or fetch.
  a teammate's PR #5 had the same idea on its own merge engine, and was closed in favour of ef3b557.
  Build: Sonnet. Id `reload-merges-first`.
  Files: `kanban/js/23-conflict-modal.js`, `kanban/js/24-autosave-watching.js`.
  Tests: `scripts/test-board.sh test_merge_board.mjs`, then `scripts/test-board.sh --all`.
  Open: should the button say anything when it merged rather than reloaded? Default: the same status line the watcher uses.

- ~~**Bench has no single root-folder constant, so each Python module works out the checkout's location for itself.**~~ **Done, 1 Nov 2026.** Merged in e483cce (f7de388). `ROOT` is rebuilt from `__file__` in `kanban/server.py:41`, `core/settings.py:56` and `agents/plan-agent/paths.py:27`, and `server.py` then reaches the shared packages by `os.path.join(ROOT, "..", "PACKAGES", ...)` at `:1804`, `:1812` and `:1834`. Only the skills and `scripts/install.sh` read `BENCH_ROOT`, so a checkout in another place, such as `/opt/agency/bench` on the agency server, works only because it keeps the same layout. One small module in `core/` that returns `BENCH_ROOT` when set and the file-relative root otherwise, imported by those three, would give the code and the skills the same answer.
  Build: Sonnet. Id `bench-root-constant`. With `server-cd-workflow`.
  Files: `kanban/server.py`, `core/settings.py`, `agents/plan-agent/paths.py`.
  Tests: `python3 core/test_settings.py`, `python3 agents/plan-agent/test_planning_agent.py`, `scripts/test-board.sh --all`.
  Open: should the packages folder also be settable? Default: yes, `BENCH_PACKAGES`, falling back to `<root>/../PACKAGES`.

- ~~**A chat on the board finishes its reply in silence, so a reply that lands while the owner is looking elsewhere goes unnoticed.**~~ **Done, 21 Oct 2026.** Merged to main in 8ffe259. This covers every chat that replies, not only the PA: the focus prompt (`kanban/js/10a-focus-prompt.js`) and every windowed chat `makeChatWin()` opens (`kanban/js/10-reference-sections.js:815`), whose `onChange` (`:843`) already spots a run ending when `inst.running()` turns false. Line references from before the 13 Oct focus prompt work may be stale. Every finished reply plays a chime there, and a run that ended in an error or was stopped plays a second, distinct sound, both from small audio files served beside the board or a few lines of Web Audio (the browser's sound API), without touching `ai_chat_engine`. Browsers block sound until the page has had a click, which the send itself provides. Settings gets an on/off switch for it, on by default: a new key in `core/settings.example.json`, accepted by `validate()` in `core/settings.py:117`, and the first on/off control the form in `kanban/js/29-settings.js` has, so it sets the pattern for any later one.
  Build: Opus. Id `pa-finish-chime`.
  Files: `kanban/js/10-reference-sections.js`, `kanban/js/10a-focus-prompt.js`, `kanban/js/29-settings.js`, `core/settings.py`, `core/settings.example.json`.
  Tests: `python3 core/test_settings.py`, `scripts/test-board.sh test_settings.mjs test_focus_prompt.mjs test_chats.mjs`.
  Open: which two sounds? Default: a soft two-note rise for done and a single low note for an error or stop, both drawn with Web Audio so no file is added.

- ~~**Agents wear generated shapes rather than the avatars designed for them, and the new Settings screen names them with no face at all.**~~ **Done, 21 Oct 2026.** Merged to main in 8ffe259. `avatarSvg()` and `agentAvatarHTML()` in `core/avatar.js` draw three seeded abstract shapes per name in `AGENT_NAMES`, used on the card chip (`kanban/js/09-columns.js:393`), the drawer's Delegate to field and sub-task rows (`kanban/js/19-drawer.js:46`, `:1011`) and the Agents tab header (`kanban/js/27-agents.js:93`). The designed set lives in Figma, file `Cgocs5SMDGPSF5MzNan4Hu` ("2026-09 - Todos app"), node `145-9194`. The change exports those avatars as SVG into the repo, has `avatarSvg()` return the designed one for a known agent (keeping the generated shapes as the fallback for a name with no design), and adds the avatar wherever an agent is named without one: the Agent options rows in Settings and onboarding (`kanban/js/29-settings.js`, being built on release-prep, 12 Oct 2026, including the shared "Bucket planners" row) and any other label that prints "Plan agent" or "Implement agent" as text.
  Build: Sonnet. Id `agent-avatars-designed`.
  Files: `core/avatar.js`, `kanban/js/29-settings.js`, `kanban/js/27-agents.js`, `kanban/js/19-drawer.js`, `kanban/js/09-columns.js`.
  Tests: `scripts/test-board.sh test_avatars.mjs`, `scripts/test-board.sh test_settings.mjs`.
  Open: does "Bucket planners" get one shared avatar or one per bucket? Default: one shared, matching its one shared settings row.

- ~~**The PA's report templates were written one at a time and have never been looked at as a set, so their content and layout vary from report to report.**~~ **Dropped, 31 Oct 2026.** The desk reports live in `agents/pa_agent/skills/pa-checkin/templates/` (`morning-brief.md`, `week-ahead.md`) and `agents/pa_agent/skills/pa/templates/change-report.md`, and the phone versions in `agents/pa_agent/skills/pa-mobile/templates/` (`morning-brief.md`, `week-ahead.md`, `end-of-day.md`, `meeting-prep.md`, `one-thing.md`, `change-report.md`), all rendered by `core/render.py` with the fields documented in `agents/pa_agent/skills/pa/references/templates.md`. On release-prep (12 Oct 2026) the three per-folder template READMEs are being folded into that one reference file, which leaves the templates themselves untouched. Revisiting them means reading each against what the report is for, agreeing one order of sections and one way of naming tasks and dates across desk and phone, and cutting fields that no longer earn their place.
  Build: Sonnet. Id `pa-templates-review`.
  Files: `agents/pa_agent/skills/pa-checkin/templates/morning-brief.md`, `agents/pa_agent/skills/pa-checkin/templates/week-ahead.md`, `agents/pa_agent/skills/pa/templates/change-report.md`, `agents/pa_agent/skills/pa-mobile/templates/*.md`, `agents/pa_agent/skills/pa/references/templates.md`.
  Tests: `python3 core/test_reports.py`.
  Open: which report to start with? Default: the morning brief, since it is read every day.

- ~~**Every browser test suite starts Google Chrome by a fixed path, and Chrome isn't installed on this Mac, so no suite runs without a hand edit.**~~ **Dropped, 22 Oct 2026.** In plain terms: the automated checks open an invisible browser and click around a throwaway copy of the board to prove nothing broke; each one is told to use Chrome, which has been replaced by Brave here, so they fail before checking anything. 26 suites spawn `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` directly (`kanban/test_board.mjs:39` and the same line in every other `kanban/test_*.mjs`), while `scripts/test-board.sh:147` already hands each suite `CDP_PORT` and `CHROME_PROFILE`. Every run during the long-press work (11 Oct 2026) swapped the path to `/Applications/Brave Browser.app/Contents/MacOS/Brave Browser` and reverted it afterwards. The fix is one `CHROME_BIN` the script resolves (Brave first, then Chrome) and passes in, with each suite reading it instead of its own literal. Needs a decision from the owner before building: he asked to confirm it with him first.
  Build: Sonnet. Id `test-browser-path`. With `test-chats-failing`, `kanban-tests-folder`.
  Files: `scripts/test-board.sh`, `kanban/test_*.mjs`.
  Tests: `scripts/test-board.sh --all` with no path edits.
  Open: Brave only, or Brave then Chrome? Default: Brave then Chrome.

- ~~**`test_chats.mjs` fails five of its checks on main, so the chat panel on cards is either broken or the check is out of date.**~~ **Done, 1 Nov 2026.** Merged in e483cce (23c34d9). In plain terms: one of the automated checks covers the chat panel on a card (the list of Claude sessions attached to a task), and five things in it don't look or behave as the check expects. Either the panel changed and nobody updated the check, or something in the panel really is broken; nobody has looked yet. The failing checks, seen on 11 Oct 2026 with and without the long-press work: "-1 cards", "no grip", "-1 badges", "Attach a session…" and "+ New chat"; one run also failed "the save is a POST to /chat-viewed" (`kanban/test_chats.mjs:653`). Diagnose first, then either fix the panel or bring the check up to date. Needs a decision from the owner before building: he asked to confirm it with him first.
  Build: Opus. Id `test-chats-failing`. With `test-browser-path`.
  Files: `kanban/test_chats.mjs`.
  Tests: `scripts/test-board.sh test_chats.mjs`.
  Open: if the panel changed on purpose, update the check rather than the panel? Default: yes, once the diagnosis says which.

- ~~**macOS refuses every notification the companion posts, so the 09:00 board notifications, meeting pop-ups and queued agent banners never appear.**~~ **Done, 26 Oct 2026.** Replaced by the server notifier on branch `due-notify` (not merged yet): the board server posts the banners through `terminal-notifier` from `core/notify_due.py`, and the Electron companion is retired. The original report follows. `postNotification()` (`companion/src/main/index.ts:128`) calls Electron's `Notification.show()`, which fails with UNErrorDomain error 1 and no permission prompt, both from the dev copy (`com.github.Electron`) and the packaged "To-Do Companion" (`com.tiagopedras.todocompanion`, built by `package.command` on 11 Oct 2026). Neither appears in System Settings > Notifications. The packaged app is only ad-hoc signed (no Apple developer identity), which is the likely cause. It still logs "notification delivered" because that line runs after `show()` without waiting for the `failed` event, so the log has hidden this since the per-board change went in. The fix is to post through `terminal-notifier` (Homebrew, signed by its author, supports a click URL so a banner can still open the board via `openBoard()`), falling back from Electron's route on `failed`, and logging the real outcome. Nothing starts the companion at login either: no LaunchAgent and no Login Item, so it runs only when launched by hand.
  Build: Opus. Id `companion-notifications-refused`.
  Files: `companion/src/main/index.ts`, `CLAUDE.md`.
  Tests: `cd companion && npm run typecheck && npm run build && python3 test_companion.py`, then restart the companion and run `--notify-once` to see a banner.
  Open: terminal-notifier or macOS's built-in script notifications (no install, but banners say "Script Editor" and clicking opens Script Editor)? Default: terminal-notifier. Should the packaged app be added to Login Items? Default: yes.

- ~~**A task with only a start date in the future draws as a striped bar running backwards from that start to today, and dragging it never settles.**~~ **Done, 21 Oct 2026.** Merged to main in 8ffe259. `timelineRowModel()` (`kanban/js/18-timeline.js:197`) draws a start-only task as a `trail` from `Math.min(s, t0)` to today, which reads right for a task already started but, for "Insulate the outside heating pipes" (start Mon 12 Oct, no due, seen on Sat 10 Oct), paints a hatched bar across the days before it can start. The drag handler pins a trail's end to today (`trailEnd` at `:482`, used at `:523`), so moving it only moves the start and the bar keeps stretching back to today. A start-only task should draw as a one-day diamond on its start date, the way a due-only task draws at `:203`, with its drag writing `start:` rather than `due:` and its right edge setting the missing due. Whether a start in the past keeps the trail is the one call to make; the header comment at `:17` and the milestone branch in `TimelineBody.tsx:133` change with it.
  Build: Opus. Id `timeline-start-only-diamond`.
  Files: `kanban/js/18-timeline.js`, `kanban/ui/TimelineBody.tsx`.
  Tests: `scripts/test-board.sh test_timeline.mjs test_timeline_reorder.mjs`.
  Open: does a start-only task already under way (start in the past) still draw as a trail to today? Default: no, a diamond on its start for every start-only task, as he asked.

- ~~**The companion's menu bar icon is two generic list rows, which says nothing about Bench.**~~ **Dropped, 26 Oct 2026.** The companion is retired (banners now come from the board server on branch `due-notify`), so it has no menu bar icon to redraw. `createTray()` and `drawTray()` in `companion/src/main/index.ts:219` and `:273` load `resources/trayTemplate.png` (18px, with a 36px `@2x`) and swap to `trayAlertTemplate.png` when a board has something overdue or the digest errors, both marked as template images so macOS tints them for light and dark menu bars. The Dock icon is hidden (`app.dock?.hide()` at `:383`), so these are the only icon he sees while it runs. A new icon means redrawing all four PNGs as black-on-transparent template shapes that stay legible at 18px, with the alert version reading as the same mark plus a signal. `resources/icon.icns`, used only by `package.command` for the packaged app, can follow from the same drawing.
  Build: Sonnet. Id `companion-tray-icon`.
  Files: `companion/resources/trayTemplate.png`, `companion/resources/trayTemplate@2x.png`, `companion/resources/trayAlertTemplate.png`, `companion/resources/trayAlertTemplate@2x.png`.
  Tests: `cd companion && npm run typecheck && npm run build`, then restart the companion and look at the menu bar in light and dark mode.
  Open: which mark? Default: three options drawn as SVG and shown to him before any PNG is replaced, one built on Bench's name (a bench seat in profile), one a ticked box, one the board's columns. Does `icon.icns` change too? Default: yes, from the chosen mark.

- ~~**A sub-task with no start of its own draws from its task's start on the timeline, but its drawer says "Any time".**~~ **Done, 21 Oct 2026.** Merged to main in 8ffe259. `timelineTasks()` sets each step's start to `laterOf(s.start, t.start)` (`kanban/js/18-timeline.js:79`), so a bar runs from the task's start to the step's own due. The sub-task drawer passes only the step's own start to `dateFieldModels(f.start, inh.due, took('due'))` (`kanban/js/19-drawer.js:1745`), so Due carries the "From the task" hint and Can start, whose model at `:275` has no `inherited` flag, reads "Any time" with no hint. Drawer and bar disagree about when the step can start. Either `dateFieldModels()` gets an `inheritedStart` and shows the task's date faded, as Due does, or the timeline stops inheriting the start and draws a step with only a due as a milestone, the way a top-level task with only a due already draws.
  Build: Sonnet. Id `subtask-start-inheritance`.
  Files: `kanban/js/19-drawer.js`, `kanban/js/18-timeline.js`.
  Tests: `scripts/test-board.sh test_drawer_fields.mjs timeline`.
  Open: drawer hint or milestone on the timeline? Default: drawer hint, since the timeline already inherits the due date the same way and the drawer is the odd one out.

- ~~**The task panel's sub-task list shows only a tick, so a sub-task in Doing
  reads the same as one not started.**~~ **Done, 21 Oct 2026.** Merged to main in 8ffe259. Each sub-task already has a state, To
  do, Doing or Done, which its own panel's State picker reads
  (`SUB_STATES` and `now` at `kanban/js/19-drawer.js:1639`), but
  `mountSubRows()` at `kanban/js/19-drawer.js:1001` passes `SubRows` only
  `done`, so `SubRows` in `kanban/ui/DrawerFields.tsx:229` draws a tick and no
  state. The change is a `state` field on the row model and a small tag after
  the title, coloured from the same `SUB_STATES` tokens. A sub-task assigned
  to an agent could show its run state instead (running, waiting for you,
  failed), which `agentRunFor()` and `runState()` in
  `kanban/js/28-agent-runs.js:48` and `:73` already work out for the card's
  status line.
  Build: Sonnet. Id `sub-status`.
  Files: `kanban/js/19-drawer.js`, `kanban/ui/DrawerFields.tsx`, `kanban/board.css`.
  Tests: `scripts/test-board.sh test_drawer_fields.mjs`.
  Open: which states get a tag? Default: Doing, plus the run state on a sub-task assigned to an agent; To do and Done stay as the tick shows them.

- ~~**A task ticked into Done stays the one thing.**~~ **Done, 21 Oct 2026.** Merged to main in 8ffe259. `setDone()` in
  `kanban/js/04-tier-two-the-one-thing.js:627` is the single way a tick changes,
  and it dates the tick, moves the card and ticks the sub-steps, but never
  touches `t.headline`. So the headline bar keeps pointing at finished work
  until it is cleared by hand. Clearing `t.headline` inside `setDone()` when
  `on` is true covers every path to Done at once: a drop on the column, the
  drawer's Column field and the fourteen other callers. Unticking leaves it
  cleared, since it can be set again from the drawer's headline button
  (`19-drawer.js:1322`).
  Build: Sonnet. Id `done-clears-one-thing`.
  Files: `kanban/js/04-tier-two-the-one-thing.js`.
  Tests: `scripts/test-board.sh test_board.mjs test_recurring_roll.mjs`.
  Open: should a recurring task that `rollRecurring()` (`:172`) ticks and rolls on keep the headline? Default: yes, skip the clear when the task has `repeat` set. Should the `pa` skill clear it too when it ticks one off in `todo.md`? Default: no, board only.

- ~~**The PA bar in the bottom right is titled "New chat", asks "Ask Claude…",
  sets its title in a different font from the other modals and the sidebar, and
  keeps its minimise button left of expand.**~~ **Dropped, 20 Oct 2026.** The docked PA bar was removed on 13 Oct (8b938e3) when the focus prompt replaced it. `ensurePaBar()` in
  `kanban/js/10-reference-sections.js:979` calls `inst.openNew(PA_KEY, PA_KEY, '')`
  with an empty title, so the engine falls back to `'New chat'`
  (`PACKAGES/ai_chat_engine/src/controller.ts:671`), and `makeChatWin()` (`:814`)
  passes no `placeholder`, so it gets the engine's `'Ask Claude…'` (`:703`). Both
  are one-line fixes in the board: pass `'PA Agent'` as the title and
  `placeholder: 'Ask PA…'` only when `o.pinned` is set, so task chats keep theirs.
  The title is Tenon's Window head, which uses the heading-5 style, a serif in the
  1984 theme, where the sidebar and drawer read as sans. A `.aic-pinned` rule in
  `kanban/board.css` setting the title to the body family fixes it without
  touching Tenon. The buttons come from `dockEnd` in
  `PACKAGES/ai_chat_engine/src/ChatWindow.tsx:184`, drawn as minimise then expand,
  and the pinned bar has no close button, so a CSS `order` on `.aic-pinned
  .aic-minimise` puts minimise at the far right from the board as well.
  Build: Sonnet. Id `pa-bar-labels-font`.
  Files: `kanban/js/10-reference-sections.js`, `kanban/board.css`.
  Tests: `scripts/test-board.sh test_chats.mjs test_board.mjs`.
  Open: move minimise in the engine so every docked chat gets it? Default: no, board only via `order`, since only the PA bar asked for it. Should task chats also take the sans title? Default: yes, the rule targets `.aic-docked` rather than `.aic-pinned` if the builder finds task chats show the same serif.

- ~~**A task card with a bucket colour draws a grey left border and the coloured
  stripe side by side.**~~ **Done, 11 Oct 2026.** Fixed in 4f369dc: the stripe sits at the outer left edge with no grey border outside it. `.tenon-card` in `kanban/board.css:2184` gives every
  card `border-left:4px solid var(--bc,var(--tenon-stroke-default))`, but
  `TaskCard` (`kanban/ui/TaskCard.tsx:134`) passes its colour as Tenon's
  `accent` prop and never sets `--bc`, so the border falls back to the line
  grey. Tenon then paints its own stripe as `.tenon-card--accent::before`
  (`PACKAGES/tenon/src/components/Card/Card.css:45`) inside that border,
  leaving a 4px grey band beside the coloured one. The 1984 theme's lighter
  `stroke.default` in Tenon v0.12.0 makes the grey band easier to see. The fix
  is a `.tenon-card--accent` rule in `board.css` that drops the left border to
  1px, or to none, with the padding adjusted so the text keeps its 12px from
  the stripe. Cards without a colour keep the grey border as they are.
  Build: Sonnet. Id `card-double-left-border`.
  Files: `kanban/board.css`.
  Tests: `scripts/test-board.sh test_board.mjs`, then `node kanban/ui/test_primitives.mjs`.
  Open: fix it in Tenon's `Card.css` so every consumer gets it? Default: no, board only, since the 4px border is the board's own rule.

- ~~**The timeline folds one bucket lane and one task's sub-tasks at a time, so
  getting a compact view of the whole plan takes a click per row.**~~
  **Done, 6 Oct 2026.** Every task now starts with its sub-tasks folded on each
  load (`tlExpanded` replaced `tlCollapsed`), and one header button,
  `data-tltoggleall`, shows or hides every task's sub-tasks. Not remembered
  across reloads. The lane button was left out on purpose. Each lane
  is a `<details>` (`Lane()` in `kanban/ui/TimelineBody.tsx:243`) whose open
  state goes through `setSectionCollapsed()` under `data-tlcollapse`
  (`kanban/js/19-drawer.js:2355`, stored in `todo-board-collapsed`), and each
  task's sub-tasks fold through the `data-tltoggle` chevron into
  `tlCollapsed` (`kanban/js/18-timeline.js:1246`, toggled in
  `kanban/js/25-archiving.js:215`), which is not persisted. Two controls in
  the timeline's header cell (`Header()`, `TimelineBody.tsx:267`) would cover
  it: expand or collapse every lane at once by writing every lane's key in one
  pass, and show or hide sub-tasks across the whole view by filling or
  clearing `tlCollapsed` from the rows `timelineTasks()` returns.
  Build: Sonnet. Id `timeline-collapse-all`.
  Files: `kanban/js/18-timeline.js`, `kanban/js/19-drawer.js`, `kanban/js/25-archiving.js`, `kanban/ui/TimelineBody.tsx`, `kanban/board.css`, `kanban/test_timeline.mjs`.
  Tests: `scripts/test-board.sh test_timeline.mjs test_timeline_reorder.mjs test_board.mjs`.
  Open: timeline only, or the board's columns too? Default: timeline only, since that is where sub-tasks draw as rows. Should the show/hide sub-tasks choice survive a reload? Default: yes, as one flag in localStorage rather than per-task ids, which change on every reparse.

- ~~**The timeline's No date tray lists tasks that already have a row in the
  lanes above it, so every undated task shows twice.**~~
  **Done, 6 Oct 2026.** Tray, its scale drop and its CSS removed; an undated
  task is dated by clicking its empty row. Since undated tasks got
  their own empty lane rows, `timelineSection()`
  (`kanban/js/18-timeline.js:249`) feeds `undated` into both `rows` and
  `tray`, and its own comment calls them two ways to date the same task.
  Dropping the tray means removing `tray` from the model, `Tray()` in
  `kanban/ui/TimelineBody.tsx:330` and its props, the tray card drop onto the
  scale along with `showTlTargetLine()` (`:448`) and its comments, the tray
  rules in `kanban/board.css` (~:871-883), and the tray checks in
  `kanban/test_timeline.mjs`. Dating an undated task then goes only through
  its empty row, by click or drag, which already works.
  Build: Sonnet. Id `timeline-drop-tray`.
  Files: `kanban/js/18-timeline.js`, `kanban/ui/TimelineBody.tsx`, `kanban/board.css`, `kanban/test_timeline.mjs`.
  Tests: `scripts/test-board.sh test_timeline.mjs test_timeline_reorder.mjs test_board.mjs`.
  Open: none.

- ~~**A task with no dates of its own draws an empty track on the timeline even
  when its sub-tasks are dated, so the row that heads the work shows nothing.**~~
  **Done, 29 Sep 2026.** A `span` mark (`tlSpanOf()`, `.tlspan`) runs from the
  earliest to the latest open sub-task date when the task has neither date;
  dragging it writes both dates onto the task, which then draws as a bar.
  `timelineRowModel()` (`kanban/js/18-timeline.js:170`) builds a mark only from
  the row's own `start` and `due`, so a dateless task under dated steps gets
  `mark: null` and `Mark()` in `kanban/ui/TimelineBody.tsx:135` draws nothing.
  `timelineTasks()` (`:53`) already has the steps' dates on `row.steps`, and
  `timelineScale()` (`:92`) already takes their min and max for the range, so
  the same fold on one row gives a span from the earliest step date to the
  latest. It would be a fourth mark kind beside `bar`, `trail` and `milestone`,
  drawn differently (an outline or hatched fill in `.tlbar`'s colour,
  `kanban/board.css:810`) so it reads as derived. The file header's rule that
  the view never invents a date holds as long as the span writes nothing: no
  `data-tldrag`, no handles, click opens the task as `data-open` does now.
  Build: Sonnet. Id `timeline-subtask-span`.
  Files: `kanban/js/18-timeline.js`, `kanban/ui/TimelineBody.tsx`, `kanban/board.css`.
  Tests: `scripts/test-board.sh test_timeline.mjs`.
  Open: does the span also show when the task has one date but not the other? Default: only when it has neither, since a single date already draws a diamond or a trail. Should dragging the span set real dates on the task? Default: no, it is read-only.

- ~~**A plan or a finished build only shows once the right sub-task is opened, so
  the task's own drawer never says an agent has brought something back.**~~ **Done, 20 Oct 2026.** Closed by the owner: the drawer moved to an Outputs section on 13 Oct and plans belong to the plan-first work on issue #3. The
  task drawer's side column is `sideFields`
  (`kanban/js/19-drawer.js:1506`): project, chats, dependencies, agenda,
  suggestions, Jira and history, and nothing from the agents. The only agent
  mark there is the status line `mountRunBlock()` puts at the top of the main
  column (`kanban/js/28-agent-runs.js:179`). The plan itself is reachable only
  through Read the plan on the Review the plan sub-task's own panel
  (`#f-readplan`, `19-drawer.js:1930`, with the `/plans.json` fallback through
  `planForTask()` at `:1996`), and the work only through the activity feed at the
  foot of each handover sub-task (`mountSubRun()`, `28-agent-runs.js:248`). A
  Plans section first in `sideFields`, built from `handoverSteps(t)` and
  `planRelFor()` (`28-agent-runs.js:65` and `:305`), would list the plan and the
  build output for the task with a line each saying what came back and when,
  opening the plan reader or the sub-task it belongs to, and saying "Nothing
  back yet" on a task handed over with no output, like the other sections'
  empty states.
  Build: Sonnet. Id `drawer-plans-section`.
  Files: `kanban/js/19-drawer.js`, `kanban/js/28-agent-runs.js`, `kanban/board.css`.
  Tests: `scripts/test-board.sh test_agent_runs.mjs test_subtasks.mjs`.
  Open: none. Settled 29 Sep 2026: the section shows only on a task with handover sub-tasks, and covers plans and builds both, headed "Plans and work".

- ~~**The Agents tab shows the Plan and Implement agents but none of the
  bucket planners that do the planning, and it still draws the bucket filters,
  which mean nothing there.**~~ **Done, 27 Sep 2026.** A Bucket planners section under the cards, from `/agents-planners.json`, and the bucket strip is hidden on the Agents view only. `renderAgentsView()` (`kanban/js/27-agents.js:100`)
  mounts `AgentsApp` over `/agents-api`, which finds agents by their
  `agent.json` and so sees the two runners, then adds one card per entry in
  `AGENT_CARDS` (`kanban/js/02-state.js`). The seven planners in
  `agents/plan-agent/<dataset>-<stream>-agent.md` never appear, though
  `kanban/server.py:2153` already works out per bucket whether one is on disk
  (`planning_agent_plan.bucket_agent()`, `agent_on_disk()`), so a small
  listing route could give the tab each bucket of the current list with its
  planner's name, or "fallback planner" where there is none, drawn as a section
  under the cards. Separately, `renderView()` (`kanban/js/18-timeline.js:847`)
  calls `renderFilterBar()` for the agents view, so `#bucketFilters`, the
  theme pills and `#editBuckets` show above a page they do not filter; the
  agents case should hide that strip and the next view should bring it back.
  Build: Sonnet. Id `agents-tab-bucket-planners`.
  Files: `kanban/js/27-agents.js`, `kanban/js/18-timeline.js`, `kanban/js/07-render-board.js`, `kanban/server.py`, `kanban/board.css`.
  Tests: `scripts/test-board.sh test_agents.mjs test_board.mjs`.
  Open: a section in the board's own `27-agents.js`, or rows inside `AgentsApp` in `PACKAGES/agents-engine`? Default: the board's own section, since the planners have no hours of their own and agents-engine is a second repo.
- ~~**A plan written by a background run cannot be read until the board is reloaded.**~~ **Done, 27 Sep 2026.** The drawer finds a plan in `/plans.json` when the note has no `Plan:` line, and the tick queue drains on focus, on leaving the Agents view and when a run this tab started finishes.
  The drawer's Read the plan button (`openPlanReader()`, `kanban/js/19-drawer.js:1791`)
  gets its file only from a `- Plan: plans/<file>.md` line in the review sub-task's note
  (`planRel`, `19-drawer.js:1847`). The Plan agent cannot write that line itself: it
  queues a tick in `tick-queue.json` (`core/tick_queue.py:99`), and the board applies it
  in `drainTickQueue()` (`kanban/js/10-reference-sections.js:1328`), which runs only when
  `todo.md` is loaded (`kanban/js/20-loading-saving.js:131`). So a run started from Run
  the Plan agent now, the Agents tab, or the overnight wake leaves a finished plan in
  `plans/` with no button, no note and no line anywhere on an open tab. Two changes close
  it: when the note has no `Plan:` line, the drawer finds the plan through `/plans.json`
  (`plan_listing()`, `kanban/server.py:1445`), whose entries already carry
  `about: task:<stableId>`, and the board drains the tick queue again when the tab
  regains focus or an agent run ends, not only on load.
  Build: Opus. Id `plan-reader-fallback`.
  Files: `kanban/js/19-drawer.js`, `kanban/js/10-reference-sections.js`, `kanban/js/20-loading-saving.js`, `kanban/server.py`.
  Tests: `scripts/test-board.sh test_subtasks.mjs test_one_board.mjs`.
  Open: drain on focus, or poll while a run is going? Default: on focus, and once when a run the tab started reports done, since a poll is a second autosave-shaped timer.

- ~~**A task with a start date and no due date can't be resized on the
  Timeline, only moved whole.**~~ **Done, 26 Sep 2026.** Every task's mark now
  has an edge at each end (`timelineRowModel()` in `kanban/js/18-timeline.js`).
  A trail's right edge sets the due date it is missing and turns it into an
  ordinary bar; its left edge moves the start. A diamond gets two strips at the
  edges of its day column, drawn beside it in `kanban/ui/TimelineBody.tsx`
  since the diamond is turned 45°: the left one draws out a start date behind a
  ghost bar, the right one moves the due date. Dragging the diamond itself still
  moves its due date. Steps stay drag-free. Checks for both in
  `kanban/test_timeline.mjs`.

- ~~**Every browser suite defaults to the live server on 8765, so a test that
  unlocks the tab is one autosave away from the real list.**~~ **Done, 25 Sep
  2026.** `scripts/test-board.sh` starts `kanban/server.py` over a temp folder
  holding one `_test` dataset seeded from `kanban/demo.md`, on a free port, runs
  the named suites (or `--all`) against it, prints one line per suite and the
  failures only, and removes the server, any Chrome and the folder on exit,
  Ctrl-C included. The server reads `TODOS_DATA_ROOT` (moves `data/` and
  `.current` with it), `TODOS_PORT` and `TODOS_NO_BROWSER`; unset, nothing
  changes. `agents/plan-agent/paths.py` and `core/tick_queue.py` read the same
  root, and Run the Plan agent now refuses on a scratch root. Each suite's
  headless Chrome takes `CDP_PORT` and `CHROME_PROFILE`, and a suite run without
  `BOARD_PORT` prints a one-line hint pointing at the script. It refuses to
  start if the data root resolves inside the repo's own `data/`, and checks the
  server answers with `_test` before any suite runs. Before this, six agents in
  one night each hand-rolled a second server, and one's scratch `.current`
  leaked into another's lookup.

- ~~**The board's drop line can point at the top of a column when other buckets' cards still sit above the dragged card's own bucket.**~~ **Done, 25 Sep 2026.** `dropLineAnchorEl()` in `18-timeline.js` anchors the line to the last other-bucket card when the dragged bucket has none above the pointer, instead of jumping to the column's true top. `renderBoard()` (`kanban/js/18-timeline.js:1048-1077`) already groups a mixed column by bucket in the DOM — `shown.forEach(bucket => ...)` fills `entries` one bucket at a time, and manual (non-priority) mode does no further sort — so with several buckets showing, bucket A's cards sit above bucket B's on screen. `insertAfterEl()` (`:1199`), which both `onZoneOver()` (`:1141`, the drop line) and `dropTask()` (`:1232`, the actual move) call, skips every card whose bucket differs from the dragged one (`other.bucket !== dragBucket`), so dragging a card up past another bucket's cards can leave `after` at `null` — meaning "top of my own bucket's cards" — while the line is drawn at the top of the column, above cards that are still visually there. The drop itself lands in the right place; only where the line points is wrong. The fix is for the line's position to resolve against the first element of the dragged card's own bucket-group rather than against the column's actual top when `after` comes back `null` and other buckets' cards precede it.

- ~~**A bucket's row in the editor says its name and nothing about what kind of work it holds, so telling two buckets apart means opening each one's brief.**~~ **Done, 25 Sep 2026.** `.bkrow` in `08-buckets.js` carries a `.bksummary` input reading and writing the brief's one-line summary. `openBucketEditor()`'s `draw()` (`kanban/js/08-buckets.js:184-213`) puts only the grip, the number, the colour dot, the name input and the Brief/Delete buttons on a `.bkrow` — the one-line summary that already exists in the brief's own template (`BUCKETS.md`, the line under the title, before the `<!-- NOT FILLED IN YET -->` marker) is nowhere on the row itself. A second input beside the name, reading and writing that same line, means `openBucketEditor()` reading each bucket's brief text up front (the same `bucket-brief.json` fetch `openBucketBrief()` already makes, `:319`) to populate it, and writing it back through `PUT /bucket-brief` (`:351`) on change — parsing out the second line the way the entry above this one already has to for its own split, so the two should land together rather than each writing its own reader for the same file's shape.

- ~~**The bucket brief editor is one textarea for a file with a fixed shape, so writing one means remembering the template rather than filling in its parts.**~~ **Done, 25 Sep 2026.** `openBucketBrief()` in `08-buckets.js` now draws title/summary and the four `##` sections as their own fields, parsed and reassembled by `parseBriefText()`/`serializeBriefText()`, with the `NOT FILLED IN YET` marker cleared automatically once a section gets real content. `openBucketBrief()` (`kanban/js/08-buckets.js:310`) reads the whole file into `briefText`, one string, and draws it as a single `<textarea id="briefBody" class="briefbody">` (`:346-347`), saved whole through `PUT /bucket-brief` (`:351`). Every brief is the same shape, laid out in `BUCKETS.md`'s template: a title line, a one-line summary, then four named `##` sections — The processes I run in this bucket, What already does it, Who is involved, What good looks like here — plus the `<!-- NOT FILLED IN YET -->` marker line that has to be deleted by hand once real content replaces it. Splitting the one textarea into a field per section means parsing the file into those parts on open (splitting on the `## ` headings, the way the template names them) and reassembling them in the same order on save, so the file on disk is unchanged in shape; the title line and one-line summary need their own small fields above the sections, and the marker's removal could become automatic — clearing once a section that used to be empty has something typed into it — rather than a line he has to remember to delete.

- ~~**The PA could be its own session, `claude --agent pa-agent`, and nothing
  rules that out.**~~ **Done, 25 Sep 2026.** `agents/pa_agent/pa-agent.md`, symlinked into `~/.claude/agents/`. `CLAUDE.md`'s "why pa is a skill" paragraph updated to say the PA also runs as a session agent now. `agents/pa_agent/PA-PLAN.md:46-67` only weighed a background
  subagent, which cannot ask questions, and a standalone Agent SDK build, and
  settled on skills. `agents/pa_agent/CLAUDE.md:35`'s "Why `pa` is a skill and
  not a subagent" repeats that reasoning. `--agent` makes the agent the whole
  session, so it converses the way
  `~/Code/AGENTS/business-advisor-agent/business-advisor-agent.md` already does.
  The build is one agent file carrying or pointing at `PA.md`, running the
  `pa-*` skills and sending every write through `pa`, so the one-writer rule
  holds. Link it into `~/.claude/agents/` like the business advisor, and rewrite
  the `CLAUDE.md:35` paragraph to say the PA exists as a session agent. No
  skill changes.

- ~~**The Buckets sheet reorders with ↑/↓ buttons where the drawer's own
  subtask rows already show the drag pattern to reuse.**~~ **Done, 24 Sep 2026.** Landed via Tenon's `bindReorder`, in the drag/drop reorder move covering bucket, column, drawer and timeline all at once. `openBucketEditor()`
  (`kanban/js/08-buckets.js:182`) draws each `.bkrow` with the shared
  `moveDeleteButtonsHTML()` trio (`:169`), wired to `moveBucket()` (`:426`) on
  click. The sidebar's subtask rows do the same reordering job with a
  `.grip` handle and native drag: `.sub` gets `draggable="true"` and a
  `<span class="grip">⠿</span>` (`kanban/js/19-drawer.js:1017-1018`), and
  `ondragstart`/`ondragover`/`ondrop` on each row (`:1208-1238`) track the
  dragged index in `subDrag`, toggle `.over-top`/`.over-bottom` past the
  midpoint of the row under the pointer, and call `moveSub()` on drop. Giving
  `.bkrow` the same grip, `draggable` attribute and three handlers, calling
  `moveBucket()` instead of `moveSub()`, would replace the ↑/↓ pair with the
  same interaction already proven in the drawer. `renumberBuckets()`
  (`:15`) already runs inside `moveBucket()`, so the row numbers and the
  written file stay correct however the drop lands.

- ~~**The board's chat opens as a fixed modal that cannot be moved or resized,
  though the chat engine already knows how.**~~ **Done, 25 Sep 2026.** `AIChat.create({ windowed: true, onRectChange: saveChatRect })` in `10-reference-sections.js`, rect persisted so the window reopens where it was left. `AIChat.create()` at
  `kanban/js/10-reference-sections.js:756` passes no `windowed` option, so
  `ChatWindow.tsx` (`PACKAGES/ai_chat_engine/src/ChatWindow.tsx:159`) takes the
  plain-modal branch, pinned at the 720px height `.aic-modal` sets in
  `src/chat.css:20`. `ai_canvas` already runs the other branch
  (`CardWindow.tsx:81`, `windowed: true`), which gives the window drag, resize
  and a grow from the rect handed to `growFrom()`, all verified there. Turning
  it on here means passing `windowed: true`, giving it a starting rect through
  `setRect()` (`src/controller.ts:537`) before `openNew()`/`openSession()`
  since the controller starts with none, and keeping the last `onRectChange`
  rect so the window opens where it was left. Nothing in the engine needs to
  change.

- ~~**The drawer's Tags section can edit or clear a tag the board does not own,
  but never add one.**~~ **Done, 25 Sep 2026.** `.tagchip-add` in `19-drawer.js`, refuses any key already in `RESERVED_TAG_KEYS`. `taskTagChips()` (`kanban/js/19-drawer.js:606`) turns
  every entry in `t.extra` into an amber chip, and `wireTagChips()` (`:656`)
  lets one be rewritten or emptied in place, so the edit half already exists.
  There is no control to write a new one: `tagsSection()` (`:633`) draws only
  the chips a task already has, and its empty state tells you to type
  `[key:: value]` into the task line by hand. An "Add tag" chip at the end of
  `.tagchips`, taking a key and a value and pushing `'[' + key + ':: ' + value + ']'`
  onto `t.extra`, would round-trip untouched through `readTags()`
  (`core/todo.js:111`) and the write-back at `:284`. The one rule it needs is
  a refusal when the key names a field the board already parses (impact, due,
  to, rank and the rest `readTags()` claims), since writing one of those
  into `t.extra` would put a second copy beside the real field. Bare chips with
  no key, which `taskTagChips()` marks read-only, would stay read-only.

- ~~**A task can carry `[to:: Plan agent]` or `[to:: Implement agent]` with no
  handover behind it, and nothing says so.**~~ **Done, 25 Sep 2026.** `check_handover_hygiene()` in `check_todo.py`, importing `pick.py`'s own naming logic rather than re-deriving it, reports a CHECK when the tag has no matching sub-task. `plannable()` (`agents/plan-agent/pick.py:63`)
  and `CLAUDE.md`'s "One board" section are both explicit that the tag alone is not
  a handover — what makes a task the Plan agent's is the `<id>-plan`/`<id>-implement`
  sub-tasks `handOver()` (`kanban/js/04-tier-two-the-one-thing.js:462`) writes
  alongside the tag, and a tag with no matching sub-task is deliberately skipped by
  the overnight run. That is the right behaviour for the planner, but nothing on
  the file's own side reflects it: `check_tag_hygiene()`
  (`agents/pa_agent/skills/pa/scripts/check_todo.py:707`) checks the tag's syntax
  and nothing else, so a task edited by hand — `pa`'s own SKILL.md documents
  writing the tag directly as an option — can end up looking delegated on the
  board with nobody ever planning it, and nothing flags the gap. Worth a check
  alongside `check_tag_hygiene()` that reads a `[to:: Plan agent]` or
  `[to:: Implement agent]` tag against `slug_states()`/`is_blocked()` the way
  `plannable()` already does, and reports a CHECK when the matching sub-task is
  missing.

- ~~**The personal and pet-projects lists still carry `ai:` tags, which their next save drops without giving the tasks an assignee.**~~ **Done, 25 Sep 2026.** The board had already dropped them on save. Recovered from the W38/W39 backups: the one open task still unassigned (the work-log tool, now on `work`) got `[to:: Plan agent]`, the UX replan already had it, the two ticked ones got nothing.
  Stage 1 of the one board migrated only `data/legacy/todo.md`. `personal` holds 2
  (1 full, 1 partial) and `pet-projects` 6 (2 full, 4 partial). Since `parseTask()`
  in `core/todo.js` drops `ai:` on read (`else if (key === 'ai') {}`), the board
  writes those lines back without it the first time either list saves, and nothing
  records what they were. The fix is the same run the legacy list had, through `pa`
  after a backup: an open task with `full` or `partial` gets `[to:: Plan agent]`, a
  ticked one gets nothing, and every `ai:` goes.

- ~~**`check_todo.py` asks for a `Prompt:` note on a task with the Implement agent even when an accepted plan already does that job.**~~ **Done, 22 Sep 2026.** The checker leaves out the Implement sub-task of a handover, and the task it sits under, since the plan is the brief.
  `check_prompt_coverage()` in
  `agents/pa_agent/skills/pa/scripts/check_todo.py` reads `[to:: Implement agent]`
  as the old `ai:full` and wants a prompt under it, because Delegate to Claude
  used to be built from prompts. The composition-patterns task (`id:q5e90b`)
  flags on the legacy list: it moved to the Implement agent because its plan was
  accepted, and the plan document is its brief. Settle it with stage 7 of
  `handover-one-board.md`, when the plan document becomes what a review sub-task
  points at, so the check can accept a plan in place of a prompt.

- ~~**The plans stream's `production` field is written and checked by `stream.py` but not declared in `stream.json`, so the shared work-streams package cannot see it.**~~ **Done, 22 Sep 2026.** Gone with the stream: `stream.py` and its manifest were deleted in stage 8 and a plan no longer carries `production:`.
  `PRODUCTION` (`agents/plan-agent/stream.py:83`) lists the four stages and `FM_KEYS` (`:84`)
  carries the key, but `agents/plan-agent/stream.json` names it under neither `fields` nor
  `states`. The board and `do` read it directly. To be discussed before anything is built: does
  it belong in `fields`, or is it a second state axis that `CONTRACT.md` should name? Moot
  since 21 Sep 2026: the sub-task entry at the top of Big makes the sub-tasks the only place
  a plan's state lives, so `state:` and `production:` leave the plan documents. It closes
  when stage 7 of `handover-one-board.md` lands.

- ~~**On a phone, Plans opens on its first column, an empty Backlog, with the plans waiting for review four columns to the right and nothing saying so.**~~ **Moot, 25 Sep 2026.** The Plans view it describes was removed in stage 8 (22 Sep) — no `PlansView.tsx`, folded into the one board.

- ~~**Plans reuses To do, Doing and Backlog from the Board to mean the agent's progress, so "Doing" there reads as "I am doing this".**~~ **Done, 21 Sep 2026.** Superseded by the one-board entry under Big, which folds Plans into the Board.
  The five Plans columns in `kanban/ui/PlansView.tsx` share three names with
  `RESERVED_TIERS` (`kanban/js/02-state.js:317`), on purpose, for parity between the two
  pages. Review finding 2 in `/Users/tiagopedras/Code/AGENTS/ux_agent/reviews/2026-09-21-to-dos-delegation/review.md`. Moot if the one-board
  entry under Big lands, so hold it until that is decided.

- ~~**The planning agent's fallback to `planning-general` never reaches `claude`.**~~ **Done, 21 Sep 2026.** `planner_for()` in `agents/planning_agent/plan.py` is the one place that decides which planner a bucket runs against, and both the main loop and `run_agent()` read it. `test_fallback_planner()` in `test_planning_agent.py` stubs `subprocess.run` and checks the `--agent` a bucket with no planner file actually reaches `claude` with.

- ~~**The string twins of Column and Card have no caller left in the app.**~~ **Done, 25 Sep 2026.** `chipHTML()`, `cardHTML()`, `colHTML()`, `colEmptyHTML()` and `cardShellHTML()` deleted from `09-columns.js` (684→455 lines); `cardModel()`, `setColCount()` and `numberBadgeHTML()` kept, since they're still live. `test_primitives.mjs` and `test_board.mjs` rewritten to pin markup captured live before the deletion. Stale comments fixed in `17-matrix.js` and `19-drawer.js`.

- ~~**Two inline Markdown renderers know different things.**~~ **Done, 26 Sep 2026.** Card, Overview, chain, timeline, report and project titles render through Tenon's `Markdown` (`kanban/ui/InlineMd.tsx`), and `TaskCard.tsx` takes its title as a string. `mdInline()` stays for the string-built drawer, chat cards and report bodies until the drawer is React. `mdInline()`
  (`kanban/js/10-reference-sections.js:687`) understands `[text](url)` links
  and `[placeholder]` markers as well as code, bold and italics, and the board
  runs every card title, plan summary and drawer note through it. Tenon's
  `Markdown` (`inlineNodes()` in the package) knows bare URLs and no link
  syntax, and is what the chat window uses. That difference is why
  `TaskCard.tsx` and `PlanCard.tsx` still take their title and summary as HTML
  through `dangerouslySetInnerHTML`. Teaching `Markdown` the link and
  placeholder forms, in Tenon, would let both take a string and drop the
  markup, and `mdInline()` would go once the drawer and the Overview bodies did.
  `inlineNodes()` in `PACKAGES/tenon` already handles both forms in source and
  `dist/`. What is left: tag Tenon at the next minor version and push the tag,
  move to-dos's `package.json` pin to it, then move `TaskCard.tsx` and
  `mdInline()`'s remaining callers onto Tenon's `Markdown`. `PlanCard.tsx` went
  with the Plans view and is out of scope.
  Build: Opus. Id `dual-markdown-renderers`.
  Files: `kanban/js/10-reference-sections.js`, `kanban/ui/TaskCard.tsx`, `package.json`, `PACKAGES/tenon`.
  Tests: `scripts/test-board.sh test_board.mjs test_overview.mjs`.
  Open: none.

- ~~**A new task lands in the first bucket in the file even when that bucket is
  filtered out.**~~ **Done, 25 Sep 2026.** `defaultAddBucket()` (`kanban/js/07-render-board.js`) now reads `state.bucketFilter`: one bucket toggled on means that bucket, several means the leftmost in `state.doc.buckets` order, none toggled keeps the old `buckets[0]` fallback. Covered in `test_board.mjs`.

- ~~**Opening a task from a plan throws away the Plans view to do it.**~~ **Moot, 25 Sep 2026.** `goToPlanTask()` and the Plans view it describes were removed in stage 8 (22 Sep) — folded into the one board.

- ~~**Nine checks in `kanban/test_projects.mjs` have been failing silently since
  the Projects view was ported to React on 13 Sep 2026.**~~ **Done, 25 Sep 2026.** All 16 `#projectsOut` occurrences renamed to `#projectsRoot`. One check (the "another view can take the container" guard) was passing vacuously — it checked absence of a selector that never existed post-port — fixed to actually test the guard. 52/52 passing, was 9 failing.

- ~~**Nothing the board puts in the URL ever reaches the browser's history, so
  Back never returns to the view or the card you just left.**~~ **Done, 18 Sep 2026.** `syncHash()` (`kanban/js/07-render-board.js:82`) takes a `push` argument, and the three moves that are a new place pass it: a view switch (`18-timeline.js`), opening a card and opening a project (`19-drawer.js`). The hashchange listener (`kanban/js/25-archiving.js:506`) closes the drawer when the fragment comes back without a `!task=`, which is what Back out of a card now means, and sets `restoringHash` while it works so a restore pushes nothing of its own. `syncHash()` at
  `kanban/js/07-render-board.js:82` builds the whole fragment —
  `#<view>/<bucket-slug>!task=<key>` — and writes it with
  `history.replaceState()`, which overwrites the current entry rather than
  adding one. Its own comment gives the reason: the hash setter would fire
  `hashchange` and could loop with the listener at
  `kanban/js/25-archiving.js:506`. That listener is already the right thing to
  land on, since it reads `parseHash()` and restores the view, the bucket
  filter and the open task, and its comment says Back and forward come through
  it; it simply never gets an entry to go back to. `history.pushState()` does
  not fire `hashchange` either, so the loop that replaceState was chosen to
  avoid is not an argument against it. What has to be decided is which
  transitions earn an entry: a view switch and opening a card plainly do,
  closing the drawer is the same navigation backwards rather than a new place,
  and a bucket-filter toggle would fill the history with a press per chip.
  Since `syncHash()` is called from `renderTabs()`, `openDrawer()` and
  `closeDrawer()` without knowing which it is serving, it needs to be told —
  a parameter at the three call sites in `07-render-board.js:129` and
  `kanban/js/19-drawer.js:1254`, `:1263` and `:1279`, rather than something it
  can work out from `state`.

- ~~**A note block written after a task's sub-steps disappears from the drawer.**~~ **Done, 18 Sep 2026.** A line back at the step indent or shallower ends the run of step notes and hands the rest of the body back to the task, in `splitBody()` (`core/todo.js`) and `split_body()` (`core/todo.py`) both. The Python half had no indent test at all, so the two were wrong in different ways. `core/fixtures/messages.json` carries the case.
  `splitBody()` at `core/todo.js:405` gives any indented line deeper than the
  step indent to `steps[steps.length - 1].notes`, from the first sub-step
  onwards, so an `Agenda:` heading and its children placed below the steps are
  read as notes on the last step rather than as a block on the task, and
  `agenda_topics()` finds nothing. `core/todo.py:559` does the same with
  `(steps[-1]["notes"] if steps else notes).append(line)`, so the board and
  every Python reader agree and both are wrong in the same way. The fix is to
  let a line at exactly the task's own note indent close the run of step notes
  and go back to `notes`, keeping the deeper lines under it with it — which is
  the distinction the grammar already makes everywhere else, and is why an
  Agenda written above the steps works and one written below it is silently
  lost. Worth a fixture case in `core/fixtures/` either way, since it is the
  kind of thing that reads as correct in the file and shows up as an empty
  section on the card.

- ~~**A board link posted in the chat modal should open its card in this tab.**~~ **Done, 18 Sep 2026.** URLs are linkified (`mdInline()` in `PACKAGES/ai_chat_engine/interface/chat.js`, and `inlineNodes()` in Tenon's `Markdown` since the window went to React on 19 Sep 2026), splitting on backticks so a URL quoted as code stays text, and a delegated listener in `kanban/js/10-reference-sections.js` closes the window when the click lands on a link to this page carrying a `!task=` or `!chat=`.
  Once the chat window turns URLs
  into links, clicking a `#!task=<id>` one changes nothing but the part after
  the `#`, which is already what the listener at `kanban/js/25-archiving.js:506`
  wakes on and what `parseHash()` at `kanban/js/02-state.js:154` reads. What is
  left on the board side is closing the chat modal when the click lands, so the
  drawer it just opened is not sitting behind it — `closeChat()` is already on
  the object `AIChat.create()` returns, and the fallback stub at
  `kanban/js/10-reference-sections.js:785` would need the same key adding so a
  board loaded without the module does not throw.

- ~~**Finishing a plan takes the same two clicks, in the same places, as
  accepting one.**~~ **Done.** The sub-line opens with the column
  (`PLAN_COL_LABEL`), It is finished is last and unstyled in Ready to be
  produced, and the two confirms read "Move to Ready to be produced" and
  "Move to Done". Three new checks in `kanban/test_plans.mjs`. `openPlanModal()` (`kanban/js/13-plans.js:306`) puts its
  first button in one slot for every column: Accept it in Waiting for review,
  It is finished in Ready to be produced, both styled `agree`. The confirm
  sheets then repeat the pattern, with `acceptPlan()` (`:345`) and
  `finishPlan()` (`:392`) each putting their primary button first, and
  `showModal()` (`kanban/js/23-conflict-modal.js`) focusing that first button.
  An already-accepted plan opened in the belief that it was still waiting for
  review got marked finished by exactly those two clicks, and nothing on
  either sheet said which column the card was in. The fix is a sitting
  change across those three functions. The plan modal's sub-line should name
  the column the card is in now. It is finished should lose the `agree`
  styling and leave the first slot. Each confirm should say which column the
  card moves to, in the button label itself ("Move to Done").

- ~~**A plan sent back for replanning cannot be dragged from To do to Backlog.**~~
  **Done, 21 Sep 2026.** Superseded by the one-board entry under Big, which
  removes Plans' To do and Backlog. **Could not reproduce, 15 Sep 2026.** Driven both ways in a locked tab
  against a stubbed `/plans.json` — a synthetic `DragEvent` sequence, and a
  real pointer-driven drag through Chrome's own drag interception
  (`Input.setInterceptDrags` plus `Input.dispatchDragEvent`, which is the only
  way to get the browser's real HTML5 drag rather than events shaped like one).
  Both arrangements behave: Backlog lights `.coldrop`, the drop posts
  `to:"backlog"` with `owner:"me"`, and the task joins the hold list. Tried
  with an empty Backlog and with a populated one, dropping on the column body
  and on a held card inside it, with the sent-back plan alone under the queue
  and with two queue rows above it.

  So whatever he saw is not in this path, and the next report of it wants the
  thing this one could not give: what actually happened on screen — Backlog
  never lighting, the card snapping back, or a toast. Reported 15 Sep 2026.

- ~~**A plan sent back looks like a different kind of card from the queue rows
  above it in To do.**~~ **Done, 15 Sep 2026.** `queueRowNode()`
  (`kanban/js/13-plans.js`) builds a `PlanCard` now rather than a bare `Card`,
  the way `heldPlanCardNode()` already did in Backlog, so the two cards under
  one heading saying "plan this tonight" are one card shape and only the
  eyebrow differs — "no plan yet" against a sent-back plan's "planning again".
  It keeps the two things a plan card has no use for, its rank (which is what
  a drag in this column edits) and its Hold button (since there is no plan to
  open instead); the `.qwhy` line is the card's own summary now, which is the
  slot a plan's standfirst takes, and the rule is gone from `board.css`.
  `PlanCard` gained `position` and an `attrs` passthrough for the four drop
  handlers a queue row carries and a plan never does.

- ~~**Plans' To do column does not say when the next run is, and Waiting for
  review does not say when the last one was.**~~ **Done, 15 Sep 2026.**
  `schedWhen()` in `kanban/js/14-schedule.js` is the one date format all three
  places now share — the schedule modal's own Next line, and the two column
  descriptions. `renderNextRun()` fetches `/schedule.json` once when Plans
  paints, keeps the planning agent's next wake in `nextRunAt`, and
  `renderStatus()` leads with "Next run Wed 16 Sept, 00:15." and follows it
  with the window reading as a second sentence. A failed fetch is silent: the
  line still has the window sentence to say. `renderDoneStats()` leads with
  "Last run Tue 15 Sept, 00:15" rather than a sixteen-character slice of an
  ISO string.

- ~~**The dashed drop outline on a Plans column collides with the cards inside
  it.**~~ **Done, 15 Sep 2026.** It was the offset. `.coldrop` and `.coldeny`
  (`kanban/board.css`) go on `.colbody`, which fills the column's inside, and
  `outline-offset:-4px` pulled the dashed line 4px into the body's own 9px
  padding — five pixels from the cards' borders, which is what read as tangled.
  Both are `outline-offset:-1px` now, so the line sits flush with the column's
  wall and the cards keep the body's full padding clear of it, with the radius
  matched to the column's 12px less its 1px border.

- ~~**⌘↵ does not submit a modal's form.**~~ **Done, 15 Sep 2026.**
  `modalKeys()` (`kanban/js/23-conflict-modal.js`) handles ⌘↵ and Ctrl+↵ beside
  Escape: it clicks `.foot .btn.primary`, so it goes through the same handler a
  press does and covers every form `showModal()` draws now or later. It fires
  only from inside a text field — `isTextField()` beside it, which counts a
  textarea, a contenteditable and the prose-ish input types and nothing else —
  so a plain confirmation like `offerReload()`'s cannot be answered by a stray
  shortcut.

- ~~**On a phone the Board gives no sign of which column is on screen or how
  many there are.**~~ **Done, 15 Sep 2026.** `renderColTabs()` in
  `kanban/js/18-timeline.js` draws the strip and `#colTabs` in `index.html`
  holds it — a sibling of `<main>` rather than a child, because main is what
  scrolls horizontally and anything inside it would scroll away with the
  columns. It is drawn at every width and hidden by CSS above 640px, so there
  is one breakpoint to keep in step rather than two. The lit tab is found by
  nearest left edge rather than by dividing `scrollLeft` by a column's width:
  the arithmetic would be wrong the moment the columns stop being one width,
  and a measurement costs nothing at six columns. Tapping one scrolls it in,
  which the snap then lands exactly. Covered by `kanban/test_phone.mjs`.

- ~~**The Column stepper in the drawer runs its labels into each other at phone
  width, and on a phone it is the only way to move a card.**~~ **Done, 15 Sep
  2026.** `stepPickerHTML()` (`kanban/js/19-drawer.js`) draws the slider and a
  native `<select>` of the same stops in one wrapper, and `.steppick`'s rule in
  `board.css` picks which shows at the existing 640px breakpoint — so the
  component never has to know the width, and a window moved between screens is
  never told the wrong one. `wireStepPicker()` wires both to one `onCommit`,
  and every commit re-renders the drawer, so the two cannot disagree. Impact
  and Effort keep their sliders at every width: they are scales, where Column
  is a pick from a list. Covered by `kanban/test_phone.mjs`, at both widths.

- ~~**Two things on the board only reveal themselves on hover, which a phone
  never does.**~~ **Done, 15 Sep 2026.** `.sortbtn` takes `opacity:1` under
  `@media (hover:none)`, so the control stops reading as disabled on a touch
  screen. The Matrix dot is the bigger half: a click or a tap now pins its
  preview rather than opening the drawer, at every width, and the pinned
  preview carries `.mopen` — the one control that opens the task. `mPinned` in
  `kanban/js/17-matrix.js` is what stops a hover moving a pinned preview off
  its dot, and `.mpreview.pinned` is the only state that takes pointer events,
  so a hover preview still cannot intercept a click meant for what is under it.
  A click outside it or Escape unpins. The hint carries both words,
  `.hoverword` and `.tapword`, swapped in CSS rather than decided once at
  render time. Covered by `kanban/test_matrix.mjs` and `kanban/test_phone.mjs`.

- ~~**A cancelled task and a finished one are indistinguishable once they leave
  the file, so every count of completed work quietly includes work nobody
  did.**~~ **Done, 15 Sep 2026.** `cancelled` and `archived` are first-class
  fields in both parsers now — `core/todo.js` and `core/todo.py` — and both
  serialisers write them. `countsAsFinished()` in `core/todo.js` and
  `counts_as_finished()` in `core/todo.py` are the one rule, and the three
  places that counted a tick ask it instead: `parseArchiveEntries()`,
  `completedRecently()` and `trendEntries()` in `kanban/js/12-reports.js`, and
  `completed` and `done_today` in `core/aggregate.py`, which asks it of the
  archive as well as the live file. `check_cancelled()` in `check_todo.py`
  reports either tag on an unticked task as a FIX. On the board a cancelled
  task is an ordinary done card wearing one more chip, amber rather than red —
  it is a normal answer, and red on a card in Done would read as an error.

  One thing went the other way from what this entry proposed. The serialiser
  writes both tags whether or not the task is ticked, where `done:` is guarded
  by the tick. An unticked one is most likely a tick that was forgotten, which
  is what the checker says, and dropping the tag on the next autosave would
  throw that away rather than let him fix it. Covered in `core/fixtures/`
  (five new cases, generated), `core/test_reports.py`,
  `kanban/test_reports.mjs` and `kanban/test_archiving.mjs`.

- ~~**The plan modal is a fixed size, so a long plan reads through a 912px
  window however big the screen is.**~~ **Done, 15 Sep 2026.**
  `.sheet.wide.planmodal` takes `resize:both` with its caps lifted to the
  viewport (96vw by 92vh) and floors under it, and `wirePlanModalSize()`
  (`kanban/js/13-plans.js`) applies the stored size on open and records the
  next one, the way `tlLabelWidth` already is. History stays at 198px and the
  main column takes the extra room, which it already did. The native corner
  rather than a handle of its own, and `.planmodal .foot` buys it 20px of
  clearance from the last button — cheaper than a second grip to build and to
  explain. The narrow layout under 700px overrides both dimensions with
  `!important`, so a size dragged out on a desktop is inert on a phone.

  One thing worth keeping: the observer stores a change away from the size the
  sheet opened at rather than skipping its own first callback, because an
  attach and a drag in the same frame coalesce into one callback and the skip
  would swallow the drag.

- ~~**The reason box on Turn it down is an unstyled browser textarea.**~~
  **Done, 15 Sep 2026.** `#declineWhy` carries `redowhy` rather than the
  undefined `redoinput`, and `.redowhy`'s comment says it covers both modals.

- ~~**Eleven places on Plans still set a class on a node React owns, and
  nothing says which of them is safe.**~~ **Done, 13 Sep 2026.**
  `kanban/ui/test_primitives.mjs` now greps `13-plans.js` for every
  `classList.add/remove/toggle` call and fails if it carries anything past the
  six known-safe transient classes (`dragging`, `coldrop`, `coldeny`,
  `over-top`, `over-bottom`, `hidden`) — so a class that should have been a
  prop, or a wrapped-handler regression like the two the 13 Sep port already
  fixed, fails the suite instead of going quiet. The same check runs against
  `26-projects.js`, `12-reports.js` and `15-backups.js` and fails if any of
  them pick up a `classList` call at all, since none of the three needs one
  today.

- ~~**The coloured stripe on a card is thinner than it reads.**~~ **Done,
  13 Sep 2026.** The shared card rule, `.card, .repitem, .chaincard`
  (`kanban/board.css:2010`), now sets `border-left:4px solid
  var(--bc,var(--line))` with `padding:9px 10px 9px 8px`, so the two together
  still read as the component's 12px against 10px on the right — the same
  asymmetric pairing the comment above it already argued for, just
  re-balanced against the wider stripe. `.card.nostripe, .repitem.nostripe`
  keeps its own 1px width and 11px padding, unaffected either way.

- ~~**The Completed total names its own window a second time, right next to the
  picker that already says it.**~~ **Done, 13 Sep 2026.** The `.totalw` span is
  gone from `completedByCategoryReport()`, and with it `reportWindowLabel()`,
  which fed nothing else, and the two `.totalw` rules in `board.css`. The line
  now reads "N tasks finished across M categories" under a picker that already
  says which window it means. `completedByCategoryReport()`
  (`kanban/js/12-reports.js:285-289`) renders `'<span class="totalw">' +
  esc(reportWindowLabel()) + '</span>'` after "N tasks finished across M
  categories", so the label reads "12 tasks finished across 4 categories the
  last 30 days" directly under the Show picker that already reads "Past 30
  days". `reportWindowLabel()` (`:87`) only exists to feed that one span —
  dropping the `<span class="totalw">…</span>` clause leaves the sentence
  reading "N tasks finished across M categories", and the function and its
  sibling `reportWindowPhrase()` (`:79`, still used by the empty state and by
  `recentAccomplishmentsReport()`) can stay as they are.

- ~~**Weekly pace only ever draws as a line, with no way to see it as
  bars.**~~ **Done, 13 Sep 2026.** A `trendChartType` var beside `trendHidden`,
  same in-memory-only pattern, and `weeklyTrendReport()` branches on it: bars
  stack rather than group, scaled against each week's own total rather than
  any single bucket's peak, since a stack's height is the total. Line stays
  the default. The toggle is a `.tabs.small` pair in a new `.trendhead` row
  beside the "Weekly pace" heading, wired through the same delegated `#lists`
  listener as the bucket key, and `kanban/test_reports.mjs` covers the chart
  at rest and both directions of the switch.

- ~~**The counted reports carry a caveat about undated finished work that can
  never appear.**~~ **Done, 13 Sep 2026.** `undatedDoneCount()` and the
  sentence it guarded in `countedLeadHTML()` (`kanban/js/12-reports.js`) are
  gone, along with `kanban/test_reports.mjs`'s assertion of the nought.

- ~~**`pa-do` is filed with the skills that read and write his to-do list, and it
  is the only one of them that makes work happen.**~~ **Done, 13 Sep 2026.**
  Moved to `agents/implementing_agent/skills/do/`, dropping the `pa-` prefix
  since it isn't the PA's. The `~/.claude/skills/pa-do` symlink now points
  there as `do`, and every reference — `CLAUDE.md`, `agents/pa_agent/CLAUDE.md`,
  `PA-PLAN.md`, `pa/SKILL.md`, `planning_agent/README.md`,
  `implementing_agent/README.md` and `implementing-agent.md`,
  `planning_agent/plan.py`, `kanban/server.py`, `kanban/js/13-plans.js`'s own
  `/pa-do` hint text, `pa-skills.svg`'s label, and `SKILLS.md` (moved into the
  implementing agent's own table) — now says `do` instead.

  Its own SKILL.md says so —
  "This is the only skill in the set that causes work to happen rather than
  recording a decision about it" — while the other eight under
  `agents/pa_agent/skills/` all read `todo.md` or write it after a conversation.
  Execution is already its own thing with its own manifest, board, owner and
  lock: `agents/implementing_agent/stream.json`, `kanban/js/27-execution.js`,
  `data/.implementing-agent.lock`, and `agents/implementing_agent/implementing-agent.md`
  for the agent itself. None of that is the PA's, and the `pa-` prefix is what
  sends the next reader looking for it in the PA's brief, where nothing about
  execution lives. Moving it to `agents/implementing_agent/skills/` under a name
  without the prefix costs the folder move, repointing the
  `~/.claude/skills/pa-do` symlink, and the eleven references that name it by
  string — `CLAUDE.md:121` and `:167`, `agents/pa_agent/CLAUDE.md:24`,
  `agents/pa_agent/PA-PLAN.md:246` and `:259`,
  `agents/pa_agent/skills/pa/SKILL.md:305`, `agents/planning_agent/README.md:154`,
  `agents/implementing_agent/README.md:33`, `:38`, `:67`,
  `agents/implementing_agent/stream.py:21`, plus the label in
  `agents/pa_agent/pa-skills.svg:66` and the assertion in
  `kanban/test_execution.mjs:187`.

- ~~**The Reports window picker is the last segmented control that is not the
  shared tab.**~~ **Done, 13 Sep 2026.** `reportWindowSegHTML()`
  (`kanban/js/12-reports.js`) now emits `<span class="tabs small">` with
  `.tab`/`.tab.on` children, and `.repwindow-seg` and its three rules are gone
  from `board.css` — replaced by `.tabs.small` (`flex-wrap:wrap`, so it still
  wraps rather than pushing the date range off the edge) and `.tabs.small .tab`
  at the smaller of the Figma Tab component's two sizes: 12px, padding 4/9.
  Wiring was untouched — `#reportWindow` and `button[data-window]` didn't care
  which class drew them. `node kanban/test_execution.mjs`,
  `test_plans.mjs`, `test_schedule.mjs`, `test_chats.mjs`, `test_projects.mjs`
  and `test_notes.mjs` all still green (270 checks), plus a throwaway headless
  check that the picker renders as `.tabs.small` with seven `.tab`s and still
  switches and re-renders on click.

- ~~**`.aic-addsub` is the one small button still outside `.btn`.**~~ **Done,
  13 Sep 2026.** It already matched `.btn.dashed.small`'s size, padding and
  radius; the one real difference was font-weight, 600 against 560. Fixed in
  `PACKAGES/ai_chat_engine/interface/chat.css`, which both `to-dos` and
  `ai_canvas` loaded then (the rule now lives in `kanban/board.css`, since the
  window went to React on 19 Sep 2026 and that package no longer has a list
  section), so `+ New chat` / `+ Attach` now weigh the same as every
  other small dashed button in either app.

- ~~**The night's size is set in dollars, and nothing says how many plans he
  wants.**~~ **Done, 13 Sep 2026.** `max_plans` joined `budget` in
  `schedule.py`'s `DEFAULTS` (0, meaning no cap of its own), `load()` clamps a
  bad value to it, and `dashboard.py` gained the field and its setter, plus a
  headline saying what 0 means. `plan.py`'s batch loop stops on it, beside the
  budget and the floor, with the same `stopped` message shape.

  Building it turned up a bigger gap than the one this entry named: `run.sh`
  was not passing the schedule's `budget` down either — the dashboard's
  "Budget, night" field has been disconnected from every real run since it was
  built, silently falling back to `plan.py`'s own `$12` constant regardless of
  what the page said. `run.sh` now reads the schedule once, before invoking
  `plan.py`, and passes both `--budget` and `--max-plans` down — skipped for
  `--task`, which has no batch loop for either to stop, and skipped for either
  flag a caller already passed by hand, so a manual override still wins.
  `agents/planning_agent/test_planning_agent.py` covers the schedule
  round-trip, the dashboard field and setter, and that both scripts carry the
  wiring.

- ~~**Board, Matrix and Timeline take three tabs for three ways of drawing the same tasks.**~~ **Done, 12 Sep 2026.** The three collapsed into one tab, `renderViewTabs()` (`kanban/js/18-timeline.js:734`) drawing the current one plus a chevron that opens a `.dropdown-panel` of the three — same `group:'draw'` marking on their `viewDefs()` entries (`kanban/js/11-chat-cards.js`), same view ids, same fragments.

- ~~**Token Session and "What runs on a clock" take a whole track on Plans for two cards nobody reads across.**~~ **Done, 12 Sep 2026.** Both moved into a modal, `openRefCards()` (`kanban/js/13-plans.js`), opened from a button on the Backlog card's head. The grid is back to four tracks.

- ~~**`plans/actioned/` is read as though it were a night, and two things break on 5 October 2026 when the first folder is old enough for `prune()` to make it.**~~ **Done.** `kanban/server.py:909` now carries the fix: a plan pruned into `plans/actioned/` is no longer read as though its night were called "actioned" — `redoReplaced()` (`kanban/js/13-plans.js:548`) checks `p.resolution === 'superseded'` rather than comparing night strings.

- ~~**The companion shows the plans the night wrote and says nothing about the run that wrote them.**~~ **Done.** `companion/src/main/night.ts` reads `run.json` off the night's own folder and the renderer draws a summary line above the plan cards, per `companion/src/shared/types.ts`.

- ~~**The Reports window picker is a dropdown, so the seven ranges it holds are invisible until it is opened.**~~ **Done.** `repWindowHTML()` (`kanban/js/12-reports.js:829`) now emits `.repwindow-seg` as a row of buttons rather than a `<select>`.

- ~~**A plan spends most of its words before it gets to what to do.**~~
  **Done, 11 Sep 2026**, by a different route than the one written here. Capping
  the two front sections would have kept a plan carrying research he has no
  reason to read twice, so the file now holds five sections and the board shows
  three of them. `Context` is the night's research trail — what it read, the
  standing constraints, what it ruled out and why, what it could not establish —
  and `History` is one line per revision; `mdBlocks()`
  (`kanban/js/12-reports.js`) takes a `drop` list and leaves both out of the
  render, named rather than positional so a plan written before this still
  draws. What is shown is `Summary`, which says what is proposed rather than
  what the situation is, `Findings` as bullets, and `Proposed plan`, with
  `Needs you` under it. Under 300 words of his reading against 450 before.

  The hidden half is not dead weight: the implementing agent is handed the plan file
  and reads `Context`, and so does the next night when he sends one back, which
  is what the entry below this one turned out to be about.

- ~~**A numbered list in a plan renders as one run-on paragraph.**~~
  **Done, 11 Sep 2026**, as written here: an ordered branch beside the bullet
  one, `flushList()` closing whichever kind is open, and a `.repdoc .repnum`
  rule that leaves the browser's own numbering alone. It became urgent rather
  than untidy once `Proposed plan` was one of the three sections he sees. The
  original entry follows.

  **A numbered list in a plan renders as one run-on paragraph.** `mdBlocks()`
  at `kanban/js/12-reports.js:598` knows one bullet shape,
  `/^[-*]\s+(.*)$/`, so a line opening `1.` misses it, falls through to the
  paragraph branch, and is joined to its neighbours with a space by
  `flushPara()`. Every plan hits it: `agents/planning_agent/PLAN-BRIEF.md` asks
  for the course of action and the open questions as numbered steps and the
  planners write them that way, so the file on disk is right and the renderer
  is what is wrong, which also means fixing it once beats editing six planner
  briefs. It wants an ordered branch beside the bullet one, `/^\d+[.)]\s+(.*)$/`,
  with `flushList()` closing whichever kind is open and emitting `<ol
  class="repnum">`, and a `.repdoc .repnum` rule beside `.repbul` at
  `kanban/board.css:1410`, since that one sets `list-style:none` and draws its
  own middot in `::before`, which would swallow the numbers. The same function
  draws written reports and the drawer's Description field, so
  `kanban/test_notes.mjs` and `kanban/test_plans.mjs` both want a case for it.

- ~~**The diagonal stripes marking a weekend on the timeline read heavier than the working days either side of them.**~~ **Done.** `.tlweekend` (`kanban/board.css:638`) narrowed the solid band to 3px in the 12px repeat.

- ~~**A message on an Overview card runs to 400px before anything trims it, which is twenty lines of a column that holds three cards.**~~ **Done.** `.ref .msg` (`kanban/board.css:1783`) clamps to four lines (`-webkit-line-clamp:4` — three left the truncation label covering the last readable line, so it settled one line taller than first proposed) rather than a 400px height cap; `capMsgCards()` needed no change.

- ~~**The board's canvas has no way to straighten itself back out once dragging
  has piled boxes and cards on top of each other.**~~ **Closed 12 Sep 2026 —
  the canvas went instead.** A Tidy control was built for it on 10 Sep, ported
  from `tidyCanvas()` in `~/Code/ai_canvas`, and both it and the view it
  straightened were removed when the canvas came out of the board. The cards
  survive in the drawer's Chats field, stacked rather than placed, so there is
  nothing left to straighten. `ai_canvas` keeps its own version.

- ~~**The button that edits columns sits next to the button that edits buckets, not next to the control that filters by column.**~~ **Done.** `#editTiers` (`kanban/index.html`) now sits inside `#statusWrap`, beside the Status filter it actually governs.

- ~~**A project whose every task is done still wears the same "Live" tag as one with work outstanding.**~~ **Done.** `projectItemHTML()` (`kanban/js/26-projects.js:75`) now reads a third state, `.tag.projcompleted`, when `live && open === 0`.

- ~~**Delegate to Claude prints `rank:` as the row number but offers no way to change it, so the only way to reorder the list is to retype the tag on every task by hand.**~~ **Done.** `delegateSection()` (`kanban/js/10-reference-sections.js:585`) now renders a `draggable` grip on every ranked row, wired the same way the timeline's own drag-to-reorder is.

- ~~**Counted from the list weighs every finished task the same, so a bucket that closes out three L tasks reads identically to one that closes out three S ones.**~~ **Done.** `completedByCategoryReport()` (`kanban/js/12-reports.js:223`) now sums `EFFORT_N` per bucket alongside the task count, and says so plainly when nothing finished carries an effort tag.

- ~~**A recap he could paste into a status update means flattening the one report that already lists titles, not building a new one.**~~ **Done.** `recentAccomplishmentsReport()` (`kanban/js/12-reports.js:295`) is in `reportDefs()` alongside the other two.

- ~~**The planning agent's lock can sit held for a full day with nothing wrong, because staleness is judged by age alone.**~~ **Done.** `run.sh` writes the holder's PID to `$LOCK/pid` and tests it with `kill -0` before trusting the 2-hour mtime window at all; a dead PID clears regardless of age.

- ~~**Every plan comes back the same shape and the same length, whether the task needed three sentences or three days.**~~ **Done.** `PLAN-BRIEF.md` has a third shape, "### When the answer is short", and the fold bar is phrased as ask early rather than as a last resort.

- ~~**The Bucket field's dropdown button carries no chevron, so it doesn't read as a dropdown at rest.**~~ **Done.** `.bucketbtn::after` (`kanban/board.css:2164`) draws the chevron, flipped via `.open` the same way `.tlchevron` already does.

Otherwise nothing standing. The three entries that were here are done, and what
they settled is written up in the README rather than left here:

- A task in the companion's menu opens that card. The fragment carries both now
  — `#<view>!task=<key>` — the view segment doing exactly what it did before and
  the task segment opening a drawer over whatever is showing. It is the fragment
  rather than a query string on purpose: a link differing only after the `#`
  raises the tab that is already open instead of giving a second tab on one list.
- The companion knows the holidays, UK and Portuguese both, so a day off is
  quiet and the menu names the holiday and its country rather than just going
  silent. They are generated from the rules rather than kept as a table, so
  there is no year for the list to run out in, and `test_todo.py --online`
  re-checks them against gov.uk and Nager.Date.
- One `repeat:` grammar, in `core/todo.py`. `check_todo.py` imports it straight
  from the repo, and `core/test_todo.py` still holds the board's own answers as a
  frozen table, so the JavaScript third copy cannot drift either.

## Big

- **Touch dragging does nothing on a phone or tablet.** Bench's board drag is HTML5 drag and drop through Tenon's `useCardDrag` (`kanban/ui/BoardView.tsx:30`), and a touch press gives `touchstart`, `pointercancel` and `touchend` with no drag; the page does not scroll either. Chrome's touch emulation cannot start an HTML5 drag, so this is unproven without a real phone or tablet, but nothing in Bench handles touch drags itself. It needs a pointer-based drag in the shared hook, which is Tenon's to build for both apps, and a long-press to start so scrolling still works.
  Build: Opus. Id `touch-card-drag`.
  Files: `kanban/ui/BoardView.tsx`, `kanban/test_board.mjs`.
  Tests: `scripts/test-board.sh test_board.mjs test_phone.mjs`.
  Open: long-press or a drag handle on phones? Default: long-press on the card, a handle only if long-press clashes with scrolling.

- **Old Tenon (0.26.0) is still loaded beside Tenon 1, for the parts Tenon 1 does not have.** `@tiagopedras/tenon` stays in `package.json` and `vite.config.ts` copies its `tenon.css` and `tenon-react.css` into `kanban/dist`, because Markdown (`kanban/ui/InlineMd.tsx`), Calendar, DateButton, Dropdown, StepSlider, TagChip and TagChipAdd, DragHandle and `useReorder` (`kanban/ui/DrawerFields.tsx`), `bindReorder` (`kanban/ui/TimelineBody.tsx`), Card, Pill and Tag on Overview (`kanban/ui/OverviewBodies.tsx`), Column and ColumnEmpty on Backups, RefCards, Sections and Timeline, ToggleChip in the drawer and the phone sheet's `Modal` in `kanban/ui/HeaderBars.tsx` still come from it. About 46 `tenon-` class names sit inside HTML strings in `kanban/js` and 827 `tenon-` selectors in `kanban/board.css`. The `data-slot="app-header-tab"` and `data-slot="segment"` hooks (`CLAUDE.md:160`) exist only to make old Tenon's rules step aside and go with it. It comes out once Tenon 1 has the missing parts or Bench keeps its own.
  Build: Opus. Id `old-tenon-out`.
  Files: `package.json`, `vite.config.ts`, `kanban/board.css`, `kanban/ui/index.ts`, `kanban/ui/DrawerFields.tsx`, `kanban/ui/OverviewBodies.tsx`, `CLAUDE.md`.
  Tests: `scripts/test-board.sh --all`.
  Open: wait for Tenon 1 to grow the parts, or copy them into Bench? Default: wait, since Binder needs the same parts.

- **There is no Cancelled column, so a task decided against sits in Done wearing an amber chip, and the `cancelled:` tag is the only thing that says so.** The plan is to drop the tag and let the heading carry the meaning: a new `Cancelled` heading, last in the file's order so the board draws it to the right of Done (a bucket's headings are drawn in reverse). Today a cancelled task is a ticked task with `cancelled:` (`core/todo.js:160`, `core/todo.py:202`), `gatherDone()` at `core/todo.js:413` and `gather_done()` at `core/todo.py:323` sweep every ticked task into Done, and the chip is drawn at `kanban/js/09-columns.js:373`. After the change both gatherers leave ticked tasks under `Cancelled` alone, `countsAsFinished()` (`core/todo.js:229`) and `counts_as_finished()` (`core/todo.py:156`) need to know a task's heading instead of reading the tag, and `Cancelled` joins `RESERVED_TIERS` (`kanban/js/02-state.js:425`). The migration runs on read, the way `TIER_RENAMED` does at `core/todo.js:45`: any task carrying `cancelled:` is moved under `Cancelled` and the tag is not written back, so the next save rewrites the file. The archive file holds cancelled entries too, read by `parseArchiveEntries()` (`kanban/js/12-reports.js:126`) and `core/aggregate.py:353`, so it needs the same read-side migration or its counts quietly include them again. `check_cancelled()` in `check_todo.py` and the "Cancelling a task" section of `CONVENTIONS.md:391` describe the tag and change with it. `archived:` is untouched.
  Build: Opus. Id `cancelled-column`.
  Files: `core/todo.js`, `core/todo.py`, `kanban/js/02-state.js`, `kanban/js/09-columns.js`, `kanban/js/12-reports.js`, `core/aggregate.py`, `check_todo.py`, `CONVENTIONS.md`.
  Tests: `node core/test_todo.mjs`, `python3 core/test_todo.py`, `node kanban/test_archiving.mjs`, `node kanban/test_reports.mjs`, `python3 core/test_reports.py`, `npm run check && npm test`.
  Open: none. Decided 17 Dec 2026: the column shows on every bucket by default, archive entries tagged `cancelled:` migrate to a `Cancelled` line, dragging a card out of Cancelled unticks it, and the list is backed up through the existing backups before the first migrating save.

- **The timeline shades weekends and shows no public holidays, though the server already knows them.** `timelineScaleModel()` (`kanban/js/18-timeline.js`) sends `weekends` from `tlWeekends()` and nothing else, and `kanban/ui/TimelineBody.tsx` draws each as a `.tlweekend` band. `holidays()` (`core/holidays.py`) already returns `{date: name}` for a country and region, and `board_holiday_regions()` (`core/owner_profile.py:198`) picks the calendar from the board owner's profile, but `kanban/server.py` only hands the page the country and region lists for Settings, never the dates. It needs the dates for the years on the scale sent to the page and drawn as one-day bands with the holiday's name, and a redraw when the country changes in `kanban/js/29-settings.js`.
  Build: Opus. Id `timeline-public-holidays`.
  Files: `kanban/server.py`, `kanban/js/18-timeline.js`, `kanban/js/29-settings.js`, `kanban/ui/TimelineBody.tsx`, `kanban/board.css`.
  Tests: `scripts/test-board.sh --all`, `node kanban/test_timeline.mjs`.
  Open: is the country the one on the account, or one set in the general board settings? Default: the general board settings, falling back to the board owner's account country when none is set there.

- **A meeting agenda can be read and copied in the drawer and not edited there.** `agendaHTML()` (`kanban/js/11-chat-cards.js:285`) draws the topics as a static list with a Copy button, and `splitDrawnNotes()` (`kanban/js/19-drawer.js`) holds the `- Agenda:` block out of the Description field, so changing a topic means asking the PA or editing `todo.md` by hand. Editing means adding, rewriting, removing and reordering topics and their context lines in `agendaSection()` (`19-drawer.js:1096`), and writing them back in the shape `readBlockNote()` (`kanban/js/10-reference-sections.js`) reads, which `agenda_topics()` (`core/todo.py:759`) has to keep agreeing with. It also has to work on a meeting with no agenda yet, where the section says only "None yet.".
  Build: Opus. Id `editable-agendas`. With `resizable-agenda-cards`.
  Files: `kanban/js/19-drawer.js`, `kanban/js/10-reference-sections.js`, `kanban/js/11-chat-cards.js`, `kanban/board.css`.
  Tests: `scripts/test-board.sh --all`.
  Open: one text box holding the indented list, or a field per topic? Default: one text box, two spaces for a context line, saved on blur like the Description.
  Open: is last cycle's agenda editable too? Default: no, it stays read-only.

- **A change queued from outside the board can vanish, because the board clears it from the queue before the list is saved.** `drainAddQueueOnce()` at `kanban/js/10-reference-sections.js:2019` applies each entry of `add-queue.json` to the document in the tab, calls `markDirty()`, then posts the ids to `/add-queue.json` at `:2039`, and the server deletes them there (`kanban/server.py:4157`). The change itself reaches `todo.md` only with the next autosave, up to about four seconds later (`AUTOSAVE_MS`, `kanban/js/24-autosave-watching.js:15`). Anything that drops the tab's document in between loses the change for good: the queue no longer has it, the file never got it, and nobody is told. `drainTickQueueOnce()` clears `tick-queue.json` in the same order at `:2134`, so agents' ticks, handovers and moves are exposed too.

  What was seen, on the shared server's `work` board, 15 Dec 2026, times in UTC, server on commit 734708a. Two changes were asked for through the Offdesk core: a `delete` of task `1v6xa8`, approved at 11:19, and a new sub-task `ooz5p7` under `bsek6u`. The board was reloaded several times and neither showed, which looked like a queue that was not draining. A read of the server at 11:28 showed the opposite: `add-queue.json` was last written at 11:19:39 and held neither entry, waiting or refused (its one entry was an unrelated refusal from 30 Nov). `todo.md` was last saved at 11:19:55, sixteen seconds later, with `1v6xa8` still in it and no sub-task under `bsek6u`. The service log showed `todo.md` being saved about every six seconds from 11:12 to 11:17, unexplained. The log names neither the tab nor the queue ids, so it cannot say which tab drained them.

  The likeliest cause, read from the code and not reproduced: `watchOnce()` at `kanban/js/24-autosave-watching.js:140` checks `hasOwnChanges()` at `:160`, then awaits `fetchList()` at `:163`, then calls `reloadInPlace()` without checking again. A drain that lands during that await is replaced by the server's copy and the tab is marked clean. Coming back to a tab runs the drain (`drainOnReturn()`, `kanban/js/20-loading-saving.js:178`), and a second tab or person saving every few seconds keeps the watcher reloading, so the two can meet. Other ways to the same loss, to rule in or out: the tab reloaded or closed before the autosave, past the `beforeunload` warning in `kanban/js/25-archiving.js:498`; `loadFile()` racing a drain the same way; and a save refused whole, with a 409 conflict or the 422 for an unknown assignee (`saveFile()`, `kanban/js/21-datasets.js:832` and `:861`), in a tab that is then reloaded. The six-second saves need their own answer: two open tabs answering each other is one guess.

  The fix has two halves. An entry should leave the queue only once a save that contains it has succeeded, so a lost document means it is applied again on the next load; and `watchOnce()` should check for unsaved changes again after its fetch. Applying twice is meant to be safe already (the comment above `changeFromQueue()` at `:1952`), except that an `edit` or `sub_edit` applied late could overwrite a newer edit. `credit_core()` (`kanban/server.py:812`) records who asked when the ids are posted, before the save that spends the credit, so that has to keep working once the clearing moves. `kanban/test_core_queue.mjs` stubs the queue and blocks every write, so nothing today tests a drain through to the saved file. The new test should fail first: drain during a watcher reload, and drain then drop the tab before the save, each ending with the change in `todo.md` or still in the queue.

  Until this lands, whoever queues a change should read the task back after the board has been open, and copy anything worth keeping off a task before asking for its delete.
  Build: Opus. Id `queued-changes-lost`.
  Files: `kanban/js/10-reference-sections.js`, `kanban/js/24-autosave-watching.js`, `kanban/js/21-datasets.js`, `kanban/js/20-loading-saving.js`, `kanban/server.py`, `core/add_queue.py`, `core/tick_queue.py`, `kanban/test_core_queue.mjs`.
  Tests: `scripts/test-board.sh test_core_queue.mjs`, `python3 core/test_add_queue.py`, `python3 kanban/test_core_routes.py`, `scripts/test-board.sh --all`.
  Open: who clears the queue, the tab after a good save or the server as part of the save? Default: the server, with the applied ids sent in the save itself, so writing the list and clearing the queue cannot come apart. Does the tick queue get the same fix in this build? Default: yes. Should the server log each queue id as it is applied or refused? Default: yes, the id, the kind of change and the board, never the text.

- **Bench's filter bar and its phone version are two separate builds, where Tenon is about to have one `FilterBar`.** `#bucketBar` in `kanban/index.html:119` with `.bucketbar` in `kanban/board.css:150` draws the desktop bar, and `PhoneChrome` in `kanban/ui/HeaderBars.tsx` plus `kanban/js/30-phone-chrome.js` draw the phone row, picker button and sheets, which click the desktop controls underneath. Once Tenon has `FilterBar`, `OwnerFilter` and `BottomSheet`, the bucket tabs go in the left slot, the two chips (`#mineChip`, `#agentFilterChip` in `renderFilterChips()`, `kanban/js/18-timeline.js:1143`) fold into `OwnerFilter` as "Me" and an Agents group, search joins the right slot on desktop, and `PhoneChrome`'s filter row goes. The top and bottom phone bars stay. Waits on the Tenon filter-bar plan and on a Tenon tag.
  Build: Opus. Id `bench-on-tenon-filterbar`.
  Files: `kanban/index.html`, `kanban/board.css`, `kanban/ui/HeaderBars.tsx`, `kanban/js/18-timeline.js`, `kanban/js/30-phone-chrome.js`.
  Tests: `scripts/test-board.sh --all`, `node kanban/ui/test_primitives.mjs`.
  Open: does the theme row (`renderThemeTabs()`) stay a second row? Default: yes, as an extra row under the bar.

- **Reports, Projects and Backups draw their own markup where Tenon now has views.** `kanban/ui/ReportsBlocks.tsx`, `kanban/ui/ReportsColumns.tsx`, `kanban/ui/ProjectsView.tsx` and `kanban/ui/BackupsView.tsx` each build their own lists and rows, while Tenon's `ListView` (grouped rows with counts) and `TableView` (sortable columns) came out of the same kind of screen. The work is to read each of the four against `ListView` and `TableView`, move what fits across, and note what Tenon still lacks as entries in its own file. Do it after the board and Overview move onto `BoardView`, since those settle the shared card and column first.
  Build: Opus. Id `reports-projects-backups-on-tenon-views`.
  Files: `kanban/ui/ReportsBlocks.tsx`, `kanban/ui/ReportsColumns.tsx`, `kanban/ui/ProjectsView.tsx`, `kanban/ui/BackupsView.tsx`.
  Tests: `scripts/test-board.sh --all`, `node kanban/ui/test_primitives.mjs`.
  Open: does Backups keep its preview pane? Default: yes, only the list of backups moves to `ListView`.

- ~~**Bench only runs on the owner's Mac as it stands, because the notifier, the shared packages, the scheduler view and the launchers all assume it.**~~ **Cancelled, 17 Dec 2026.** Bench runs on the OFFDESK server, so this no longer applies. Five places, each its own piece of work. (a) `NOTIFIER_DIRS` and `RVM_NOTIFIER_DIR` at `core/notify_due.py:80-81` name `/opt/homebrew/bin` and a Ruby gem folder under the owner's home, where `terminal-notifier` was installed, and `find_notifier()` quits quietly anywhere else; the Ruby path goes, and banners off a Mac come from `web-push-banners`. (b) `bench_root.packages()` at `core/bench_root.py:19` looks for a `PACKAGES` folder beside the checkout ($BENCH_PACKAGES overrides it), and `kanban/server.py:2335-2365` loads `ai_chat_engine`, `work-streams` and `agents-engine` from it, so a checkout alone answers 404 on those views; the fix is to install them the way Tenon already is, as git dependencies pinned to a tag in `package.json`, and read them from `node_modules`. (c) `_launchctl()` at `kanban/server.py:1549` shells out to the Mac's job scheduler for the agents' schedules; the view needs reviewing and the scheduler dependency taking out. (d) `.command` files (`run.command`, `companion/run.command`, `companion/dev.command`, `companion/package.command`) are tracked; they go into `.gitignore` and out of the index, kept on the owner's disk only. (e) Spend limits are not machine-specific: `core/settings.py:79` keeps them in `data/agents/fences.json`, and only a comment in `agents/bucket-agent/hooks.py:20` still names `~/Code/AGENTS/fences.json`.
  Build: Opus. Id `bench-run-anywhere`. With `web-push-banners`.
  Files: `core/notify_due.py`, `core/bench_root.py`, `kanban/server.py`, `package.json`, `.gitignore`, `agents/bucket-agent/hooks.py`, `README.md`.
  Tests: `python3 core/test_notify_due.py`, `scripts/test-board.sh --all`.
  Open: none. Decided 22 Nov 2026: the three packages are git dependencies, as Tenon is; the Schedules view is hidden off a Mac; the `.command` files are ignored and kept on the owner's disk only, with no replacement start script, since anyone else starts the server themselves; README step 7 stops naming `./run.command` and gives the build and `python3 kanban/server.py` instead.

- **Banners only reach the Mac that runs the poster, so a remote bench could not notify anyone and the local one stays silent unless `poster.py` is started by hand.** Every banner ends in `make_post()` at `~/Code/PACKAGES/notify/poster.py:144`, which shells out to `terminal-notifier`; the board's minute tick hands the same post function to `run_tick()` at `core/notify_due.py:385`, started from `kanban/server.py:4420`, and agents' lines arrive through `queue()` at `~/Code/PACKAGES/notify/notify.py:114`. Web push would add a second post function beside it: the board asks for permission once, a service worker registers the browser with the server, the server saves each device's subscription and signs sends with a VAPID key pair, and a library such as `pywebpush` delivers them. That works with the tab closed while the browser runs, on a phone only once the page is added to the home screen, and over HTTPS, which `localhost` counts as. The 08:30 to 20:00 window, the three-a-minute cap and the `task` and `view` deep links in `board_url()` carry over unchanged, since they sit in the drainers and not in the post step. Subscriptions are per browser, so they need a home in `data/<board>/` and a way to revoke one.
  Build: Opus. Id `web-push-banners`. With `bench-run-anywhere`.
  Files: `core/notify_due.py`, `kanban/server.py`, `~/Code/PACKAGES/notify/poster.py`, `~/Code/PACKAGES/notify/notify.py`.
  Tests: `python3 core/test_notify_due.py`, `python3 ~/Code/PACKAGES/notify/test_notify.py`.
  Open: keep `terminal-notifier` as well on the Mac? Default: yes, so a closed browser still banners. Where do subscriptions live on the server? Default: `data/<board>/push-subscriptions.json`, one entry per device.

- **The board is still 34 plain JS files in `kanban/js/`, with a React layer growing beside them in `kanban/ui/`, when Binder's Pipeline page is already React and TypeScript on Tenon.** The largest is `kanban/js/19-drawer.js` at 128K, and `kanban/js/18-timeline.js` at 62K, both writing straight into the DOM while `kanban/ui/` (24 files) draws the parts already moved, such as `kanban/ui/DrawerPanel.tsx` and `kanban/ui/TimelineBody.tsx`. Binder's Columns view on branch `feature/pipeline-columns` (commit e52479b) is the reference shape: Tenon components first, CSS that reads tokens only, one data client, and logic in small files, with its drag between stages in `web/src/lib/useColumnDrag.ts` at `~/Code/offdesk-io/binder/`. Moving the board over would mean one view at a time, starting with the Columns view in `kanban/js/09-columns.js`, so each view lands as a React component and the plain JS for it goes. The drag logic is meant to move into Tenon as a hook for moving items between columns, which means Tenon's `bindReorder` (already used for the drag/drop reorder move) would need a column-to-column sibling first. Nothing here is built yet, and the order of views and the Tenon version to pin are decisions for the owner.
  Build: Opus. Id `board-to-binder-shape`.
  Files: `kanban/js/09-columns.js`, `kanban/js/18-timeline.js`, `kanban/js/19-drawer.js`, `kanban/ui/DrawerPanel.tsx`, `kanban/ui/TimelineBody.tsx`.
  Tests: `scripts/test-board.sh test_board.mjs`.
  Open: which view moves first? Default: the Columns view, since it is the one Binder has already built.

- **The header status line carries messages that are too long for it, and with Tenon's fixed 53px bar they push Data and Test off the right edge at 1024px and narrower.** `loadFile()` in `kanban/js/20-loading-saving.js:62` and `:67` write "rolled 1 recurring task… save to apply" and "moved … into To do — save to apply" into `#status` (`kanban/index.html:66`), and about thirty other writes in `kanban/js/02-state.js`, `05-undo.js`, `10-reference-sections.js`, `19-drawer.js` and `21-datasets.js` use the same element. `showToast()` at `kanban/js/10-reference-sections.js:240` already draws a message at the card and clears it after 3.2 seconds, so the long notes could go there. The catch is that "save to apply" is also the board's only unsaved-changes cue, which a toast that fades would lose, so the short state (a dot or "unsaved") has to stay in the bar while the sentence moves out. About ten suites read `#status` (`kanban/test_board.mjs`, `test_archiving.mjs`, `test_phone.mjs` among them) and each would need its assertion pointed at the toast or the short state.
  Build: Opus. With `pa-toasts-stay`. Id `status-line-toasts`.
  Files: `kanban/js/20-loading-saving.js`, `kanban/js/10-reference-sections.js`, `kanban/index.html`, `kanban/board.css`.
  Tests: `scripts/test-board.sh test_board.mjs test_archiving.mjs test_phone.mjs test_header_bars.mjs`.
  Open: which messages stay in the bar? Default: only the short unsaved cue and "read only", everything longer becomes a toast.

- **The PA's toasts fade after a few seconds, so a refused change can be missed, and they should stay until dismissed.** `paShowOutcome()` in `kanban/js/10-reference-sections.js:1625` ends with `showToast('PA change refused: …', 'blocked')`, and `showToast()` at `:240` removes every toast on a 3.2 second timer. A refusal is the one message the person has to act on, and it is gone if they looked away. A toast that stays needs a close button inside `.toast` (`kanban/board.css:2968`), a `sticky` option on `showToast()` that skips the timer, and the PA's refusal passing it. The other toasts keep their timer. `status-line-toasts` moves more messages into this same function, so the two are built together and that entry decides which of the new ones are sticky too.
  Build: Sonnet. With `status-line-toasts`. Id `pa-toasts-stay`.
  Files: `kanban/js/10-reference-sections.js`, `kanban/board.css`, `kanban/test_core_queue.mjs`.
  Tests: `scripts/test-board.sh test_board.mjs test_core_queue.mjs`.
  Open: do toasts about a failed save also stay? Default: yes, any `bad` or `blocked` toast stays and the rest fade.

- **The overview's sections can only be seen inside Bench, so a host shell like OFFDESK OS has to re-read `todo.md` and draw its own copies of them.** The OFFDESK OS demo at `~/Code/offdesk_os/` shows "Due today", "In Doing" and "Waiting on you" cards on its launch pad by parsing the active list read-only through `core/todo.py` in its own `serve.py`, a stand-in that drifts the moment Bench changes what those sections mean. The overview is drawn by `renderSections('overview')` in `kanban/js/18-timeline.js:711`, with its section props built in `reportsColumnProps()` (`kanban/js/12-reports.js:26`) and the React half in `kanban/ui/ReportsColumns.tsx`, all of it tied to the full board page and `state.doc`. Publishing them as widgets means a small read-only route per section (or one route with a section name) that renders without the board's chrome or autosave, plus a JSON endpoint for hosts that draw their own, with framing and cross-origin access allowed only for the OS's origin. It is the first piece of Bench becoming an app inside OFFDESK OS rather than a page the OS frames whole.
  Build: Opus. Id `overview-widgets`.
  Files: `kanban/server.py`, `kanban/js/18-timeline.js`, `kanban/js/12-reports.js`, `kanban/ui/ReportsColumns.tsx`.
  Tests: `scripts/test-board.sh test_overview.mjs test_reports.mjs`, `python3 kanban/test_board_access.py`.
  Open: an embeddable page per section, or JSON only? Default: both, with the page reusing the overview's own components so the OS shows Bench's real drawing.

- **Each OS app would keep its own memory, so Bench, Binder and whatever comes next each hold their own copy of who people are and how the owner writes.** Bench reads `<memory_root>/bench/<board>/people.md`, `about.md` and `context.md` and the profile at `<memory_root>/me/profile.md`, through `profile_path()` in `core/owner_profile.py:61` and `people_path()` in `core/settings.py:190`, with the server running `memory_root` unset and keeping all of it in `data/`. The earlier plan only gave Bench's server the same split. The better shape is one memory that the OS owns on the server, outside any app's checkout, which every app reads: Bench now, Binder next, then the apps after them, so a person is described once and a change shows up everywhere. The profile that already wins when a signed-in person has their own (`data/users/<hash>.profile.md`) keeps that order. This entry holds the shape and the questions, and a mention of it is in core's backlog as `os-shared-memory`. It waits for the local memory split to land first.
  Build: Opus. Id `server-memory-root`.
  Files: `core/settings.py`, `core/owner_profile.py`, `kanban/server.py`, `scripts/deploy-on-server.sh`.
  Tests: `python3 kanban/test_board_access.py`, `scripts/test-board.sh --all`.
  Open: who owns the memory folder? Default: the OS (core), at `/opt/agency/memory`, outside every app's checkout. How do apps read it? Default: as files on the same server at first, through a read endpoint in core once an app runs elsewhere. Which parts are shared? Default: the profile, the people and the company text, with each board's Context staying in the app that owns the board. Do the existing `data/<board>/` files merge in first? Default: yes, a reviewed merge before the folder is used.

- **Handing a task to an agent happens the moment it is picked, with no word on what was done or when the agent will start, and the card moves to Doing before any work has begun.** `handOver()` in `kanban/js/04-tier-two-the-one-thing.js:508` lays out the four sub-tasks and moves the card from To do or Backlog to Doing in the same call, and the drawer's Delegate to (`kanban/js/19-drawer.js:54`) calls it on change with no toast. A toast would say who it went to and the hour of that agent's next run, with Undo. A task with nothing under its title would be asked for one line of brief at that moment, since the Plan sub-task already shows "Nothing written on the task beyond its title". The card would stay in its column with its queued line until the agent's run starts, and move to Doing then, which changes the rule in `CLAUDE.md` and the README that a handover moves the card. From the UX review of 9 Nov 2026, step 7 in `~/Code/ux_agent_work/03-reviews/2026-11-09-bench-new-owner/journey.md`.
  Build: Opus. Id `handover-feedback`. After `agent-setup-truthful`.
  Files: `kanban/js/04-tier-two-the-one-thing.js`, `kanban/js/19-drawer.js`, `kanban/js/28-agent-runs.js`.
  Tests: `scripts/test-board.sh test_one_board.mjs test_agent_runs.mjs test_drawer_fields.mjs`.
  Open: who moves the card to Doing when the run starts, given agents never write `todo.md`? Default: the board, when it drains the tick queue or reads a running record in `agent-runs.json`.

- **Agent setup ends on "Your agent is set up" and the card says "queued for tonight" when nothing is scheduled to run.** `agentSetupDone()` in `kanban/js/27-agents.js:349` shows the success sheet after writing the bucket's brief, without reading the schedule: on a fresh list the Agents tab then shows the list's switch off and "Not installed · run python3 -m agents_engine.wake install". `agentRunStatus()` in `kanban/js/28-agent-runs.js:113` writes "queued for tonight" for any open Plan sub-task with no run record, whatever the schedule says. The last wizard step would switch the list on and show the agent's hours, offer a button that installs the wake when it is missing, and say "One step left" until a run can fire. A card whose agent is off would say so and link to Agents, and the sheet would offer to plan one task now. From the UX review of 9 Nov 2026, step 6 in the same `journey.md`. Seen on a throwaway data folder, so check first what a normal install that answered yes in `scripts/install.sh` shows.
  Build: Opus. Id `agent-setup-truthful`. Unblocks `handover-feedback`.
  Files: `kanban/js/27-agents.js`, `kanban/js/28-agent-runs.js`, `kanban/server.py`.
  Tests: `scripts/test-board.sh test_agents.mjs test_agent_runs.mjs`.
  Open: may the board's server run the wake install itself? Default: no, the button copies the command and the sheet waits until the wake answers, since installing a launchd job from a web page is a step the owner should see.

- ~~**No banner can be snoozed, because `terminal-notifier` 2.0.0 has no action buttons.**~~ Built on branch notify-snooze (bench b5e9d04, PACKAGES/notify 1f521ab), 14 Nov 2026, not merged.
  Both posters shell out to it, `make_post()` in `~/Code/PACKAGES/notify/poster.py:144`
  for the agents' queues and `post()` in `core/notify_due.py:446` for due-task banners,
  and all it can do is show a banner and open a link when pressed. `alerter`
  (`vjeantet/alerter`, from Homebrew) shows the same notification as an alert with
  buttons such as Snooze 1h, Tomorrow and Dismiss, and prints which one was pressed,
  so a snoozed line could go back into its queue with a not-before time that
  `queue()` in `~/Code/PACKAGES/notify/notify.py:114` and `drain()` in `poster.py:72`
  would need to honour, and a snoozed due banner would need its own entry in
  `notify-state.json`. Alerts stay on screen until pressed, Reminders-style, and
  `alerter` blocks until answered, so each post has to run without holding up the
  minute tick or the queue lock the two drainers share.
  Build: Opus. Id `notify-snooze`.
  Files: `~/Code/PACKAGES/notify/poster.py`, `~/Code/PACKAGES/notify/notify.py`, `~/Code/PACKAGES/notify/test_notify.py`, `core/notify_due.py`, `core/test_notify_due.py`.
  Tests: `python3 ~/Code/PACKAGES/notify/test_notify.py`, `python3 core/test_notify_due.py`.
  Open: which snooze options? Default: 1 hour and tomorrow at 09:00. Fall back to `terminal-notifier` when `alerter` is missing? Default: yes, with no snooze.

- ~~**The PA writes every suggested message in the language it happens to pick, because nothing records which language each person reads.**~~ Built on branch people-language (e6911db), 14 Nov 2026, not merged.
  The only `people.md` left is the frozen `data/_legacy/people.md`; the live boards
  (work-and-career, personal) have none, so names in `[to:: …]` and in drafts carry no facts
  at all. `agents/pa_agent/skills/pa/SKILL.md:181` points `[to::]` at "a name from people.md"
  and `:191` makes the `Suggested message:` note, but neither says what language it is in,
  and the Suggested messages section of `agents/pa_agent/skills/pa/references/audit-checklist.md:75`
  checks voice, dates and status but not language. On the Nanun card two drafts came out in English while a third came out in Portuguese, with nothing
  deciding either. The fix is a `people.md` per live board (under `memory_root` when set, as
  `external-memory-root` settled) with a preferred-language field on every person, a rule in
  the PA that adding a person asks for that language, a rule that every draft is written in
  it, and an audit line in the checklist. `check_todo.py` could flag a `Suggested message:`
  addressed to someone with no language on file.
  Build: Opus. Id `people-language`.
  Files: `agents/pa_agent/skills/pa/SKILL.md`, `agents/pa_agent/skills/pa/references/audit-checklist.md`, `agents/pa_agent/skills/pa/scripts/check_todo.py`, `kanban/server.py`.
  Tests: `python3 agents/pa_agent/skills/pa/scripts/test_check_todo.py`.
  Open: one shared people file across boards or one per board? Default: one per board, as the memory root already does. What language for a person whose language is unknown? Default: English, and the draft says it is unconfirmed.

- ~~**The task drawer's Files box runs every file and folder together as one wrapped paragraph of links, and on a content folder it is unreadable.**~~ **Done, 1 Nov 2026.** Merged in e483cce (7ad9813). `filesSection()` at `kanban/js/19-drawer.js:757` draws `#f-files` without the `.projfiles` wrapper that the Project panel's `#projFiles` gets (`:1947`), so the `.projfile` rows `loadTaskProject()` (`:778`) paints into it lose the column layout in `kanban/board.css:443` and sit inline. Adding the wrapper gives one row per entry. The rest turns the box into a Finder-style list: folders first, opening in place under an `aria-expanded` toggle rather than in a new tab; one line per file with the name cut short by an ellipsis, the full name on hover or long-press, and the size aligned right; a dated name like `2026-11-05-0900-ive-left-legacy.md` shown as "Ive left legacy" with "5 Nov" moved beside the size, newest first; an icon per type (folder, document, config). Files that run the folder rather than make up its content (`board.json`, `stats.json`, `build_calendar.py`, `dashboard.html`, `CLAUDE.md`) collect under one shut "Project files" row. In-place folders need `project_entries()` (`kanban/server.py:524`) to return a second level, the same cost the dropped `project-file-tree` entry weighed. Both `row` builders in `19-drawer.js` are copies of each other and should become one.
  Build: Opus. Id `drawer-files-tree`.
  Files: `kanban/js/19-drawer.js`, `kanban/board.css`, `kanban/server.py`.
  Tests: `scripts/test-board.sh test_projects.mjs test_drawer_fields.mjs`, `python3 kanban/test_project_folders.py`.
  Open: which files count as "Project files"? Default: anything that is not Markdown or an image, plus `CLAUDE.md`. Fetch subfolders all at once or when opened? Default: when opened, one level per request. Humanise every dated name or only Markdown? Default: only Markdown.

- ~~**On a phone the top bar and the filter bar stack every control they hold, so the views wrap, the account and Data controls take three rows, and the last bucket runs off the screen.**~~ **Done, 1 Nov 2026.** Merged in e483cce (5421965). Below 640px (`kanban/board.css:202`) `.viewtabs` and `.tabs` only wrap, and `#hdr` in `kanban/index.html:47` keeps the status line, `#whoami` with Sign out, and `#dataMenu` as separate rows; `#bucketBar` (`:97`) holds the bucket tabs, the edit pencil, the two chips from `kanban/ui/HeaderBars.tsx` and `#q` side by side until they spill. The phone layout should be: a one-row top bar with "Bench · <board> ▾" as the board switcher in place of the Data dropdown, and an avatar that opens a sheet holding the name, Sign out, Undo, Download, Backups, Settings and the two Plan agent items, with "edited 2h ago" as a line underneath; the five views in a bottom tab bar with icons and labels; and one sticky filter row of a search icon that widens to the full bar with a Cancel, a bucket button ("All · 18 ▾") that opens a sheet listing every bucket with its dot and count, and a "Filters" button with an active-count badge opening a sheet for "need scoring", "mine" and editing buckets. Targets are at least 44px, the sheets are dialogs that hold focus and close on Esc or a swipe down, the current view and bucket carry `aria-current`, nothing depends on hover, and the bars respect the safe-area insets. Desktop is unchanged. This reverses the 15 Sep decision to leave the header unsticky on phones for the filter row only, and `test_phone.mjs` checks that decision.
  Build: Opus. Id `mobile-header-filters`.
  Files: `kanban/index.html`, `kanban/board.css`, `kanban/ui/HeaderBars.tsx`, `kanban/test_phone.mjs`, `kanban/test_header_bars.mjs`.
  Tests: `scripts/test-board.sh test_phone.mjs test_header_bars.mjs`, then `scripts/test-board.sh --all`.
  Open: does the bottom tab bar replace the sticky column strip (`#colTabs`) on Board, or sit under it? Default: both, column strip above the content and tab bar at the bottom. Sheets built from Tenon or by hand? Default: Tenon if it has a sheet or dialog component, otherwise by hand in `HeaderBars.tsx`.

- ~~**The server never checks that a save belongs to the list it is currently on, so a tab open on one list can merge its text into another.**~~ **Done, 1 Nov 2026.** Merged in e483cce (ec60e5c). `do_PUT` in `kanban/server.py` (`:3633`), when a save carries `base`, skips the If-Unmodified-Since and If-Match checks in `_write_list()`, reads the current list's file and runs `merge_saves(base, mine, theirs)`. After a list switch, by the dropdown in another tab or by a banner link, "theirs" is a different list's file, so the merge sees two unrelated documents. It returns 409 only on conflicts, so most saves land, writing one list's tasks into another. Today the only protection is client side: `state.switching` in `kanban/js/21-datasets.js` makes `saveFile()` (`:787`) refuse during a switch, which does not cover two tabs on two lists. Found 26 Oct 2026 while building banner links (`due-notify`). The fix is for each save to name its list (a header or a field), and for the server to refuse with 409 when it is not the current one.
  Build: Opus. Id `save-names-its-list`.
  Files: `kanban/server.py`, `kanban/js/21-datasets.js`, `kanban/test_save_guard.mjs`.
  Tests: `scripts/test-board.sh test_save_guard.mjs test_one_board.mjs test_board_link.mjs`.
  Open: refuse outright, or save to the named list rather than the current one? Default: refuse with 409 and tell the tab to reload.

- ~~**On a signed-in board an assignee is an email, but the PA hands over names, so `[to:: Name]` lands on the card as a stranger.**~~ **Done, 1 Nov 2026.** Merged in e483cce (1e4236b). Since `assign-people` (08d391d), Delegate to stores a board person's email in `[to::]`, and everything that reads an assignee signed in matches the email only: `yourMove()` at `kanban/js/04-tier-two-the-one-thing.js:598` goes through `namesMe()`, the Mine filter in `kanban/js/02-state.js:117` does the same, and the card draws a person's avatar only when `isPersonEmail()` passes (`kanban/js/09-columns.js:396`). A task written by the PA as `[to:: Name]` gets no avatar, never shows in that person's Mine view, and never says "your move". The PA cannot fix it on its side, because it has no sight of the board's people, which only `board_people()` at `core/board_access.py:232` knows and `/board-people.json` (`kanban/server.py:2747`) serves to a signed-in tab. The server should resolve a bare name to an email on save, in `do_PUT` at `kanban/server.py:3632` beside `stamp_authors()`, matching it against `board_people()` by name or by the part of the address before the @. Resolving it there keeps one rule in one place, it covers the browser, the PA and `pa-save-route` alike since all three end in that save, and it lets the owner and the PA keep speaking in names, where asking for an address in every handover would get one wrong sooner or later. A name that matches two people, or nobody, is refused with a message naming the line, rather than guessed or stored as text nobody matches.
  Build: Opus. Id `assignee-name-to-email`. With `pa-save-route`.
  Files: `kanban/server.py`, `core/board_access.py`, `core/todo.py`.
  Tests: `python3 kanban/test_board_people.py`, `python3 kanban/test_merge_save.py`, `node kanban/test_assign_people.mjs`, `scripts/test-board.sh --all`.
  Open: refuse the whole save or keep the name as typed and warn? Default: refuse, with the line and the candidates in the message. Also rewrite names already on the board? Default: no, only lines a save adds or changes. Does the owner's own name resolve too? Default: yes, the owner is the first entry in `board_people()`.

- ~~**The PA writes `todo.md` directly, so on a shared board its edit can erase a person's save, and a local PA has no way to reach the server's board except root SSH.**~~ **Done, 27 Oct 2026.** Built on branch `pa-save-route` in both repos, not merged or deployed: bench 2d57b54 (`pa_save.py` pull/push, the pa skill writes only through it, `X-Offdesk-Board` holds a request to one board), offdesk-server 3bcd32a, branched from `chunk-2-sign-in` because `content-tools` has no sign-in (`/auth/check` takes a PA bearer token by hash from `pa-tokens.json` and sends the board; nginx passes it on). The board is pinned per request by that header rather than in the identity's `data/users/` file, which also lets the Mac PA save a board that is not on screen. Every browser save already goes through one place, `do_PUT` at `kanban/server.py:3632`, which takes `_save_lock` and three-way merges `{text, base}` with `todo.merge_saves()`. The pa skill instead uses the Edit tool on the file (`agents/pa_agent/skills/pa/SKILL.md:148`), wrapped only in `pa_working.py`, which holds a tab's reload and locks nothing. A save that lands between its read and its write is lost, then logged as a `pa` edit by `notice_outside_edit()` at `kanban/server.py:497`. The route that closes it has three parts. A script, `agents/pa_agent/skills/pa/scripts/pa_save.py`, GETs `todo.md`, applies the edit and PUTs `{text, base}`, printing the conflicts and exiting non-zero on a 409. The pa skill writes only through it, locally and remotely. And the server accepts a token for a dedicated PA identity at `bench.offdesk.io` over HTTPS, so no local PA needs SSH. Signed in, a request is only who nginx's `X-Offdesk-Email` header says (`_signed_in()` at `kanban/server.py:2574`, set from the email-link sign-in in `offdesk-server`), so the token is checked where the sign-in is, in `offdesk-server`, which then sets the PA's headers. The PA identity is added to the board's `access.json` and its current board is pinned, because a save goes to the saver's current board (`current_dataset()` at `kanban/server.py:203`) and the PUT names no board. The token is stored only as a hash on the server, kept in the macOS Keychain on the Mac, scoped to saving one board, and given an expiry. One permission rule allowing `pa_save.py` is then the only server access a local PA has.
  Build: Opus. Id `pa-save-route`. After `board-access`. With `assignee-name-to-email`.
  Files: `agents/pa_agent/skills/pa/scripts/pa_save.py`, `agents/pa_agent/skills/pa/SKILL.md`, `kanban/server.py`, `core/board_access.py`.
  Tests: `python3 kanban/test_merge_save.py`, `python3 kanban/test_board_access.py`, `scripts/test-board.sh --all`.
  Open: does the token check live in `offdesk-server` or in Bench? Default: `offdesk-server`, since it already owns sign-in and tokens, and that repo gets its own entry. A board parameter on PUT, or the identity's pinned current board? Default: pinned, no server change. Does the local Mac board use the script too? Default: yes, same script against 127.0.0.1:8765 with no token, so the PA has one way to write. Note: signed in, a board with no `access.json` is visible to nobody, the PA identity included, so `scripts/set-board-access.py` sets one on older boards before the PA is added.

- ~~**A shared Bench has one PA profile for everyone, so the PA on the agency server cannot tell the owner from a teammate.**~~ **Done, 1 Nov 2026.** Merged in e483cce (b104bda). `profile_path()` at `core/owner_profile.py:44` answers one file per checkout, `<memory_root>/me/profile.md` or `data/profile.md`, and every reader (`owner_name()`, `holiday_place()`, `needs_setup()`, `write_basics()` at `:173`) goes through it. On the server that is one `data/profile.md` named "Owner/teammate" with the rest left as the template, and signed in the board refuses `PUT /profile-basics.json` outright (`kanban/server.py:2440`, "the shared board's settings are changed on the server"). Each signed-in person already has their own record at `data/users/<hash>.json` (`user_path()` at `core/board_access.py:182`), so the profile can sit beside it as `data/users/<hash>.profile.md`, in the same `- Key: value` format, chosen by the `X-Offdesk-Email` header the save path already trusts. `profile_path()` takes the person's address and falls back to the shared file, the profile route reads and writes the signed-in person's own file rather than refusing, and Settings in `kanban/js/29-settings.js` grows from Name, Country and Region to every section of `agents/pa_agent/profile.example.md`: address, writing rules, working habits, recorder, holidays. On the Mac with nobody signed in nothing changes. The PA reaching the server over SSH has no header, so it needs the email it works for named in its brief to find the right file.
  Build: Opus. Id `per-user-profile`. After `board-access`.
  Files: `core/owner_profile.py`, `core/board_access.py`, `kanban/server.py`, `kanban/js/29-settings.js`, `agents/pa_agent/profile.example.md`.
  Tests: `python3 core/test_settings.py`, `python3 kanban/test_board_access.py`, `scripts/test-board.sh --all`.
  Open: whose profile decides the working calendar on a shared board? Default: the board owner's, from `access.json`. Edit every section as fields or as one Markdown text box? Default: fields for About, one text box per remaining section. Does the shared `data/profile.md` stay? Default: yes, as the fallback for anyone with no profile yet.

- ~~**Tasks and subtasks don't record who created them or who last edited them, so on a shared board nobody can tell whose a card is.**~~ **Done, 23 Oct 2026.** Built on branch `merge-on-save` as b8654ec, not merged: `created-by:`/`edited-by:` by sign-in email, stamped by `stamp_authors()` in `core/todo.py`, plus `data/<list>/activity.jsonl`, a Mine chip and "A teammate edited 2 min ago". `parseTask()` and `serializeTask()` in `core/todo.js:201` and `:248` keep a fixed set of tags (`take()` at `core/todo.js:117` knows `impact`, `effort`, `due`, `start`, `done`, `to`, `theme`), and none of them is a person. Once the server knows who is signed in (chunk 3 of `/Users/tiagopedras/Code/PROJECTS/work-and-career/offdesk/bench-collaboration-plan.md`, the `X-Offdesk-Email` header), each task and each subtask needs two new tags, created-by and edited-by, set by the server on save by comparing the incoming document with the one on disk, so a tab can't claim someone else's name. Both go into the Python port in `core/todo.py` and the shared fixtures in `core/fixtures/`, and show on the card and in the task detail. Chunk 6 of that plan only records who saved the whole list, so this replaces its per-card line.
  Build: Opus. Id `task-authorship`.
  Files: `core/todo.js`, `core/todo.py`, `core/fixtures/`, `kanban/server.py`.
  Tests: `python3 core/test_todo.py`, `node core/test_todo.mjs`, `scripts/test-board.sh --all`.
  Open: emails or short names in the file? Default: the email, shown as the person's name from the sign-in; a Mac board with nobody signed in writes nothing.

- ~~**Every board is visible to everyone who can reach Bench, so nobody can keep a personal board on a shared server.**~~ **Done, 23 Oct 2026.** Merged to main in 8193594, as 4761e5f with QA fixes in 1998ead. `list_datasets()` at `kanban/server.py:110` lists every folder under `data/`, and `create_dataset()` at `kanban/server.py:849` makes a list with no owner, from the wizard started by `createDataset()` in `kanban/js/21-datasets.js:186`. Chunk 4 of `/Users/tiagopedras/Code/PROJECTS/work-and-career/offdesk/bench-collaboration-plan.md` maps each board to one team. This goes further: a board has an owner and a set of people or teams who can see and edit it, and the wizard asks at creation whether it is personal (only the creator) or shared (a team, or named people). The server then filters `list_datasets()` and refuses reads and writes on any board outside the signed-in person's access. On the Mac with nobody signed in, every board stays visible as today.
  Build: Opus. Id `board-access`.
  Unblocks `per-user-profile`, `pa-save-route`.
  Files: `kanban/server.py`, `kanban/js/21-datasets.js`, `core/settings.py`.
  Tests: `python3 core/test_settings.py`, `scripts/test-board.sh --all`.
  Open: where the access lives? Default: one `access.json` per board folder, owner plus a list of emails and team ids, written only by the server. Can sharing change after creation? Default: yes, by the owner, from the list's settings.

- ~~**The agency server's Bench is a hand-copied checkout, so it falls behind every change made here.**~~ **Done, 23 Oct 2026.** `scripts/deploy-server.sh` (580dee5, 315f618, 292e976). The copy at `/opt/agency/bench` on the OFFDESK server dates from 19 Oct 2026, runs as `bench.service` under the `bench` user, and still lists `_` folders as boards because it predates the `list_datasets()` fix. Nothing deploys to it. A workflow that pulls `main`, runs `npm install` and `npm run build`, restarts the service and checks that the board answers on 127.0.0.1:8765 would keep it current. It must never touch `data/`, which holds the server's own lists, and the shared packages in `/opt/agency/PACKAGES` need the same treatment. `main` is local only today, so the first decision is where the server pulls from.
  Build: Opus. Id `server-cd-workflow`. With `bench-root-constant`.
  Files: `scripts/`, `run.command`.
  Tests: none found.
  Open: where does the server pull from? Default: a private GitHub repo with a deploy key, pushed by hand after review. Run on push or by hand? Default: by hand with one script, until it has proved itself.

- ~~**Bench keeps the owner's long-lived facts inside `data/` beside the boards, so no agent outside Bench can share one memory folder with it.**~~ **Done, 18 Oct 2026.** Built as `memory_root`, merged in a17186e.
  Every path resolves from one root: `TODOS_DATA_ROOT` or `ROOT/data`, read
  separately in `kanban/server.py:85-88`, `core/agent_runs.py:54`,
  `core/tick_queue.py:71`, `core/history.py:35` and
  `agents/plan-agent/paths.py:33`, with `core/dataset.py:32` reading `.current`
  under it. `profile.md` (`core/owner_profile.py:40`) and each list's
  `people.md` (`kanban/server.py:153`) are facts about the owner rather than
  board state, yet they move with the boards. A `memory_root` key in
  `data/settings.json`, accepted by `validate()` in `core/settings.py:117`,
  would point at an external folder (proposed `~/Code/MEMORY/`) and those two
  readers would look there first and fall back to `data/` when it is unset, so
  boards, queues and locks stay where they are. The rest of the paths stay on
  the data root. When the setting is on, Bench also rewrites
  `<memory_root>/boards.md` whenever a list is created, renamed or removed (one
  line per list: name, folder, what it is for), so agents outside Bench know
  which boards exist without reading `data/`.
  Build: Opus. Id `external-memory-root`.
  Files: `core/settings.py`, `core/settings.example.json`, `core/owner_profile.py`, `kanban/server.py`, `kanban/js/29-settings.js`.
  Tests: `python3 core/test_settings.py`, `python3 core/test_todo.py`, `scripts/test-board.sh --all`.
  Open: does `people.md` move per list or become one shared file? Default: per list, under `MEMORY/bench/<list>/people.md`.

- ~~**The Project panel lists one level of a folder and hands every subfolder
  off to the browser's own directory listing, so seeing what a project holds
  means opening tabs.**~~ **Dropped, 20 Oct 2026.** The whole drawer is being redesigned. `project_entries()` (`kanban/server.py:524`) stops one
  level down on purpose, returning each subfolder as a row with a child count,
  and `loadProjectFiles()` (`kanban/js/19-drawer.js:1959`) paints those as
  `.projfile` links that open in a new tab. A file tree would list every file
  in every folder, with folders that collapse and expand in place and each
  file's last edited date beside it, which `project_entries()` already reads
  as `modified` and the row drops. The server half is a recursive walk behind
  the same `/project.json` route (`kanban/server.py:2225`), which needs a cap
  on depth and file count, and skip rules for folders like `node_modules` and
  `.git`, since an approved external folder can be a whole checkout; the
  docstring at `:525` names that exact cost as the reason it stops at one
  level. The open or shut state of each folder is a per-folder preference
  the drawer would keep the same way it keeps its sections' state.
  Build: Opus. With `project-panel-redesign`. Id `project-file-tree`.
  Files: `kanban/server.py`, `kanban/js/19-drawer.js`, `kanban/board.css`, `kanban/test_projects.mjs`.
  Tests: `scripts/test-board.sh test_projects.mjs test_board.mjs`, `python3 kanban/test_project_folders.py`.
  Open: fetch the whole tree at once, or each folder when it is opened? Default: whole tree at once, capped at 2,000 files and 8 levels, with a "folder too large" row past that. Which folders are skipped? Default: anything starting with a dot, plus `node_modules`, `dist` and `__pycache__`. Folders open or shut on first view? Default: top level open, everything below shut. Date format? Default: "12 Oct" this year, "12 Oct 2025" otherwise, with the full time on hover.

- ~~**The agents' banner queue only exists inside bench, so nothing outside bench can put a notification on screen without reaching into bench's folders.**~~ **Done, 1 Nov 2026.** Merged in e483cce (244163a). In plain terms: when an agent wants a banner it calls `companion/notify.py`, which writes to `data/<dataset>/notify-queue.json`, and the board server (`core/notify_due.py`, from 26 Oct 2026; the Electron app that used to is retired) posts it. An agent under `~/Code/AGENTS/` (the content strategist's evening run, from 6 Oct 2026) has to call bench's script by absolute path and name a bench dataset to be heard, and it is only heard while the board is running. Moving it out means `notify.py` and the queue living in a folder that belongs to the notifier rather than to a board, a small poster of its own that drains the queue without the board (so banners from agents outside bench do not depend on bench running), and every caller (`core/agent_runs.py`, `agents/plan-agent/plan.py`) pointed at the new path. The board-specific parts (due banners, the plans view, `digest.py`) stay bench's.
  Build: Opus. Id `companion-standalone`.
  Files: `companion/notify.py`, `core/notify_due.py`, `core/agent_runs.py`, `agents/plan-agent/paths.py`, `agents/plan-agent/plan.py`.
  Tests: `python3 companion/test_companion.py`, `python3 core/test_notify_due.py`.
  Open: where does it live? Default: `~/Code/notify/`, its own folder, since it is a small service and `PACKAGES/` holds no apps. Should it keep the `data/<dataset>/` queue layout or move to one queue per sender? Default: keep the layout so no caller changes.

- ~~**Nothing on the board shows which bucket an agent is working in; a
  per-bucket thinking orb would, once it has a place to sit.**~~ **Dropped, 31 Oct 2026.** Each bucket would
  get the thinking-orbs `solving` animation tinted with its own colour, which
  `bucketColor()` in `kanban/js/02-state.js:335` already settles (one of the ten
  Tenon chart swatches, `-600` in light mode and `-350` in dark). That function
  returns a `var(--tenon-chart-N)` string while `ThinkingOrb`'s `color` prop
  takes only hex or `rgb()`, so the colour has to be resolved through
  `getComputedStyle` and re-read when the theme switches. thinking-orbs 0.3.2 is
  already in bench's `package.json` for this. At 20px it reads best at density
  0.65 and dot size 1.10, the values tuned for the chat's solving orb;
  https://claude.ai/artifact/4pnZ6aQVsggSUs9fJQ5Bji shows all ten. The
  placement is still undecided: column header, card, or the bucket picker
  (`kanban/js/08-buckets.js:214`).
  Build: Opus. Id `bucket-orbs`.
  Files: `kanban/js/02-state.js`, `kanban/js/08-buckets.js`, `kanban/ui/TaskCard.tsx`.
  Tests: `node kanban/ui/test_primitives.mjs`, `scripts/test-board.sh --all`.
  Open: where does the orb sit? Default: on a card while an agent's sub-task on it is open.

- ~~**The PA never says which open tasks run on a process a bucket agent already
  knows, so help that exists goes unoffered until he thinks to ask.**~~ **Done, 21 Oct 2026.** Merged to main in 8ffe259. Each
  bucket brief (`data/<dataset>/buckets/<stream>/<stream>.md`, found by
  `brief_path()` in `agents/plan-agent/plan.py:182`) lists the processes he
  runs in that bucket and which skill already does each one, and the six
  per-bucket planners and `implement-agent` read it. `pa-checkin`
  (`agents/pa_agent/skills/pa-checkin/SKILL.md`) never opens it, so its brief
  and its question stay about dates and state. The change is a match step
  between the brief and the day's open tasks: for each task in Doing and To do,
  read its bucket's brief, and where the task reads as one of the listed
  processes, name the process, the planner or skill that already covers it, and
  offer to hand it over or run it in the session. It belongs in `core/aggregate.py`
  as a field the morning brief can render, with `pa-checkin` asking one question
  about the matches rather than listing them all, and any hand-over still going
  through `pa` and the board's Delegate to. Matching on prose is a judgement, so
  a wrong match has to cost him one line to dismiss.
  Build: Opus. Id `pa-process-match`.
  Files: `agents/pa_agent/skills/pa-checkin/SKILL.md`, `core/aggregate.py`, `agents/plan-agent/plan.py`.
  Tests: `python3 core/test_todo.py`, `python3 agents/plan-agent/test_planning_agent.py`.
  Open: match on every open task or only Doing and To do? Default: Doing and To do, since Backlog help is not wanted yet.
  Open: does a match run every morning or only when asked? Default: only in `pa-checkin`, capped at three offers, so the brief stays short.

- ~~**The drawer's Dependencies section lists the same task once per link, so a
  task that blocks two sub-steps shows as two cards and nothing draws which
  way the dependency runs.**~~ **Dropped, 20 Oct 2026.** Dependencies are hidden on the board. `taskDependencies()`
  (`kanban/js/19-drawer.js:408`) builds one group for the task and one per
  sub-step that has a link, and `depGroupHTML()` (`:458`) paints each group as
  its own Waiting on and Blocks columns of `depLink()` cards (`:432`), so any
  task linked to more than one line of this card is drawn again in every group
  that names it. The redraw is one small diagram per drawer: each task or
  sub-step involved drawn once as a `chaincard`, the card's own task and
  sub-steps in the middle, what they wait on to the left and what they block
  to the right, and one arrow per `blocked-by:` link, so a card with three
  links gets three arrows rather than three copies. That means collecting the
  groups into one set of cards and one set of edges before drawing, then
  drawing the arrows in an SVG laid over the cards, measured after layout and
  redrawn when the drawer resizes. Add and × per link have to survive it,
  since `bindDependencySection()` (`:608`) reads their `data-dep-*`
  attributes, and people notes from `waitingNotes()` stay as dashed cards
  with an arrow in. Only direct links are drawn, capped at a few cards a side,
  with a link to the rest on the dependency map (`dependency-map-canvas`) once
  that exists. Done tasks are hidden by default behind a show/hide switch in
  the section. The current Add button per column and × per card are not kept
  as they are: the redraw needs a cleaner way to add and remove a link.
  Build: Opus. Id `drawer-dependency-arrows`.
  Files: `kanban/js/19-drawer.js`, `kanban/board.css`.
  Tests: `scripts/test-board.sh test_dependencies.mjs test_board.mjs`.
  Open: how are links added and removed? Default: one Add in the section header that opens the existing picker with a Waiting on / Blocks choice, and remove from a small menu on each linked card. How many cards a side before the cap? Default: four, then "+n more" linking to the map, or to the Matrix chain view until the map exists.

- ~~**Every chat on the board is plain Claude hung off a task, so there is no
  one place to start a conversation with a particular agent, the PA, Plan,
  Implement or a bucket planner, and see every conversation already open with
  each.**~~ **Dropped, 20 Oct 2026.** The chat engine starts every run the same way: `engine.py`
  (`PACKAGES/ai_chat_engine/engine.py:492`) builds `claude -p` with a model,
  a resume and a permission mode, and never `--agent`, so the six bucket
  planners in `agents/plan-agent/<dataset>-<stream>-agent.md` can only be
  reached from a terminal. Sessions are filed by owner key (`record()`,
  `engine.py:109`), which the board sets to a task id or `board-pa`
  (`PA_KEY`, `kanban/js/10-reference-sections.js:957`). A Slack-like page would
  be a new view in `viewDefs()` (`kanban/js/11-chat-cards.js:426`) beside
  Agents: a left rail with one row per agent, read from `AGENT_CARDS`
  (`kanban/js/02-state.js:369`) plus the bucket planners, each opening its
  list of past chats and a composer, all drawn with the engine's existing
  window and transcript. It needs an agent-per-owner key (something like
  `agent:<id>`) and the engine passing `--agent <id>` when a run starts under
  one, which is the second-repo part.
  Build: Opus. Id `agent-chats-page`. With `chat-task-mentions`.
  Files: `../PACKAGES/ai_chat_engine/engine.py`, `kanban/js/11-chat-cards.js`, `kanban/js/10-reference-sections.js`, `kanban/js/02-state.js`, `kanban/js/18-timeline.js`.
  Tests: `npm test` in `PACKAGES/ai_chat_engine`, then `scripts/test-board.sh test_chats.mjs test_agents.mjs`.
  Open: can a bucket planner chat write anything? Default: read-only, like every chat until the write switch is on. Do chats already hung off tasks show on this page too? Default: yes, grouped under the agent they ran as, plain Claude as its own row. Its own tab or a panel inside Agents? Default: its own tab, Chats.

- ~~**A chat can only point at a task by pasting its link, so there is no way to
  type `@` and pick a card, and a task added to a chat shows nowhere in it.**~~ **Done, 22 Oct 2026.** Engine ffdf91a, bench 97dbb43.
  The composer is a plain `Textarea` in `ChatWindow.tsx`
  (`PACKAGES/ai_chat_engine/src/ChatWindow.tsx:86`) whose `onKeyDown` knows
  only Enter, and `controller.send()` takes the draft as flat text. Building it
  means three pieces. In the engine, a picker that opens on `@` over the
  composer and filters a list the host hands in, a new option beside
  `ownerLabel` in `src/types.ts:140` (something like `mentions(query)`
  returning id and title), and a chip row under the user's message reading
  "<task> added to context", drawn in `Transcript.tsx`. On the board,
  `makeChatWin()` (`kanban/js/10-reference-sections.js:814`) supplies that
  list from `state.doc`: every task on the current list, all buckets, Done
  included, matched on its text. The reference works like an attachment. The
  window shows only a small tag, and the agent gets the whole card (notes,
  sub-tasks, dates, links) sent with the message, plus the `#!task=<id>` link
  that opens the card. The second route is a button on the drawer, beside
  Delegate to (`kanban/js/19-drawer.js:1413`), that always opens a new chat
  with that task already attached, for the case where the chat is the
  handover. The engine half needs `npm run build` there, and `ai_canvas`
  gets the picker for free with nothing to offer until it passes a list.
  Note, 20 Oct 2026: The owner wants this, and sees it as close to the long-press focus prompt (`kanban/js/10a-focus-prompt.js`), which already points a PA prompt at a held card; build on that.
  Build: Opus. Id `chat-task-mentions`. With `agent-chats-page`.
  Files: `../PACKAGES/ai_chat_engine/src/ChatWindow.tsx`, `../PACKAGES/ai_chat_engine/src/Transcript.tsx`, `../PACKAGES/ai_chat_engine/src/controller.ts`, `../PACKAGES/ai_chat_engine/src/types.ts`, `kanban/js/10-reference-sections.js`, `kanban/js/19-drawer.js`.
  Tests: `npm test` in `PACKAGES/ai_chat_engine`, then `scripts/test-board.sh test_chats.mjs test_board.mjs`.
  Open: which agent is the chat from the drawer button for? Default: the ordinary board chat, the same one `+ New chat` opens.

- ~~**When `pa` changes the list, the board redraws every card in its final
  place at once, so nothing shows which cards `pa` touched or where they went.**~~ **Done, 21 Oct 2026.** Merged to main in 8ffe259.
  `watchTick()` (`kanban/js/24-autosave-watching.js:56`) notices the file moved,
  calls `load()` (`kanban/js/20-loading-saving.js:7`) to rebuild the whole
  board, and says only "reloaded — the file changed on disk (n tasks)". The
  per-task detail already exists: `describeChanges()`
  (`kanban/js/22-telling-him-what-changed.js:50`) returns each task as added,
  moved, ticked or edited, with its old and new column. The move half is a
  sitting change on top of that: record each card's position before `load()`,
  then play the difference afterwards (a FLIP animation, each moved card
  sliding from its old spot to its new one), and give edited or added cards a
  brief glow. The glow while `pa` is still working is the part that needs a
  new piece: the board only sees the file after `pa` has written it, so
  something has to say "`pa` is working on these tasks" beforehand, most
  likely a small file `pa` writes before its edit and clears after, which
  `watchTick()` would read alongside `diskVersion()`. `pa-panel-chat` would
  give the board that signal for free when `pa` runs from the board's own
  panel, but not when it runs from a terminal session. Both need a
  reduced-motion fallback, like the ones already in `kanban/board.css`.
  Build: Opus. Id `pa-change-animation`.
  Files: `kanban/js/24-autosave-watching.js`, `kanban/js/20-loading-saving.js`, `kanban/js/22-telling-him-what-changed.js`, `kanban/board.css`.
  Tests: `scripts/test-board.sh test_board.mjs test_save_guard.mjs`.
  Open: how does the board know `pa` is mid-change? Default: a `pa-working.json` beside `todo.md` listing the task titles, written by the `pa` skill before its edit and deleted after. Should the glow also cover the Plan and Implement agents' queued ticks? Default: no, `pa` only.

- ~~**The drawer's Project panel lists a folder's files as plain name-and-size
  text rows, with no icon, no type and nothing about what a file is for.**~~ **Dropped, 20 Oct 2026.** The whole drawer is being redesigned.
  `loadProjectFiles()` (`kanban/js/19-drawer.js`, around :2229) paints each
  entry from `project_entries()` (`kanban/server.py:524`) as a `.projfile`
  string row of name plus size or child count, under the blurb that
  `projectAboutHTML()` reads from the folder's `CLAUDE.md`; the header half
  is `DrawerProjectSection` (`kanban/ui/DrawerProjectSection.tsx`) and the
  rows are styled at `kanban/board.css:442`. A redesign of the whole panel
  would give each file a row with an icon by kind (folder, Markdown, HTML,
  image, PDF, code), its modified date, which `project_entries()` already
  returns and the row drops, and a first line or title read from the file.
  That last part is new server work: `project_entries()` stops at `os.stat`
  today, so reading a heading out of each Markdown or HTML file is a new,
  bounded read per row. Doing it on the React side means the file list
  leaves the string drawer first.
  Build: Opus. After `drawer-header-modal-to-react`. With `project-file-tree`. Id `project-panel-redesign`.
  Files: `kanban/js/19-drawer.js`, `kanban/ui/DrawerProjectSection.tsx`, `kanban/board.css`, `kanban/server.py`, `kanban/test_projects.mjs`.
  Tests: `scripts/test-board.sh test_projects.mjs test_board.mjs`, `python3 kanban/test_project_folders.py`.
  Open: what does "more information" cover? Default: kind icon, modified date, and the first heading of a Markdown or HTML file. Where do the icons come from? Default: Tenon's icon set if it has file kinds, otherwise a small inline SVG set in the bundle. Is this a design pass first? Default: yes, a mock of the panel for his OK before any build, since the brief is a redesign.

- ~~**The matrix shows unscored and Backlog tasks as bare dots in two trays under
  the grid, and nothing on the page can be dragged, so scoring a task means
  opening it and moving two sliders.**~~ **Dropped, 22 Oct 2026.** `MatrixBody()`
  (`kanban/ui/MatrixBody.tsx:114-135`) draws `unplaced` and `held` from
  `matrixSection()` (`kanban/js/17-matrix.js:228`) as `Dot`s, a click away
  from the drawer's `f-impact` and `f-effort` sliders
  (`kanban/js/19-drawer.js:1594`). A bottom drawer of real cards (`TaskCard`,
  the way the timeline's No date tray draws them) would replace the two trays,
  and dropping a card on a cell of `.mgrid` would write that cell's impact and
  effort onto the task and mark it dirty. The matrix has no drag code of its
  own; the timeline tray's card drag onto the scale (`18-timeline.js`, around
  `showTlTargetLine()`) is the nearest pattern, and `timeline-drop-tray` would
  delete it, so read it from git history if that lands first.
  Build: Opus. Id `matrix-card-drawer`.
  Files: `kanban/js/17-matrix.js`, `kanban/ui/MatrixBody.tsx`, `kanban/board.css`, `kanban/test_matrix.mjs`.
  Tests: `scripts/test-board.sh test_matrix.mjs test_board.mjs`.
  Open: can the dots already on the grid be dragged to another cell too? Default: yes, through the same drop, since it is the same write. Does dropping a Backlog card on a cell also move it out of Backlog? Default: no, it only sets the scores and the card stays in the drawer, since Backlog is kept off the grid on purpose.

- ~~**The app is still called "My To-Do list" and "To-Do Board" everywhere it
  shows a name, though the product is Bench.**~~ **Done, 1 Oct 2026.** The folder is `~/Code/OFFDESK/offdesk-io/bench` and the repo `tiagopedras/bench` (GitHub redirects the old name), the launcher is `Bench.app`, the ten `todo-board-*` localStorage keys became `bench-*` with a copy-across on first load (`migrateStorageKeys()` in `02-state.js`, old keys left in place), `stream.json` and `package.json` say Bench. The IndexedDB name `todo-board-folder` was left alone. The UX reviews and personas
  under `AGENTS/ux_agent/clients/tiago/products/bench/` already call it Bench,
  but the tab title and header read `My To-Do list` (`kanban/index.html:6` and
  `:48`), the Dock launcher is `To-Do Board.app` (`CFBundleName` and
  `CFBundleDisplayName` in its `Contents/Info.plist`), `run.command:12` and
  `CLAUDE.md` name that launcher, `stream.json` names the stream `My to-do
  list`, and `package.json` is `todo-board-ui`. The visible name is a sitting
  change; the scope is what needs settling first. The ten `todo-board-*`
  localStorage keys (`19-drawer.js:2314`, `21-datasets.js:302`,
  `26-projects.js:40` and the rest) would drop every saved preference if
  renamed without a read-old-write-new step, and the `to-dos` folder and
  `tiagopedras/to-dos` repo are wired by path into `~/Code/CLAUDE.md`,
  `ai_canvas`, `agents-dashboard`, the launchd plists and every skill that
  names `Code/OFFDESK/offdesk-io/bench/data/`, so moving those is a rename on the scale of the
  agent-names one struck through below.
  Build: Opus. Id `rename-to-bench`.
  Files: `kanban/index.html`, `To-Do Board.app/Contents/Info.plist`, `run.command`, `stream.json`, `package.json`, `CLAUDE.md`, `README.md`, `kanban/js/19-drawer.js`, `kanban/js/21-datasets.js`, `kanban/js/26-projects.js`, `kanban/js/10-reference-sections.js`, `kanban/js/12-reports.js`.
  Tests: `scripts/test-board.sh --all`.
  Open: how far does the rename go? Default: visible name only (tab title, header, the `.app` bundle renamed to `Bench.app`, docs that name the launcher), leaving the folder, repo, package name and storage keys as they are.

- ~~**Dependencies between tasks can only be read one card at a time, in the
  drawer, so there is no page that shows how the work hangs together.**~~ **Dropped, 20 Oct 2026.** Dependencies are hidden on the board. The
  grammar is already there: `blocked-by:` is parsed in `parseTaskLine()`
  (`core/todo.js:127`) and written back at `:279`, and `taskDependencies()`
  (`kanban/js/19-drawer.js:408`) turns it into the drawer's Waiting on and
  Blocks lists. A dependency map would be a new view in `viewDefs()`
  (`kanban/js/11-chat-cards.js:426`), dispatched from `renderView()`
  (`kanban/js/18-timeline.js:845`): a free canvas where tasks are cards placed
  by hand, `blocked-by:` drawn as links between them, groups drawn as sections
  that drag and resize, and a side panel that searches the list and adds a task
  to the canvas or takes it off. The canvas itself does not exist as a package.
  The closest code is `ai_canvas`'s pan, drag, resize and section handling in
  `src/renderer/src/App.tsx` and `CanvasSections.tsx`, plus the placement and
  section-box arithmetic in `PACKAGES/ai_chat_engine/interface/cards.js`;
  those would be lifted into a new package under `PACKAGES/` and made to draw
  any card rather than a Claude session. `ai_canvas` is frozen and may not
  build against current Tenon or the chat engine, so the code is copied out
  rather than changed there. `PACKAGES/graph-engine` is not a fit: it lays
  nodes out automatically with ELK and draws them through Cytoscape, with no
  free placement, groups or HTML cards. Positions and groups are canvas state
  rather than task data, so they belong in a file of their own beside
  `todo.md`, not in it.
  Build: Opus. Id `dependency-map-canvas`.
  Files: `kanban/js/11-chat-cards.js`, `kanban/js/18-timeline.js`, `kanban/js/19-drawer.js`, `core/todo.js`, `PACKAGES/ai_chat_engine/interface/cards.js`, `/Users/tiagopedras/Code/ai_canvas/src/renderer/src/App.tsx`, `/Users/tiagopedras/Code/ai_canvas/src/renderer/src/CanvasSections.tsx`.
  Tests: `scripts/test-board.sh test_dependencies.mjs test_board.mjs`.
  Open: none. Settled 29 Sep 2026: a group is only a box on the canvas, stored with the positions; drawing a link between two cards writes `blocked-by:` through the same path the drawer's Waiting on uses; the canvas file is `data/<dataset>/dependency-map.json`, private like the list.

- ~~**The board edits one task at a time, so moving or deleting ten cards is ten
  trips through the drawer.**~~ **Done, 27 Sep 2026.** Shift-, ⌘- or Ctrl-click selects cards on the Board view, and a bar moves them to a column or bucket or deletes them, as one undo step. Moving to Done does not tick them. Every change goes through the open task:
  `state.openTask` feeds the bucket menu's click handler
  (`kanban/js/19-drawer.js:1918`) and the `#del` button (`:1945`), whose
  `confirm()` and `splice()` act on the one card `locate()` returns. Bulk
  editing needs a selection held in `state` (a `Set` of ids beside
  `state.bucketFilter`), a way to add to it from a card (shift- or cmd-click
  in `cardHTML()`/`TaskCard`, `kanban/js/09-columns.js:427`, with the selected
  look drawn in both), and an action bar offering at least Move to column,
  Move to bucket and Delete. The moves can loop the existing splices: the
  bucket menu's `ensureTier(nb, loc.tier.name)` push, and a column move like
  `moveCardTo()` (`kanban/js/04-tier-two-the-one-thing.js:498`) without its
  Done guard. Delete keeps one `confirm()` naming the count and the first few
  titles, and the whole action should be one `markDirty()` so a single undo
  (`kanban/js/05-undo.js`) puts every card back.
  Build: Sonnet. Id `bulk-card-editing`.
  Files: `kanban/js/19-drawer.js`, `kanban/js/09-columns.js`, `kanban/ui/TaskCard.tsx`, `kanban/js/02-state.js`, `kanban/js/04-tier-two-the-one-thing.js`, `kanban/js/05-undo.js`.
  Tests: `scripts/test-board.sh test_board.mjs`.
  Open: none.

- ~~**An agent has no face on the board, so a task handed to one reads the same as
  a task handed to a person, and there is no way to see only the agents' work.**~~
  **Done, 26 Sep 2026.** `avatarSvg()`/`agentAvatarHTML()` (`core/avatar.js`) draw
  three abstract shapes on a flat background, all in Tenon's `--tenon-chart-1..10`,
  seeded by name — deterministic, agents only (`AGENT_NAMES`), no vendored library
  and no network call. Shows on the card chip, each sub-task row and the drawer's
  Delegate to field. The filter strip's new "delegated to an agent" chip matches a
  task through its sub-tasks too (`delegatedToAgent()`, `07-render-board.js`), in
  memory only like `unscoredOnly` beside it.
  The only mark is the text chip `'→ ' + t.to` built in `cardModel()`
  (`kanban/js/09-columns.js:368`) and drawn by `TaskCard` (`kanban/ui/TaskCard.tsx`),
  and a sub-task row in the drawer (`kanban/js/19-drawer.js:1017`) shows no
  assignee at all. The fix is one avatar per name in `AGENT_NAMES`
  (`core/todo.js:90`), generated rather than drawn, a deterministic abstract
  generator such as DiceBear's `shapes` or Boring Avatars seeded by the agent's
  name, and drawn on the card chip, on each sub-task row and in the drawer's
  Delegate to field (`delegateSelectHTML()`, `19-drawer.js:17`). The filter strip
  only filters by bucket (`state.bucketFilter`, `kanban/js/07-render-board.js:100`)
  and column (`kanban/ui/ColumnFilter.tsx`), so "delegated to an agent" needs a
  third filter that also matches a task through its sub-tasks. Chats are opened
  per task (`openChatByKey()`, `kanban/js/02-state.js:235`) and none is addressed
  to an agent, so the avatar has nowhere to go there until one is. Needs a
  decision on the generator (a vendored script, since the board loads classic
  scripts) and whether people get avatars too.
  Build: Opus. Id `agent-avatars`.
  Files: `kanban/js/09-columns.js`, `kanban/ui/TaskCard.tsx`, `kanban/js/19-drawer.js`, `kanban/js/07-render-board.js`, `kanban/ui/ColumnFilter.tsx`, `kanban/js/02-state.js`.
  Tests: `scripts/test-board.sh test_board.mjs`.
  Open: which avatar generator? Default: DiceBear's `shapes`, vendored, since the board loads classic scripts. Do people get avatars too? Default: no, agents only.

- ~~**A chat's mode is fixed when the window opens, so a chat that needs to
  write has to be told it cannot.**~~ **Done, 27 Sep 2026.** Board chats get a Can write switch in the header when the list's `claude.json` has `"work": true`: `engine.py` gains a `write` mode (Edit and Write held to the chat's folder, `write_denies` refusing `**/data/*/todo.md`), `controller.ts` gains `setWrite()`. ai_chat_engine `cb62a5e`. The board never passes `mode` to
  `AIChat.create()` (`kanban/js/10-reference-sections.js:756`), so the
  controller's `defaultMode` (`PACKAGES/ai_chat_engine/src/controller.ts:129`)
  is always `ask` and every conversation is stamped with it at open (`:224`).
  Nothing in the window changes it. The mode is read again on every send
  (`:444`) and each send is a fresh `claude -p --resume` run
  (`engine.py:458`), so a "can write" switch in the window's header that
  flips `c.mode` would take effect from the next message without restarting
  the conversation. That message should carry a line saying writing is now
  allowed, since the transcript so far has Claude saying it cannot.

  The switch cannot be the `work` mode that exists today, because
  `--dangerously-skip-permissions` lets a run touch anything on disk. Board
  chats are held to `to-dos/`: `data/legacy/claude.json` points them there
  since 22 Sep 2026, and the other lists have no `claude.json`, so they fall
  back to `default_cwd`, which is `ROOT` (`kanban/server.py:1762`). A
  writing run should keep that limit instead of bypassing it, which means
  `Engine.argv()` gaining a third permission set: edits allowed inside the
  cwd and refused outside it, and `Edit`/`Write` on `data/*/todo.md` denied
  outright so every change to the list goes through the `pa` skill. That still
  leaves `pa`'s own write racing the tab's autosave, which "A chat started on
  the board has no safe way to ask the PA" covers. The switch is only safe to ship once that is settled, and
  `"work": true` has to be set in the list's `claude.json` for any of it to run
  (`engine.py:490`).
  Build: Opus. Id `chat-write-mode`. After `pa-queue-chat`.
  Files: `kanban/js/10-reference-sections.js`, `PACKAGES/ai_chat_engine/engine.py`, `PACKAGES/ai_chat_engine/src/controller.ts`.
  Tests: `scripts/test-board.sh test_chats.mjs`, `node /Users/tiagopedras/Code/PACKAGES/ai_chat_engine/test/chat.test.mjs`.
  Open: none — blocked on `pa-queue-chat` rather than open on its own terms.

- ~~**"Who he is" tells the PA what his job is but not how he works, so prioritisation has nothing of his own to weigh against.**~~ **Done, 27 Sep 2026.** `PA.md` has a "How he works" section after "Who he is". `PA.md:12-21` gives one paragraph — design manager, four kinds of work in parallel, the list as memory across sessions — and the two tiers under "How he prioritises" (`:55-96`) score everything against impact and effort alone, reading tags off the task rather than anything about him. Nothing in `PA.md` says how he actually works: what he pushes through versus defers, how he treats a slipping date, what he'd rather do himself versus hand off. Written down, that section would sit beside "Who he is" and feed the same two tiers every `pa-*` skill already reads, rather than becoming a rule any one skill has to apply on its own.
  Build: Sonnet. Id `pa-working-style`. With `pa-personality`.
  Files: `agents/pa_agent/PA.md`.
  Tests: none found.
  Open: none.

- ~~**The PA has a tone but not a personality, and every skill reads the same three lines to get it.**~~ **Done, 27 Sep 2026.** "Tone and personality" in `PA.md`: proactive, kind and professionally caring, his answer, with the old tone rules kept. Every skill already pointed at `PA.md`. `PA.md:224-239`'s "Tone" section is the only place any of that is written down: direct, no padding, short bullets, no preamble, British English, no em dashes. It describes a house style for the reports `pa` writes, not a character — nothing there names a way of talking that would feel like anyone rather than a formatter. Every `pa-*` skill (`agents/pa_agent/CLAUDE.md`'s table lists all ten) reads `PA.md` first and inherits this section as-is, so giving the PA an actual personality means deciding what it is and rewriting `Tone` to state it, which every skill picks up for free without a second file to keep in step.
  Build: Sonnet. Id `pa-personality`. With `pa-working-style`.
  Files: `agents/pa_agent/PA.md`.
  Tests: none found.
  Open: what the personality actually is. Default: keep today's direct, no-padding tone and write it as a character rather than a style guide.

- ~~**A chat started on the board has no safe way to ask the PA for a change to
  the list.**~~ **Done, 26 Sep 2026.** `pa` answers a board chat with a fenced `pa-changes` block (move, tick, date, add, edit); the board checks each request and applies them as one undo step, and the chat header says what was applied and what was refused. Every chat runs as `claude -p` in the cwd its list's `claude.json` names
  (`~/Code` for `legacy`) through
  `Engine.argv()` (`PACKAGES/ai_chat_engine/engine.py:458`), so the `pa`
  skill is reachable from any of them. Two things stop it being useful. In
  Ask mode, the only one on today (`"work": false` in `claude.json`), the run
  has Bash, Edit and Write removed (`ASK_DENIES`, `engine.py:51`), so `pa`
  cannot write `todo.md` at all. In Work mode it can, but the tab that
  opened the chat holds the whole document and autosaves it, so `pa`'s write
  either trips the conflict modal (`kanban/js/23-conflict-modal.js:101`) or is
  lost. PA also exists only as a skill: `agents/pa_agent/` holds `skills/` and
  its docs, with no agent definition in `.claude/agents/` and no `agent.json`,
  so no session can hand PA a request and have PA act on it. That hand-over is
  what this entry asks for. The board already has the pattern for it, from
  the agents: `core/tick_queue.py` takes a request from outside and
  `drainTickQueue()` (`kanban/js/10-reference-sections.js`) applies it through
  the board's own edit path, the same way `attach-queue.json` does. A
  The board applies it, and PA stays out of the file. From a board chat, `pa`
  turns what he says into structured requests (move, tick, re-date, add a task,
  edit a field) and ends its reply with them as a fenced `pa-changes` JSON
  block instead of writing `todo.md`. The chat stays in Ask mode with no new
  permissions. When the reply lands in the PA panel (`board-pa`), the board
  reads that block out of the reply text, checks each request against the
  known kinds, and applies them through its own edit path as one `markDirty()`,
  so one undo reverts them, the board stays the one writer and nothing races
  the autosave. The reply shows the changes as written, so he sees what was
  applied. Anything outside those request kinds still needs a `pa` session
  away from the board. Sessions outside the board keep writing `todo.md`
  directly, as they do now. The `pa` skill needs a short section saying that
  in a board chat it answers with a `pa-changes` block rather than writing.
  Build: Opus. Id `pa-queue-chat`. With `pa-panel-chat`. Unblocks `chat-write-mode`.
  Files: `kanban/js/10-reference-sections.js`, `agents/pa_agent/skills/pa/SKILL.md`.
  Tests: `scripts/test-board.sh test_chats.mjs`.
  Open: none.

- ~~**A chat can only be open or closed, so keeping one in view means keeping
  it on top of the board.**~~ **Done, 25 Sep 2026.** The engine's `dockable` option adds minimised and anchored, and the board keeps one AIChat instance per open chat in `chatWins`. The controller behind the board's one
  `AIChat.create()` (`kanban/js/10-reference-sections.js:756`) has two states:
  a conversation is `current` or it is not, and `closeChat()`/`finishClose()`
  (`PACKAGES/ai_chat_engine/src/controller.ts:249`, `:262`) set it to `null`,
  so getting back to it means finding it again in the task's Chats section.
  The fix is a third and fourth way to render an open chat, modelled on
  LinkedIn's message windows: minimised, a header bar docked to the
  bottom-right edge with the title, run state and a close button, and
  anchored, the full chat as a fixed-size panel standing on that same edge,
  with buttons in its header to minimise it or expand it to the main modal.
  Clicking a minimised bar opens it anchored.

  Decided: it lives in the engine beside `windowed`, as another presentation
  of the same chat, so `ai_canvas` gets it too and neither host builds its own.
  Several chats can be minimised or anchored at once, lined up leftwards from
  the bottom-right corner, which the board cannot do today with its single
  `AIChat.create()` instance, so the board moves to one instance per open
  chat the way `ai_canvas`'s `CardWindow.tsx` already does. The anchored panel
  stays anchored: no drag, no resize, independent of the draggable-window
  entry under Small. The engine's existing `peeked` flag (`controller.ts:545`,
  drawn by Tenon's `Window` as `.tenon-window--peeked`) is a fade for
  `ai_canvas` and is not reused for this.

- ~~**A sub-task row carries two separate icon buttons instead of being one clickable row.**~~ **Done, 25 Sep 2026.** The row opens the sub-task in `#subpanel`, a second panel over the drawer sized to `.dcol-main`, with the step's note inside it; Escape and the faded area close only that panel.
  `.subopen`
  (`kanban/js/19-drawer.js:1026`, the ↗ that calls `openDrawer(btn.dataset.sub)`) and `.noteicon`
  (`:1027-1028`, the 💬 that toggles the step's note box) sit side by side on every `.sub` row, and
  The owner wants both gone in favour of a chevron on the right and the whole row clickable to open the
  sub-task's own panel — the same shape the four handover sub-tasks already have, just without the
  separate button. That panel should stop reusing `#drawer` the way `openSubtaskDrawer()`
  (`:1416`) does today — swapping the same panel's content and relying on `#dheadBack` to return —
  and instead slide in from the right as a second panel over both the board and the open task
  drawer, fading both behind it, sized to the width of the task drawer's own left column
  (`.dcol-main`, `kanban/board.css:2314`) rather than the drawer's own resizable width
  (`state.drawerWidth`, `kanban/js/02-state.js:93`). That's a new panel and interaction, not a
  restyle of the existing one, and it still needs the gap the entry above this one names closed
  first — only a sub-task with a `stableId` can open its own panel at all today, and a
  hand-added one never gets one.

- ~~**Skipping a `[to:: Plan agent]`/`[to:: Implement agent]` tag with no matching
  sub-task should have an exception, rather than the flat skip it gets today.**~~ **Done, 27 Sep 2026.** The Plan agent queues a `handover` request (`pick.unhanded()`, `tick_queue.append_handover()`) and the board's `drainHandover()` runs `handOver()` on load, so the task is planned the night after.
  `plannable()` (`agents/plan-agent/pick.py:63-75`) reads the tag as the Plan
  agent's work only when the `<id>-plan`/`<id>-implement` sub-tasks are also
  there, and treats a tag with neither as not planned, full stop — the same gap
  the Small entry above this one flags from the checker's side. The owner wants a
  case where that is not just left invisible until someone happens to notice a
  CHECK flag, but what the exception should be is not settled: the planner could
  treat the tag alone as a valid handover and mint the sub-tasks itself the way
  `handOver()` (`kanban/js/04-tier-two-the-one-thing.js:462`) does, or the gap
  could just surface somewhere he would actually see and act on it, or something
  else. Needs that decided before either the planner or the checker entry above
  it can be built.
  Build: Opus. Id `handover-tag-exception`.
  Files: `agents/plan-agent/pick.py`, `agents/pa_agent/skills/pa/scripts/check_todo.py`.
  Tests: `python3 agents/plan-agent/test_planning_agent.py`, `python3 agents/pa_agent/skills/pa/scripts/test_check_todo.py`.
  Open: what the exception should be — the planner mints the sub-tasks itself, or the gap just surfaces somewhere he'd see it? Default: the planner mints the sub-tasks itself, the way `handOver()` already does, since it needs no new surface.

- ~~**A sub-task added by hand has no way to open its own drawer, only one an agent handover minted.**~~ **Done, 25 Sep 2026.** `addSub()` mints an `id:`, a bare step gets one on its first click, and `core/migrations/migrate-sub-ids.py` does the lists already written (not yet run on any real list).
  The `↗` button that opens a
  sub-task's own view (`s.stableId ? '<button ... class="subopen" ...'`, `kanban/js/19-drawer.js:1026`, wired to
  `openSubtaskDrawer()` at `:1416` through `locateSub()`) only renders when the sub-task line carries an `id:` tag. Only two
  paths mint one: `handOver()` for the four Plan/Review/Implement/Review sub-tasks
  (`mintId()` calls at `kanban/js/04-tier-two-the-one-thing.js:473` and `:482`), and the one-off sweep over already-loaded
  tasks at `:71-73`. A sub-task typed in through "+ Add subtask" goes through `addSub()`
  (`kanban/js/06-dates-substeps.js:185-191`), which pushes a bare `- [ ] ` line with no `id:` tag, so it never gets a
  `stableId` and the `↗` button silently doesn't appear — there is nothing to click and nothing on screen says why. The fix
  is for `addSub()` to mint one the way `handOver()` does. That still leaves every sub-task already written into the live
  lists — `data/legacy/todo.md` and the others — without one, so it needs a retroactive pass as well: a review of what's
  actually sitting there today, then a one-off migration (on the model of `core/migrations/migrate-agent-names.py`) that
  mints and writes an `id:` tag onto every existing sub-task line that lacks one, so all of them open the same way rather
  than only the ones an agent happened to create.

- ~~**The Dependencies section in the drawer only shows blockers, it does not let you set one.**~~ **Done, 25 Sep 2026.** Waiting on and Blocks each get an Add (the Attach-a-session search dialog) and a × per entry, a missing slug is minted from the title, a direct loop is refused; `kanban/test_dependencies.mjs`.
  `dependenciesSection()` at
  `kanban/js/19-drawer.js:574`, backed by `taskDependencies()` and `depGroupHTML()`
  (`kanban/js/19-drawer.js:360` and `:396`), renders both "Waiting on" and "Blocks" as
  `depLink` cards you can open but not create, edit or remove — the only way to set one is
  to type `blocked-by:slug` by hand into the task's raw text, which is exactly the kind of
  second, worse editor `tagsSection()` (`kanban/js/19-drawer.js:628`) was written to avoid
  for every other tag. Making the section a real editor means a slug picker to add a
  "Waiting on" entry, which writes `blocked-by:` onto this task, and a way to add a "Blocks"
  entry, which writes `blocked-by:` onto the *other* task instead, since "Blocks" is not a
  tag of its own but every other item whose `blocked-by:` names this one — so the two
  directions save to different task lines and the drawer would need to reach and re-render a
  second card whose panel is not open. `parseTaskLine()` and the write-back path in
  `core/todo.js` already round-trip `blocked-by:`, so the grammar exists; what is missing is
  the picker and the two write paths.

- ~~**An agent's part of a task has nowhere to live on the card, so planning and implementing are tracked on a separate board.**~~ **Done, 22 Sep 2026.** Built as stages 4 to 8 of the one-board plan: sub-tasks in the format, their drawer, the agents' tick queue, handover and approval on the card, and the Plans tab gone. `CLAUDE.md`, "One board", says where it stands.
  Agreed 21 Sep 2026 between two sessions and the owner: planning and implementing become
  sub-tasks of the task they serve. Handing a task to the Plan agent moves the card to Doing
  and adds four sub-tasks, each `blocked-by` the one before, on the dependency model the list
  already has (`slug_states()` and `is_blocked()`, `core/todo.py:665`): Plan (Plan agent),
  Review the plan (the owner), Implement (Implement agent), Review the work (the owner). A task that
  already describes a way forward can be handed straight to the Implement agent, and then
  gets only the last two. That handover does not let a runner take it alone: unattended runs
  are still gated by the work-type list in the entry below. The board mints the four slugs
  from the task's id plus the step (`ab12cd-plan`, `ab12cd-plan-review`, `ab12cd-implement`,
  `ab12cd-work-review`), so they stay unique across the file and readable, as the slug rule
  at `CONVENTIONS.md:80` asks. An agent ticks its own sub-task when it finishes, which
  unblocks the owner's review. Approving is ticking a review sub-task. Each review sub-task opens
  a chat with the agent that did the work (`openPlanChat()`, `kanban/js/13-plans.js:390`),
  and "Review the plan" carries a note pointing at the plan document, like the `Project:`
  note, so the chat knows which plan to open. Sending back unticks the sub-task before it
  with a `feedback` line, so the agent takes it up again and the review blocks again. The
  card moves to Reviewing when Implement is ticked, back to Doing if Implement is unticked by
  a send-back, and a ticked Plan leaves it in Doing. Ticking the parent still ticks every
  sub-task (`kanban/js/04-tier-two-the-one-thing.js:457`). The hierarchy stays as
  indentation under the parent (`subSteps()`, `kanban/js/06-dates-substeps.js:55`), one level
  deep, with nothing written for "parent". A sub-task carries every tag a task does on its
  own line, plus a six-character id as in `PACKAGES/work-streams/CONTRACT.md`, since a line
  number shifts on every edit. Its only state tag is Doing, for an agent working on it now:
  an unticked line is To do, the tick is Done, and "waiting on the owner" is worked out (open,
  assigned to him, blocker ticked). A field it does not carry takes its parent's (bucket,
  project, due, impact, tags); state, assignee, `seen`, `feedback` and `resolution` never
  inherit. The assignee is `[to::]`, the spelling Big 14's Delegate to uses. It is not the
  contract's `owner`, which is who moves the item next, so the stream derives `owner` from
  assignee plus state. Agents never write `todo.md`: each writes a request ("tick sub-task
  <id>") to a queue file the board drains through its own edit path, the same route as
  `attach-queue.json` (`drainAttachQueue()`, `kanban/js/10-reference-sections.js:832`). The
  board applies a tick only from the agent the sub-task is assigned to, checked against
  `[to::]`, so an agent cannot tick a review and approve itself. Nothing shows until the
  board is next opened, and an unattended runner needs a ledger, as `agents/plan-agent` keeps
  in `ledger.json`, so it does not pick up a sub-task whose tick is still unapplied. The card
  shows "your move" in the accent colour when a sub-task assigned to the owner is open with its
  blocker ticked, and the Doing header counts those cards; this replaces Plans' Waiting for
  review column. The card's progress bar stays as it is. A sub-task opens in the task drawer (`openDrawer()`, `kanban/js/19-drawer.js:820`) with its
  inherited values greyed, and a button at its top left goes back to the parent. Built on the
  `one-board` branch, planned in `handover-one-board.md`.

- ~~**The implementing agent only runs with the owner in the room because nothing says which kinds of work it can do alone.**~~ **Done, 26 Sep 2026.** Plans carry `type:`; write-ups and drafts are approved on the Plan agent's tick; `agents/implement-agent/` runs on the shared runner, off until hours are set. Figma refuses to run alone until the bridge can be checked before a run.
  `do` (`agents/implement-agent/skills/do/SKILL.md`, "What this skill never does") forbids
  any schedule, decided 6 Sep 2026, and `implement-agent.md` relies on that: it holds Write
  and Edit but no Bash (line 4), and its only safety net is that it can stop and ask.
  `AGENTS/improve-agent` runs alone because its work is one type, code in a repo, and its
  guards fit that type: an `improve/<date>` branch, a clean-tree refusal, tests, no merge and
  no push. The implementing agent's plans are several types, and only some of them can be
  guarded that way. Decided 21 Sep 2026: it may run without an accept step on six. Two are
  pre-approved because they only add new files inside one project folder and send nothing: a
  write-up (brief, audit, recommendations) and a draft to send (message, comment, ticket text).
  Three are guarded because they may sit beside something that exists: a draft prompt or skill,
  working data (YAML, JSON, spreadsheets) and a deck. They write into the project folder, never
  replace an existing file, and follow a fixed version-naming rule. The sixth is Figma work,
  guarded by four rules: it only works on a page it created empty, never on a page with existing
  layers, never edits an existing main component or any text, colour or other style, and gives
  variables as suggestions in text only. It also needs the desktop app open on the right file
  with the Figma Console bridge paired, and `implement-agent.md` holds no Figma tools today
  (line 4). Anything off the list stays with `do` and a person in the room. Decided 23 Sep
  2026: a new version of a prompt, skill, data file or deck is saved as `name-v2.md` beside
  the original and never overwrites it. A seventh type is added, code on a branch, guarded
  the way `AGENTS/improve-agent` is: clean tree, an `implement/<date>` branch, tests, a
  commit, never a merge or a push, and still no Bash for the agent. Only the planned route
  runs unattended: a plan whose frontmatter declares an approved type. A task handed
  straight to the Implement agent still waits for a session with `do`. Build, in
  order. `PLAN-BRIEF.md` "What to write" (`:136`) asks for `type:` in the frontmatter
  (write-up, draft, prompt, data, deck, figma, code, other), read back beside `outcome:`
  in `write_plan()` (`agents/plan-agent/plan.py:627`). When the Plan agent's tick arrives
  for an approved type, `drainTickQueue()` (`kanban/js/10-reference-sections.js:873`)
  also ticks Review the plan with the note "pre-approved type", through `append()` in
  `core/tick_queue.py:87`. `agents/implement-agent/` gets `agent.json`, `run.py` and
  `hooks.py` on the shared runner (`PACKAGES/agents-engine/RUNNER.md`), off until hours
  are set; its queue is every open Implement sub-task whose blocker is ticked and whose
  type is approved. The harness holds the guards: types 1 to 5 revert and set aside any
  write outside the project folder or over an existing file; code runs as improve-agent
  does; Figma runs only when the Figma Console bridge is paired on the right file, with the
  four page rules in the prompt and Figma write tools granted for that run alone. Then
  `implement-agent.md`, the `do` skill's "It never runs unattended" (`SKILL.md:113`) and
  the README say so. The runner follows it: the schedule file and `run.sh` that
  `agents/implement-agent/README.md` describes, on the same `agent.json` contract as
  `agents/plan-agent`. The handover-level entry (off, plan first, just do it) and the entry on
  what the implementing agent produces are blocked on the same list of types. Approval is
  carried by the review sub-tasks in the entry above this one, and this list decides which
  planned work a runner may take on its own.
  Build: Opus. Id `implementing-agent-fence-types`.
  Files: `agents/plan-agent/PLAN-BRIEF.md`, `agents/plan-agent/plan.py`, `core/tick_queue.py`, `kanban/js/10-reference-sections.js`, `agents/implement-agent/implement-agent.md`, `agents/implement-agent/skills/do/SKILL.md`, `agents/implement-agent/README.md`.
  Tests: `python3 agents/plan-agent/test_planning_agent.py`.
  Open: none.

- ~~**The app and its data sit in one checkout, so the hosted web version can only ever show `demo.md` and cannot work on a data folder on the person's own machine.**~~ **Done, 27 Sep 2026, for `todo.md`.** In Chrome and Edge the hosted page opens a folder on the person's machine (File System Access API), with the changed-on-disk check, a backup per visit and a crash copy. Plans, reports, projects and the schedule are still read only through the helper.
  `ROOT` and `DATA = "data"` (`kanban/server.py:41`, `:74`) put every dataset at
  `dataset_dir()` (`:131`) beside the code, and everything the page reads comes through
  routes on that one server: `/data/todo.md` (`FILE_URL`, `kanban/js/01-markdown-model.js:10`),
  `/plans.json`, `/reports.json`, `/backups.json`, `/projects.json`, `/schedule.json` and
  `/queue.json`. The Vercel copy serves static files only, so `load()` falls back to
  `kanban/demo.md` under the read-only lock (`kanban/js/21-datasets.js:244`). To let the
  hosted page work on a local folder, the folder has to become the unit the person points
  the app at, with a fixed layout inside it (`todo.md`, `plans/`, `reports/`, `backups/`,
  `projects/`, `buckets/`), and the page has to reach it without `server.py`, either through
  the browser's File System Access API (Chrome and Edge only) or through a small local
  helper the page talks to. The first step is the inventory: which of the routes above only
  read files and could be answered by the page itself, and which need the server (`_open_terminal()`,
  the planning agent, the companion). It also touches the two saved decisions on browser
  file mode: a crash-copy in localStorage, and that a real list opened in a page served
  from a public URL means its safety rests on code fetched over the internet. Works with
  the entry below, since a project folder of the person's own has to be reachable the same way.
  Build: Opus. Id `hosted-data-folder`.
  Files: `kanban/server.py`, `kanban/js/01-markdown-model.js`, `kanban/js/21-datasets.js`.
  Tests: none found.
  Open: File System Access API against a small local helper the page talks to. Default: File System Access API first, since it needs no second process, and fall back to the read-only demo where the browser doesn't support it.

- ~~**Every project folder has to live under `data/<dataset>/projects/`, so someone who keeps their work in a folder of their own cannot point the board at it.**~~ **Done, 25 Sep 2026.** `core/project_folders.py` holds the one check, `resolve()` (realpaths compared with `os.path.commonpath`), used by `/project.json`, `/project/open`, `project_listing()` and the planning agent's `project_dirs()`. Approved folders live in `data/<dataset>/project-folders.json`, written by `POST /project-folders` and read by `GET /project-folders.json`; the drawer's Use an existing folder picks one or approves a typed path after a confirm. `taskProject()` reads a `Project:` note carrying an absolute path, and the implementer's and planners' prompts follow the note as written.
  `projects_dir()` (`kanban/server.py:316`) is the only place a project can be, and
  `/project.json` (`kanban/server.py:2200`) refuses any name with a separator or a parent
  hop in it, so `- Project: data/projects/<name>` (`taskProject()`,
  `kanban/js/06-dates-substeps.js:88`) can only name a folder inside it. Letting the
  person choose a dedicated folder per project, an existing one anywhere on disk, and
  making that the normal case rather than the exception, means the `Project:` note
  carries a path instead of a name and the server checks it against a list of folders the
  person has approved, since the current guard only works because everything sits under
  one root. `project_listing()` (`kanban/server.py:476`) would walk that list as well as
  the default folder. The approved list is one file per dataset,
  `data/<dataset>/project-folders.json`, outside `todo.md`. The default folder stays:
  it counts as approved without being listed, and a project with no folder chosen
  lands there, so someone who never picks one works exactly as today. The agents that read a project folder, `implementing-agent` and the planners,
  would follow the note's path rather than assuming `projects_dir()`.

- ~~**A new user cannot set up an agent from inside the app, because agents, their rules and their skills are all written by hand.**~~ **Done, 27 Sep 2026.** The Agents tab has a four-question setup that writes the bucket's brief through `PUT /bucket-brief`. Learning from use is left for its own entry.
  An agent today is a file in `agents/planning_agent/` (`planning-<stream>.md`, `agent.json`,
  `schedule.py`) plus a brief under `data/<dataset>/buckets/<stream>/` and the rules in
  `CONVENTIONS.md`; nothing in `kanban/` creates one. Bench's users know very little about AI
  (`AGENTS/ux_agent/clients/tiago/products/bench/users.md`), which asks for a guided setup that
  puts four questions per agent: what it should be like, what tasks it does, whether there is
  documentation on how those tasks are run, and what the output looks like and in what form.
  The answers would write the brief and the agent definition, and the flow would end on the
  agent card from the "Someone new to the app cannot tell what the agents can do" entry and its handover level (finding 8 in
  `/Users/tiagopedras/Code/AGENTS/ux_agent/reviews/2026-09-21-bench-delegation-2/review.md`).
  The answers are written into the bucket's brief,
  `data/<dataset>/buckets/<stream>/<stream>.md`, the file the planners and the implementer
  already read for context, so an agent the person builds stays private and out of git while
  the tracked `planning-<stream>.md` files stay as the shipped ones. Learning from use is a
  proposed edit to that same brief: when a plan is sent back or an output is changed, the
  agent suggests a line and the person accepts or rejects it, so nothing in the brief
  changes without their say.
  Build: Opus. Id `agent-setup-wizard`. With `agent-capability-cards`, `hide-agent-ui-until-setup`.
  Files: `agents/plan-agent/`, `kanban/server.py`, `kanban/js/08-buckets.js`.
  Tests: none found.
  Open: whether "learning from use" (the agent suggesting a brief edit after a send-back) ships in the same pass. Default: no, ship the four-question setup first and leave learning from use as its own entry.

- ~~**Bench's agents are three the person works with, plus specialists they call in, and nothing in the app models that yet.**~~ **Done, 27 Sep 2026, as the call history.** The Plan agent writes a line to `data/<dataset>/history.jsonl` each time it brings in a bucket planner (`core/history.py`), and the drawer shows it under History. CONTRACT.md has "An item's history".
  Agreed on 21 Sep 2026 after the second UX review (`/Users/tiagopedras/Code/AGENTS/ux_agent/reviews/2026-09-21-bench-delegation-2/review.md`). The PA,
  the planner and the implementer are the only agents that own a task, each shown by
  name as its owner, the way an assignee is. Specialists sit one per bucket by default
  (the planners already read `data/<dataset>/buckets/<stream>/`), are brought in when a
  task in their bucket is planned or carried out, can be called from another bucket
  when a task crosses two, and may give a view or do part of the work. They never own
  a task, but every call is written to the task's history ("Planner asked the Hiring
  expert"). Needs the `owner` field in `PACKAGES/work_streams/CONTRACT.md` read by the
  board, and a history per task, which the activity feed entry below also needs.
  Build: Opus. Id `specialist-agents-model`. With `agent-handover-level`, `agent-output-activity-feed`.
  Files: `PACKAGES/work-streams/CONTRACT.md`, `kanban/server.py`, `kanban/js/02-state.js`.
  Tests: `node /Users/tiagopedras/Code/PACKAGES/work-streams/test_streams.mjs`, `python3 /Users/tiagopedras/Code/PACKAGES/work-streams/test_streams.py`.
  Open: the entry asks for an `owner` field in the contract, which already exists (`CONTRACT.md:37`) — what's missing is the history per task, not the field. Default: build the specialist-call history only.

- ~~**Every agent works one way, plan then accept then produce, so someone who only wants the output has to read and accept a plan first.**~~ **Done, 27 Sep 2026.** Each agent card on the Agents tab has a Handover level: Plan first, Just do it (Review the plan ticks itself when the plan lands) or Off. The Implement agent's own plan-type gate still applies.
  The implementing agent only runs on accepted plans (the `implementing-agent`
  entry further down), and of 41 plans written 5 were accepted and 2 produced.
  Review finding 3 in `/Users/tiagopedras/Code/AGENTS/ux_agent/reviews/2026-09-21-bench-delegation-2/review.md` suggests a
  handover level per agent: off, plan first, or just do it. With "just do it" the
  work goes straight to review as output, with the plan still readable. The
  personas it serves are in `ux_agent/clients/tiago/products/bench/personas.md`.
  Build: Sonnet. Id `agent-handover-level`. With `specialist-agents-model`.
  Files: `kanban/js/04-tier-two-the-one-thing.js`, `kanban/js/19-drawer.js`, `PACKAGES/work-streams/CONTRACT.md`.
  Tests: `scripts/test-board.sh test_board.mjs test_subtasks.mjs`.
  Open: none.

- ~~**Someone who only uses the PA to keep their list still has agent columns, a Plans tab, an "AI can do" filter and `ai` chips in their way.**~~ **Done, 27 Sep 2026.** Until a list has a planner, a written brief or a delegated task, Delegate to offers no agents and Overview drops its Delegate to Claude column.
  `renderViewTabs()` (`kanban/js/18-timeline.js:879`) always draws Plans,
  `boardColumns()` (`kanban/js/02-state.js:337`) always splices in Handed to AI,
  and `state.aiFilter` (`kanban/js/02-state.js:71`, read in
  `kanban/js/07-render-board.js:8`) is always offered. Review finding 2 suggests
  hiding all of it until the person sets up their first agent, in line with the
  quality bar of showing only what is needed at that moment.
  Build: Sonnet. Id `hide-agent-ui-until-setup`. With `agent-setup-wizard`.
  Files: `kanban/js/18-timeline.js`, `kanban/js/02-state.js`, `kanban/js/07-render-board.js`.
  Tests: `scripts/test-board.sh test_board.mjs`.
  Open: none.

- ~~**The board can show its agents' schedule but cannot show their status or change their hours, because that half lives in `agents-dashboard`.**~~ **Done, 26 Sep 2026.** An Agents tab (`kanban/js/27-agents.js`) mounts `AgentsApp` from `PACKAGES/agents-engine/react`, which is now the dashboard's page too, so there is one hour track. `kanban/server.py` answers `/agents-api/state.json`, `/apply` and `/run` through `agents_engine.routes` over `to-dos/agents/` only, so the tab shows the Plan and Implement agents and nothing else. Tests: `scripts/test-board.sh test_agents.mjs`.
  `schedule_listing()` (`kanban/server.py:932`) feeds `/schedule.json` and the Spend and
  clocks modal (`kanban/ui/RefCards.tsx`, `kanban/js/14-schedule.js`), and its own header
  says everything in it is read-only. Turning the planning agent on, setting its hours and
  reading what a run did all happen at `~/Code/OFFDESK/agents-dashboard`, a second server on 8770
  (`agentsd/server.py`, `discover.py`, about 2,300 lines of React in `src/`) that reaches an
  agent only through the `agent.json` beside it (`agents/planning_agent/agent.json`, its
  `state`, `apply`, `run` and `activity` commands). Someone who installs the board would
  never find that page, so the board needs its own Agents view. Discovery, the four
  routes and the schedule arithmetic are already in `PACKAGES/agents_engine/`, which the
  dashboard is built on. `kanban/server.py` mounts `agents_engine`'s routes itself
  (`python/agents_engine/routes.py`), so the view works with nothing else running. The
  hour track, ruler and agent cards move out of `agents-dashboard/src/` into
  `agents_engine` as components on Tenon, loaded by both apps, so there is one hour track.
  The board changes the schedule through `apply`, never by opening `schedule.py`'s file,
  so it stays the one writer, and the discovery walk over `~/Code` should not ship in the
  board.
  Build: Opus. Id `board-agents-view`.
  Files: `kanban/server.py`, `PACKAGES/agents-engine`, `agents-dashboard/src`, `kanban/ui/RefCards.tsx`, `kanban/js/14-schedule.js`.
  Tests: `scripts/test-board.sh test_schedule.mjs`.
  Open: none.

- ~~**A task handed to an agent leaves the board it was on, and the Board and Plans then give two answers about where it is.**~~ **Done, 22 Sep 2026.** Stage 2 and stage 8: Reviewing replaced Waiting for review, Blocked and Handed to AI went, and the Plans tab went with them.
  `boardColumns()` (`kanban/js/02-state.js:337`) splices the synthetic `AI_COL`
  after Doing for anything tagged `ai:: full`, while the task keeps its real tier
  underneath, so "Create a DS" reads Handed to AI on Board and Doing on Plans. The
  UX review of 21 Sep 2026 (finding 1, in `/Users/tiagopedras/Code/AGENTS/ux_agent/reviews/2026-09-21-to-dos-delegation/review.md`) suggests one
  ticket on one board whose owner changes as it moves between you, the planning
  agent and the implementing agent, which is how Linear delegates to agents and
  what the `owner` field in `PACKAGES/work_streams/CONTRACT.md` already models.
  Plans would fold into it. Still to decide: the column names. The review proposed
  Brief → Planning → Plan review → Producing → Review → Done, and the owner is not
  convinced by them. The other two shapes it weighed were one ticket per actor and
  one ticket that stays in Doing throughout.
  His objection: a Plan review column means nothing for a task he does alone. The
  follow-up suggestion is columns that say whose move it is rather than which step
  the work is at: To do, Doing, Review, Done. Planning and producing both sit in
  Doing with the agent as owner and a state line on the card. A plan and a finished
  piece of work both land in Review, labelled "Plan ready" or "Work ready". A solo
  task never passes through an agent step. Settled the same day: the four columns stand, but they
  say only the state of the card. Who does the work is the task's or sub-task's
  assignee, never the column (`AGENTS/ux_agent/knowledge/disputes/columns-by-whose-move.md`).
  The columns, settled with the owner later the same day: Backlog, To do, Doing, Reviewing, Done.
  Backlog stays. Waiting for review is renamed Reviewing. Blocked goes, and its tasks move to
  Reviewing. Handed to AI goes. Done becomes a real heading, a state like any other. A card
  stays on the board for the whole life of its task, and the agents' part shows as sub-tasks
  (entry at the top of Big). Sorting stays as it was before an agent picked the task up.

- ~~**Once a task is handed over, the card cannot say whether the agent has started, is stuck, is waiting on you or has finished.**~~ **Done, 27 Sep 2026.** A status line on a handed-over card, from the sub-tasks and `data/<dataset>/agent-runs.json` (`core/agent_runs.py`).
  The only signal on the card is the gear `colgear` draws in `kanban/js/09-columns.js:539`,
  and it turns per column, not per task. Run state lives in the Plans column headers
  (`PlansView.tsx`, "Last run 02:05, planned 0 of 2"). A line on each card reading
  "Planner · waiting for you · 02:05" would need the run record per task from
  `agents/planning_agent`, and the same from `implementing-agent`. This is the
  one place the review (finding 4) suggests departing from familiar patterns.
  Build: Opus. Id `agent-run-status-line`. With `agent-output-activity-feed`, `agent-run-failure-state`.
  Files: `kanban/js/09-columns.js`, `kanban/ui/TaskCard.tsx`, `agents/plan-agent/plan.py`, `agents/implement-agent/`.
  Tests: `scripts/test-board.sh test_board.mjs`.
  Open: none.

- ~~**What the implementing agent produces never reaches the board, so it cannot be checked or sent back from where the task lives.**~~ **Done, 27 Sep 2026.** An activity feed at the foot of each handover sub-task's panel: brief, plan, send-backs, output by kind, approvals and a reply box (`kanban/js/28-agent-runs.js`).
  A plan can be read in `openPlanModal()` and talked through in `openPlanChat()`
  (`kanban/js/13-plans.js:485` and `:390`), but past Ready to be produced the work is
  reviewed through the `do` and `agents-review` skills in a terminal. Each ticket needs
  an activity feed: brief, plan, output, and a reply that goes back to whichever agent
  last touched it (review finding 5). The implementer produces four kinds of output, and
  the feed draws each one its own way: files in the task's project folder as links that
  open in the drawer; a git branch as its name, commit count and a summary, merged
  through `agents-review`; a Figma branch as a link that opens it in the desktop app;
  and a Slack or email draft shown inline on the task, ready to copy.
  Build: Opus. Id `agent-output-activity-feed`. With `specialist-agents-model`, `agent-run-status-line`, `agent-run-failure-state`.
  Files: `kanban/js/19-drawer.js`, `kanban/server.py`, `agents/implement-agent/`.
  Tests: `scripts/test-board.sh test_board.mjs`.
  Open: the entry names `openPlanModal()`/`openPlanChat()` in `kanban/js/13-plans.js`, which no longer exists — folded into the board 22 Sep 2026. Default: the equivalent surface today is the sub-task's own panel in the drawer.

- ~~**Someone new to the app cannot tell what the agents can do, or what full, partial and none mean.**~~ **Done, 27 Sep 2026.** The Agents tab has a card each for the PA, the Plan agent and the Implement agent (`AGENT_CARDS`, `02-state.js`). Full, partial and none went with `[ai::]` on 21 Sep.
  The rules live only in `CONVENTIONS.md`, and `TIER_HINT` in
  `kanban/js/02-state.js:325` says no more than "tagged ai:: full, not done yet".
  Matters once the app ships: each agent gets a short card saying what it does,
  what it cannot do and what it needs from you (review finding 6).
  Build: Sonnet. Id `agent-capability-cards`. With `agent-setup-wizard`.
  Files: `kanban/js/02-state.js`, `kanban/js/18-timeline.js`, `CONVENTIONS.md`.
  Tests: `scripts/test-board.sh test_board.mjs`.
  Open: none.

- ~~**Nothing decides what a failed agent run looks like on a task.**~~ **Done, 27 Sep 2026.** A failed run turns the card red and sends one companion banner. The drawer offers Read the log, Retry and Take it back. A run past three hours counts as failed, and a usage-limit stop does not.
  A planning or implementing run that errors or gives up leaves no mark on the card
  today. A failure shows as a state line on the card ("Producer · failed") and as a
  desktop notification sent for failures only, for the person who trusts the output and
  rarely looks (second review, finding 5). The notification goes through the companion's
  `postNotification()`; the web copy has no equivalent and gets the card line alone. From
  the line the person can read the log, which opens the run's error output in the
  drawer; retry, which queues the same run tonight for a planner or on the next `do` for
  the implementer; or take it back, which clears the agent as assignee so the task is
  theirs again.
  Build: Opus. Id `agent-run-failure-state`. With `agent-run-status-line`, `agent-output-activity-feed`.
  Files: `kanban/js/09-columns.js`, `companion/src/main/index.ts`, `companion/src/shared/types.ts`, `agents/plan-agent/`, `agents/implement-agent/`.
  Tests: `python3 companion/test_companion.py`.
  Open: none.

- ~~**Nothing decides whether an agent the person built should look different on a card from a pre-built one.**~~
  **Done, 21 Sep 2026.** It does not. An agent the person builds is a specialist, which
  never owns a task and so never appears on a card, and in a task's history every agent
  is named the same way, built or shipped.

- ~~**"Who does it" and "Delegated to" are two fields for one question, and only one of them says what the agents should do.**~~ **Done, 22 Sep 2026.** Stage 1: `[to::]` is the one field and `ai:` is dropped on read. The personal and pet-projects lists still carry a few `ai:` tags, which is its own entry.
  The drawer draws a step slider for `ai:` (`AI_STOPS`, `kanban/js/19-drawer.js:148`,
  the field at line 939) beside a free-text input for `to:` (`f-to`, line 943), and
  everything the agents act on reads `ai:`: `delegateSection()` in
  `kanban/js/10-reference-sections.js:609`, the Delegate drop in `stripDelegation()`
  (`kanban/js/18-timeline.js:1463`), `eligible()` in `agents/planning_agent/pick.py:116`
  and the prompt in `plan.py`. The change is one dropdown, "Delegate to", holding
  `[to::]`: Planning Agent and Implementing Agent at the top, then the names in
  `data/<dataset>/people.md`. Planning Agent means plan it and stop, Implementing
  Agent means plan it first and carry it out once the plan is accepted. `ai:` is no
  longer read or written, and a backup that still carries it is ignored. The list of
  names comes from a new `/people.json` route in `kanban/server.py` that parses the
  tables in `people.md`, so nobody keeps a second list by hand, and the server needs a
  restart once it lands. `core/todo.js`, `core/todo.py` and the three fixtures change
  together, as does the `pa` skill's tag table. Delegate to Claude reads
  `to:: Implementing Agent`, so it starts empty. The migration runs through `pa`: an
  open task tagged `ai: full` or `partial` gets `[to:: Planning Agent]`, a task whose
  plan is accepted with `production: doing` or `review` gets
  `[to:: Implementing Agent]`, a ticked task or a plan with `production: done` gets no
  `[to::]`, and every `[ai::]` tag is stripped (58 full, 183 partial and 245 none on
  the `legacy` list).

- ~~**The board's tag chips are its own `.tag` classes, not Tenon's `Tag`.**~~ **Done, 27 Sep 2026.** Project, theme and start date are Tenon's `Pill`. Your move stays `.tag` until Tenon's `Tag` has a filled tone, and the start date keeps a dashed-border rule until `Pill` has a dashed option.
  `cardModel()` (`kanban/js/09-columns.js`) gives each chip a class such as
  `tag impact-high` or `tag due late`, and `board.css` styles about twenty of
  them (`.tag.needsscore`, `.tag.proj`, `.tag.jira` and the rest), while Tenon's
  `Tag` draws `tenon-tag--<tone>` and `tenon-tag--chart` from a tone or a chart
  colour. `TaskCard.tsx`, `PlanCard.tsx` and `RefCards.tsx` all draw the board's
  spelling in React. Moving them means mapping each of the twenty to a tone,
  which changes how the board looks, so it wants a look at the result rather
  than a find and replace. The suites that read chip classes are
  `test_board.mjs`, `test_plans.mjs` and `test_overview.mjs`.
  Build: Opus. Id `tenon-tag-chips`.
  Files: `kanban/js/09-columns.js`, `kanban/ui/TaskCard.tsx`, `kanban/board.css`, `PACKAGES/tenon`.
  Tests: `scripts/test-board.sh test_board.mjs test_overview.mjs`.
  Open: the entry also names `test_plans.mjs`, which no longer exists — the Plans view folded into the board 22 Sep 2026. Default: cover the mapping with `test_board.mjs` and `test_overview.mjs` only.

- ~~**The Timeline's body is still one HTML string.**~~
  **Done, 25 Sep 2026.** The lanes, bars, scale, legend and tray are
  `TimelineBody` (`kanban/ui/TimelineBody.tsx`), drawn from the data
  `timelineSection()` now returns, each mark a positioned `div` and each tray
  card a Tenon `Card`. Every drag is a prop whose handler stays in
  `kanban/js/18-timeline.js` (`timelineHandlers`), and row reorder is still
  Tenon's `bindReorder`, bound once per lane through a ref. Every `data-*`
  the delegated listeners read is kept. Two things changed underneath because
  React keeps the same bar from one render to the next: a bar drag puts back
  the position React drew before the redraw, and it swallows the click its
  release fires, which the old redraw used to throw away. `test_timeline.mjs`
  went from 11 checks to 29, driving a reorder, bar click and move, handle
  resize, track click and tray drop; they were committed green against the
  string version first.

  What it said: `timelineSection()`
  (`kanban/js/18-timeline.js:290`) returns markup for the lanes, the scale and
  the tray of undated tasks, and `TimelineView` in `kanban/ui/SectionsView.tsx`
  draws it through `dangerouslySetInnerHTML`. Porting it means the lanes and
  their bars become props, and it means the drag wiring gets a home:
  `wireTimelineDrag()` and `wireTlReorder()` arm native handlers on nodes found
  by selector after the paint, and reuse the board's `dropLine`, which
  `BoardView` no longer touches. The handlers can become props the way
  `BoardView`'s did. `kanban/test_timeline.mjs` has 11 checks and would want
  drag and reorder cases before anything moves, since the drag is the risk.

- ~~**Overview, Matrix and Timeline are components around bodies that are still HTML strings.**~~
  **Done for Overview and the Matrix, 20 Sep 2026; the Timeline is the next entry.**
  Overview's four reference columns are `RefSection` and its Context column is
  `ContextBody` (`kanban/ui/OverviewBodies.tsx`), each card a Tenon `Card` that
  keeps the board's `ref` class. `bigRocksSection()`, `weekSection()`,
  `quickSection()` and `delegateSection()` in `kanban/js/10-reference-sections.js`
  and `contextSection()` in `kanban/js/11-chat-cards.js` return blocks of data,
  and warnings are Tenon's `Alert` and empty states its `ColumnEmpty`. The
  Matrix is `MatrixBody` and `ChainBody`, with each dependency ticket a `Card`,
  and its hover preview draws `TaskCard`. Every control kept the attribute the
  delegated listener in `kanban/js/25-archiving.js` reads (`data-tick`,
  `data-open`, `data-unweek`, `data-quickdismiss`, `data-quickrestore`,
  `data-quicksort`), and `capMsgCards()` still measures `.ref .msg`. What
  stayed markup is the message, prompt, agenda and Jira note under a card,
  which `messageHTML()`, `agendaHTML()` and `jiraHTML()` in
  `kanban/js/11-chat-cards.js` draw for the drawer too, so they move with it.
  `kanban/test_overview.mjs` grew from 24 checks to 34 and `test_matrix.mjs`
  passed unchanged at 42.

- ~~**The drawer, the header chrome and the conflict modal are still strings, so Tenon's components cannot reach them.**~~ **Done, 21 Oct 2026.** Merged to main in 8ffe259.
  Plans and the Board view went to React on 19 Sep 2026, and so did Projects,
  Backups and Overview, the Matrix and the Timeline around their bodies. What is
  left is the headline bar (`renderHeadline()`, `kanban/js/18-timeline.js:1058`),
  the filter bar (`renderFilterBar()`, `:1120`), the view tabs
  (`renderViewTabs()`, `:879`), the bucket tabs (`renderTabs()`,
  `kanban/js/07-render-board.js:118`), the phone's column strip
  (`renderColTabs()`, `:1147`), the drawer (`openDrawer()`,
  `kanban/js/19-drawer.js:820`, in a 1,725-line file).

  `showModal()` went first, on 25 Sep 2026. It keeps its signature and still
  lives in `kanban/js/23-conflict-modal.js`, but it now mounts Tenon's `Modal`
  through `BoardUI.mountBoardModal()` (`kanban/ui/BoardModal.tsx`), so every
  modal on the board, the conflict modal included, is Tenon's box, head,
  footer and `Button`s. Escape, ⌘↵ from a text field and focus on the first
  button are Tenon's now, and `modalKeys()`/`isTextField()` went with it. The
  body and subtitle are still HTML strings drawn into `.mid`, which callers
  query through `modalEl`. `wide` + `planmodal` is Tenon's `xl` resizable box.
  One change in behaviour: Escape with a modal over the drawer now closes the
  modal only, because Tenon stops the key there.

  The `.err` boxes show the gap. Six views draw Tenon's `Alert`, and eleven in
  plain JS (six in `13-plans.js`, three in `14-schedule.js`, one each in
  `12-reports.js` and `20-loading-saving.js`) still use the `.err` rule in
  `board.css`. The same split holds for `.tabs` against `SegmentedControl`, the
  drawer's `#scrim` against `Modal`, and the drawer's
  `<textarea>` and `<details>` markup against `Textarea`, `EditableText` and
  `Disclosure`. `Disclosure` is a button that unmounts its panel and the
  board's folds are native `<details>`, so Tenon's `Disclosure` gains an option
  to draw a native `<details>`, the way its `Column` already does when
  collapsible, and the `ufold` and `schedlog` folds move onto that, keeping the
  browser's own open state and find-in-page.

  The tab strips went next, on 26 Sep 2026, as far as `SegmentedControl` fits
  them. The header's view tabs (`renderViewTabs()`, `kanban/js/18-timeline.js`)
  mount `BoardUI.ViewTabs` (`kanban/ui/ViewTabs.tsx`), one radiogroup: Tab lands
  on the view that is on and the arrow keys switch views. `SegmentedControl` has
  no divider, so the option after a `sep` in `viewDefs()` carries `.sepbefore`
  and `board.css` draws the hairline. The bucket tabs and theme pills
  (`renderTabs()`, `renderThemeTabs()`, `07-render-board.js`) stay strings,
  because several can be on at once and `SegmentedControl` picks exactly one.
  `renderFilterBar()` is those tabs plus the score chip, an on/off toggle, so it
  stays too, as does the Reports window picker on `.tabs.small`. Moving those
  needs a multi-select toggle group in Tenon first.

  The header bars went to React on 1 Oct 2026 (`kanban/ui/HeaderBars.tsx`): the
  headline, the bucket and theme tabs, the two filter chips and the phone's
  column strip. The orchestration stays in `renderHeadline()`, `renderTabs()`,
  `renderThemeTabs()`, `renderFilterChips()` and `renderColTabs()`, which pass
  props and take callbacks. The headline's tags are Tenon's `Tag` and its
  Remove is Tenon's `Button`. Tenon v0.13.0 added `ToggleGroup` (several on at
  once, with a dot and a count) and `ToggleChip` (one on/off filter), and the
  bucket tabs, theme tabs and the two chips are those. The column strip is still
  the board's own `.coltab`. `test_header_bars.mjs` covers all five.

  The drawer started on 1 Oct 2026. Tenon v0.14.1 added `StepSlider` and
  `TagChip`, and the panel's Impact, Effort, Column and sub-task State sliders
  and its Tags section are those, mounted into hosts the string leaves behind
  (`kanban/ui/DrawerFields.tsx`, `stepSliderHTML()` and `wireTagChips()` in
  `19-drawer.js`). `test_drawer_fields.mjs` covers them. What is left in the
  drawer is everything else, below. The date pickers and the Delegate to and
  Assigned to dropdowns followed the same day, on Tenon v0.15.0's `Calendar`,
  `DateButton` and `Dropdown`. The Column and State sliders now slide too:
  a pick rebuilds the panel, so the next build starts the handle where it was
  (`STEP_FROM` in `19-drawer.js`). The Bucket menu and the Theme select are
  `Dropdown` as well (`PickField`, `PICK_SPECS` in `19-drawer.js`), the Theme
  one over a hidden select like Delegate to. The sub-task list is `SubRows`
  (Tenon's `useReorder` and `DragHandle`, `mountSubRows()` in `19-drawer.js`),
  including typing a run of new steps. Still strings: the chats and suggestion
  lists, and the `openDrawer()` shell itself.

  What remains is the drawer, as a job of its own, because `openDrawer()` is
  reached from every view. After
  splicing any renderer out, grep
  its file for a second definition of every name replaced, since a later
  duplicate in a classic script wins.
  The drawer's three free-text boxes went on 26 Sep 2026: the Description
  field (`#f-body`), the sub-task Note (`#s-note`) and the send-back message
  (`#f-sendback-text`) mount Tenon's `Textarea` (`BoardUI.Textarea`, newly
  re-exported from `kanban/ui/index.ts`), keeping their ids. Everything else
  in `openDrawer()` is still built as a string: the steps, date pickers,
  dependency picker, tag chips, project section and the sub-task list. That
  needs `openDrawer()`'s rebuild-the-panel-as-a-string model turned into React
  state. The drawer has no `.err` box, and `#drawer`/`#scrim` are a docked
  panel that 31 places query, so Tenon's centred `Modal` does not fit them.
  The project section went on 27 Sep 2026 (`kanban/ui/DrawerProjectSection.tsx`, `renderProjectSection()`). Still strings: the steps, date pickers, dependency picker and sub-task list.
  Build: Sonnet. Id `drawer-header-modal-to-react`. Unblocks `project-panel-redesign`.
  Files: `kanban/js/18-timeline.js`, `kanban/js/07-render-board.js`, `kanban/js/19-drawer.js`, `kanban/js/23-conflict-modal.js`, `kanban/ui/BoardModal.tsx`.
  Tests: `scripts/test-board.sh test_board.mjs`, `node kanban/ui/test_primitives.mjs`.
  Open: none.

- ~~**A theme is a real layer of the list and the board has never heard of it.**~~
  **Done, 25 Sep 2026.** `[theme:: ]` is a first-class field in `core/todo.js`/
  `core/todo.py` and `RESERVED_TAG_KEYS` (`kanban/js/19-drawer.js`), with fixture
  cases in `core/fixtures/parse.json`. Values are declared per bucket in
  `bucket-themes.json` — `loadBucketThemes()`/`setBucketThemes()`
  (`kanban/js/08-buckets.js`), `/bucket-themes` in `kanban/server.py` — the exact
  shape `bucket-colors.json` already uses for a preference about the list rather
  than a fact `todo.md` carries, edited through a new Themes field on each row of
  the bucket editor rather than the brief or the heading, which would have meant
  a second reader/writer of a shape already owned elsewhere. The board: a second
  row of pills under the bucket tabs (`renderThemeTabs()`, `07-render-board.js`),
  shown only while a single themed bucket is filtered and toggled the same way
  `state.bucketFilter` is; a `.tag.theme` chip on the card (`cardModel()`,
  `09-columns.js`); a Theme field in the drawer offering only the bucket's own
  declared values. Still to do, and out of scope here: migrating the 49
  `- Stream: …` note lines in `legacy` to the tag, and rewriting the DS brief's
  instruction to read the first note line — both private data, through `pa`.
  The Design System bucket is sub-organised into five themes — ways of working,
  audits, improvements, documentation, enablement — and the only record is a
  sentence at the top of the task's notes, `- Stream: audits.`, on 49 of the 152
  tasks in `legacy`. Nothing parses it: `parseTaskLine()` (`core/todo.js`) reads
  it as ordinary prose, `KNOWN_TAG_FIELDS` (`kanban/js/19-drawer.js:584`) has no
  entry for it, and `splitDrawnNotes()` (`:413`) leaves it in the Description
  field precisely because no part of the panel draws it. The one thing that does
  use it is the overnight planner, and only because
  `data/legacy/buckets/ds/ds.md` tells the agent to read the first note line —
  which is an instruction to a language model rather than a field, so it cannot
  be filtered, counted or coloured, and a task filed under the wrong stream
  looks exactly like one filed correctly.

  Making it official is a tag, `[theme:: audits]` alongside the other
  double-colon four so a query can see inside it, plus somewhere for the values
  to be declared per bucket rather than invented per task. The board half is a
  second row of pills under the bucket tabs, reusing `bucketColor()` and
  `BUCKET_COLOR` (`kanban/js/02-state.js:275`) and `state.bucketFilter`'s own
  shape (`kanban/js/08-buckets.js`), and a chip on the card.

  The level is called a theme because "stream" already means a whole bucket, in
  `bucket_stream()`, `BUCKETS.md` and the `buckets/<stream>/` folders, and a
  queue of work items in `PACKAGES/work_streams`. The 49 `- Stream: …` note lines
  become `[theme:: …]` tags through `pa`, and the DS brief's instruction to read
  the first note line is replaced by the tag.

- ~~**A task with no project folder can only be given one by hand, and a folder
  the board knows about cannot be opened.**~~ **Done, 25 Sep 2026.** Start a
  project in `projectSection()` posts to `/project/start` (`start_project()`,
  `project_seed()` in `kanban/server.py`), and `setTaskProject()`
  (`06-dates-substeps.js`) writes the note above every other note for autosave.
  Open folder posts to `/project/open`, checked by `project_folders.resolve()`,
  and is left off when `state.demo` is set. `projectSection()`
  (`kanban/js/19-drawer.js:435`) draws an empty state telling him to type
  `data/projects/<folder>` into Description himself, which means creating a
  project is three steps in two places: make the folder on disk, write its
  `CLAUDE.md`, then edit the note. A Start a project button in that section
  would need a route beside `/project.json` (`kanban/server.py:2200`) that
  makes the folder under `projects_dir()` and seeds a `CLAUDE.md` with the H1
  and lead paragraph `project_meta()` already reads back out of it. Once the
  route answers, the board adds the `Project:` note line to the task in memory,
  the same edit the drawer's Description makes, and autosave saves it, so the
  server never writes `todo.md` and the board stays its one writer. The line
  lands where `taskProject()` expects it, above any other note. Opening the folder afterwards is a second, smaller
  route: `_open_terminal()` (`kanban/server.py:1478`) already shows the shape
  for shelling out from the server, and revealing a folder is
  `subprocess.Popen(["open", path])` against a path checked to sit inside
  `projects_dir()` the way `/project.json` already checks its `name`. It only
  works on the machine the server runs on, so the button has to be absent or
  refused on the Vercel copy rather than failing silently.

- ~~**The Attach a session picker is sixty unsearchable rows.**~~ **Done, 25 Sep
  2026.** `openAttachPicker()` (`kanban/js/10-reference-sections.js`) now draws
  an `.attachpick-search` box above the rows, debounced 200ms, sending its term
  as `?q=` to `/claude/attachable.json`. `list_sessions()` in
  `PACKAGES/ai_chat_engine/engine.py` takes an optional `query`, matching
  title or cwd case-insensitively before the newest-sixty cap, not after —
  `http_glue.py`'s `attachable()` and `kanban/server.py`'s
  `/claude/attachable.json` route pass it through. Row layout and the no-status
  read are unchanged.

- ~~**There is no way to talk to the PA while the board is in front of you.**~~
  **Done, 26 Sep 2026.** A PA bubble (bottom-left, `#paBubble`) opens `openPaChat()` in `kanban/js/10-reference-sections.js`: a docked chat, anchored bottom-right, owned by the fixed key `board-pa`, its first message prefaced for `/pa` with `data/<dataset>/todo.md`; each send saves first and each reply triggers `reload()` if `todo.md` moved. Board chats still run in Ask mode (`ASK_DENIES`), so `pa` can read but not write from it until `chat-write-mode` or `pa-queue-chat` lands.
  Every conversation the board can start belongs to one card — `AIChat.create()`
  (`kanban/js/10-reference-sections.js:792`) resolves an owner through
  `locate()` or a `plan:` prefix, and `newChat()` (`:1049`) seeds it from
  `taskDescription()` — so a sitting about the whole list has nowhere to
  happen. **Talk about the list** was the answer from 14 Sep 2026 until it was
  removed: `openListChat()` opened a real `Terminal.app` window and locked the
  board for the length of it, which put the list he was discussing behind a
  lock bar. What this asks for instead is a persistent panel anchored to a
  corner of the board, opened from a bubble, in the shape of a support chat —
  a `/pa` conversation he can keep typing into while the cards stay live and
  visible beside it. Most of the parts exist: `opts.windowed`
  (`PACKAGES/ai_chat_engine`, drawn by Tenon's `Window`) already drops the centred,
  scrim-backed modal for a window the host places, and `Runner.run()` already
  passes `--resume` (`engine.py:465`), so a continuing session is not new work.
  Two things are. The owner has to be the board rather than a task, which
  `ownerLabel` and every `chatKeyFor()` caller currently assume. And the lock
  cannot come with it: `pa` writes `todo.md` while this tab autosaves the same
  file, which is exactly the race `state.locked` was set to win. With the panel
  open the two take turns instead: before a message is sent the board saves
  anything unsaved, and once `pa`'s reply lands it reloads `todo.md` from disk,
  so `pa` stays the writer it already is and the board never saves over it.
  Build: Opus. Id `pa-panel-chat`. With `pa-queue-chat`.
  Files: `kanban/js/10-reference-sections.js`, `PACKAGES/ai_chat_engine/src/controller.ts`, `kanban/js/02-state.js`, `kanban/js/20-loading-saving.js`.
  Tests: `scripts/test-board.sh test_chats.mjs`.
  Open: none.

- ~~**Reading what got done means leaving the page that says what is next.**~~
  **Done.** Reports is not a tab any more: Tasks finished leads Overview's row
  and Written reports closes it, `TasksFinishedColumn` and
  `WrittenReportsColumn` in `kanban/ui/ReportsColumns.tsx`, listed by
  `OverviewView` (`kanban/ui/SectionsView.tsx`). Both fold, under
  `ov:Tasks finished` and `ov:Written reports` in the same key Overview's own
  five use, and both heads carry a count and a description like every column
  beside them — which took two grey paragraphs out of the counted body, along
  with `CountedLead` and `buildCountedLead()`. Tasks finished is
  `minmax(774px,2fr)`, two reference columns and the gap between them, which is
  why every track in that grid now carries its own floor rather than the row
  multiplying one width by a count — the row is about 3,350px wide at its floor
  and scrolls sideways, the same as every other row of columns here.
  `/reports.json`
  is read once per arrival at Overview rather than once per render of it
  (`lastRenderedView` in `kanban/js/18-timeline.js`, `ensureWrittenReports()` in
  `kanban/js/12-reports.js`), and `#reports` still resolves — `isKnownView()`
  keeps the id and `renderView()` sends it to Overview, the same way `#quick`
  and `#delegate` already went there. Every check in `kanban/test_reports.mjs`
  but two came across untouched.

- ~~**Done is not a column, it is the tick read sideways, and that makes the tick
  carry two facts at once.** `DONE_COL` (`kanban/js/02-state.js:283`) is
  synthesised onto the end of the column list by `boardColumns()` (`:344`) and
  kept out of `tierOrder()` entirely, so a card is "in Done" only because
  `t.done` is true. That works everywhere a tick means finished and breaks where
  it means something else: on a recurring task the tick means "prepared for this
  occurrence", so `rollRecurring()`
  (`kanban/js/04-tier-two-the-one-thing.js:224`) cannot leave a rolled card in
  Done without also claiming it is prepared for the occurrence coming, and has
  to untick it and park it in Backlog or To do instead. Holding a rolled card in
  Done costs a second pass that reads `[done:: ]` against the previous
  occurrence to tell a stale tick from prep he has just done, which is a fact
  about the card the file never states.

  A real Done heading would make the column a place and leave the tick to mean
  one thing, and the roll could then untick and stay put. It is built as part of
  the one-board entry above, which redraws every column anyway, so the format
  changes once rather than twice. It brings a second writer on the same fact,
  so the one board needs a rule for a card
  ticked but sitting in To do, and one for a card in Done but unticked, and it
  reaches `RESERVED_TIERS` (`kanban/js/02-state.js:315`, which exists partly to
  stop that heading being typed by hand today), both `core/todo.js` and
  `core/todo.py`, the fixtures under `core/fixtures/`, the reports, archiving,
  the timeline, the matrix and the drawer's Column field.

- ~~**The Plans view needs one review of its whole lifecycle: what a card is,
  how a task becomes one, what each drag does, and what the plan modal
  offers in each column.**~~ **Done, 18 Sep 2026.** All four requirements, as written above. `pick.py`'s three exclusions place a card in Backlog with the reason on it rather than dropping the task, and a drag into To do writes the `force` list that overrules them; every task in Handed to AI now has exactly one card. `planButtons()` (`kanban/js/13-plans.js`) gives each of the seven columns its own set, `openQueuedModal()` opens a card with no plan yet, and Hold is Move to backlog. Today the pieces were decided one at a time and no
  longer add up. Backlog and To do draw cards for tasks that have no plan file
  (`queueRowNode()`, `kanban/js/13-plans.js:1348`), the modal has two button
  sets split on one test (`planColumn(p) === PLAN_COL.produced`, `:315`), so a
  plan in Producing or Done still offers Accept it, and the set of tasks on
  Plans is not the set in Handed to AI: the board draws every open task tagged
  `ai: full` (`kanban/js/18-timeline.js:991`) while the queue drops four of
  them silently (`eligible()` and `select()`, `agents/planning_agent/pick.py:97`
  and `:346`). Settled with the owner 17 Sep 2026, in the order below.

  **One task, one plan, and the two views agree on the count.** A task dropped
  on Handed to AI gets a card on Plans immediately, and the only way a card
  leaves the queue is him moving it to Backlog. So the four exclusions
  `pick.py` applies stop hiding a card and start placing one: a task that is
  blocked by another, or has a `start:` date still ahead, or sits in Waiting
  for review or Blocked, or was held, draws its card in Backlog with that
  reason on it rather than not drawing at all. Dragging it to To do overrides
  the reason, which is what makes the exclusions advice rather than a gate.
  Ticking a task off the board moves its card to Plans' Done, whatever state
  the plan was in, since the task being finished ends the plan about it.

  **Every card is a plan card in every column**, including one with nothing
  written yet. `queueRowNode()` already renders through `PlanCard` with "no
  plan yet" as its eyebrow, so what is left is the object underneath: a queue
  card is keyed `queued:<title>` with no file, which is why clicking it does
  nothing and why the three plans-only columns refuse it. The night still
  writes the plan — nothing mints an empty file on the drop — so the card has
  to be able to stand for a task with no document behind it everywhere on the
  view.

  **What each column does with a card let go on it**, which is the sequence
  requirement 3 asked for:

  1. **Backlog** takes any card, from any column, and holds it. A card with a
     plan is parked; a card without one leaves tonight's queue. It gives cards
     to To do and nowhere else.
  2. **To do** takes a card back from Backlog, which queues it for tonight at
     the rank it lands on, and takes a plan from Waiting for review, Ready to
     be produced or Done, which sends it round to be written again. Dragging
     within the column edits the rank.
  3. **Doing** takes no drops. The agent is writing; dashed edge.
  4. **Waiting for review** takes no drops. The agent's own column; dashed
     edge.
  5. **Ready to be produced** takes a plan and accepts it. Its refusal changes
     with the first decision above: today it turns away a card because it is a
     task (`d.kind === 'plan'`), and once every card is a plan the test is
     whether a plan has been written yet — so the toast becomes "that has no
     plan written yet", and the same goes for Producing's and Done's.
  6. **Producing** takes a plan from Ready to be produced, opens the session
     carrying it out, and gives no card back by hand.
  7. **Done** takes a plan from Ready to be produced or Producing.

  **What the modal offers, column by column.** Four of the seven change:

  - Backlog: Accept it, Move to To do, Turn it down.
  - To do: the task rather than a plan — title, bucket, column and its
    description off the board, plus a line saying it is queued for tonight —
    and one button, Move to backlog.
  - Doing: Turn it down, and nothing else. There is no plan yet to accept or
    send back.
  - Waiting for review: Accept it, Plan it again, Turn it down. Unchanged.
  - Ready to be produced: Plan it again, Turn it down, It is finished.
    Unchanged.
  - Producing: It is finished, Turn it down.
  - Done: Plan it again.

  The Hold button on a queue card becomes **Move to backlog**, since that is
  the move it makes and dragging to Backlog is the same instruction. What it
  writes does not change (`plans/queue-order.json`), only its label.

- ~~**On a phone the header and the filter strip take half the screen before any
  task, and both stay pinned while scrolling.**~~ **Done, 15 Sep 2026**, as
  written: `header, .bucketbar{position:static}` inside the existing phone
  breakpoint in `kanban/board.css`, no new markup. `syncHeaderHeight()` and
  `--header-h` are untouched — the offset they feed is inert once nothing is
  sticky, and both still do their job above 640px.

  One thing stays pinned, and it is the one added the same day: the column
  strip (`#colTabs`), which is four lines tall and says which of six columns is
  on screen. That is the question the header was holding half a screen to
  answer. Covered by `kanban/test_phone.mjs`, at both widths, since the whole
  point is the breakpoint.

- ~~**The plan modal has no way to talk a plan through before deciding on it,
  and accepting one carries no instructions at all.**~~ **Done, 18 Sep 2026.** A Chat button in every column that has a plan to talk about, opening the embedded chat seeded with nothing and wrapping his first message with the plan (`openPlanChat()`, `kanban/js/13-plans.js`). The engine grew `openNew(..., {preface})`, which is what keeps the window showing his sentence while Claude gets the document above it. The conversation lands as `feedback` on whichever button he presses, `stream.py`'s cut is 4000 rather than 500, both readers know what `feedback:` means on an accepted plan, and `stream.py` writes a History line that says when the quote came from a chat. `openPlanModal()`
  (`kanban/js/13-plans.js:239`) offers Accept it, Plan it again and Turn it
  down, and the only place he can say anything is the one-sentence textarea
  `replanPlan()` (`:367`) collects into `reason`, which `stream.py` (`:120`)
  cuts to 500 characters and writes as `feedback:`. `acceptPlan()` (`:294`)
  asks nothing, so whatever he wants the implementing agent to keep in mind
  has nowhere to go; `/do` and `implementing-agent.md` (`:51`) only ever read
  `feedback:`, which on an accepted plan is empty. The chat machinery is
  already on the board — `newChat()` (`kanban/js/10-reference-sections.js:1012`)
  seeds `chat.openNew()` from `taskDescription()` — but it is keyed to a task
  in the drawer, not to a plan, and nothing it says ever reaches a plan's
  frontmatter.

  It wants a Chat button in the plan modal that opens a session seeded with
  the plan's own text, and a way for what comes out of it to land on the plan
  as either a replan reason or build notes for acceptance.

  Decided, 15 Sep 2026: it is the same embedded chat modal the drawer's New
  chat opens, not a Terminal window. The box opens empty, and nothing starts
  until he sends. His first message goes out with two parts added in front of
  it: first "Here's a plan another session has been working on, including the
  goal we're trying to solve and what it suggested so far.", followed by the
  task, its summary, Findings and Proposed plan; then "Here's what the user has
  to say about that.", followed by what he typed. That differs from how
  `newChat()` works today, which drops `taskDescription()` into the input box
  unsent for him to see and edit. The `onSend` hook
  (`ChatController.send()` in `PACKAGES/ai_chat_engine/src/controller.ts`) is told what was sent but
  cannot change it, so wrapping the first message means a change in
  `ai_chat_engine`, which `ai_canvas` also loads.

  What happens after the chat was decided the same day. He talks for as long as
  he needs, usually briefly, then closes it and presses one of the modal's
  existing buttons, most likely Plan it again or Accept it. The conversation
  goes with whichever one he presses, as context for the agent that picks it up
  next, and the button needs no separate typed reason when a chat is attached.
  The conversation and the decision are both recorded in the plan's History.
  Today History belongs to the planning agent's runner and nothing else writes
  it (`agents/planning_agent/plan.py:629`, read back by `plan_meta()` in
  `kanban/server.py:962`), so the board, or `stream.py` on its behalf, becomes
  a second place that adds lines there, and `history_entry()` (`:929`) needs a
  way to show that a line has a conversation attached.

  Where it is stored was decided the same day: the conversation is `feedback`,
  a fuller version of the one-sentence reason, not a new key. The reason typed
  into `replanPlan()` today and a chat attached to either button are the same
  thing. So `stream.py`'s 500-character cut (`:120`) cannot apply to a chat,
  and `/do` (`~/.claude/skills/do/SKILL.md:51`) and `implementing-agent.md`
  (`:51`) have to stop reading every `feedback:` as "he sent this back". On an
  accepted plan it is what he wants kept in mind while building.

- ~~**The plan modal reads a plan as one long document, when it should split
  into a history column, a summary, and two tabs.**~~ **Done, 15 Sep 2026.**~~ **Done, 22 Sep 2026.** Stage 3: Done is a `### Done` heading first in every bucket, and both format files gather a ticked task under it on read.
  Built from the spec below rather than the frames, since Figma was not
  reachable that night. `plan_meta()` now splits each History line through
  `history_entry()` into a note and the send-back reason; `planSections()`
  and `planMainHTML()` in `13-plans.js` split the plan by heading, and
  `planHistoryItems()` draws the timeline. A plan with neither Findings nor
  Proposed plan still reads as one document. The column is a `div`, since the
  drawer's styles are written against every `aside`. Specs are in Figma
  (file `Cgocs5SMDGPSF5MzNan4Hu`, frames `61:9227` for the Findings tab and
  `61:9333` for Proposed plan). `openPlanModal()`
  (`kanban/js/13-plans.js:218`) hands the whole body to `openDocModal()`
  (`kanban/js/12-reports.js:575`), which drops it into `showModal()`'s wide
  sheet (`kanban/js/23-conflict-modal.js:19`, `.sheet.wide` at
  `kanban/board.css:2553`) as one `.repdoc`. The new sheet is 912px wide
  rather than 760, with the head and the three footer buttons unchanged.

  The body becomes two columns. On the left, a 198px History column on the
  `bg` token with a `lineSoft` right border, 14px padding, a HISTORY label
  with a count, and a timeline newest first: every revision and every send-back,
  each with its date and a one-line note, the send-back quoting his reason.
  History lines carry a date only, so the current revision alone shows a time,
  from `generated:`. The dot says what each one is: `accent` for the current
  revision, `red` for sent back, `inkFaint` for an older revision. The
  timeline is read-only, decided 14 Sep 2026: a replan overwrites the same
  file, so there is no older revision to open. On the right, 16px by 20px
  padding and a 14px gap: the Summary in its own `chip` box (radius 10,
  padding 12/14, a SUMMARY label, 14px text in `ink`), then a two-tab
  segmented control, Findings and Proposed plan, each with a count. The modal
  opens on Proposed plan, which shows the numbered steps and Needs you; Needs
  you stays in that tab rather than moving up beside the Summary. Findings
  shows the findings list. `Context` stays hidden through `PLAN_UNSHOWN`
  (`13-plans.js:381`), and `History` moves out of the body into the left
  column.

  It is Big because the modal needs the plan's sections as separate pieces
  rather than one `mdBlocks()` string, so `loadPlanBody()` has to split by
  heading, and because the timeline needs data that is not served yet.
  `plan_meta()` (`kanban/server.py:926`) returns `revisions` as a date and a
  number only, and `feedback` holds just the latest send-back reason, so each
  earlier send-back and its reason has to be parsed from the History section
  before the column can draw them.

- ~~**The bucket editor renames, colours, reorders and deletes buckets, and
  touches none of what actually makes an agent theirs — the brief.**~~
  **Done, 16 Sep 2026.** `GET /bucket-brief.json?bucket=` and
  `PUT /bucket-brief` (`kanban/server.py`) resolve the path through
  `planning_agent_plan.bucket_stream()`, so the board edits the file the
  agents actually read rather than one named off the heading; a Brief button
  on each row of `openBucketEditor()` opens `openBucketBrief()`
  (`kanban/js/08-buckets.js`), a wide sheet holding the raw Markdown, and
  Save and Cancel both draw the editor again. A bucket with no brief yet
  opens on the template read out of `BUCKETS.md` rather than an empty box,
  and the sheet says three things when each is true: the file does not exist,
  it still carries `<!-- NOT FILLED IN YET -->` so no agent is pointed at it,
  or the heading is mapped to nothing and this is the `general` catch-all
  every unmapped bucket shares. `kanban/test_bucket_brief.py` covers the
  routes with no browser and no board, `kanban/test_bucket_brief.mjs` the
  button and the sheet. Scaffolding a brief at the moment a bucket is
  *created* is still the entry below.

  The original entry:
  `openBucketEditor()` (`kanban/js/08-buckets.js:160`) wires up
  `renameBucket()`, `addBucket()`, `deleteBucket()`, `moveBucket()` and
  `setBucketColor()`, but `buckets/<stream>/<stream>.md` — the file
  `agents/planning_agent/planning-<stream>.md` and the implementing agent both
  read for what a bucket's work actually is — has no route in
  `kanban/server.py` at all, read or write; it exists only to someone who
  opens it outside the board. A modal here needs a `GET`/`PUT` pair scoped to
  the current bucket's own brief path, plus a button in `openBucketEditor()`'s
  per-bucket row to open it, and could lean on the same textarea-for-markdown
  pattern the drawer's own Description field already uses
  (`kanban/js/19-drawer.js:785`) rather than inventing a second editing
  surface. "Creating a list is one `prompt()` for a name, and a zero-dataset
  board is a state nothing renders" below writes a bucket's brief once, at
  creation — this is the same file reachable afterwards, which that entry
  doesn't cover either.

- ~~**Creating a list is one `prompt()` for a name, and a zero-dataset board is
  a state nothing renders.**~~ **Done, 18 Sep 2026.** A three-part wizard in `kanban/js/21-datasets.js` — name, buckets, then a line about each — and a welcome screen when `/datasets.json` comes back empty. The line he types opens that bucket's brief rather than boilerplate under the empty marker, which is the difference between a brief an agent is pointed at and one it is not. `createDataset()` (`kanban/js/21-datasets.js:63-71`)
  asks only for a name before reloading, and `current_dataset()`
  (`kanban/server.py:103-112`) returns `None` once `list_datasets()` comes back
  empty — nothing downstream handles that: every route past it resolves a path
  through `dataset_dir(name or current_dataset())`, which means
  `dataset_dir(None)` on a fresh install with `data/` empty. What's wanted is a
  wizard in place of the prompt, walking through name, buckets, and — for each
  bucket — a description of the kind of work it covers, which becomes the
  opening brief `agents/planning_agent/planning-<stream>.md` reads rather than
  the bare template in `BUCKETS.md` scaffolding alone would write. A welcome
  screen ahead of it, shown whenever `list_datasets()` is empty, leads into the
  same wizard rather than a bare board with nothing to switch into.

  Overlaps "Creating a list already works; what it produces is a shell nothing
  else on the board knows how to use" below: that entry gets the sequence
  right — ask for buckets, scaffold `buckets/<stream>/<stream>.md` and
  `buckets/README.md` — but stops at template scaffolding. This is the same
  plumbing carrying a UI, a multi-step wizard rather than one `prompt()`, plus
  the zero-dataset welcome screen neither entry names, and the bucket
  description he types becoming the brief's actual opening content rather than
  boilerplate.

- ~~**Plans should carry nothing but plan cards, and one of its six columns
  carries something else.**~~ **Done, 15 Sep 2026**, as the Small entry above
  about a sent-back plan looking different from the rows around it — the same
  seam from the other side, settled the same way. `queueRowNode()` is a
  `PlanCard` stub with the eyebrow "no plan yet", and every card on all six
  columns is that one card now. `PlansView.tsx`'s own header comment says so
  rather than saying two columns do not hold only plans.

- ~~**Switching from Board to Plans is a flat tab click, and he has a Figma
  prototype exploring it as one continuous vertical transition between two
  stacked surfaces instead, reached by a flip control rather than the tab
  strip.**~~ **Done, 18 Sep 2026.** A FAB, bottom right, on those two views only, flipping between them with the arriving view sliding in from the direction it lives in. `renderView()` is untouched: the animation is on the view that arrives, which is what lets every other tab carry on being drawn exactly as it was. `viewDefs()` (`kanban/js/11-chat-cards.js:398-412`) has `board`
  inside the `group:'draw'` dropdown with Matrix and Timeline and `plans` as a
  tab beside it, and the click handler `renderViewTabs()` wires up
  (`kanban/js/18-timeline.js:741-743`) just sets `state.view` and calls
  `renderView()` — an instant swap, no transition of any kind. His prototype
  (https://www.figma.com/proto/Cgocs5SMDGPSF5MzNan4Hu/Untitled?node-id=13-19555)
  treats Board and Plans as one tall canvas, one above the other, with a flip
  control — tried both bottom-left and bottom-right, as a FAB — panning
  between them rather than switching a tab. The tab strip is untouched: every
  tab stays where it is, Plans included, and the flip is a second route to
  the same two views rather than the only one. Nothing else in the header has
  to move for it, and a route that turns out not to be used costs a FAB.
  What `renderView()`'s all-or-nothing repaint becomes once two views can be
  visible mid-transition, and whether `state.view` still names one current
  view or something closer to a scroll position, are left to the build —
  both read better against something moving on screen than on paper.

- ~~**A meeting's `repeat:` tag already carries the time it starts, and
  nothing fires anything at that time.**~~ **Done, 14 Sep 2026.**
  `companion/digest.py`'s `build()` now collects `timed_meetings` alongside
  `overdue`/`today`: any task due today whose `read_repeat()` result carries a
  `time` and whose `todo.agenda_topics()` is non-empty, sorted by time and
  carried through `to_json()` as `{title, task, time}`. Both conditions this
  entry named — a time on the tag, and an agenda actually ready — gate it; a
  meeting with one but not the other stays silent here and leaves the calendar
  notification he already gets to say so.

  The Electron side holds no real per-task timer, on purpose — `maybeFireMeetings()`
  (`companion/src/main/index.ts`) checks the wall clock once a tick, the same
  way `maybeNotify()` already does for the morning briefing, since a real
  `setTimeout` armed at boot would miss a meeting whose time has already
  passed by the time the process starts or wakes from sleep. A minute is
  remembered fired in `state.meetingsFired` (`companion/src/main/state.ts`,
  `date::task` keys, capped the same way `dismissed` is) so a late tick
  catching up doesn't pop the same meeting twice. The popup is light — the
  title and "Agenda ready.", through the same `postNotification()` every other
  banner uses — and clicking it opens the board to the card, where
  `agenda_topics()`'s output renders in full.

  `companion/test_companion.py` gained `test_timed_meetings()`, three tasks
  due the same day — one with both a time and an agenda, one with a time and
  no agenda, one with an agenda and no time on the tag — asserting only the
  first is collected. Checked for real against the live list too:
  `python3 companion/digest.py --json` returns an empty `timed_meetings`
  array today, correctly, since nothing on it currently carries both.

- ~~**Plans' drag confirmations are inconsistent by kind.**~~ **Already true,
  15 Sep 2026 — the entry was stale when it was written.** `parkPlan()`
  (`kanban/js/13-plans.js`) is one `movePlan()` call with no sheet, and its own
  comment already records the decision: "No confirm sheet, decided 13 Sep
  2026". `doingDrop` and `reviewDrop` are wired nowhere and declared nowhere,
  which is what the entry wanted; `producedDrop` and `doneDrop` are as they
  were. Nothing to build.

  The second half of it — Plans carrying nothing but plan cards, which it
  called out of scope and said needed its own entry — is the entry above, and
  that one is done.

- ~~**The Plans view's dashed borders are five different signals, not one
  decoration to strip.**~~ **Done, 14 Sep 2026 — already built, and not
  struck through.** `git show 2f0fffb` — "Draw Backlog's held tasks as
  plan-card stubs, and lighten Plans' quiet-state colour" — is this entry's own
  fix, landed the same day the entry was written and never linked back to it.
  The dash is off all four card-level uses: `.repitem.actioned`,
  `.repitem.redo` and `.repitem.planitem.parked` (`kanban/board.css`) all keep
  their opacity with no `border-style` line left on any of them, and the held
  row is not a `.qitem` any more at all — `heldPlanCardNode()`
  (`kanban/js/13-plans.js`) draws it through the same `PlanCard` shell a parked
  plan gets, `variant: ' parked'`, so it inherits the same dimmed, undashed
  treatment rather than carrying a second rule of its own. Each of the four
  states already has its own word: `planWord()` gives `declined`, `replaced`,
  `finished` and `accepted` to the three `done` resolutions plus `accepted`
  itself, `parked` to a plan sitting in Backlog, and `heldPlanCardNode()` passes
  `word: 'held'` straight past `planWord()` for the held-task stub — the one
  case this entry named as possibly still missing it, and it was not.
  `.col.agentcol` is the one dash left in the app, exactly as `CLAUDE.md`
  already says it should be.

- ~~**A plan on its second or third revision looks exactly like a plan on its
  first, so there is no way to see whether sending one back achieved
  anything.**~~ **Done, 13 Sep 2026.** `plan_meta()` (`kanban/server.py`) now
  parses the file's own History section for its `- **DATE, revision N.**`
  lines and returns them as `revisions`, rather than adding a second count
  anywhere. The card shows how many there have been and when, through
  `planRevisionsLabel()` (`kanban/js/13-plans.js`) — nothing for a plan on its
  first pass, since "revision 1" is only worth saying once there's a second.
  `PLAN_UNSHOWN` drops only `Context` now, so the modal renders `History` as
  the previous revision's own line. A real diff between two revisions is still
  out of scope, since that needs both revisions findable as separate
  documents, which waits on the one-file-per-task rework below.

- ~~**`implementing-agent` runs unattended on accepted plans, fenced the
  way `improve_agent` already is.**~~ **Folded, 26 Sep 2026,** into the entry
  on which kinds of work the implementing agent can do alone, whose per-type
  fences cover this. Reverses the decision recorded in the
  struck entry at the foot of this section, which settled on session-only
  runs on 13 Sep 2026. Of 41 plans written, only 5 are accepted and 2
  produced, because accepting one still costs a sitting that isn't happening
  — session-only is what stalls the loop, and the fence is what replaces
  "stop and ask" as the thing that makes it safe to hold write tools.

  Build the same fence `improve_agent` already runs under: a named project
  folder under `data/<dataset>/projects/` for the run's own output, a git
  branch for anything written outside it, no merge, no push, and no write to
  `todo.md` — already forbidden regardless. `run.sh`
  (`~/Code/improve_agent/README.md:8-11`) is the model to copy: build onto a
  branch, run the repo's tests, never restart a process, so a bad run costs a
  branch rather than the work. Figma is the one half with no equivalent — the
  plugin API has no branch-creation call — so a plan touching Figma can only
  run against a branch he has already created and opened in the desktop app
  himself, and that precondition needs checking at the start of the run
  rather than assumed.

- ~~**Opening an accepted plan offers no way to start, or return to, the
  session actually carrying it out.**~~ **Done, 14 Sep 2026 — both pieces,
  built the way the entry's own reasoning pointed rather than through
  `ai_canvas`.** `openPlanModal()` (`kanban/js/13-plans.js:278`) draws the
  same four buttons — It is finished, Plan it again, Turn it down, Leave it
  alone (`:291-299`) — whether a plan is fresh out of review or already
  `state: accepted`, and none of them touches a session. The only way to
  carry one out today is `/pa-do` (`agents/pa_agent/skills/pa-do/SKILL.md`),
  typed into a terminal session he is already sitting in, because
  `implementing-agent` "only ever runs from a session he is in"
  (`agents/implementing_agent/README.md:30`) and never unattended. The
  plumbing that exists points the opposite direction from what this asks
  for: a running session announces itself onto
  `data/<dataset>/attach-queue.json`
  (`agents/pa_agent/skills/pa-attach/scripts/attach_session.py`), the board
  drains that queue on load (`kanban/server.py:1765`) and reads it back
  through its own "Attach a session…" button
  (`kanban/js/10-reference-sections.js:954`) — the board learns which session
  claimed a card, it never causes one to open. The planning agent already
  files its own session the same way when it writes a plan
  (`queue_attach()`, `agents/planning_agent/plan.py:613`), which is why a
  plan's frontmatter already carries a `session:` field (`plan.py:589`) — but
  that is the planning session that wrote the plan, not an execution one, and
  nothing records which session picked up an accepted plan. Doing this for
  real is two pieces of new infrastructure rather than a button: something
  that can actually open a terminal Claude Code session from a browser click
  (`ai_canvas/`, the Electron app that already draws one card per live
  session on a canvas, is the closest existing thing to look at), and a
  `production_session:`-style field on the plan, written back onto it the
  same way `attach_session.py` already writes onto the queue, for the modal
  to read on the way back in.

  **Opening the session** is `open_terminal_session()`'s sibling
  `start_plan_session()` (`kanban/server.py`) — the same real Terminal.app
  window the "Talk about the list" entry above opens, rather than reaching
  for `ai_canvas`: that app draws sessions on a canvas, it does not start
  new ones, and building a second way to launch a terminal session would
  have meant two implementations of the one thing this needed. Seeded with
  `/do the plan for "<task>"`, in the repo's own root.

  **Returning to it** turned out not to need announcing itself onto a queue
  at all. `claude --session-id <uuid>` lets the caller choose the id up
  front rather than waiting to learn it, so the server generates one,
  passes it to the freshly opened window, and writes it straight onto the
  plan's own frontmatter as `production_session:` — before the session has
  said a word. `_set_plan_field()` is the same one-line-at-a-time
  frontmatter edit `stream.py`'s own `_set()` already uses, but reused as a
  plain, direct file write rather than through `stream_apply()`: this field
  answers a different question than `state`/`production` do (which session,
  not which stage), the plans stream's own contract knows nothing about it,
  and the implementing agent already writes `production_summary` the same
  direct way for the same reason. A second click, with the id already on
  file, opens `claude --resume <uuid>` instead of a fresh `/do` — the same
  window either way, just a different argument.

  `production` and `state` are untouched by any of this — those stay `do`'s
  own to set, through `stream.py --apply`, exactly as `agents/implementing_agent/skills/do/SKILL.md`
  already documents. `production_session` is tracking metadata about a
  session, not a step in that contract, which is also why it lives in
  `plan_meta()`'s output as its own field rather than folded into
  `production`.

  The button lives on the card itself rather than in the three-move modal —
  `PlanCard`'s existing `action` slot, the same one `heldPlanCardNode()`
  already uses for Release, reading "Start session" or "Return to session"
  off whether `production_session` is set. Not the modal, on purpose: the
  modal's three buttons are a deliberately closed set as of the "Four
  options" entry above ("four options read as four verdicts to weigh rather
  than three moves and an exit"), and this is neither a verdict nor an
  exit. Shown for every accepted plan except one already `production: done`
  — the session's job is finished by then, and its transcript is history
  rather than something to reopen. No confirm sheet, same reasoning as
  "Talk about the list": worst case is an extra window, not a spend, since
  the money is only spent once he actually talks to whatever the window
  opens.

  `kanban/test_plans.mjs` covers the button's two labels, that it is absent
  from a plan he has not accepted and from one already produced, and that
  pressing it posts `/plans/start-session` by the plan's own name with no
  confirm sheet in the way. The server-side branching — a fresh id and a
  frontmatter write on the first call, `--resume` with the same id on the
  second, a clean refusal for a name that doesn't resolve to a file — was
  checked by hand against a temp plan file with `_open_terminal()` swapped
  for a recorder, the same "spends real money/opens a real window, verified
  by hand" line every other agent-spawning path in this repo already draws.

  **The same verification gap as "Talk about the list": untested whether
  `do script` actually reaches Terminal on this machine**, for the same
  reason — every attempt from this sandboxed session timed out on the
  AppleEvent. Both buttons want a real click from the actual board.

- ~~**The four options on a plan's modal stop fitting once it has been
  accepted.**~~ **Done, 13 Sep 2026.** Three buttons now, and only three: the
  move forward, the move back, and the way out. Forward is still named after
  the column it lands in, Accept it from Waiting for review and It is finished
  from Ready to be produced. Back is always Plan it again, from every column,
  decided rather than derived: a plan in Ready to be produced stepped literally
  back into Waiting for review says nothing, while sending the task round to be
  written again tonight is the move he actually wants from there. Leave it
  alone is gone from the modal, because four options read as four verdicts to
  weigh rather than three moves and an exit. `parkPlan()`
  (`kanban/js/13-plans.js:347`) is untouched and still the Backlog drop
  handler, so parking is reachable by dragging a card onto the column, and
  `kanban/test_plans.mjs` exercises it there instead of through the button.

- ~~**Replanning a task writes a second plan file instead of replacing the
  first, so the same task can show two live cards on the Plans board at
  once.**~~ **Done, 14 Sep 2026.** One file per task, as the entry below
  proposed. `write_plan()` writes to `plan_filename(task)` — the task's own
  slug plus its id, flat under `plans_dir()` — every time, so a replan
  overwrites the same file rather than minting a new one; `history()` and
  `rejection()` needed no change, since both already read the *previous*
  file through `plan_path()`, which now just resolves flat rather than
  through a night folder. `plan_path()`, `plan_meta()` (`kanban/server.py`)
  and `stream.py`'s `apply()` all lost the `night` half of their addressing
  at the same time — an item is `{name}` now, not `{group, night}` — and
  `/stream/apply`'s payload in `kanban/js/13-plans.js` dropped `group`
  to match.

  `prune()` needed a real rule rather than a day-count, since a live task's
  plan is current regardless of age now: it deletes a plan only once its
  `about:` id is no longer on todo.md at all, past a `KEEP_DAYS` grace
  period, rather than aging out a whole night's folder. A night's own
  `index.md`/`run.json` still age out by date — `prune_nights()`, the one
  piece of the old `prune()` that was genuinely about a night rather than
  about a plan.

  `core/migrations/migrate-plans-one-file-per-task.py` moves what is already
  on disk: for each task, the file with the highest `revision:` is kept
  (its History section already carries every earlier one, since that is
  what `history()` always threaded forward) and renamed flat; every older
  revision of the same task, and anything sitting in the old `plans/actioned/`
  archive, is folded in and dropped once superseded. Proved against a fixture
  reproducing all three shapes — a task replanned across two nights, one
  planned once, one archived — dry-run and for real, second run finding
  nothing left to do. **Not yet run against the real datasets** — that is a
  real, one-way rewrite of `data/legacy/plans/` and `data/personal/plans/`,
  worth running with him watching rather than as part of this change.

  `agents/planning_agent/test_planning_agent.py` gained `test_one_file_per_task`
  (a replan lands in the same file, History intact) and `test_prune` (a live
  task's plan survives any age, an orphan survives its grace period, an
  orphan past it does not); `test_server` and `test_folding` were rewritten
  for the flat layout rather than a temp night folder. All twelve suites in
  the repo pass, `kanban/test_save_guard.mjs` checked only against the single
  live server — it fails under two server processes sharing one `todo.md`,
  which is a fixture-of-convenience problem in the process this was verified
  with, not a regression.

  The original entry follows.

  **Replanning a task writes a second plan file instead of replacing the
  first, so the same task can show two live cards on the Plans board at
  once.** `write_plan()` (`agents/planning_agent/plan.py:524`) always mints a
  fresh path — `out = os.path.join(paths.night_dir(day), slugify(task.title)
  + ".md")` at `:606` — keyed by the night, not the task. The nightly batch
  loop (`:948-1017`) points the ledger's `file`/`night` fields at that new
  file so `pick.is_stale()` (`agents/planning_agent/pick.py:265`) stops
  offering the task up again, but it never touches the plan file the ledger
  used to point at: that file's own `state:` frontmatter is left exactly as
  it was, and `/plans.json` (`kanban/server.py:1705`) lists every file under
  `data/<dataset>/plans/`, not just the one the ledger currently points at.
  Two failure paths land the same way. A task replanned because its
  fingerprint changed while an earlier plan still sat unread in `review`
  leaves both files at `state: review`, drawing two cards in Waiting for
  review for one task. A task sent back with "Plan it again"
  (`replanPlan()`, `kanban/js/13-plans.js:390`, which rewrites that plan's own
  frontmatter to `state: ready / owner: planning-agent`) gets a fresh
  `review` file the next night, but the `ready` file is never resolved —
  if the new plan is later accepted and finished, the old `ready` file is
  still sitting in To do, pointing at a task that is already Done.
  `agents/planning_agent/README.md:138` already documents the intended
  shape — a later plan should leave the earlier one `done / resolution:
  superseded` — but no code path writes that; the only thing that ever sets
  `resolution: superseded` today is a manual board action, not the nightly
  run.

  Genuinely one file per task rather than one per night is the fix, built in
  one piece rather than patched short-term first: `prune()` (`plan.py:777`)
  walks `data/<dataset>/plans/<night>/` folders and deletes whole nights past
  `KEEP_DAYS` unless a file's status matches `KEEP_STATUS`, so a plan no
  longer filed by night needs its own place to live and its own rule for how
  long a finished one is kept. `history()` (`plan.py:259`) and `rejection()`
  (`:289`) both read the *previous* file to build the new one's History
  section and carry forward a rejection's reason — with only ever one file
  per task, that becomes an in-place rewrite that keeps its own History
  section, rather than a chain of files each holding one revision.

- ~~**Every column on the Plans view is ordered one way — the priority of the
  task the plan is about — and there is no control to ask for another.**~~
  **Done, 13 Sep 2026.** Each of the four plan-only columns now carries a
  `sort` prop, built by `plansSortBtn()` in `kanban/js/13-plans.js`, toggling
  between priority (the default) and date written — `byNightWritten()` beside
  `byTaskPriority()`, chosen per column by `orderPlans()`. Keyed by
  `PLANS_SORT_KEY`, its own `localStorage` key rather than the board's
  `state.sort`, exactly as this entry called for. `kanban/test_plans.mjs`
  covers the toggle on Waiting for review; all 130 existing checks pass
  unchanged, since priority stays the default.

  Below is what the entry originally argued, kept for the reasoning:

  `byTaskPriority()` (`kanban/js/13-plans.js:541`) runs unconditionally inside
  `renderPlanReview()` (`:644`), `renderPlanDoing()` (`:669`),
  `renderPlanProduced()` (`:697`) and `renderPlanDone()` (`:735`), so a column
  holding three weeks of plans reads in score order and the one written last
  night sits wherever its task happens to rank. Half the wiring exists already:
  `colHTML()` takes a `sort` slot in the head (`kanban/js/09-columns.js:387`)
  that only the board fills, the button itself is built by the caller in
  `renderBoard()` (`kanban/js/18-timeline.js:981`), and the state behind it is
  `sortMode()`/`setSortMode()` (`kanban/js/03-tier-one-impact-effort.js:22-25`).

  Two things stop it being a slot to fill. `state.sort` is keyed by bare column
  name under a single `SORT_KEY = 'todo-board-sort'`, and four of Plans' six
  names — Backlog, To do, Waiting for review, Done — are the board's names too,
  so a sort set on one view would flip the other unless Plans carries a key of
  its own; `PROJECT_SORT_KEY` (`kanban/js/26-projects.js:25`) is the precedent
  for that. And the board's button toggles between priority and his own file
  order, which Plans has no equivalent of — a folder of plan files carries no
  hand order — so the second order is date written (`p.night`, read by
  `planGeneratedLabel()` at `:167`) rather than bucket or state: the natural
  complement to priority order, answering "what landed last night" where
  priority answers "what matters most", and the field is already on every
  plan. Nothing here reaches disk, so `kanban/test_plans.mjs`'s assertion that
  the view posts only `/stream/apply` and `/queue/order` still holds.

- ~~**The two agents are named on different axes: one says when it runs, the
  other says what it does.**~~ **Done, 12 Sep 2026.** `night_agent` is
  `planning_agent` and `execution_agent` is `implementing_agent`, and the six
  planners went with them — `plan-<stream>.md` is `planning-<stream>.md`, so
  every definition under the planning agent carries the family name. Both open
  calls were settled the same way, which is that the new name goes everywhere:
  the dashboard `id` changed from `night-agent` to `planning-agent` rather than
  being kept as a stable key, and the launchd job was unloaded, relabelled
  `com.tiagopedras.todos-planning-agent` and loaded again.

  What the rename reached, beyond a find-and-replace over 57 files in here and
  15 more across `agents-dashboard`, `improve_agent`, `SKILLS.md` and
  `~/Code/CLAUDE.md`:

  - **The data.** `core/migrations/migrate-agent-names.py` rewrote 65 `owner:`
    and `agent:` lines across 44 plans, runs and `ledger.json`. Nothing depends
    on it having been run: both manifests now carry an `owner_legacy` map
    beside the `legacy` block that already does this for the five status words,
    and `owner_now()` (`kanban/server.py:858`) resolves an old spelling on the
    way out of `plan_meta()` and `run_meta()`. A plan restored from a backup
    taken before today still draws in the column it belongs in.
  - **The files on disk that carried the name.** The lock
    (`data/.planning-agent.lock`), the schedule the dashboard writes
    (`data/planning-agent-schedule.json`), the readable log
    (`plans/planning-agent.log`) and launchd's two
    (`data/planning-agent.{out,err}.log`), all moved rather than recreated, so
    no night's history was dropped.
  - **The shared package.** `PACKAGES/work_streams/fixtures/generate.mjs` reads
    the plans manifest by absolute path and its fixture embeds a copy, so the
    fixture was regenerated and both `work_streams` suites re-run.
  - **The symlinks.** Seven in `.claude/agents/`, one per definition, plus the
    launchd one in `~/Library/LaunchAgents/`.

  Two things were deliberately left. `data/legacy/todo.md` names both agents in
  four places and the `pa` skill is the only thing that writes it, so those are
  his to change. And the prose reflow: "night" became "planning" and "execution"
  became "implementing" inside wrapped paragraphs all over the repo, so a few
  hundred comment and Markdown lines now run a word past the margin.
- ~~**The implementing agent cannot delegate a lookup, so every expensive read happens
  in the context that is also doing the writing.**~~ **Done, 13 Sep 2026.**
  `implementing-agent` now holds `Agent(ds-analyst)` alongside its write tools
  (`agents/implementing_agent/implementing-agent.md:4`), with a "Delegating a
  lookup" section saying it is the only agent it may call, and why not
  `ds-parity` or `ds-component-docs` beside it. First drafted unattended by
  `improve_agent` on a branch that predated the runs→plans fold, so most of
  that branch's diff reverted since-landed work; only the tool grant and the
  new section were re-applied to current `main` by hand.

  Below is what the entry originally argued, kept for the reasoning:

  `implementing-agent` held
  `tools: Read, Grep, Glob, Write, Edit, WebFetch, WebSearch`
  and no Agent tool, so a run that needs a number out of a design system
  snapshot read the whole capture itself. Read-only consultants for exactly
  that shape already exist outside this repo — `ds-analyst` is granted
  `Bash, Read, Grep, Glob` and answers a question about a snapshot without
  writing anything — and the implementing agent had no way to reach one.

  This is not the per-bucket proposal settled on 6 Sep 2026 and recorded above
  as "One implementing agent, `implementing-agent`, not one per bucket"
  (`IMPROVEMENTS.md:1471`). That was declined because six agents with write
  tools is six copies of one set of guard rails, and a consultant has no write
  tools to copy. The evidence is on disk: the six planners in `.claude/agents/`
  are all `tools: Read, Grep, Glob, WebFetch, WebSearch`, so specialisation was
  never the objection — writing was. Per-bucket knowledge stays in the brief
  files, which this does not touch.

  It earns its place only where a question has a large read cost and a small
  answer. Most runs write prose into a project folder against a plan the agent
  already holds, and a consultant there starts cold and re-derives context to
  answer something the agent could read itself. The thing to weigh before
  building it is that granting the Agent tool widens the one definition
  deliberately kept narrow, and what contains that is a fixed list of named
  read-only consultants rather than an open grant.

- ~~**Plans and Execution are two boards holding one pipeline, and the seam
  between them is a second manual gate on work he has already approved.**~~
  **Done, 13 Sep 2026.** One board. The Execution view, `kanban/js/27-execution.js`,
  `kanban/test_execution.mjs`, the runs stream and its server plumbing are all
  gone, and `agents/implementing_agent/` is the agent definition and its brief
  with no stream of its own.

  **Six columns rather than eight**, which the entry below left open and which
  he settled: the implementing agent only ever runs from a session he is sitting
  in, so there is never a card to watch move on its own, and six extra tracks
  would be spent drawing a state nobody watches. The stage rides on the card
  instead, as `production: none | doing | review | done` on the accepted plan,
  marked by `.planprod` in `kanban/board.css`. **If that agent ever becomes
  autonomous, the eight-column version is the one to build** — he said so
  directly, and `production` is already the right shape to be drawn as columns.

  A second field rather than more states because the contract allows one
  `state:` per document, and this answers a different question about the same
  one: `state` says where the plan is, `production` says what has happened to
  the work it describes.

  The data moved as the entry said: `core/migrations/migrate-fold-runs-into-plans.py`
  folded the three review-state reports (84, 48 and 104 lines) onto their plans
  under a `## What the implementing agent did` heading, closed the two `done`
  ones, and recorded the two empty stubs as `production: none`.
  `data/legacy/runs.before-fold/` holds the originals.

  Two things had to change that the entry did not name. `accepted` could only be
  owned by the implementing agent, which was right while what happened next was
  a run on another board and wrong the moment the same card came back to him —
  so `OWNERS` in `agents/planning_agent/stream.py` takes `me` there too, and
  `test_planning_agent.py`'s "refuses accepted owned by him" became its
  opposite. And `pa-do` and `implementing-agent.md` both told the agent to move
  its own card, which it has never been able to do: it holds no Bash tool, so it
  cannot run the writer. The driving session writes both transitions now, which
  is what the entry below already decided and what "the board asks; the stream
  writes" says everywhere else.

  The original entry follows, kept because it is the reasoning the fold was
  built from.

  **Plans and Execution are two boards holding one pipeline, and the seam
  between them is a second manual gate on work he has already approved.**
  Accepting a plan writes `state: accepted` on the plan document, and `sync()`
  (`agents/implementing_agent/stream.py:238`) mints a second document into
  `data/<dataset>/runs/` that lands in Execution's Backlog, where nothing
  happens until he drags it to To do. On 12 Sep 2026 six plans stood accepted,
  all six had runs minted, and two were still sitting in Backlog untouched —
  the gate filters nothing, it is a step he has to remember. He wants the
  accepted plans to be the queue themselves, with Done as the final stage of
  whatever gets produced.

  The reason on record for two documents is `PACKAGES/work_streams/CONTRACT.md`,
  which allows one `state:` per file. That is an argument for one document with
  a longer column set, not for two boards: Plans already draws six columns
  through `colHTML()` (`kanban/js/09-columns.js:368`), with `planColumn()`
  (`kanban/js/13-plans.js:125`) mapping states onto them, and
  `Ready to be produced` is already the handover point both stream manifests
  name. Folding Execution in means `renderPlansView()`
  (`kanban/js/13-plans.js:1472`) growing the execution half onto the same cards,
  `runColumn()` and `renderExecutionView()` (`kanban/js/27-execution.js:36`,
  `:255`) going with the view, and `agents/implementing_agent/stream.json` either
  retiring or shrinking to the agent definition alone.

  Decided, 13 Sep 2026: fold the boards. The three review-state run documents
  carrying the implementing agent's full written reports move onto their plan;
  the two `done` runs and the two empty backlog stubs are dropped rather than
  migrated, since a completed state and an empty stub carry nothing a folded
  board needs to keep separately. What replaces the gate is nothing new — the
  overnight entry below still holds, so the implementing agent runs only from a
  session he is sitting in, and that is what stops six accepted plans running
  at once regardless of whether they sit in a queue or a separate column.

- ~~**A finished run and a dead one are the same document, because the acting
  agent cannot move its own card.**~~ **Done, 13 Sep 2026**, by the fold above
  rather than on its own terms. There are no run documents any more, so the
  state that read as "died mid-work" cannot occur; and the decision recorded
  here — that the driving session performs both transitions — is what `pa-do`
  now does, writing `production: doing` on handover and `production: review`
  when the report lands. `implementing-agent.md` no longer tells the agent to
  move its own card, which it could never do: it holds no Bash tool, so it
  cannot run the writer.

  The original entry follows.

  **A finished run and a dead one are the same document, because the acting
  agent cannot move its own card.** `implementing-agent` is defined with `tools:
  Read, Grep, Glob, Write, Edit, WebFetch, WebSearch` and no Bash
  (`.claude/agents/implementing-agent.md:4`), and the runs stream's writer is a
  subprocess — `agents/implementing_agent/stream.json` names `python3 stream.py
  --apply`, and `CONTRACT.md` allows exactly one writer per stream. So the
  agent has no way to run it. `pa-do` nevertheless says the transition is the
  agent's to make: "The agent asks the stream to set it, through
  `agents/implementing_agent/stream.py --apply`"
  (`agents/pa_agent/skills/pa-do/SKILL.md:88`), and then tells the driving
  session not to do it instead — "say so rather than setting it yourself: a run
  still owned by `implementing-agent` means the work did not finish". Both halves
  cannot be true. The only party instructed to move the run is the only party
  that cannot, and the reading the skill gives the resulting state is the
  opposite of what it means: every completed run looks like a session that died
  mid-work.

  Confirmed on disk 12 Sep 2026 — three runs handed over and reported on in
  full, all three sitting in `ready / implementing-agent`, indistinguishable from
  abandoned. The reports are in the run documents and are real work.

  Decided, 13 Sep 2026: the driving session performs both transitions —
  `doing` on handover, `review` on the report landing — which is what "the
  board asks; the stream writes" already says everywhere else, and which
  makes `pa-do:88` and its own next paragraph agree. `implementing-agent`
  keeps its current tool list; no Bash, no queue-file writer.

- ~~**Nothing moves a run to `doing`, so the Execution view cannot show one in
  flight.**~~ **Done, 13 Sep 2026.** `runColumn()` (`kanban/js/27-execution.js`)
  stopped folding `doing` into `ready`, and the view now draws five columns —
  Backlog, To do, Doing, Waiting for review, Done — matching the five states
  `agents/implementing_agent/stream.json` declares. Doing takes no drop, on
  the same reasoning `renderPlanDoing()` already carries for Plans' own Doing
  column: which run is running is not his to choose. `kanban/test_execution.mjs`
  covers both the column order and the no-drop guard.

  This is still only the smaller half. The entry above (finished vs dead —
  who is allowed to write `doing` and `review` in the first place) is
  unresolved, so no run will actually reach this column until that is
  decided; the column is built so it is ready the moment something does.

- ~~**A plan he does not want has nowhere to go but back to the planning
  agent.**~~ **Done, 13 Sep 2026**, as the entry decided: a `declined`
  resolution rather than an eighth state, drawn in Done beside completed and
  replaced. `planWord()` gives it its own word, `planColumn()` branches on it
  **above** the fallback so a declined plan written before the branch existed
  cannot read as accepted, and `planClass()` draws it folded like the other
  closed states. The modal has a fourth button, `declinePlan()`, which collects
  the reason the redo path already collects — the server refuses a decline
  without one, for the same purpose: the reason is all that is left of the idea.

  One thing the entry did not name. `is_stale()` in
  `agents/planning_agent/pick.py` would have reported a declined plan as "plan
  accepted on <date>", which is the opposite of true, so it has its own branch
  saying "turned down on <date>". Not stale either way — planning it again is
  exactly what declining exists to prevent.

  The original entry follows, kept because it is the reasoning this was built
  from.

  **A plan he does not want has nowhere to go but back to the planning agent.**
  `openPlanModal()` (`kanban/js/13-plans.js:236`) offers three moves — Accept
  it, Plan it again, Leave it alone — and every one of them keeps the task
  alive: `replanPlan()` (`:315`) sends it to `ready / planning-agent` to be
  written again, `parkPlan()` (`:344`) drops it into Backlog where the picker
  can still reach the task, and there is no way to say the idea itself is
  turned down. So a plan he has read and rejected outright either sits in
  Backlog looking undecided or goes round again for a second opinion he never
  wanted. It wants a fourth button in the modal, carrying the same reason the
  redo path already collects into `feedback`.

  Decided, 13 Sep 2026. It is a resolution rather than a state: `done` closes
  an item with `resolution` saying how, this stream already writes two —
  `completed` from `finishPlan()` (`:299`) and `superseded` from a replaced
  rejection — and a third, `declined`, is the cheaper answer and the one the
  contract's own test for an eighth state points at. It draws inside the Done
  column rather than a column of its own — a declined plan should read as its
  own word and colour next to completed and superseded, not sit somewhere
  separate from them.

  `planColumn()` (`:125`) needs a branch for the new resolution **above** the
  fallback on `:145`, which currently returns Ready to be produced for any
  state it does not recognise — so a declined plan written before that branch
  exists would draw as accepted. `planWord()` (`:75`) and `planStripe()`
  (`:108`) need the word and the colour, the same two functions that already
  tell `completed` and `superseded` apart. The implementing agent needs
  nothing: `stream.py --sync` in `agents/implementing_agent/` mints runs from
  accepted plans only, so a declined one never reaches Execution.
  `kanban/test_plans.mjs` wants a case for the new resolution in the Done
  column and the new move in its blocked-writes list.

- ~~**Archiving finished work should run on its own rather than wait for a
  click.**~~ **Done, 13 Sep 2026**, as decided: `ARCHIVE_DAYS` is 60, the header
  chip stays hidden, and `autoArchiveTick()` does the work with no press. The
  doing half came out of `archiveOldDone()` into `performArchive()` so the modal
  and the timer share one copy of the order the steps have to happen in — the
  copy reaches `done-archive.md` before the tasks leave the document, so a
  failure between the two leaves the work in both files rather than in neither.

  It runs hourly rather than on the autosave tick, which is where the entry
  pointed: a task crosses the sixty-day line at midnight and not a second
  earlier, so the two-second tick would be two thousand answers to a question
  that changes once a day. Once a minute after load as well, since the common
  case is a tab opened in the morning and left all day.

  Four guards, all four covered by the new `kanban/test_archiving.mjs` (21
  checks) — locked, no document, dirty, and a modal open. This is the only
  thing in the board that rewrites `todo.md` without being asked, so those
  guards are the whole of what makes it safe; dropping the row fails four
  checks, and archiving before the copy lands fails four more.

  ~~Still open and named in the entry: `check_todo.py` has no archive reader, so a
  task that has aged out is invisible to the checker and to every `pa-*` skill
  that reads `todo.md` directly. That gap gets wider now that ageing out happens
  on its own.~~ **Done, 25 Sep 2026.** `check_todo.py` reuses `archive.read_archive()`
  (`core/archive.py`) rather than a second parser — that module already existed,
  built for the written-reports entry below and already used by
  `core/aggregate.py`, so `archived_slugs()` (`check_todo.py`) just reads it
  against `backups/done-archive.md` next to whichever `todo.md` was checked.
  `check_slugs()` takes the result and stops treating an archived task's
  `blocked-by:` target as dangling; it also flags, as a `CHECK`, a live slug
  that collides with one already sitting in the archive, since `blocked-by:`
  would then point at whichever one the script happens to see first. Tests in
  the new `agents/pa_agent/skills/pa/scripts/test_check_todo.py`, next to the
  script for the first time.

  The original entry follows.

  **Archiving finished work should run on its own rather than wait for a
  click.** `ARCHIVE_CHIP_HIDDEN` (`kanban/js/25-archiving.js:39`) takes the
  "Archive N finished" button out of the header on every view; `archivable()`
  (`:24`) and `archiveOldDone()` (`:70`) are untouched underneath it, and today
  the only caller either of them has is `$('#archiveBtn').onclick` (`:138`) —
  so even unhidden, nothing moves a task into `done-archive.md` unless he
  clicks the button. Decided, 13 Sep 2026: raise `ARCHIVE_DAYS` (`:15`) from 30
  to 60, unhide nothing, and instead call `archiveOldDone()` on its own —
  the same load-bearing point `autosaveTick()` already fires from — so a task
  done more than 60 days ago moves itself out with no click required. Nothing
  prunes `done-archive.md` itself, so it stays the one record that outlives
  the rolling backups, and the working file stops growing without him having
  to remember to tend it. `parseArchiveEntries()` (`kanban/js/12-reports.js:120`)
  and `completedRecently()` (`:165`) still exist to rejoin the two files for
  reports, and `check_todo.py`'s missing archive reader is a real remaining
  gap worth fixing alongside this — a task that has aged out is invisible to
  the checker as well as to every `pa-*` skill that reads `todo.md` directly.

- ~~**The board has no component layer, so the same column is written twice and
  every view redraws by replacing `innerHTML`.**~~ **Done, 14 Sep 2026** — both
  remaining pieces, the two this entry left open below. 13,972 lines across 28 classic
  scripts in `kanban/js/`, 463 top-level functions in one global scope, no
  `package.json` and no build step. The Board draws `.col`
  (`kanban/board.css:691-730`) from the single place that emits it,
  `kanban/js/18-timeline.js:987`; Plans and Execution draw
  `.listcard reportsview` plus one of four state classes, written out longhand
  in both `kanban/js/13-plans.js:1273` and `kanban/js/27-execution.js:252`. So
  the three boards the README calls one shape are one shape in the model and
  two in the CSS, and the dashed edge on Waiting for review exists twice, as
  `.col.aicol` and as `.agentcol`. The comment above `runItemHTML()`
  (`kanban/js/27-execution.js:58`) is honest about the rest of it: Plans and
  Execution share the markup rather than the function, which keeps one
  stylesheet answering for both and leaves two functions to keep in step.

  A port can be incremental because every view already owns `#lists` wholesale
  — `renderExecutionView()` (`:249`) and every sibling open by assigning to
  `$('#lists').innerHTML` — so a new renderer can mount into one view while the
  other nine carry on untouched, and the work can stop at any stage with a
  working board. Decided, 13 Sep 2026: React with Vite and TypeScript, which
  converges this with `ai_canvas` rather than Preact's no-build path. Both
  `run.command` and `To-Do Board.app` bundle nothing today, so this is a real
  cost: they need to run the build before starting the server, which they
  don't do now.

  Order, if it goes ahead: a round-trip fixture over a whole `todo.md` in both
  languages first, since `core/fixtures/` covers the grammar and not the
  document; then a real token set, and one column and one card primitive built
  on it, which pays off on its own; then the leaf views, `26-projects.js`
  (131 lines), `15-backups.js` and `16-backup-preview.js` (224), `17-matrix.js` (285),
  `27-execution.js` (292), `14-schedule.js` (348); then `13-plans.js` and
  `12-reports.js`; then the board, drawer and canvas last, 3,100 lines between
  `18-timeline.js`, `09-columns.js` and `19-drawer.js`; then the global `state`
  object in `02-state.js`, which today makes every mutation responsible for
  remembering which `renderX()` to call. `kanban/server.py` can be left where
  it is: 2,250 lines behind a 26-branch dispatch in `do_GET`/`do_POST` is ugly
  and not dangerous, and the suites drive it.

  The token set is its own piece of that and the one to do first, because every
  primitive above is written against it. `board.css:1-21` holds 31 semantic
  variables in `:root` and 25 of them again under
  `@media (prefers-color-scheme: dark)`, which is a good start and is missing
  three things. There are no primitives under the semantics: `--accent` is the
  literal `#2f6feb` rather than a step on a blue ramp, and the ten bucket
  colours `--b1` to `--b10` are twenty hand-picked hexes across the two themes
  with no ramp behind them and nothing saying they are a set. Six of the
  thirty-one are never redefined for dark at all — `--accent`, `--accent-ink`,
  `--agree`, `--agree-ink`, `--reject` and `--reject-ink` — so the light blue
  sits on the `#14161a` panel unchanged, which is a contrast bug the theme
  block looks like it already covers. And only colour is tokenised: the
  stylesheet carries 16 distinct literal `font-size` values, 12 distinct
  `border-radius` values and 88 distinct `padding` declarations, so every
  spacing and type decision is made at the point of use. What this wants is a
  two-layer set in the shape the design system already uses — primitives as
  ramps, semantics aliasing them per theme — covering colour, spacing, radius,
  type and the shadow scale, with the bucket colours generated off one ramp
  rather than picked. It is the piece most worth doing whether or not the port
  ever happens, and the piece that makes the port's primitives cheap.

  **The first two steps of that order are done, 13 Sep 2026**, on branch
  `port/component-layer`, and one of them turned out to be half-impossible.

  The round-trip fixture was mostly already built: `checkRoundTrip()` in
  `core/test_todo.mjs` round-trips all 226 lines of `kanban/demo.md` byte for
  byte, and `parse.json` already carried three whole-document cases both suites
  read. What was actually missing was the Python half, and the round trip cannot
  be built there at all — `todo.py` has no serialiser and `test_todo.mjs`'s own
  header says it never will. So the honest version of this step is that Python
  asserts the structure while JavaScript asserts the bytes, and what landed is
  `demo.md` added to the shared `docs` table by reference rather than by copy: a
  document now carries either its own `text` or a `file` naming a real document
  in the repo. Python went from five tasks across three hand-written shapes to
  all 33 in `demo.md`.

  The token set landed as the two-layer shape this entry asked for — primitives
  as ramps, semantics aliasing them per theme — with every one of the 31
  semantics resolving to the value it already had, bar six. Those six are the
  contrast bug named below, now fixed: `--accent` measured **3.61:1** on the
  dark panel against a 4.5:1 floor, and it is used as `color:` 22 times and as a
  border 9 more; `--agree` and `--reject` were 3.09 and 3.11. The dark theme now
  reads a lighter step from each ramp, and all three clear AA along with their
  `-ink` pairs.

  Two things were deliberately left, both because they change how the board
  looks rather than how it is built. The radius, spacing and type scales are
  defined and nothing reads them — 4/5/6/7/8px split 69 radius declarations and
  11 through 13.5px split 162 font-size ones, so collapsing them onto the scales
  is a small change everywhere and belongs with the view rewrites rather than a
  blind find-and-replace. And the ten bucket colours are named as a set but
  still hand-picked, since generating them off one ramp repaints every bucket on
  his board.

  **The scaffolding and the first view are done too, same day.** React 18 with
  Vite 5 and TypeScript, built to `kanban/dist/board-ui.js` as an IIFE hanging
  one global, `BoardUI`, loaded as an ordinary classic script so it joins the
  28-file source order rather than being deferred past it. `run.command` builds
  before it starts the server — decided against committing `dist/` and against
  having the server rebuild on stale, so the build is never the thing that is
  out of date — and `To-Do Board.app` execs `run.command`, so one place knows
  about it. `Column` and `Card` came first and are written to be the markup
  `colHTML()` and `cardShellHTML()` already emit; `kanban/ui/test_primitives.mjs`
  renders 37 cases both ways and fails on any difference, with no browser and no
  server.

  Projects is the first view off the string builders, and its 44 existing checks
  passed through unchanged, which is the evidence that the markup did not move.
  Two rules came out of it, both now in `CLAUDE.md`: a React view owns a node it
  created rather than `#lists`, because the unported views still assign to
  `#lists.innerHTML` and would tear the DOM out from under a live root; and the
  orchestration stays in `kanban/js/`, with the component taking the fetch's
  answers, `cvWhen` and `mdInline` as props.

  One thing worth knowing before the next build: Vite substitutes `NODE_ENV` for
  an application build and **not** in lib mode, so the first bundle carried
  React's development build and ten live references to `process` — 474kB that
  would have thrown on load. The `define` in `vite.config.ts` is the fix and the
  suite greps the built file so it cannot come back.

  **Backups went second**, once `kanban/test_backups.mjs` existed to judge it
  by — 36 checks, all passing unchanged across the port. Its four formatters
  stayed in `kanban/js/` and came down as props, because one of them,
  `backupWhen`, is Plans' as well, and moving the set would either split it or
  drag a shared helper into one view.

  **Reports went third**, 13 Sep 2026, after `kanban/test_reports.mjs` was
  written for it. One thing did not move and the reason is worth keeping: the
  lead note, the three counted reports and a written report's summary are still
  handed to the component as HTML, because `mdBlocks()`, `mdInline()` and the
  three report builders are shared with the drawer and with Plans. Porting them
  means porting those views in the same change, so they go through
  `dangerouslySetInnerHTML` until their own views are done — the same bargain
  ProjectsView already makes for a project's blurb.

  Splicing that view out left three superseded definitions behind — an old
  `renderWrittenReports`, an old `reportWindowSegHTML`, and an old
  `renderCountedReports` that wrote `innerHTML` into the two nodes React now
  owns. The last one is the one that mattered: a duplicate function declaration
  later in a classic script **wins**, so the dead copy was the live one and the
  suite passed against it by luck. Worth knowing for the ports still to come —
  after splicing a renderer out, grep the file for a second definition of every
  name you replaced.

  **And there the leaf views run out, which the order above gets wrong.** It
  lists `17-matrix.js` (293 lines) and `14-schedule.js` (348) among the views to
  port early, on their size. Size is not what decides it: only Projects,
  Backups and Execution are dispatched as views that own `#lists`. The Matrix is
  not a view at all — `matrixSection()` is called *inside* `renderView()` in
  `18-timeline.js`, which builds Overview and the Timeline in the same string,
  so porting it means porting that composition. Schedule is the same story one
  file over: `renderSched()` is a card drawn by `renderPlansView()` in
  `13-plans.js`. Both of those files are in the *last* tranche this entry sets
  out, so the order as written asks for the last tranche in the middle of the
  first.

  The two standalone leaf views are done and Execution is being folded away, so
  there is no third. What comes next is a real choice rather than a continuation
  — `13-plans.js` and `12-reports.js` as the entry's next tranche, or the
  `refSection()`/`colHTML()` composition in `18-timeline.js` that Matrix,
  Overview and the Timeline all hang off — and it wants deciding rather than
  drifting into.

  **Decided and begun, 13 Sep 2026: Plans, and its shell first.** `PlansView`
  draws the six columns and nothing inside them. The bodies still arrive as
  HTML from the sixteen `innerHTML` assignments in `13-plans.js`, which is a
  narrower bargain than the one ReportsView makes and is written into the
  component's own header rather than left to be discovered: four independent
  fetches fill those columns at different times and each paints as it arrives,
  so the shell is mounted once per visit and never re-rendered. Half-ported and
  re-rendering is the one arrangement that would silently drop a column, so the
  next step on this view is all sixteen at once, not some of them.

  Two things came out of doing it. `mountSync()` is new beside `mount()` —
  React 18 renders when it gets round to it, and Plans reaches into the nodes
  it just mounted, so the shell has to have happened by the time the call
  returns; `flushSync` is React saying this is not how it wants to be used, and
  it is right, which is why the only caller is this one and the fix is the same
  port finishing. And Plans gets a `#plansRoot` of its own, the same rule
  Projects already set.

  The evidence is `kanban/test_plans.mjs` passing all 123 checks unchanged,
  including the ten it makes about what the view is allowed to write.

  **And then all sixteen, the same day.** The paragraph above said the next
  step was all of them at once or none, and it was: `plansProps` is one object
  holding every body on the view, `paintPlans()` is the one place that renders
  it, and nothing assigns into the tree by id any more — including
  `renderStatus()` in `14-schedule.js`, which used to reach across from another
  file and hands its markup to `setPlansStatus()` now.

  What split the work was card kind rather than column. `PlanCard` is
  `planItemHTML()`'s twin and that builder is deleted, so the four columns
  holding nothing but plans are components; Backlog and To do hold queue rows,
  which go through `Card` directly. Two small things came with it and both are
  general. `Card` grew an `attrs` prop, because a card the board wires against
  carries `draggable` and its data attributes, and a pre-spelled attribute
  string would be a hole rather than a shape. And its rows take either nodes or
  `{__html}`, on the row's own div, because two of them are the board's own
  output — the task's score chips and a summary through `mdInline()` — and
  wrapping either in a span to carry it would put an element in the markup
  `cardShellHTML()` does not emit.

  One bug this found rather than introduced: the two plans-only columns refused
  a task by wrapping the drop handlers `wireColumnDrop()` had just assigned.
  That worked while every render built fresh nodes. React reuses them, so the
  wrapper would have wrapped the last paint's wrapper and the nesting would
  never have stopped — `wireColumnDrop()` takes the refusal as an argument now
  and assigns once.

  `planItemHTML()` going means `test_primitives.mjs` has nothing left to
  compare `PlanCard` against, so its three new cases render the card against
  `cardShellHTML()` given the rows a plan carries, written out longhand. That
  is the pattern for every builder that gets replaced outright rather than
  paired: pin the shape, not a second implementation. 37 cases now, and all 123
  in `test_plans.mjs` still pass.

  **And then the wiring, 13 Sep 2026, which finished the view.** The paragraph
  above named the change — `PlanCard` taking `onOpen` and `onDragStart` as
  props — and it was the smaller half of it. `wirePlansView()` ran after every
  paint and found *seven* kinds of node by selector, not three: the plan card's
  three, the queue row's Hold and its reorder handlers, the held row's Release
  and its drag, and `wireColumnDrop()` on four column bodies. All of them were
  the reason for the flush, so all of them had to go, and `mountSync()` is
  deleted rather than merely unused. Six functions went with it —
  `wirePlansView`, `wirePlanColumn`, `wirePlanDrags`, `wireColumnDrop`,
  `wireQueue`, `wireTodoColumn` and `wireBacklogColumn`.

  Where each handler went is decided by what it acts on. A plan card's three
  are built in `planCardNode()`, closed over the plan, so nothing is read back
  off the DOM. A queue row's are `queueRowDragProps()`, which both row kinds
  share — a held card passes no list and so drags without reordering, which is
  exactly what it could already do and is now said rather than implied.
  `wireColumnDrop(el, …)` became `columnDropProps(…)`, returning the three
  handlers for `PlansView` to spread onto the column's own body; the element is
  `e.currentTarget` rather than a captured `el`, which is the same element by
  another name.

  **One thing is still found by selector and it is the right answer, not a
  leftover.** The two filter dropdowns are built by `colFilterHTML()` as a
  string and handed to the browser through `dangerouslySetInnerHTML`, so React
  never owns those buttons and cannot be given a handler for them. They are
  wired by a single delegated listener on `document`, which reads the
  wrapper's own `data-colfilter` to know which column a press came from. That
  is what the *closing* half of the same dropdown already did in
  `09-columns.js`, and for the same reason. A delegated listener costs no
  flush, because it queries nothing after a paint.

  Two things the change broke that the flush had been hiding, and both are the
  general lesson. Three renderers guarded themselves with `$('#queueOut')` or
  `$('#queueDoingCard')` — "is Plans still on screen" asked of a node React
  draws, which is only a safe question while the mount is flushed. They ask
  `plansShowing()` now, which asks about `#plansRoot`: the board makes that one
  itself, in `plansMountPoint()`, so it is there the moment `paintPlans()`
  returns. And `test_plans.mjs` had a check that rendered and read in one
  `evalJS`, which passed on luck; it is three steps now, and the suite has a
  `painted()` helper that every render step returns. **Any suite driving a
  ported view has to wait for a paint** — that is the cost of the flush going,
  and it is a cost in the tests rather than in the board.

  130 checks now, up from 123. Four are new and one of them covers something
  that was never covered: Release, the button half of dragging a held card back
  into the queue, which mutation-testing showed could be gutted without failing
  anything. The other three replace the two assertions that read
  `data-plan-goto` off a button — the better question was always what the
  button *does*, and pressing it is the only way left to ask. Nine mutations
  were run over the new wiring and every one of them fails a check.

  Both of the remaining pieces are wanted, in either order: `12-reports.js`'s
  shared markdown functions (`mdBlocks()`, `mdInline()`, the report builders)
  becoming real components instead of `dangerouslySetInnerHTML` strings, and
  the `18-timeline.js` composition that Matrix, Overview and the Timeline
  hang off.

  **One piece did not depend on any of the above, and it is done, 13 Sep
  2026** — though most of it turned out to be done already, which this entry
  had not noticed.

  What it asked for was a check in the one place every writer passes through,
  on the grounds that the board guards a save with mtime and the conflict modal
  in the tab, and both real overwrites of the live list got past that. The
  server-side half had in fact landed in `f040164`, the work-streams commit,
  before this entry was written: `do_PUT` already demanded `If-Unmodified-Since`
  and answered 428 without one, 409 when the stamp had moved, and behind that
  sat the writer lock and the migration gate.

  What was genuinely missing is the difference between a stamp and a hash, and
  the code's own comment named it: `Last-Modified` carries one second, so two
  writes inside the same second are indistinguishable and the later document
  lands on a file it never read. Closed now. Every read of `todo.md` carries
  `X-Todo-Hash` — a truncated sha256, added in `end_headers()` so `GET` and the
  watcher's `HEAD` both get it — the tab holds it as `state.diskHash` beside
  the stamp, sends it back as `If-Match`, and `do_PUT` refuses a mismatch with
  the same 409 the conflict modal already answers. `watchTick()` prefers it too:
  "did the bytes change" is a better question than "did the second change", with
  the stamp kept as the fallback for a server from before this.

  `If-Match` is checked when offered rather than demanded the way the stamp is.
  The board always offers it, so a write without one is a tab from before this
  landed or a script, and the 428 already holds both.

  `kanban/test_save_guard.mjs` is the suite, 16 checks, and the thing to know
  before editing it is that every `PUT` in it is meant to be refused and is
  given the file's own current bytes as its body — so a regression that lets one
  through rewrites `todo.md` with what it already said. It needs no browser. The
  accepting half is deliberately not in it: proving a correct pair writes means a
  real write, which is `data/_test` and a throwaway, and that was run once by
  hand rather than left in a suite anyone might run against the live list.

  Whenever this is picked up it runs on its own branch off `main`, never
  directly on it, and it is a weekly-allowance-sized spend rather than an
  evening's.

  **Both remaining pieces are done, 14 Sep 2026.** `12-reports.js`'s three
  report builders — `completedByCategoryReport()`, `recentAccomplishmentsReport()`,
  `weeklyTrendReport()` — and `countedLeadHTML()` are gone; `kanban/ui/ReportsBlocks.tsx`
  is `CountedLead`, `CompletedByCategory`, `RecentAccomplishments` and
  `WeeklyTrend` now, and the four functions they replace, prefixed `build`
  rather than named for the HTML they used to return, compute the data those
  components draw from. `mdBlocks()` and `mdInline()` were not touched —
  nothing outside this file called the four that were, but both of those are
  still what the drawer and Plans render Markdown with, so a finished task's
  title still crosses as `{ __html: mdInline(t.title) }`, the same
  `PlanCard.summaryHTML` bargain. The weekly pace chart's SVG geometry — the
  coordinate math, the smoothed curve, the pace comparison — moved into the
  component itself rather than staying data the caller computes, since none of
  it reads `state.doc`. Clicking the trend key or the line/bars picker is a
  real `onClick` now rather than `data-trendkey`/`data-trendtype` for
  `#lists`'s delegated listener to find — both cases came out of
  `kanban/js/25-archiving.js`, which would otherwise have toggled the same
  click twice. `kanban/test_reports.mjs`'s 31 checks pass unchanged, which is
  the evidence the markup did not move; the trend key's own click was checked
  by hand, since the suite never exercised it.

  The `18-timeline.js` composition — Overview's five columns, Matrix's two,
  the Timeline's one — is `kanban/ui/SectionsView.tsx` now: `OverviewView`,
  `MatrixView` and `TimelineView`, each built on the same `Column` every other
  view in the app already draws through. `refSection()`, `splitGridCSS()` and
  the two track constants are gone with it. What still arrives as
  `{ __html }` is each section's own body — the cards in Big rocks, the
  matrix grid, the timeline's lanes — since porting those is a separate job
  from porting the shell around them, largely because a fair amount of what
  they do (the timeline's drag-to-reorder, the matrix dot's hover) is wired by
  `#lists`'s own delegated listener rather than by anything a component could
  take as a prop; delegation reaches a React-rendered subtree exactly as it
  reached a string one, so none of that needed touching. The eight titles and
  hints across the three views are hardcoded in the component now rather than
  built here, since none of them ever varies — a `` `week` `` or a `` `due:` ``
  in a hint is a real `<code>` rather than something `mdInline()` had to be
  asked to make one.

  Two things needed real DOM after the paint rather than a prop: Overview's
  `capMsgCards()` measures `.ref .msg`'s actual `scrollHeight`, and the
  Timeline's `wireTimelineDrag()` arms native `ondragstart`/`ondrop` on
  elements that have to exist first. Neither is fixable by becoming a prop the
  way Plans' three query-based handlers were, so `mountFlushed()` is back in
  `kanban/ui/index.ts` — not the general-purpose `mountSync()` that went with
  Plans' own port, which existed only because handlers were found by selector
  after a paint that a prop could have avoided. This is a narrower case: real
  layout measurement and native handler attachment, neither of which a prop
  can carry. `kanban/test_matrix.mjs`'s 36 checks pass unchanged. Overview and
  the Timeline had no suite at all — the "Three views are drawn by nothing
  that tests them" entry below reached Backups and the Matrix but not these
  two — so `kanban/test_overview.mjs` (18 checks) and `kanban/test_timeline.mjs`
  (9 checks) are new, and both are aimed at the one real risk the port
  carries: that `capMsgCards()` and `wireTimelineDrag()` still find a real,
  painted DOM the instant `renderView()` returns, with no `setTimeout` in
  either suite to paper over a race if one existed.

- ~~**Three views are drawn by nothing that tests them, and the component port
  wants to go through all three next.**~~ **Done, 13 Sep 2026.**
  `kanban/test_backups.mjs` covers Backups and the preview it opens — 36 checks
  — and `kanban/test_matrix.mjs` covers the Matrix, 36 more. Both are in
  CLAUDE.md's list.

  Two things came out of writing them. The first draft of the preview suite
  **passed with the lock guard removed from `saveFile()`**, which is the one
  guard the whole read-only mode rests on: `saveFile()` returns early on
  `!state.dirty` as well as on `state.locked`, so calling it against a clean
  document proves nothing. Both write checks now dirty the document first, and
  `autosaveTick()`'s rate gate is wound back too. Checked by mutation
  afterwards: dropping the guard from `saveFile()` fails three checks and from
  `setDone()` another — but dropping it from `autosaveTick()` fails nothing,
  because that function calls `saveFile()` and the guard there still holds. It
  is defence in depth rather than the thing doing the work, which is worth
  knowing before anyone tidies it away.

  The second is smaller and catches every fixture-based suite: the board mints a
  stable `id:` for any task without one at load time and marks the document
  dirty so the ids get written back. On a fixture that means the tab tries to
  save a file the suite invented. Every task in both new suites carries an
  explicit `id:`, which leaves nothing to mint.

  What the entry originally argued: `kanban/test_*.mjs` covers Plans,
  Execution, Schedule, Chats, Projects and Notes. It does not cover
  `kanban/js/15-backups.js` (129 lines), `16-backup-preview.js` (107) or
  `17-matrix.js` (293), and those are exactly the next three in the order the
  component-layer entry above sets out. Projects could be ported with
  confidence because 44 checks written against the old markup passed unchanged
  against the new; none of these three has that, so the same move on them
  proves nothing.

  Backup preview is the one to write first and the one to be most careful
  with, because it is not an ordinary view: it is the surface that sets
  `state.locked` to make a preview safe to look at, and CLAUDE.md's own testing
  rules lean on that lock being the thing that cannot save. A suite for it is
  worth having whether or not the port ever reaches it — a silent regression
  there is a tab that can write while it is showing a backup, which is the
  shape of both real overwrites of the live list.

  `kanban/test_projects.mjs` is the model to copy: stub the routes rather than
  reading disk, lock the tab before loading a fixture, tear every non-GET out
  of `fetch` afterwards, and assert the blocked list is empty at the end.

- ~~**Every agent here is rationed by an allowance none of them can read, and
  the only way to read it headlessly is a throwaway terminal.**~~ **Done,
  14 Sep 2026.** `core/windows.py`
  reconstructs the five-hour windows from `~/.claude/projects/*/*.jsonl`, and
  `record_limit()` (`agents/planning_agent/plan.py:325`) says in its own docstring
  that `limit_tok` is "the one measurement of the session allowance this machine
  can make" — a floor revised upward by being refused, never a figure. So the
  batch loop at `:733` gates on `expiry` alone: it asks how long the window has
  left and never how full the account is, which are the two halves of the
  question that decides how much work a night can carry.

  Measured on 11 Sep 2026, the official figure is absent from everything an
  unattended process can reach. Not in the transcripts, not in any of the 34
  hook events, and not among the 25 keys a `claude -p --output-format json` run
  returns. `~/.claude.json` holds `cachedUsageUtilization` with
  `utilization.five_hour.utilization`, but a headless run does not refresh it —
  it read 76 minutes stale at 11% while the live figure was 32% — so it is a
  cache only an interactive session fills. The `Usage for Claude` app on
  `127.0.0.1` answers `/session` with a `percentUsed` that does track, but it is
  the app's own derivation and lags by minutes. The one authoritative source is
  Claude Code's `statusLine` payload, which carries
  `rate_limits.five_hour.used_percentage` and `seven_day` straight from the
  server, and which a headless run never fires because a status line is screen
  furniture. What works is giving Claude Code a terminal to draw into: a pty, a
  real session with its own throwaway `statusLine`, one word sent, `rate_limits`
  caught, session killed. About 17 seconds and one Haiku call. A working
  implementation sits outside the repo at `~/.claude/usage/`, with the
  leaked-epoch (#52326), rollover and tombstone guards taken from
  `claude_monitor/output/official.py`, and two traps worth keeping: it must run
  from a directory Claude Code already trusts, or the trust prompt appears
  instead of a session, and the pty must be drained throughout or the TUI blocks
  on write and never reaches its first API response.

  This is not the planning agent's to own. `improve_agent` and
  `agents/planning_agent/` are two claimants on one allowance and a third would be
  a third, so the harvester belongs in `PACKAGES/` by the rule in
  `~/Code/CLAUDE.md` — anything two apps depend on moves there — and each agent
  reads it rather than carrying a copy.

  Decided, 13 Sep 2026, both halves. The number is advisory: `core/windows.py`
  stays the gate on time left, and the harvested figure is logged alongside
  rather than able to stop a night by itself — the harvester is new and
  unproven, and a night should not fail to start because a pty session failed
  to spawn. And the reading is written as a small log beside the plans rather
  than overwritten each time, since a percentage sampled twice a night is a
  series worth seeing trend over weeks, which is the actual point of
  harvesting it. The API call is what forces the sampling shape — it makes the
  harvest a once-per-batch reading rather than a per-task one, so it cannot
  catch a window filling up mid-night.

  Built as decided. `harvest.py` moved into a new repo,
  [tiagopedras/usage-harvester](https://github.com/tiagopedras/usage-harvester)
  (`PACKAGES/usage_harvester/`, private, personal account) — the pty
  mechanics untouched from the `~/.claude/usage/` reference, with the probe
  and output files moved under a fresh `tempfile.mkdtemp()` per call so two
  callers harvesting at once (this machine's several scheduled agents) never
  race each other's capture. It earns its place in `PACKAGES/` on a bet
  rather than the rule being satisfied yet — see the new paragraph in
  `PACKAGES/README.md` — since only `agents/planning_agent/plan.py` reads it
  today; `improve_agent` picking it up later is what would actually satisfy
  "something two apps depend on."

  `plan.py`'s new `harvest_usage()` is the caller: a `sys.path.insert` the
  same shape `stream.py` already uses for `work_streams`, an `import harvest`
  wrapped in `try`/`except ImportError` so a machine with the package not
  checked out costs one log line rather than a failed night, and one call to
  `log()` either way — "usage harvest: 5h 32.0% / 7d 18.4%", or "the
  statusline never fired", or "n/a" for a window `summarise()` couldn't read.
  Wired into `run()` once per real batch, `if not args.task`, on the same
  reasoning `brief.py`/`report.py` skip a manual single-task run: there is no
  batch there for the reading to be logged alongside. It fires even on a
  quiet night that plans nothing — the series this is for is across every
  wake, not just the busy ones.

  `test_harvest_usage()` in `test_planning_agent.py` covers the plumbing —
  both windows logged, a harvest that never fired, a stale-or-missing window
  reading `n/a` — by injecting a fake `harvest` module into `sys.modules`
  rather than calling the real one, the same "spends real money, untested
  here" line `run_agent()` and `run_report_agent()` already draw: the real
  `harvest()` spawns an actual Claude Code session in a pty, which is not
  something a test suite should do unattended either.

- ~~**The board can start a conversation about a task but not about the
  list, so every PA sitting means leaving it for a terminal.**~~ **Done,
  14 Sep 2026 — by a different route than the one decided below.** `newChat()`
  (`kanban/js/10-reference-sections.js:1048`) mints an owner key on a task and
  hands it to `chat.openNew()`, and `Runner.run()`
  (`PACKAGES/ai_chat_engine/engine.py:472`) shells `claude -p <prompt>` in the
  configured cwd — so `/pa-checkin` typed into that modal would run today, and
  what is missing is a chat that belongs to the board rather than to one card,
  plus somewhere in the header to open it.

  Decided, 13 Sep 2026, both halves. `state.locked` is set for the length of
  the turn rather than trusting `watchTick()` (`kanban/js/24-autosave-watching.js:47`)
  — the harder option, but a lock cannot lose an edit where a race can, and
  `watchTick()`'s quiet-reload is built around an occasional outside change,
  not a conversation that may write repeatedly in one sitting. And only the
  plain `pa` skill is reachable this way — ad hoc changes and
  re-prioritisation, the open-ended kind of turn a panel actually suits.
  `pa-checkin`, `pa-checkout`, `pa-focus` and the rest stay terminal-only
  sittings.

  **Reopened and rebuilt, 14 Sep 2026: a real Claude window rather than the
  embedded `claude -p` chat.** He asked for a real window once this reached
  the top of the list, on the reasoning that a sitting about the whole file
  is better served by something he can keep typing into than one round trip
  at a time through the modal every task's own New chat opens. So the panel
  this entry originally called for was never built — `open_terminal_session()`
  (`kanban/server.py`) opens a genuine `Terminal.app` window instead, via
  AppleScript's `do script`, running an interactive `claude "/pa"` in the
  repo's own root (always trusted, so no "Is this a project you trust?"
  prompt gets in the way). The lock half of the decision above still holds
  exactly as reasoned — a real session's writes to `todo.md` would otherwise
  race this tab's autosave the same way an embedded chat's would — so
  `openListChat()` (`kanban/js/16-backup-preview.js`) sets `state.locked`
  and reuses Backup Preview's own bar rather than inventing a second one:
  `updateLockUI()` gained a `state.lockKind` (`''`/`'backup'` and `'demo'`
  read as before, `'chat'` new) so the same `#lockBar`/`#exitLock` draws
  "Conversation open" and "Done — reload the list" instead. The whole
  arrangement is reachable from **Data ▾ → Talk about the list**, refuses
  outright on unsaved edits first (same reason `loadBackupPreview()` does —
  the exit path always re-reads `todo.md` fresh, which would otherwise
  discard them), and the resulting session writes an ordinary transcript
  under `~/.claude/projects/`, so it is findable afterwards through the same
  "Attach a session…" path any other one is.

  **One thing this could not verify from inside an agent's own sandboxed
  tool calls: whether `do script` actually reaches Terminal.app on this
  machine.** Driving Terminal by AppleScript needs a one-time interactive
  Automation permission grant, and every attempt made while building this —
  both through the new route and a bare `do script "echo …"` run directly —
  timed out with `AppleEvent timed out (-1712)` rather than opening anything
  useful, which reads as exactly that permission never having been granted to
  whatever process chain a sandboxed tool call runs under. The code itself
  is unchanged by that; `kanban/test_backups.mjs` covers the lock half in
  full (the fetch a real click would make is stubbed there, same as every
  other write in that suite) precisely because the Terminal half cannot be
  driven headlessly. **Untested by hand: press the button from the actual
  board.** The first click may show the macOS "Terminal wants to control
  Terminal" (or similar) permission dialog — allow it once and it should not
  ask again.

  **Removed, 19 Sep 2026, in favour of a floating PA panel** — the Big entry
  at the top of this file. The whole of it went: the `Data ▾` item, the
  `/session/open-terminal` route, `open_terminal_session()` (`_open_terminal()`
  stays, `start_plan_session()` is its one caller now), `openListChat()`,
  `lockKind`'s `'chat'` branch, and the suite's block. The objection was the
  lock rather than the terminal: a conversation about the list put the list
  behind a lock bar for the length of it.

- ~~**A report he defines once cannot be written down anywhere, so every
  written report is typed fresh from a prompt and comes out a slightly
  different shape each time.**~~ **Done, 14 Sep 2026, together with the
  `core/render.py` entry below** — one piece of work, as both entries
  already said it had to be.

  `core/aggregate.period_view(tasks, archive_path, start, end, buckets=None)`
  is the aggregation pointed at a past window rather than at today —
  `core/archive.py` reads `done-archive.md` for the first time in Python,
  ported from `parseArchiveEntries()` in `kanban/js/12-reports.js` rather
  than duplicating it, off the same `### Bucket · Tier` heading and
  `todo.TASK_RE`/`todo.parse_task()` the live document already reads with.
  Live done tasks and archived ones are joined the same way
  `completedRecently()` already does it, and `buckets` narrows both the row
  list and the per-bucket counts together, so a report scoped to one bucket
  never reports a count for another.

  `agents/planning_agent/report.py` is the pass — a definition per report
  kind in `data/<dataset>/reports/_defs/`, `agents/planning_agent/REPORT-DEFS.md`
  holding the tracked half the same way `BUCKETS.md` does for bucket briefs.
  `report_listing()` needed no change at all: it already reads only `.md`
  files directly in `reports/`, never recursing into a subfolder, so `_defs/`
  was already invisible to it before this entry existed.

  **Not templated, on purpose — the entry below is `core/render.py`'s and
  this one is not the same job.** README.md's own "Rules for writing a
  report" rules out what a template would naturally produce: never list
  individual to-dos, outcomes rather than activity, say what a change means
  rather than what happened. That is judgement, and Mustache is not a
  language for one. So `report.py` hands a definition's own question — the
  prose under its frontmatter — to a real model call, alongside
  `period_view()`'s answer as the only ground truth it is allowed and
  README's five rules inlined rather than assumed read, and the model
  writes the report. `period_view()` is what stops it inventing what
  happened; it was never going to be what decides what any of it means.

  Fires from the same lock `plan.py`'s batch and `brief.py`'s briefing pass
  already share, every scheduled wake — not gated to one night by a
  day-of-week check, because `due()` already answers the question that
  matters: a definition is due once a full `window_days` has passed since it
  last rendered, so a 30-day report renders roughly monthly and a 7-day one
  weekly, whatever night the lock happens to be free. Most wakes find
  nothing due and spend nothing.

  Checked for real against the live list: `design-system-monthly`, the one
  worked example, rendered correctly on a window with nothing to report —
  "Nothing in this bucket closed out between 15 August and 14 September,"
  not a fabricated list — for $0.28, and `report_listing()` picked it up
  without listing `_defs/` alongside it.

  The original entry follows.

  **A report he defines once cannot be written down anywhere, so every written
  report is typed fresh from a prompt and comes out a slightly different shape
  each time.** The Reports view's second column reads `data/<dataset>/reports/`
  through `report_listing()` (`kanban/server.py:1305`) and `report_meta()`
  (`:1255`), which parse the frontmatter — `title`, `date`, `covers`, `topic`,
  `summary` — off whatever Markdown file happens to be in the folder; the empty
  state says as much in as many words, "asking Claude for one is how they get
  there" (`kanban/js/12-reports.js:630`). So the output has a home and a format,
  and the *input* has neither: the rules live as prose in README.md under "Rules
  for writing a report", the period, the buckets and the question are re-stated
  in the prompt every time, and there is no `pa-report` among the nine skills in
  `agents/pa_agent/skills/`. The shape to copy already exists one folder over —
  `agents/pa_agent/skills/pa-mobile/templates/` is one file per report kind, with
  its own README saying "adding a file here is the whole of adding a report
  shape", and `pa/references/templates.md` documenting the fields — except those
  produce phone messages off the live list rather than a written report about a
  period, and they are the templates the entry below already says nothing
  executes.

  So a definition file per report — the window, the buckets it covers, the
  questions it has to answer, the sections it comes out in — plus a pass that
  renders one on a schedule. They live in `data/<dataset>/reports/_defs/`, one
  file per report kind: private and per-list, which is what a definition naming
  a previous employer's processes has to be, and beside the output it produces rather than in a
  folder of its own. The underscore is what keeps them out of the listing —
  `report_listing()` (`kanban/server.py:1305`) sweeps that directory for `.md`
  and would otherwise show every definition as a report, so it skips names
  starting with `_` and skips the subfolder itself, which it already does by
  only reading files.

  What the pass reads is the other half, and it is not a free choice: the
  arithmetic behind "what got done between these two dates" exists in
  JavaScript only — `completedRecently()`
  (`kanban/js/12-reports.js:162`) and `parseArchiveEntries()` (`:130`) are what
  join the live file to `done-archive.md`, and the Python side has no archive
  reader at all (`check_todo.py:52` names the archive only as a file to ignore).
  That is the same gap the `core/render.py` entry below already argues for
  filling once in `core/`, with `check_overdue()`
  (`agents/pa_agent/skills/pa/scripts/check_todo.py:638`) and `select()`
  (`agents/planning_agent/pick.py:278`) as the two half-written copies to fold in —
  this wants the same aggregation pointed at a past window rather than at today,
  so the two entries should be built as one piece of work or not at all.

  Where it runs is the easier half. A weekly render is unattended work on a
  budget, which is `agents/planning_agent/`'s machinery — the clock and lock gates
  in `run.sh`, the window arithmetic in `core/windows.py` — but not its contract:
  `eligible()` (`pick.py:82`) only ever yields open `ai:full` tasks, and a report
  is about finished ones. It is a pass of its own, the way the briefing entry
  below also concludes, firing on one night a week rather than every night, and
  writing only into `reports/`. `todo.md` is not in reach for it, same as
  everything else that runs while he is asleep.

- ~~**Creating a list already works; what it produces is a shell nothing else on
  the board knows how to use.**~~ **Done, 18 Sep 2026.** `STREAMS` is gone. The heading is the stream — `bucket_slug()` in `agents/planning_agent/plan.py` — pinned per bucket in the dataset's own `buckets/README.md`, which `stream_map()` reads first so a rename moves the row and nothing on disk. `planning-design-system` and `planning-work-oversight` are `planning-ds` and `planning-bau`, with their folders and symlinks; `personal`'s bucket is a real `personal-tasks` with its own brief and planner. `create_dataset()` and the bucket editor both scaffold as they go, through `/bucket/scaffold`, and the loud log is now a missing planner file rather than a missing table row. `createDataset()`
  (`kanban/js/21-datasets.js:48-58`) prompts for a name, posts it to
  `/datasets`, and `create_dataset()` (`kanban/server.py:394`) writes one file:
  a `todo.md` holding `NEW_DATASET_TEMPLATE` (`kanban/server.py:384-391`), which
  is `## 1. Tasks` and the four standard columns, empty. Everything that makes a
  list actually work is left unmade and undocumented — `people.md`, which
  `CLAUDE.md` calls the source of truth for who is who; the Context section at
  the foot of `todo.md`; and, since 8 Sep 2026, `buckets/<stream>/<stream>.md`
  plus the `buckets/README.md` saying which buckets the list has. Worse, a
  bucket heading invented at the prompt is invisible to `STREAMS`
  (`agents/planning_agent/plan.py:53-72`) until someone edits that table by hand, so
  every task in the new list plans against the `general` fallback and logs
  loudly for it — which is how `personal` has behaved since it was made. What
  this wants is a sequence rather than a prompt: ask for the buckets as well as
  the name, scaffold the briefs from the template in `BUCKETS.md`, and write the
  `README.md`.

  `STREAMS` goes away rather than moving. The only work that table does is
  bridge a shorthand heading to a descriptive filename — `ds` to
  `design-system`, `bau` to `work-oversight` — and the other three entries map a
  heading to itself. So `bucket_stream()` slugifies the heading instead: strip
  the leading number, lowercase, and that is the stream. `3. DS` becomes `ds`,
  `2. BAU` becomes `bau`, and the two files that no longer match get renamed to
  match — `planning-design-system.md` and `planning-work-oversight.md` to
  `planning-ds.md` and `planning-bau.md` (the naming this needs to land on —
  `bucket_agent()` builds the agent name as `"planning-%s" % stream`, so it has
  to be `planning-ds`/`planning-bau` rather than `plan-ds`/`plan-bau`, which is
  what an earlier pass at this entry said), with `buckets/design-system/` and
  `buckets/work-oversight/` renamed alongside them and the `.claude/agents/`
  symlinks repointed once. After that a new bucket needs nothing written down
  anywhere: the heading is the stream, and a new list needs only its own
  planner files, which a new stream needed regardless of where the mapping
  lived.

  A real regression turned up while checking whether the "safe half" of this
  entry (just the createDataset scaffolding, leaving STREAMS alone) could be
  done on its own. It can't: a scaffolded bucket needs its own stream identity
  to find its own brief folder, and today that identity only exists via
  `STREAMS`, which is the very thing direct slugification retires — so the two
  halves are one piece of work, not two.

  Checked against the real data 13 Sep 2026: `personal`'s only heading is
  `1. Personal Tasks` (`data/personal/todo.md:3`), and today that maps to
  `general` not because `STREAMS` names it — it doesn't, "tasks" is the only
  key close to it and "personal tasks" never matches that — but because
  *nothing* matches and `bucket_stream()` falls back to `FALLBACK_STREAM =
  "general"` (`plan.py:70`). Direct slugification would strip the leading
  number and lowercase the rest, same as it does for every other heading, and
  "Personal Tasks" would become the stream `personal-tasks` — a real,
  non-fallback stream with no `planning-personal-tasks.md` and no
  `buckets/personal-tasks/` folder, where today's `general` fallback has both.

  Decided, 13 Sep 2026: `personal-tasks` gets scaffolded properly rather than
  the heading being renamed to dodge it — a real bucket with its own brief and
  planner file, the same as DS or BAU, rather than sharing the general
  catch-all by accident. And the scaffolding this entry already builds for
  `createDataset()` extends to the bucket editor (`kanban/js/08-buckets.js`)
  as well: adding a bucket on a list that already exists is the same action as
  naming one at list creation, and today it is free text with nothing behind
  it, so both paths write the brief and the planner file as part of the
  action.

  Renaming is different from adding, and has to be, or the same regression
  just moves to a different verb: the slug a bucket's stream identity is built
  from is fixed at the moment the bucket is created, not re-derived from its
  heading on every read. `## N. Personal Tasks` renamed to `## N. Family
  stuff` keeps the same brief folder, the same planner file, the same stream —
  only the label he reads changes. That means the slug has to live somewhere
  other than the heading text itself once a bucket exists — a line in
  `buckets/README.md` beside each stream is the natural place, since that file
  already says which buckets a list has. `bucket_stream()` reads it there
  first and only falls back to slugifying the live heading for a bucket that
  has never been through the editor, which is what lets an old hand-written
  `todo.md` keep working unchanged.

  What is lost with the table is the whitelist half — an unmapped heading used
  to reach `general` and log loudly, which is how a renamed bucket got noticed.
  A slugified heading always resolves, so the loud log moves to the missing
  file instead: `bucket_agent()` naming a `planning-<stream>.md` that is not on disk
  is the same signal one step later, and it is a stronger one, since it names
  the file to create rather than a table row to add. With both creation paths
  scaffolding as they go, this log becomes a safety net for a hand-edited
  `todo.md` rather than the main defence.

- ~~**Every place that hands a task to an assistant re-derives its own
  understanding from the same chaotic notes field, and none of them leaves
  behind anything the others could reuse.**~~ **Done, 14 Sep 2026.** Built as
  the entry proposed: `agents/planning_agent/brief.py` is the pass of its
  own, running before `plan.py` inside the same lock `run.sh` already takes
  rather than a second one. `briefable()` is every open task regardless of
  `ai:`, not `pick.eligible()`'s tenth of the board; staleness is
  `pick.fingerprint()` against `data/<dataset>/briefings.json`, the same cache
  shape `attach-queue.json` and the rest already use, keyed by
  `pick.key_of()` rather than the literal `slug:` tag the entry named — most
  tasks do not carry one, and the ledger's own identity was already sitting
  there to reuse.

  Cheap is a real number, not just a word: Haiku (`claude-haiku-4-5-20251001`),
  no tools beyond a token `Read` grant, a 60-word three-line ask (Direction /
  Done / Needed), $0.10 per task and $2 across the whole pass — about $0.10 a
  task in practice, checked against a real call. 77 open tasks on the real
  list today, so a first sweep spans a few nights at that budget before every
  task has been through it once; after that, only what changed costs anything.

  All three consumers read the cache rather than re-deriving it. `newChat()`
  (`kanban/js/10-reference-sections.js`) seeds a chat from `taskBriefing()`
  when one exists, falling back to raw notes exactly as before for a task
  never briefed. `build_prompt()` (`plan.py`) adds `task_briefing()`'s answer
  as a quick orientation ahead of the verbatim block — a supplement, not the
  replacement the entry offered as the alternative, since the deep-research
  agent still wants the raw notes it was built to read. `pa`'s hook is a line
  in `SKILL.md`: `python3 agents/planning_agent/brief.py --task "<title>"`
  refreshes one entry after a groom, so a task edited today does not wait for
  the overnight pass to carry its new briefing into the next chat or plan.

  The board reads it through a new `/briefings.json` route, the same shape
  `/attach-queue.json` already answers with (`{version, briefed: {}}` when
  nothing exists yet), loaded once at boot into `state.briefings` and never
  re-validated client-side — the fingerprint check that decides staleness is
  `brief.py`'s job, the same way the file format itself is parsed in exactly
  two places and nowhere else.

  `test_briefing()` in `test_planning_agent.py` covers `briefable()`,
  `build_brief_prompt()`, the cache round-tripping through disk, staleness
  against a changed fingerprint, and `plan.py`'s own read of it —
  `run_brief_agent()` itself is untested the same way `plan.py`'s own
  `run_agent()` is not, since it spends real money. Three new checks in
  `kanban/test_chats.mjs` cover `taskDescription()`'s two paths. Checked for
  real against the live list: `--task "Prepare the DS drop-in (Friday)"`
  produced a genuine three-line briefing for $0.098, and the board read it
  back correctly through `/briefings.json`.

  The original entry follows.

  **Every place that hands a task to an assistant re-derives its own
  understanding from the same chaotic notes field, and none of them leaves
  behind anything the others could reuse.** `newChat()`
  (`kanban/js/10-reference-sections.js:927`) seeds a fresh chat with
  `taskDescription()` — `t.title + '\n\n' + notes` (`:922`) — and `notes` is
  whatever `bodyParts()` (`kanban/js/06-dates-substeps.js:110`) didn't
  recognise as a sub-step: free prose interleaved with tag lines, dates and a
  `- Project: data/projects/<name>` pointer (`:79-93`), never written to be
  read as a briefing because nothing about the format asks it to be. The
  planning agent hits the same field and does something different with it:
  `build_prompt()` (`agents/planning_agent/plan.py:199`) pastes `task.raw` plus
  the same `body` verbatim into its own prompt, on the stated belief that a
  paraphrase is exactly the context that gets lost — right for an agent
  spending ten minutes researching, and no help to a person opening a chat
  who wants to know in five seconds where this stands. A third consumer,
  `pa` grooming a task in conversation, does the same reading by hand a
  third way and writes nothing back either.

  What's missing is a middle step: a generated briefing — direction, what's
  done, what's still needed — read off the task's raw text, tags, bucket and
  project note the way `build_prompt()` already gathers them, but written to
  explain rather than pasted verbatim. Once it exists it has three
  consumers, not one: `newChat()`'s seed instead of raw `notes`, an addition
  to (or replacement for) the verbatim block in `build_prompt()`, and
  something `pa` can produce or refresh while grooming, so a task groomed
  today already carries its briefing when Tonight's batch or tomorrow's
  "New chat" reaches it.

  It is cached rather than generated on the click — "as soon as I hit New
  chat, that summary is ready" rules out a live model call in the critical
  path. It lives in a side file per dataset, `data/<dataset>/briefings.json`,
  keyed by slug and carrying the fingerprint that produced it: the same shape
  `attach-queue.json`, `canvas.json` and `sessions.json` already use, which
  keeps generated prose out of the file he hand-edits and out of the
  one-writer rule entirely. Staleness is `pick.fingerprint(task)`
  (`agents/planning_agent/pick.py:71`) against the stored one, the same hash
  `ledger[task.title]` (`plan.py:684-690`) already uses to know a plan has
  been overtaken.

  The planning agent writes it, but not as a by-product of planning, because it
  never sees most of the list: `eligible()` (`pick.py:82`) drops everything
  that is not an open `ai:full` task, so a pass riding along with the planners
  would brief a tenth of the board. It is a pass of its own, before the
  planning batch, with a skill of its own — one cheap call per task whose
  fingerprint has moved, over every open task regardless of its `ai:` tag,
  and nothing at all for the ones that haven't changed. That keeps it inside
  the machinery that already has a budget, a usage window and a lock, and it
  means a task edited today is briefed by morning rather than at the moment
  it is clicked.

- ~~**The five reserved column names are enforced by an error message rather
  than by a field you cannot type into, and deleting one is not blocked at
  all.**~~ **Done.** Both halves landed: a reserved row's
  `input[data-tiername]` renders `disabled` in `draw()`
  (`kanban/js/09-columns.js:179`) rather than accepting a rename it will only
  refuse, and `confirmDeleteTier()` (`:141`) now checks `RESERVED_TIERS` before
  offering a destination select. `TODO_TIER`/`DOING_TIER` joined the three
  named constants `rollRecurring()` and `ensureTier()` match against.

  What is built: `RESERVED_TIERS`
  (`kanban/js/02-state.js:293`) names Backlog, To do, Doing, Waiting review and
  Done, `TODO_TIER` and `DOING_TIER` joined the three constants that existed,
  and `rollRecurring()` (`kanban/js/04-tier-two-the-one-thing.js:197`) matches
  against them rather than typing `'Backlog'`/`'To do'` fresh. What is left is
  where the rule is enforced. `renameTier()` (`kanban/js/09-columns.js:79`)
  rejects a reserved rename with "the board depends on that exact name", but it
  rejects it on `onchange` (`:197-201`), so the input is freely typeable and a
  refused rename leaves the typed text sitting in the field while the column
  keeps its real name — the field then shows a name nothing on the board has.
  The rule belongs on the field instead: a reserved row's
  `input[data-tiername]` renders `disabled` in `draw()` (`:168`), with the
  reason as its `title`, so there is nothing to reject. And
  `confirmDeleteTier()` (`:136`) has no reserved check anywhere, so Doing can
  be deleted outright, which is the same failure the rename guard exists to
  prevent and a worse one — it needs the same guard, refusing before the
  confirm rather than offering a destination select for a column that must not
  go. Whichever of the five are real, renamable headings today are the ones
  this reaches; `DONE_COL` and `AI_COL` are already out of `tierOrder()` and so
  never draw a row at all.

  What the entry originally argued, kept because it is the reasoning: `WAIT_COL`, `BLOCKED_TIER` and `BACKLOG_TIER` (`kanban/js/02-state.js:258-269`)
  each carry a comment saying the same thing on purpose: "a renamed section
  simply stops matching and goes back to looking normal" — the column is
  matched by string, but a miss degrades quietly. `rollRecurring()`'s
  move-on-completion logic (`kanban/js/04-tier-two-the-one-thing.js:197`,
  added rolling a finished recurring task into Backlog or To do) doesn't
  follow that rule: it writes fresh `'Backlog'`/`'To do'` literals rather than
  reusing `BACKLOG_TIER`, and its target, `ensureTier()`
  (`kanban/js/04-tier-two-the-one-thing.js:286`), doesn't fail quietly on a
  miss at all — it creates a brand-new tier with that exact name. Rename "To
  do" in `todo.md` and this feature doesn't go quiet the way `BACKLOG_TIER`
  would; it spawns a second, empty "To do" column that nothing else
  recognises, sitting next to whatever the real column is now called.
  `renameParked()` (`kanban/js/04-tier-two-the-one-thing.js:270`) is the one
  place that already treats a name as truly load-bearing rather than
  cosmetic — it rewrites "Parked" to "Backlog" on sight rather than matching
  either. Corrected 8 Sep 2026: an internal key that actually survives a
  rename would need an identity stored per column that outlives its label —
  a marker in the file itself, changing the shared format both `todo.js` and
  `todo.py` read — which is a different, much bigger job than this entry
  first reached for. What was decided instead: Backlog, To do, Doing, Waiting
  review and Done stay ordinary headings matched by string, the same way
  `WAIT_COL`/`BLOCKED_TIER`/`BACKLOG_TIER` already are, and the Edit Columns
  editor refuses to rename any of the five, since code already depends on the
  literal text — the same protection `DONE_COL` and `AI_COL` already get by
  being kept out of `tierOrder()` entirely, extended to the three of these
  five that are real, renamable headings today. `rollRecurring()`'s literals
  and `ensureTier()`'s create-on-miss get named constants to match against —
  `TODO_TIER`, `DOING_TIER` alongside the existing three — rather than typing
  `'Backlog'`/`'To do'` fresh each time, so there is one spelling to get right
  rather than several that could drift apart. Any other tier a bucket adds
  stays freely renamable, exactly as today.

- ~~**Nothing the PA runs logs how long the sitting actually took, so there is
  no way to say where his time with it actually goes bucket by bucket.**~~
  **Done.** `agents/pa_agent/skills/pa/scripts/log_sitting.py` writes
  `data/<dataset>/pa-time.json`, an append-only log of `{session, skill,
  started, ended, buckets}` per sitting — the whole duration against every
  bucket touched, per the decision recorded below. `start`/`end` read the
  wall clock rather than the model, keyed off `CLAUDE_CODE_SESSION_ID`.

  What was missing before this: None
  of the nine `pa-*` skills (`agents/pa_agent/skills/`) record a start or end
  time for themselves anywhere — `pa-attach`'s own queue entry
  (`agents/pa_agent/skills/pa-attach/scripts/attach_session.py`, written from
  `SKILL.md:39`) carries a task title and a `cwd`, nothing about when the
  conversation began or how long it ran. The one place a timestamp already
  exists is `SessionStore` in `PACKAGES/ai_chat_engine/engine.py:103`, which
  stamps `started`/`updated` on a session — but only for conversations launched
  through the board's own Chats field, not the terminal sessions
  `pa-checkin`, `pa-checkout` and `pa-focus` actually run in day to day, which
  are never registered there at all. A task belongs to exactly one bucket, but a
  single sitting — a `pa-checkin` sweep, a `pa-checkout` pass through Doing —
  routinely touches several buckets in the same conversation, so a sitting's
  full duration logs against every bucket it touched, not a split. The write
  side follows the shape `attach-queue.json` and `notify-queue.json` already
  use — an append-only file per dataset, drained by something with a reason to
  read it — rather than inventing a new pattern.

- ~~**Every report the PA sends is rendered by hand, so the templates are
  instructions rather than code.**~~ **Done, 14 Sep 2026, together with the
  entry below** — built as one piece of work, since both needed the same
  gap closed: a Python reader for `done-archive.md`, which nothing had.

  `core/aggregate.py` is the one copy of the arithmetic that used to be two
  half-written ones: `today_view(tasks, today)` returns every field
  `references/templates.md` documents except the three marked below,
  `meeting_view(tasks, title, today)` is the named-meeting half for
  `meeting-prep`. `core/render.py` is the engine, `chevron` (now a real
  dependency — the first third-party one in this repo's Python, installed
  globally the way Jinja2 already was) plus two rules plain Mustache does
  not carry out on its own, both load-bearing for `references/templates.md`'s
  own promises: a heading whose block is empty is stripped from the
  *template source* before chevron ever sees it, since an empty
  `{{#x}}...{{/x}}` renders to nothing chevron will hand back, leaving no
  marker in the output to find the heading above by; and a placeholder with
  nothing to fill it drops its whole line, done by substituting a sentinel
  for every empty string in the context (recursively, so a row's own field
  gets it too) and dropping any rendered line still carrying one afterwards.
  Chevron's own HTML-escaping is undone on the way out, since these are
  plain-text reports, never HTML, and a title with a real `&` in it should
  read as one.

  All six templates — five in `pa-mobile/templates/`, one more each in
  `pa/templates/` and `pa-checkin/templates/`, eight files total — moved
  from the Handlebars-shaped `{{#each x}}`/`{{#none x}}` prose
  `references/templates.md` used to describe to real Mustache,
  `{{#x}}`/`{{^x}}`, closed by the field's own name rather than a generic
  tag. That doc now says so, with a worked "How a report actually gets
  rendered" example, and the stale `delegate`, "in rank: order" line is
  fixed — that list has sorted by impact against effort since 13 Sep 2026,
  not by the tag the planning agent's queue still reads.

  `todo.agenda_topics(task, previous=False)` is new in `core/todo.py`
  itself, on the reasoning the file's other note-block readers already
  follow: an Agenda block is part of the grammar, ported from
  `check_todo.py`'s own line-numbered `agenda_under()` rather than shared
  with it, since that one needs raw file lines for its findings and this
  needs `task.body`, which is a different shape to read the same block off.

  `checker_flags`, `slipped` and `context_dates` — templates.md's own
  "what the read turned up" fields, desk-only — are not built. `today_view()`
  returns each as `[]` rather than guessing, and the desk templates that ask
  for them (`pa-checkin`'s own `morning-brief`/`week-ahead`) render correctly
  with those sections simply absent, the same as any other empty field.
  Building the aggregation behind them is real, separate work — a `slipped`
  reader needs `Last updated` read back and compared to today, a
  `context_dates` one needs dates parsed out of free prose in `## Context` —
  and nothing here fakes either.

  `pa`, `pa-checkin` and `pa-mobile`'s `SKILL.md`s all point at
  `core/render.py` now rather than describing rendering as something to
  reason through by hand — Move 2/3 in `pa-checkin`, "How to report back"
  and "Reports rendered from a template" in `pa`, "Reporting from a
  template" and step 2 of the session shape in `pa-mobile`. What each skill
  still decides — which template fits what he asked, and for
  `change-report`, what the three change-reply fields actually say — is
  unchanged; only the mechanical trip from context to finished text moved
  out of the model's own reasoning and into code.

  `core/test_reports.py` covers the aggregation and the render engine —
  today's fields, the named-meeting view, the archive reader, the two rules
  Mustache does not have — against a small fixture with no JavaScript
  counterpart to keep in step, since neither module has one.
  `test_report()` in `test_planning_agent.py` covers the piece below. All
  suites pass, `core/test_todo.py`/`.mjs` included, since `agenda_topics()`
  landed in shared ground. Checked for real: `render.render()` against the
  live list's own `morning-brief.md`, `week-ahead.md` and `meeting-prep.md`
  produces plausible, correctly-truncated output; `pa`'s own change-report
  render drops the `Needs you` heading and the pending-count line exactly as
  documented, with nothing left standing where they were.

  The original entry follows.

  **Every report the PA sends is rendered by hand, so the templates are
  instructions rather than code.**
  `agents/pa_agent/skills/pa-mobile/templates/` holds five report shapes and
  `agents/pa_agent/skills/pa/references/templates.md` documents around thirty
  fields and thirteen lists to fill them with, but nothing executes any of it.
  The model reads `todo.md`, works out for itself which tasks are overdue,
  which fall inside the week, how many days old the headline is and which
  recurring meetings land tomorrow, then types the report out applying the
  file's own conventions: a placeholder with nothing to fill it drops its line,
  a heading above an empty block disappears with it, and `lines:` is a hard
  ceiling that ends in `+N more`. Those conventions hold only as well as they
  are followed, which is how the same brief comes out in a different shape two
  mornings running, and why the ceiling is the first thing to go. A
  `core/render.py` taking a template name, parsing through `core/todo.py` and
  printing finished text would settle it, and most of the arithmetic exists
  already: `effective_due` resolves dates including recurring ones,
  `occurrence_after` finds the next instance of a standing meeting, and
  `is_blocked`, `unscored`, `priority_score` and the working calendar are all
  there. What is missing is the aggregation on top, the code that turns parsed
  tasks into `overdue`, `due_this_week`, `quick_wins` and the rest, and it is
  already written twice in partial form, in `check_overdue`
  (`agents/pa_agent/skills/pa/scripts/check_todo.py:638`) and in `pick.py`'s
  headline-first ranking (`agents/planning_agent/pick.py:242`), agreeing with each
  other by hand rather than by sharing code.

  It goes in `core/`, beside `todo.py`, with fixtures of its own the way the
  format has: both callers are equals, and `pick.py` is the planning agent's, so
  filing the aggregation under `agents/pa_agent/` would have one agent
  importing out of another's folder. It does not breach the rule that the
  format lives in exactly two places — that rule is about parsing and
  serialising, which is `todo.js` and `todo.py`, and an aggregation with no
  JavaScript counterpart adds no third copy of anything.

  The engine is `chevron`, a small Mustache. The templates are mostly literal
  text with a handful of loops, and Mustache keeps them readable as the
  plain-text shapes they are, where Jinja2 — already installed at 3.1.3 —
  would leave them reading like code. It is not free either way: the section
  tags are Handlebars, not Mustache, so `{{#each overdue}}` becomes
  `{{#overdue}}` and `{{#none overdue}}` becomes `{{^overdue}}` across the six
  files, which is a find-and-replace rather than a rewrite.

- ~~**Quick wins wants a due-date order as well as its grouped/priority one, and
  Delegate to Claude goes back to an automatic sort.**~~ **Done, 13 Sep 2026.**
  `quickSection()` grew a `.sortbtn` in its head (`quickSortBtnHTML()`,
  `kanban/js/10-reference-sections.js`), keyed by its own `QUICK_SORT_KEY`
  rather than the board's `state.sort`. Grouped/priority stays the default;
  the due-date mode collapses the four groups into one flat, capped list,
  undated at the bottom, wired through the same delegated `#lists` click
  listener as the quick-dismiss and restore buttons (`kanban/js/25-archiving.js`).
  `delegateSection()` dropped the manual drag-to-reorder entirely —
  `wireDelegateReorder()`, `applyDelegateOrder()`, `setRank()` and the
  `.refnum[draggable]` CSS are all gone — and now sorts every `ai:full` task by
  `priorityScore()`, the same score every other Overview section already ranks
  by. `.refnum` shows the row's position in that order rather than the stored
  `rank:`, which stays on the task for the planning agent's own queue. Checked
  live against the real board in a locked tab: Delegate's order matched an
  independent `priorityScore()` recomputation exactly, and the Quick wins
  toggle re-rendered correctly both ways. Neither section has a suite of its
  own — Overview is outside `kanban/test_*.mjs`'s coverage entirely — so this
  rests on that manual check rather than an automated one.

  Below is what the entry originally argued, kept for the reasoning:

  `quickSection()`
  (`kanban/js/10-reference-sections.js:399`) groups before it sorts today —
  meetings with an agenda first by nearest date, then messages, then S-effort
  tasks, `byPriority()` ranking inside each. Decided, 13 Sep 2026: rather than
  replacing that with a flat due-date list, it becomes a second order he can
  switch to, the same toggle shape `sortMode()`/`setSortMode()`
  (`kanban/js/03-tier-one-impact-effort.js:22`) already gives the board's own
  columns — grouped/priority stays the default, due-date-first (undated at the
  bottom) is the alternative, and the groups collapse into one flat list only
  in that second mode. What is in the column at all is untouched, since those
  filters are about eligibility rather than order — `ai:full` belongs to
  Delegate, Backlog is parked on purpose, and a task waiting on another or on
  a `start:` date still counts in the held tallies rather than appearing.

  Delegate to Claude gained manual drag-to-reorder on `rank:` on 13 Sep 2026
  (this file, above). Decided the same day, after a re-read: drop it again in
  favour of the automatic impact-against-effort score this entry originally
  asked for (`EFFORT_N`, `core/todo.js:565`) — `delegateSection()` (`:577`)
  sorts by that score rather than by `rank:`. The tag stays, since the
  planning agent's queue orders by it, but `.refnum` beside each card shows
  the row's position rather than the stored rank, since the two no longer
  agree. The drag grip built for the manual order comes back out.

- ~~**`implementing-agent` is not to run overnight. What the night owes him is a
  report that agreed plans are waiting.**~~ **Done, 13 Sep 2026.** Raised
  6 Sep 2026 as a way to run it unattended, and settled the other way: it
  only ever runs from `pa-do`, inside a session he is sitting in, because
  being able to stop and ask is what makes it safe to hold write tools at
  all, and an unattended run is that design inverted. Not re-proposed.

  The reporting half is built. The terminology moved under this entry —
  `status: agreed` became `state: accepted` on a plan, and the actual queue
  that grows quietly is runs sitting `state: backlog` in Execution, minted by
  `stream.py --sync` and untouched until `pa-do` — so
  `count_backlog_runs()` (`agents/planning_agent/plan.py`) counts those rather
  than plans, reading frontmatter the same shallow way `plan_meta()` does.
  `announce()` now fires on that count alone, even on a night that planned
  nothing — the one gap this entry was raised for, since the old
  `if not written: return` made a quiet planning night silent regardless of
  what was waiting in Execution — and the notification's `view` points at
  Execution rather than Plans when that is the only news.

  **Reopened 13 Sep 2026** with the fence it was settled without: see the
  entry at the top of this section.
