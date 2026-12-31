# Board improvements

The list of what is still wrong with this app and what should be built next. It
holds the state of the tool, not the work: no names, no private data, no paths on
anyone's machine, and no open security problem, since this repo is public. A
security problem goes to the owner directly.

Read it before diagnosing anything here. If a problem is already written down,
what is wanted is progress on the fix, not another report of the symptom. When
something lands, take its entry out. Line numbers are from the day an entry was
written and may have moved.

Split below into Small (a sitting change, no new data model or view) and Big
(needs a decision, a new tag, or a new piece of the board before it can be built).

## Small

- ~~**The bucket agent writes in British English whatever the owner's profile says, so the owner's plans and reports come out in the spelling he dropped on 22 Nov 2026.** `WRITING.md` says spelling is the owner's own, set in the profile, and `agents/pa_agent/profile.example.md:31` already has a `Spelling:` line under `## Writing`. Nothing reads it: the tone sections in `agents/bucket-agent/bucket-agent.md:66` and `agents/bucket-agent/PLAN-BRIEF.md:261` say "British English" in their own text, and `RULES` in `agents/bucket-agent/report.py:55` puts it into every report prompt it formats at `:167`. `core/owner_profile.py` already reads the profile for every Python caller, through `section_texts()` at `:281` and the `- Key: value` readers such as `workspace_folder()` at `:230`. The fix is a small `spelling()` reader there, used by `report.py` to fill `RULES`, and the two Markdown files pointing at the profile's Writing section instead of naming a spelling. The test fixture at `agents/bucket-agent/test_bucket_agent.py:86` uses "British English" only as sample bucket-brief text, so it can stay.~~
  ~~Build: Sonnet. Id `bucket-spelling-from-profile`.~~
  ~~Files: `core/owner_profile.py`, `agents/bucket-agent/report.py`, `agents/bucket-agent/bucket-agent.md`, `agents/bucket-agent/PLAN-BRIEF.md`.~~
  ~~Tests: `python3 agents/bucket-agent/test_bucket_agent.py`.~~
  ~~Open: what to write when the profile has no spelling set? Default: leave the spelling clause out of the prompt rather than fall back to a named variety. Done 30 Dec 2026, branch vibe-bench-dec30 (landed 18 Dec 2026 in 32ad73f: spelling() reader in core/owner_profile.py, report.py's rules() appends the Spelling clause only when set, both Markdown files point at the profile's Writing section; this commit strikes the entry).~~

- ~~**The assistant on the board is called "PA", and it is to be called Julia.** The name is on screen in `AGENT_CARDS` (`kanban/js/02-state.js:450`), the Agents page (`kanban/js/27-agents.js:74`, which finds the card by the name `'PA'`), the chat title "The board · PA", the status line, toast and "Apply the PA's changes?" modal in `kanban/js/10-reference-sections.js` (lines 947, 1182, 1631 to 1640), two settings hints in `kanban/js/29-settings.js:69` and the prompt's aria-label in `kanban/ui/FocusPrompt.tsx:104`. Only what a person reads changes: `board-pa`, `pa-changes`, `pa_save.py`, `agents/pa_agent` and the `/pa` skills are keys and paths that saved chats, the server and other repos depend on.~~
  ~~Build: Sonnet. Id `pa-named-julia`.~~
  ~~Files: `kanban/js/02-state.js`, `kanban/js/27-agents.js`, `kanban/js/10-reference-sections.js`, `kanban/js/29-settings.js`, `kanban/ui/FocusPrompt.tsx`.~~
  ~~Tests: `npm run check && npm test && npm run build`, `node kanban/test_agents.mjs`, `node kanban/test_board.mjs`.~~
  ~~Open: do the internal names change too? Default: no. Does the README say Julia? Default: yes, where it describes what is on screen. Is the local board's PA Julia as well as the shared one? Default: yes, one name everywhere. Done 30 Dec 2026, branch vibe-bench-dec30 (on-screen rename landed 18 Dec 2026 in 32ad73f; this commit finishes the chat preface string and strikes the entry).~~

- ~~**The Meeting agenda cards in the drawer cut off long agendas and cannot be resized.** `.sugg .msg{max-height:116px; overflow-y:auto}` at `kanban/board.css:2760` caps every suggestion card in the drawer side panel at 116px, and `agendaHTML()` (`kanban/js/11-chat-cards.js:285`), called from `agendaSection()` (`kanban/js/19-drawer.js:1096`), puts the dated agenda inside one of them. A weekly meeting agenda with nested topics shows about four lines and scrolls. Adding `resize:vertical` to that rule lets a card be dragged taller, but the same rule covers the message and prompt cards, and a resized height is lost on every re-render of the drawer. The small version resizes every card in the panel; keeping a chosen height per card needs somewhere to store it. Logged 30 Nov 2026 from a screenshot of the 30 Nov agenda.~~
  ~~Build: Sonnet. Id `resizable-agenda-cards`. With `editable-agendas`.~~
  ~~Files: `kanban/board.css`.~~
  ~~Tests: `scripts/test-board.sh --all`.~~
  ~~Open: should only the agenda cards resize, or every suggestion card? Default: only agenda cards, with `.sugg .msg.agenda` as the selector. Open: should a dragged height survive a re-render? Default: no, it resets when the drawer redraws. Already built on origin/main (every .sugg .msg card resizes from 116px, agenda cards from 168px); 7aa208f scoped it to agenda cards only and was reverted. Done 30 Dec 2026, branch vibe-bench-dec30.~~

- ~~**The board can be pinch-zoomed and double-tap-zoomed on a phone, which breaks the layout.** The viewport tag at `kanban/index.html:5` is `width=device-width, initial-scale=1, viewport-fit=cover`, with no scale limit, so the browser is free to zoom the whole page. Adding `maximum-scale=1, user-scalable=no` to that tag blocks it on Android and in most browsers, and `touch-action: manipulation` on `body` in `kanban/board.css` stops the double-tap zoom. iOS Safari ignores `user-scalable=no` for pinch, so blocking that there would take a `gesturestart` listener calling `preventDefault()` in a file under `kanban/js/`. Blocking zoom also takes away a way for low-vision users to read the board, which is worth a decision before it ships. Logged 30 Nov 2026, same change as Binder's `block-mobile-zoom`.~~
  ~~Build: Sonnet. Id `block-mobile-zoom`.~~
  ~~Files: `kanban/index.html`, `kanban/board.css`.~~
  ~~Tests: `scripts/test-board.sh --all`.~~
  ~~Open: block pinch on iOS with a script too? Default: no, meta tag and `touch-action` only. Keep the Bench and Binder tags identical? Default: yes. Done 30 Dec 2026, branch vibe-bench-dec30 (code landed 18 Dec 2026 in 31ccffe; this commit strikes the entry).~~

- ~~**The drawer of a read-only backup preview shows a Delete task button.** `#drawer.readonly #del{display:none}` at `kanban/board.css:1794` loses to the button's own display class, the same clash that showed Delete on a draft until `#drawer.drafting #del { display: none; }` at `kanban/ui/theme/overview-looks.css:144` was added. QA loaded a backup through `loadBackupPreview()` (`kanban/js/16-backup-preview.js:16`) and `#del` computed to `display:flex` with a box. The same fix, a rule next to the drafting one, covers it, with a check in `test_backups.mjs`.~~
  ~~Build: Sonnet. Id `backup-preview-no-delete`.~~
  ~~Files: `kanban/ui/theme/overview-looks.css`, `kanban/test_backups.mjs`.~~
  ~~Tests: `scripts/test-board.sh test_backups.mjs test_add_draft.mjs`.~~
  ~~Open: none. Done 30 Dec 2026, branch vibe-bench-dec30.~~

- ~~**Dragging the right end of a timeline bar puts the due date one day later than where it was dropped.** On `origin/main` (5dd0cd6), a bar's right edge is drawn at the end of its due day, so the handle sits one day past `origDue`. The `due` branch of `tlMarkPointerDown()` (`kanban/js/18-timeline.js:548`) sets `newDue` to `day`, the rounded pointer position (`:537`), so a small drag already adds a day. Moving the end by the distance dragged, `origDue + day - beginDay`, as the `move` branch does with `delta`, would fix it. The same branch serves the right handle on a diamond with only a start date, where `origDue` is empty and needs its own case. Older than the timeline start fix of 27 Dec 2026.~~
  ~~Build: Opus. With `timeline-overdue-start`. Id `timeline-right-end-day`.~~
  ~~Files: `kanban/js/18-timeline.js`, `kanban/test_timeline.mjs`.~~
  ~~Tests: `scripts/test-board.sh test_timeline.mjs test_timeline_reorder.mjs`.~~
  ~~Open: none. Done 30 Dec 2026, branch vibe-bench-dec30.~~

- ~~**A task that is months overdue pulls the timeline's start back to its due date, and today can end up off screen.** On `origin/main` (5dd0cd6), `timelineScale()` (`kanban/js/18-timeline.js:117`) opens two weeks before today, but `reach()` moves the start to three days before any mark that ended earlier, so that no task disappears. `openTimelineAtToday()` (`:741`) scrolls to today only when the start was not moved. The start could stay at two weeks, with an older overdue task shown as a mark at the left edge that keeps its real date in its label.~~
  ~~Build: Opus. With `timeline-right-end-day`. Id `timeline-overdue-start`.~~
  ~~Files: `kanban/js/18-timeline.js`, `kanban/ui/TimelineBody.tsx`, `kanban/board.css`, `kanban/test_timeline.mjs`.~~
  ~~Tests: `scripts/test-board.sh test_timeline.mjs test_timeline_reorder.mjs`.~~
  ~~Open: hold the start at two weeks, or keep the long range and scroll to today? Default: hold the start and mark older tasks at the left edge. Done 30 Dec 2026, branch vibe-bench-dec30.~~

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

- **A drop can leave the card where it was, and a drop with a single `dragover` is the case that showed it.** In QA's real-mouse runs on the All view, a card from another bucket dropped on Done with one `dragover` did not move twice in about 40 runs (once the ghost sat at the end of Done, once no ghost showed) and was never saved anywhere else; the same drop passed 9 of 9 on its own. Both failures came right after a page reload and a data restore, with the `dragover` sent 80 ms before the drop, so the test's own timing is the likelier cause. It is unproven, so it needs a run of the same drop with a longer settle before it counts as a Bench or Tenon fault. The drag code is `useCardDrag` in `kanban/ui/BoardView.tsx` and `dropTask()` in `kanban/js/18-timeline.js`.
  Build: Opus. Id `single-dragover-drop-no-move`.
  Files: `kanban/ui/BoardView.tsx`, `kanban/js/18-timeline.js`, `kanban/test_board.mjs`.
  Tests: `scripts/test-board.sh test_board.mjs`.
  Open: none.

- **The Tenon gaps Bench worked around, to hand to Tenon.** The plan reader keeps a CSS `resize: both` (`.boardmodal--resizable` in `kanban/board.css`) because Tenon's `Modal` has no resizable option, and the box is centered by a translate, so the handle moves at half speed. The drawer's `FormFieldLabel` is larger than Bench's small labels (Impact, Column) and "Due time" is bolder than "Can start" and "Due". Unchosen segments in the bucket strip have no hover change in the OFFDESK themes. Bench patches none of these; each is a Tenon change.
  Build: Sonnet. Id `tenon-gaps-modal-labels-hover`.
  Files: `kanban/board.css`, `kanban/ui/BoardModal.tsx`, `kanban/ui/DrawerFields.tsx`.
  Tests: `scripts/test-board.sh test_drawer_fields.mjs test_settings.mjs`.
  Open: none.

- **The board's browser tests check exact colors, pixel sizes and effect timing, and fail on details nobody would notice.** Release PR 38 (27 Dec 2026) failed three GitHub runs on one check in `kanban/test_focus_prompt.mjs:359`, which compared a card's outline with an exact green: a Mac in dark mode and GitHub's light theme resolve it to different shades. Calls to `getComputedStyle`, `offsetWidth`, `offsetHeight` and `getBoundingClientRect` run 39 deep in `kanban/test_board.mjs`, 30 in `test_overview.mjs`, 28 in `test_focus_prompt.mjs` and 25 in `test_phone.mjs`, and seven checks compare against a literal `rgb(...)`. Each such check should test behavior and presence (marked, shown, saved, in the right place) and drop exact colors, pixel widths, shadows and animation timing, keeping only the size checks that guard a layout that broke before (the 390px phone width).
  Build: Opus. Id `loosen-visual-tests`.
  Files: `kanban/test_board.mjs`, `kanban/test_overview.mjs`, `kanban/test_focus_prompt.mjs`, `kanban/test_phone.mjs`, `kanban/test_timeline.mjs`, `kanban/test_drawer_fields.mjs`.
  Tests: the board suites in Chrome, as GitHub's workflow runs them.
  Open: delete the loosened checks or rewrite them? Default: rewrite each to a presence check, delete only where presence is already checked elsewhere.

- **A meeting card can show a "last time" agenda that is weeks old.** The roll in `kanban/js/04-tier-two-the-one-thing.js:236` only replaces `Previous agenda` when the card was ticked and has an agenda, so a weekly left unticked for a month still shows the agenda from before it. On every roll, any `Previous agenda` older than the occurrence just passed is cut from the card and filed to `agenda-history.md`. A ticked week then shows last week's agenda, and an unticked week shows only the current one, carried topics included, with no "last time" card. The wording about `Previous agenda` in `CONVENTIONS.md` and `README.md` changes with it.
  Build: Sonnet. Id `stale-previous-agenda`.
  Files: `kanban/js/04-tier-two-the-one-thing.js`, `kanban/test_recurring_roll.mjs`, `CONVENTIONS.md`, `README.md`.
  Tests: `scripts/test-board.sh test_recurring_roll.mjs`.
  Open: none.

- **The 52 `test_*.mjs` and `test_*.py` files in `kanban/` sit among the source, so the folder is hard to scan.** Thirty-six of the `.mjs` suites import `./test_browser.mjs`, and the Python ones find `server.py` and its siblings through `__file__` (fifteen use it), so a move to `kanban/tests/` means rewriting those imports and paths to `../` and nothing else in the files. `scripts/test-board.sh` globs `kanban/test_*.mjs` for `--all`, and `.github/workflows/deploy.yml` and `package.json` name test paths too. `CLAUDE.md` and `README.md` each name one `kanban/test_` path (`CLAUDE.md` also cites `test_board.mjs` and `kanban/ui/test_primitives.mjs` for markup parity). `core/`, `agents/`, `companion/` and `scripts/` stay as they are, because `core/test_todo.py` and `core/test_todo.mjs` check the two copies of the same rules and belong beside `todo.py` and `todo.js`.
  Build: Sonnet. Id `kanban-tests-folder`.
  Files: `kanban/test_*.mjs`, `kanban/test_*.py`, `scripts/test-board.sh`, `.github/workflows/deploy.yml`, `CLAUDE.md`, `README.md`.
  Tests: `scripts/test-board.sh --all`, then the `kanban/` Python suites by hand (`python3 kanban/tests/test_<name>.py`).
  Open: does `kanban/ui/test_primitives.mjs` move too? Default: no, it stays beside the UI it checks, since `npm test` runs it.

- **The Agents page is not used and two of its checks fail, so it is hollowed out instead of repaired.** The check at `kanban/test_settings.mjs:194`, "Agents holds Token Session and the clock card as panels", looks for `#usageOut` inside `#refSpendRoot` and `#schedOut` inside `#refSchedRoot` on `#agentsPage`; the Spending and Schedules sections in `kanban/js/27-agents.js:80-83` still carry both roots, but neither id is drawn into them any more. The second is `agentSwitch()` at `kanban/test_settings.mjs:373`, which reads `#agentsPage [data-board-agents]` after `openAgentsTab()` (line 408) and gets null, and that one crashes the suite so nothing after it runs. The page is meant to hold something else in future, so nothing is repaired: the stale checks and the sections nobody draws are removed, the empty page and its tab stay, and the suite runs through again (`scripts/test-board.sh test_settings.mjs` gave 110 ok, 2 failed on main). `kanban/js/28-agent-runs.js` and the agent switch in `kanban/js/29-settings.js` are read by other parts of the board, so the build checks who reads each piece before it deletes it. Found 16 Nov 2026 during `memory-default-custom`, hollow-out decided 17 Dec 2026.
  Build: Sonnet. Id `agents-page-tests`.
  Files: `kanban/test_settings.mjs`, `kanban/js/27-agents.js`, `kanban/js/29-settings.js`.
  Tests: `npm run build && scripts/test-board.sh test_settings.mjs`, then `scripts/test-board.sh --all`.
  Open: does the Agents tab itself stay? Default: yes, empty, since the space is kept for something else.

- **A chat retried with the Retry button finishes in silence, with no chime and no notification.** `retry()` in `../PACKAGES/ai_chat_engine/src/controller.ts:561` calls `startRun()` directly and never fires the `onSend` hook that `send()` fires at `:535`. The board's chat window (`makeChatWin()` in `kanban/js/10-reference-sections.js`) sets `wasRunning` and `lastTitle` only from `onSend`, so a retried run is never seen starting, its end plays nothing, and the notification title stays on the previous ask. Found by QA on branch `chime-notify`, and it was already so before that branch. The fix is in the engine: have `retry()` call `onSend` with the retried turn (or add an `onRunStart` hook both paths call), then rebuild the engine's `dist/`, and add a retry case to the chime check in `kanban/test_chats.mjs`.
  Build: Opus. Id `retry-chime`.
  Files: `../PACKAGES/ai_chat_engine/src/controller.ts`, `kanban/js/10-reference-sections.js`, `kanban/test_chats.mjs`.
  Tests: `npm test` in `../PACKAGES/ai_chat_engine`; `scripts/test-board.sh test_chats.mjs` in bench.
  Open: reuse `onSend` or add a new hook? Default: reuse `onSend`, since the board already treats it as "a run is starting".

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

- **The timeline shades weekends and shows no public holidays, though the server already knows them.** `timelineScaleModel()` (`kanban/js/18-timeline.js`) sends `weekends` from `tlWeekends()` and nothing else, and `kanban/ui/TimelineBody.tsx` draws each as a `.tlweekend` band. `holidays()` (`core/holidays.py`) already returns `{date: name}` for a country and region, and `board_holiday_regions()` (`core/owner_profile.py:198`) picks the calendar from the board owner's profile, but `kanban/server.py` only hands the page the country and region lists for Settings, never the dates. It needs the dates for the years on the scale sent to the page and drawn as one-day bands with the holiday's name, and a redraw when the country changes in `kanban/js/29-settings.js`.
  Build: Opus. Id `timeline-public-holidays`.
  Files: `kanban/server.py`, `kanban/js/18-timeline.js`, `kanban/js/29-settings.js`, `kanban/ui/TimelineBody.tsx`, `kanban/board.css`.
  Tests: `scripts/test-board.sh --all`, `node kanban/test_timeline.mjs`.
  Open: is the country the one on the account, or one set in the general board settings? Default: the general board settings, falling back to the board owner's account country when none is set there.

- **A meeting agenda can be read and copied in the drawer and not edited there.** `agendaHTML()` (`kanban/js/11-chat-cards.js:285`) draws the topics as a static list with a Copy button, and `splitDrawnNotes()` (`kanban/js/19-drawer.js`) holds the `- Agenda:` block out of the Description field, so changing a topic means asking the PA or editing `todo.md` by hand. Editing means adding, rewriting, removing and reordering topics and their context lines in `agendaSection()` (`19-drawer.js:1096`), and writing them back in the shape `readBlockNote()` (`kanban/js/10-reference-sections.js`) reads, which `agenda_topics()` (`core/todo.py:759`) has to keep agreeing with. It also has to work on a meeting with no agenda yet, where the section says only "None yet.".
  Build: Opus. Id `editable-agendas`.
  Files: `kanban/js/19-drawer.js`, `kanban/js/10-reference-sections.js`, `kanban/js/11-chat-cards.js`, `kanban/board.css`.
  Tests: `scripts/test-board.sh --all`.
  Open: one text box holding the indented list, or a field per topic? Default: one text box, two spaces for a context line, saved on blur like the Description.
  Open: is last cycle's agenda editable too? Default: no, it stays read-only.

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

- **Banners only reach the Mac that runs the poster, so a remote bench could not notify anyone and the local one stays silent unless `poster.py` is started by hand.** Every banner ends in `make_post()` at `../PACKAGES/notify/poster.py:144`, which shells out to `terminal-notifier`; the board's minute tick hands the same post function to `run_tick()` at `core/notify_due.py:385`, started from `kanban/server.py:4420`, and agents' lines arrive through `queue()` at `../PACKAGES/notify/notify.py:114`. Web push would add a second post function beside it: the board asks for permission once, a service worker registers the browser with the server, the server saves each device's subscription and signs sends with a VAPID key pair, and a library such as `pywebpush` delivers them. That works with the tab closed while the browser runs, on a phone only once the page is added to the home screen, and over HTTPS, which `localhost` counts as. The 08:30 to 20:00 window, the three-a-minute cap and the `task` and `view` deep links in `board_url()` carry over unchanged, since they sit in the drainers and not in the post step. Subscriptions are per browser, so they need a home in `data/<board>/` and a way to revoke one.
  Build: Opus. Id `web-push-banners`.
  Files: `core/notify_due.py`, `kanban/server.py`, `../PACKAGES/notify/poster.py`, `../PACKAGES/notify/notify.py`.
  Tests: `python3 core/test_notify_due.py`, `python3 ../PACKAGES/notify/test_notify.py`.
  Open: keep `terminal-notifier` as well on the Mac? Default: yes, so a closed browser still banners. Where do subscriptions live on the server? Default: `data/<board>/push-subscriptions.json`, one entry per device.

- **The board is still 34 plain JS files in `kanban/js/`, with a React layer growing beside them in `kanban/ui/`, when Binder's Pipeline page is already React and TypeScript on Tenon.** The largest is `kanban/js/19-drawer.js` at 128K, and `kanban/js/18-timeline.js` at 62K, both writing straight into the DOM while `kanban/ui/` (24 files) draws the parts already moved, such as `kanban/ui/DrawerPanel.tsx` and `kanban/ui/TimelineBody.tsx`. Binder's Columns view on branch `feature/pipeline-columns` (commit e52479b) is the reference shape: Tenon components first, CSS that reads tokens only, one data client, and logic in small files, with its drag between stages in `web/src/lib/useColumnDrag.ts` in the public `offdesk-io/binder` repo. Moving the board over would mean one view at a time, starting with the Columns view in `kanban/js/09-columns.js`, so each view lands as a React component and the plain JS for it goes. The drag logic is meant to move into Tenon as a hook for moving items between columns, which means Tenon's `bindReorder` (already used for the drag/drop reorder move) would need a column-to-column sibling first. Nothing here is built yet, and the order of views and the Tenon version to pin are decisions for the owner.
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

- **The overview's sections can only be seen inside Bench, so a host shell like OFFDESK OS has to re-read `todo.md` and draw its own copies of them.** The OFFDESK OS demo shows "Due today", "In Doing" and "Waiting on you" cards on its launch pad by parsing the active list read-only through `core/todo.py` in its own `serve.py`, a stand-in that drifts the moment Bench changes what those sections mean. The overview is drawn by `renderSections('overview')` in `kanban/js/18-timeline.js:711`, with its section props built in `reportsColumnProps()` (`kanban/js/12-reports.js:26`) and the React half in `kanban/ui/ReportsColumns.tsx`, all of it tied to the full board page and `state.doc`. Publishing them as widgets means a small read-only route per section (or one route with a section name) that renders without the board's chrome or autosave, plus a JSON endpoint for hosts that draw their own, with framing and cross-origin access allowed only for the OS's origin. It is the first piece of Bench becoming an app inside OFFDESK OS rather than a page the OS frames whole.
  Build: Opus. Id `overview-widgets`.
  Files: `kanban/server.py`, `kanban/js/18-timeline.js`, `kanban/js/12-reports.js`, `kanban/ui/ReportsColumns.tsx`.
  Tests: `scripts/test-board.sh test_overview.mjs test_reports.mjs`, `python3 kanban/test_board_access.py`.
  Open: an embeddable page per section, or JSON only? Default: both, with the page reusing the overview's own components so the OS shows Bench's real drawing.

- **Handing a task to an agent happens the moment it is picked, with no word on what was done or when the agent will start, and the card moves to Doing before any work has begun.** `handOver()` in `kanban/js/04-tier-two-the-one-thing.js:508` lays out the four sub-tasks and moves the card from To do or Backlog to Doing in the same call, and the drawer's Delegate to (`kanban/js/19-drawer.js:54`) calls it on change with no toast. A toast would say who it went to and the hour of that agent's next run, with Undo. A task with nothing under its title would be asked for one line of brief at that moment, since the Plan sub-task already shows "Nothing written on the task beyond its title". The card would stay in its column with its queued line until the agent's run starts, and move to Doing then, which changes the rule in `CLAUDE.md` and the README that a handover moves the card. From the UX review of 9 Nov 2026.
  Build: Opus. Id `handover-feedback`. After `agent-setup-truthful`.
  Files: `kanban/js/04-tier-two-the-one-thing.js`, `kanban/js/19-drawer.js`, `kanban/js/28-agent-runs.js`.
  Tests: `scripts/test-board.sh test_one_board.mjs test_agent_runs.mjs test_drawer_fields.mjs`.
  Open: who moves the card to Doing when the run starts, given agents never write `todo.md`? Default: the board, when it drains the tick queue or reads a running record in `agent-runs.json`.

- **Agent setup ends on "Your agent is set up" and the card says "queued for tonight" when nothing is scheduled to run.** `agentSetupDone()` in `kanban/js/27-agents.js:349` shows the success sheet after writing the bucket's brief, without reading the schedule: on a fresh list the Agents tab then shows the list's switch off and "Not installed · run python3 -m agents_engine.wake install". `agentRunStatus()` in `kanban/js/28-agent-runs.js:113` writes "queued for tonight" for any open Plan sub-task with no run record, whatever the schedule says. The last wizard step would switch the list on and show the agent's hours, offer a button that installs the wake when it is missing, and say "One step left" until a run can fire. A card whose agent is off would say so and link to Agents, and the sheet would offer to plan one task now. From the UX review of 9 Nov 2026. Seen on a throwaway data folder, so check first what a normal install that answered yes in `scripts/install.sh` shows.
  Build: Opus. Id `agent-setup-truthful`. Unblocks `handover-feedback`.
  Files: `kanban/js/27-agents.js`, `kanban/js/28-agent-runs.js`, `kanban/server.py`.
  Tests: `scripts/test-board.sh test_agents.mjs test_agent_runs.mjs`.
  Open: may the board's server run the wake install itself? Default: no, the button copies the command and the sheet waits until the wake answers, since installing a launchd job from a web page is a step the owner should see.
