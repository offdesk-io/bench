'use strict';

/* =========================================================================
   2. State
   ========================================================================= */

/* The board was once called todo-board, and every preference it
   keeps in localStorage was filed under that prefix. Copy each across to the
   Bench name the first time it loads, so nothing saved is lost. The old keys
   are left where they are, so going back costs nothing. */
(function migrateStorageKeys(){
  try {
    Object.keys(localStorage).forEach(k => {
      if (k.indexOf('todo-board-') !== 0) return;
      const next = 'bench-' + k.slice('todo-board-'.length);
      if (localStorage.getItem(next) === null) localStorage.setItem(next, localStorage.getItem(k));
    });
  } catch (e) {}
})();

const state = {
  doc: null,
  /* The Jira boards read from data/jira.json, or null when there is no such
     file. Null is a normal state, not an error: no file, no buttons. */
  jira: null,
  /* True once /datasets.json has answered at least once. An older server
     with no such route leaves this false forever and the dropdown hidden —
     the board works exactly as it did before data sets existed. */
  datasets: false,
  /* {email, name, teams} on the shared board, from /whoami; null on the Mac
     board, where nobody signs in. See loadWhoami() in 21-datasets.js. */
  who: null,
  /* A name for each email the list's activity log has seen, from
     /activity.json (loadActivity() in 21-datasets.js), so `created-by:` and
     `edited-by:` show as people rather than addresses. */
  authorNames: {},
  /* Who on this board a task can be given to, [{email, name}], from
     /board-people.json (loadBoardPeople() in 21-datasets.js). Signed in only;
     empty on the Mac, where Delegate to offers what it always has. */
  boardPeople: [],
  /* Everything about the Claude chat engine — the CLI's status, which
     sessions sit under which task, any run in flight, the modal itself —
     lives inside the `chat` object from ai_chat_engine's window rather
     than here. Nothing of it is written to the file or survives a reload. */
  originalText: '',
  fileName: 'todo.md',
  dirty: false,
  /* True when the only thing standing between this tab and the file is a tidy-up
     the board did to itself on load — dating finished tasks, renaming Parked.
     Nothing of the owner's is at stake, so the watcher treats it as clean and reloads
     rather than asking. The tidy-up runs again on the way back in. */
  migratedOnly: false,
  /* Which bucket tabs are toggled on — empty means every bucket. Several can
     be on at once; see shownBuckets(). */
  bucketFilter: new Set(),
  /* name -> chosen swatch, one per dataset — see bucketColor() below and
     loadBucketColors() in 08-buckets.js. Lives in its own small file rather
     than in todo.md: a colour is a preference about looking at the list, not
     a fact the list itself needs to carry, and todo.md has exactly one writer
     already. */
  bucketColors: {},
  /* name -> the ordered list of themes declared for that bucket — the
     sub-organisation inside a bucket, `[theme:: ]` on the task line — loaded
     from bucket-themes.json alongside the document. See loadBucketThemes() and
     the Themes field in openBucketEditor(), both in 08-buckets.js. Same
     reasoning as bucketColors: a value declared once per bucket rather than
     typed per task, and todo.md has exactly one writer already. */
  bucketThemes: {},
  /* Which theme pills are toggled on, under the bucket strip — see
     renderThemeTabs() in 07-render-board.js. Only meaningful, and only ever
     populated, while exactly one bucket is filtered; several can be on at
     once, the same shape as bucketFilter above. */
  themeFilter: new Set(),
  // Heading -> what that column is called on screen, loaded from
  // column-names.json alongside the document. See tierLabel() in 09-columns.js.
  columnNames: {},
  /* Task key (stableId, falling back to title) -> a generated briefing —
     direction, what's done, what's still needed — written by the bucket
     agents' own brief.py pass and read by loadBriefings() in
     20-loading-saving.js. Used as-is, never re-validated against the task's
     current text here: the fingerprint check that decides whether a
     briefing is stale is agents/bucket-agent/brief.py's job, not the
     board's, on the same reasoning core/todo.js is the one place the format
     itself gets parsed. Absent for a task never briefed yet, which falls
     back to its own raw notes exactly as it always did. */
  briefings: {},
  /* The whole sessions index, owner key -> rows, handed over by the chat window's
     onSessionsChanged. The drawer only ever needs one owner's worth and asks
     for it directly; openChatByKey() has to search every owner for one id, so
     this keeps the last thing the engine said rather than asking again. */
  chats: {},
  /* Whether there is a Claude engine behind this board, as a plain flag rather
     than a question asked of the chat object.

     viewDefs() has to answer before that object exists: the first thing this
     script does is read the URL's view out of the hash, which runs at the top
     of the file, and `chat` is a const two thousand lines below it. Reaching
     for it there is a temporal dead zone error that aborts the whole script
     with no view, no board and nothing in the console to say why. */
  chatsOn: false,
  /* The list this tab is on, as data/.current names it — read by
     loadDatasets(), and what the PA panel's first message tells `pa`. Empty
     on a server with no /datasets.json. */
  dataset: '',
  /* The list the document in this tab was read from, as the server named it
     on the read (X-Bench-Board), and sent back with every save so a save
     cannot land on a list switched to since (do_PUT refuses it). Empty for a
     folder, a demo, or a server from before the header. boardMoved is the
     list the server moved to, once a save or the watcher has found it so. */
  docBoard: '',
  boardMoved: '',
  /* session id -> when that card was last opened, read from and written to
     data/<dataset>/chat-viewed.json — see loadChatViewed() in 11-chat-cards.js.
     Furniture, not content: losing it costs an unread dot and nothing else. */
  chatViewed: {},
  chatViewedLoaded: false,
  query: '',
  unscoredOnly: false,
  /* "Delegated to an agent" — see agentFilterChip and delegatedToAgent() in
     07-render-board.js. In memory only, same as unscoredOnly beside it: a
     narrowing for right now, not a preference worth remembering across
     sessions. */
  agentFilter: false,
  /* "Mine": tasks whose `[to:: ]`, or a sub-task's, names whoever is signed
     in (forMe() in 21-datasets.js). In memory only, like agentFilter. */
  mineFilter: false,
  /* Whether an agent can run on this machine at all: the `claude` CLI and
     agents-engine both there (/agents-status.json, loadAgentsStatus() in
     27-agents.js). null until it answers, and where there is no server to ask,
     so nothing is hidden on a guess; false hides everything that would start a
     run. */
  agentsReady: null,
  /* Which of the two is missing when agentsReady is false: 'claude' or
     'engine'. Only the Agents tab reads it, to say what to install. */
  agentsMissing: '',
  matrixHideWaiting: false,
  /* Ids held for a bulk action — Move to column, Move to bucket, Delete — via
     the bar the board shows once this holds anything (renderBulkBar(),
     19-drawer.js). Toggled by shift- or cmd/ctrl-click on a card (TaskCard.tsx,
     onOpen's multi flag) and drawn as the .selected look cardModel() puts on
     the same task everywhere it renders, board included. In memory only, same
     as bucketFilter above: a card lands here for the length of one action, not
     across a reload. */
  selectedIds: new Set(),
  /* Width of the timeline's frozen title column. Remembered the same way the
     drawer's own width is — a drag the owner does once should not repeat itself. */
  tlLabelWidth: (+localStorage.getItem('bench-tl-label')) || 200,
  sort: {},           /* column name -> 'priority'; absent means the owner's own order */
  view: 'overview',   /* the view the file opens on; load() picks it when the URL names none, see openingView() */
  viewFromHash: false, /* the URL named a view, which beats the remembered one */
  /* The task a drawer was opened on straight from + Add task. Its Bucket, Due
     and Delegate to sit under the title until another card opens. */
  newTaskId: null,
  addOpener: null,
  /* That task while it is still a draft: { id, tiersBefore, floor }, the
     columns there were before it, and the list as saved (docText()) when
     markDirty() last looked. See addTask() and settleDraft() in 18-timeline.js. */
  draft: null,
  openTask: null,
  /* Set while the drawer shows a sub-task: the task it belongs to, which is where
     the Back button goes. openTask holds the sub-task's own id then, the six
     characters written on its line. */
  openSubParent: null,
  /* The same panel, showing a project folder instead of a task. Only ever one
     of the two is set. */
  openProject: null,
  /* Last-Modified of todo.md as this tab last agreed with it. Used to notice
     edits made outside the board. */
  diskStamp: null,
  /* The same agreement, asked of the content rather than the clock: the
     X-Todo-Hash the server sent with the last read. The stamp carries one
     second, so a write landing inside the same second as the read looks
     unchanged to it; this does not. Sent back as If-Match on every save. */
  diskHash: null,
  drawerWidth: (+localStorage.getItem('bench-drawer')) || 400,
  /* Backup Preview: state.doc holds an old backup instead of the live file, and
     nothing may write to it. Every mutation path checks this before touching
     anything; see updateLockUI for what it hides. */
  locked: false,
  lockedLabel: '',
  /* Which of the two things locked the tab, since updateLockUI() draws a
     different bar for each: '' or 'backup' for a real Backup Preview, and
     'demo' is read off state.demo instead (it predates this field and
     nothing forces the two to agree). */
  lockKind: '',
  /* Example data is standing in for a list that is not there. It is a kind of
     lock rather than a separate mode, so nothing it renders can be written
     back — see loadDemo for why that matters. */
  demo: false,
  /* A task named in the URL that hasn't been opened yet, because the document
     wasn't loaded when the link arrived. Cleared the moment it is acted on;
     see parseHash. */
  pendingTask: '',
  /* The board a link named, and the card it named there, until the board list
     has answered. */
  /* True from the moment a list switch is asked for until the page reloads onto
     it. saveFile() refuses meanwhile: this tab's text belongs to the old list. */
  switching: false,
  /* The leave-site prompt was raised during a switch: see switchDataset(). */
  leavePrompted: false,
  /* Set by the first key, input or press after load; see followBoardLink(). */
  touched: false,
  pendingBoard: '',
  pendingBoardTask: '',
  datasetNames: [],
  /* Same idea, for the bucket slug riding along beside the view (see
     syncHash in 07-render-board.js). Can't be resolved against a real bucket
     until state.doc exists, so it waits here for load() to match it. */
  pendingBucketSlug: null
};
// state.sort = readSort() and initViewFromHash() below both used to run here,
// immediately. readSort() reads SORT_KEY, a const declared 150-odd lines
// below in 03-tier-one-impact-effort.js — a script tag has no hoisting into
// scripts that haven't run yet, so that call threw ReferenceError every load,
// silently, inside readSort()'s own try/catch, and the saved per-column sort
// never once restored. initViewFromHash() calls isKnownView(), declared in
// 11-chat-cards.js, thousands of lines further on — same problem, worse distance.
// Both moved to boot.js, called once everything above has actually loaded —
// see the comment there. This also fixes the readSort() bug, on purpose.

/* The fragment carries three things, so it needs two splits:

     #timeline                     the view — durable, rewritten on every render
     #timeline/design-system       …and which bucket tab is showing, durable too
     #timeline!task=ds-audit       …or a card to open, held open
     #!task=ds-audit               a card to open, whatever view is up
     #!board=work!task=ds-audit    …on that board: a banner's link. The board
                                   segment is used once and then removed (see
                                   followBoardLink in 21-datasets.js)

   None of them compete. The view segment sets the view exactly as it always
   did; the bucket segment (a slug — see slugifyBucket in 07-render-board.js)
   sets the active bucket tab; the task segment opens a drawer over whatever
   is showing; an empty segment means leave that part of the state alone. The
   `!` cut comes first, because `!task=`/`!chat=` never appears without it,
   then the view half of what's left of it splits again on `/` for the bucket
   slug. syncHash() writes the view+bucket half back on every render, and the
   task half for as long as openDrawer/closeDrawer say a task is open — see
   there — so a refresh (or a bookmark) lands back on the same card rather
   than just the same view. `!chat=` doesn't get the same treatment: it names
   one turn in a conversation rather than a thing that's "open", so it stays
   the one-shot instruction it always was.

   The fragment rather than a query string on purpose. A link that differs only
   after the `#` is a same-document navigation, so the browser brings the tab
   that is already open to the front and fires hashchange. A `?task=` would be a
   different URL and would give a second tab on one list, and two tabs both
   autosaving the same file is the one thing this board cannot survive. */
function parseHash(){
  const raw = location.hash.slice(1);
  const cut = raw.indexOf('!');
  const viewPart = cut < 0 ? raw : raw.slice(0, cut);
  const rest = cut < 0 ? '' : raw.slice(cut + 1);
  const slash = viewPart.indexOf('/');
  const view = slash < 0 ? viewPart : viewPart.slice(0, slash);
  const bucketSlug = slash < 0 ? '' : viewPart.slice(slash + 1);
  /* What follows the first `!` is a run of `key=value` segments. Cut only
     before a known key, so a title with a raw `!` in an older link stays whole. */
  const seg = {};
  rest.split(/!(?=(?:task|chat|board)=)/).forEach(part => {
    const eq = part.indexOf('=');
    if (eq < 0) return;
    let v = part.slice(eq + 1);
    try { v = decodeURIComponent(v); } catch (e) { /* keep it as written */ }
    if (!(part.slice(0, eq) in seg)) seg[part.slice(0, eq)] = v;
  });
  // `!chat=<session>` opens one conversation, the same way `!task=` opens one
  // card. A session id is Claude Code's own and stable, so unlike a task it
  // needs no slug-or-title guessing.
  const task = seg.task || '', chatId = seg.chat || '', board = seg.board || '';
  return { view, bucketSlug, task: task.trim(), chat: chatId.trim(), board: board.trim() };
}

/* A task's `id` is minted fresh on every parse (see uid), so nothing outside
   this tab can name a card by it. Three things in the file are stable enough to
   link to, and all three are tried in this order.

   `stableId` first: written on the line, unique across the list, and the only
   one that survives a retitle, which is why the plans ledger and the nightly
   queue now key on it. Then `#slug`, which is deliberate where it exists but
   optional. Then the title, which is only as unique as the owner happened to make it,
   and is what every link written before ids existed still carries. */
function findTaskByKey(key){
  if (!key || !state.doc) return null;
  const want = key.replace(/\s+/g, ' ').trim().toLowerCase();
  let byId = null, bySlug = null, byTitle = null;
  for (const b of state.doc.buckets)
    for (const tier of b.tiers)
      for (const t of tier.tasks){
        if (!byId && t.stableId && t.stableId === want) byId = t;
        if (!bySlug && t.slug && t.slug.toLowerCase() === want) bySlug = t;
        if (!byTitle && String(t.title || '').replace(/\s+/g, ' ').trim().toLowerCase() === want) byTitle = t;
      }
  return byId || bySlug || byTitle;
}

/* The inverse of findTaskByKey, and the same choice companion/app.py's own
   task_key() makes — slug first, title as the fallback every task has — so a
   link this tab writes into its own address bar is one findTaskByKey can read
   straight back, here or from the companion. */
function taskKey(t){
  return t.stableId || t.slug || t.title;
}

/* encodeURIComponent leaves `!` untouched. parseHash() only ever splits on the
   first one, which this file's own `!task=` always is, so an un-escaped `!`
   inside a title wouldn't actually be misread today — but that is an
   accident of the current grammar, not something to depend on, and
   companion/app.py's board_url() already escapes it for exactly this reason.
   Matched here so both halves build the same link. */
function encodeTaskKey(key){
  return encodeURIComponent(key).replace(/!/g, '%21');
}

/* Open the card a link named. The bucket tab is moved to the one holding it
   first, so the card is actually behind the panel rather than filtered out of
   the view underneath — a drawer over an empty board reads as a bug. */
function openTaskByKey(key){
  const t = findTaskByKey(key);
  /* Not a task: it may be a sub-task's id, which opens over its task. */
  const sub = !t && locateSub(String(key || '').trim().toLowerCase());
  if (sub && sub.loc) {
    if (state.bucketFilter.size && !state.bucketFilter.has(sub.loc.bucket.name)) {
      state.bucketFilter = new Set([sub.loc.bucket.name]);
    }
    renderView();
    openDrawer(sub.step.stableId);
    return true;
  }
  if (!t) {
    renderView();
    $('#status').textContent = 'no task called “' + key + '” on this list';
    return false;
  }
  const loc = locate(t.id);
  if (loc && state.bucketFilter.size && !state.bucketFilter.has(loc.bucket.name)) {
    state.bucketFilter = new Set([loc.bucket.name]);
  }
  renderView();
  openDrawer(t.id);
  return true;
}

/* Open the conversation a link named. Unlike a task there is nothing to search
   for: the id is in sessions.json under exactly one owner, and that owner is
   what the modal needs to know as well. */
function openChatByKey(id){
  if (!id) return false;
  const index = state.chats || {};
  for (const key of Object.keys(index)){
    if (!(index[key] || []).some(r => r.id === id)) continue;
    const task = tasksByChatKey()[key];
    chat.openSession(task ? task.id : key, key, id);
    return true;
  }
  $('#status').textContent = 'no conversation with that id on this list';
  return false;
}

/* The URL's #slug is the one thing a refresh doesn't wipe, so read it before the
   first render — otherwise every reload snaps back to the default view. Called
   from boot.js rather than self-invoked here: isKnownView() below is declared
   in 11-chat-cards.js, not loaded yet at this point in the script order. */
function initViewFromHash(){
  const h = parseHash();
  const onSettings = adoptSettingsRoute(h);
  if (onSettings) state.viewFromHash = true;
  else if (isKnownView(h.view)) { state.view = h.view; state.viewFromHash = true; }
  /* A link naming another board holds its card back until /datasets.json has
     said whether that board is there: opening it on this list first would find
     the wrong card or none. See resolvePendingBoard() in 21-datasets.js. */
  state.pendingBoard = h.board;
  state.pendingBoardTask = h.board ? h.task : '';
  state.pendingTask = h.board ? '' : h.task;
  state.pendingChat = h.chat;
  state.pendingBucketSlug = onSettings ? null : (h.bucketSlug || null);
}

/* Ten, and the fifth used to be the accent blue — which is the first bucket's
   colour, so a fifth bucket came out looking like the first. Nothing could add
   one before, so it never showed. Past ten they repeat, which is honest: at
   that point the list is not colour-coded any more whatever we do.

   This is the fallback only — bucketColor() below is what everything actually
   calls. A bucket picked its own colour from these same ten swatches (see
   openBucketEditor in 08-buckets.js) wins over its position in the list, which
   is the whole point: reordering the buckets used to reshuffle every colour on
   the board along with them, because position was the only thing a colour was
   ever derived from. */
const BUCKET_COLOR = ['var(--tenon-chart-1)','var(--tenon-chart-2)','var(--tenon-chart-3)','var(--tenon-chart-4)','var(--tenon-chart-5)','var(--tenon-chart-6)',
                       'var(--tenon-chart-7)','var(--tenon-chart-8)','var(--tenon-chart-9)','var(--tenon-chart-10)'];
/* state.bucketColors is name -> swatch (one of BUCKET_COLOR's own values),
   loaded from bucket-colors.json alongside the document — see loadBucketColors
   in 08-buckets.js. A name with nothing chosen for it falls through to its
   position in the list, exactly as every bucket did before a picker existed. */
function bucketColor(name, index){
  return (state.bucketColors && state.bucketColors[name]) ||
    BUCKET_COLOR[((index % BUCKET_COLOR.length) + BUCKET_COLOR.length) % BUCKET_COLOR.length];
}
/* A real heading: first in a bucket, far right on the board,
   and where a ticked task lives. The name comes from core/todo.js, which reads
   and writes it too. */
const DONE_COL = DONE_HEADING;
/* The other heading a ticked task lives under, for one decided against. Drawn
   to the right of Done on every bucket, and like Done it is a place: moving a
   card in ticks it, moving it out unticks it (tickForColumn() in
   04-tier-two-the-one-thing.js). The name comes from core/todo.js. */
const CANCELLED_COL = CANCELLED_HEADING;
/* The two headings a ticked task sits under. */
function isTickedCol(name){ return name === DONE_COL || name === CANCELLED_COL; }
/* The column a task is in, as the board names it: a ticked task is in Done
   unless it sits in Cancelled. Anything with `done` will do, an item or a
   sub-step as well as a task. */
function columnOf(t, tierName){ return t.done && !isTickedCol(tierName) ? DONE_COL : tierName; }
/* Who the two review sub-tasks of a handover are assigned to, and so whose move
   it is when one of them opens. The name as people.md and `[to::]` spell it. */
/* Set by /owner.js from data/profile.md; "Me" where there is no server. */
let OWNER_NAME = window.OWNER_NAME || 'Me';
/* Not a special column the way Done is — just a tier the board tints, so a
   renamed section simply stops matching and goes back to looking normal. It
   used to be called Waiting for review: a column says the state of the
   card, and Reviewing is what a card is once the work is done and someone has
   to look at it, whoever that someone is. The old heading still loads as this
   one (TIER_RENAMED in core/todo.js), so a backup taken before the rename
   reads the same. The Plans view keeps its own Waiting for review until that
   view goes. */
const WAIT_COL = 'Reviewing';
/* Same story as WAIT_COL: a tier name the board fades on sight, not a status
   field of its own. A renamed Backlog just stops matching. */
const BACKLOG_TIER = 'Backlog';
/* rollRecurring() (04-tier-two-the-one-thing.js) parks a finished recurring
   task in one of these two, by name, so they need the same constant every
   other load-bearing tier gets rather than a fresh literal typed at the call
   site. */
const TODO_TIER = 'To do';
const DOING_TIER = 'Doing';
/* These six are matched by string all through the board, unlike an ordinary
   tier a bucket adds — a real per-column identity that survives a rename
   would mean a marker stored in the file itself, changing the format both
   todo.js and todo.py read, which is a bigger job than this is. So instead
   the Edit Columns editor simply refuses to rename any of the six away from
   this exact text (see tierNameTaken() in 09-columns.js) — the same
   protection every other load-bearing name here gets, extended to Done and
   Cancelled now that they are headings too. Any other tier a bucket adds
   stays freely renamable. */
const RESERVED_TIERS = [BACKLOG_TIER, TODO_TIER, DOING_TIER, WAIT_COL, DONE_COL, CANCELLED_COL];
/* The first bucket tab shows every bucket at once. Not a real bucket, so it
   needs a name no heading in the file could ever produce. */
const ALL_BUCKETS = '__all__';
/* Binder, the leads and clients manager, if this install has one. Its address
   is the `binder_url` setting (core/settings.py), which /owner.js hands the page
   as window.BENCH_BINDER_URL before any board script runs, with no trailing
   slash. Empty when there is no Binder: then a task's `[lead:: <slug>]` shows
   nowhere, the drawer has no Lead field and the PA may not set a lead. The tag
   itself is kept either way. */
const BINDER_URL = (typeof window.BENCH_BINDER_URL === 'string' ? window.BENCH_BINDER_URL : '').replace(/\/+$/, '');
/* The Offdesk core this install belongs to, the `core_url` setting, handed to
   the page by /owner.js like Binder's. A task's `[ref:: <module>:<kind>/<id>]`
   is a chip on its card that opens the record through the core
   (<core_url>/api/refs/open?ref=…), which knows which module owns it. Empty:
   the chip is plain text. */
const CORE_URL = (typeof window.BENCH_CORE_URL === 'string' ? window.BENCH_CORE_URL : '').replace(/\/+$/, '');
function refHref(ref){ return CORE_URL ? CORE_URL + '/api/refs/open?ref=' + encodeURIComponent(ref) : ''; }
/* A reference as its chip reads: the module's name and the record's id. */
function refLabel(ref){
  const r = readRef(ref);
  if (!r) return String(ref);
  return r.module.charAt(0).toUpperCase() + r.module.slice(1) + ' ' + r.id;
}
/* The slug a typed lead becomes, as Binder names its organisations: lowercase,
   each run of anything but a-z and 0-9 is one hyphen, and hyphens come off the
   ends. So a lead can never carry a `]`, a backtick, `::` or a space onto a
   task's line. Used by the drawer's Lead field and the PA's edit. */
function leadSlug(v){
  return String(v == null ? '' : v).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
/* What each agent does, what it cannot do and what it needs from the person,
   one card each at the top of the Agents tab (the Agents page in
   27-agents.js). Written for someone who has never handed a task to an agent,
   so it names what they will see rather than how it works. The rules behind
   it are `[to:: ]` in CONVENTIONS.md and the two agents' READMEs; change this
   when either changes. The PA first, since it is the one every list has. */
const AGENT_CARDS = [
  { name: 'Julia',
    does: 'Keeps your list. Tell it what moved in Ask Julia, at the bottom of the screen, and it adds, moves, dates and ticks off tasks, and writes the message or agenda that goes with one. Hold a card first to ask about that card.',
    cannot: 'Do the work on a task, or change one you did not mention.',
    needs: 'You to say what changed, in your own words.' },
  { name: 'Bucket agents',
    does: 'One agent per bucket, as the bucket’s brief defines it. It plans a task, or does the work, inside that bucket’s own guidelines.',
    cannot: 'Change your list, send anything on your behalf, merge or push. Figma work only runs with you there.',
    needs: 'A brief with every section filled in. A plan-first bucket waits for you to approve the plan; you always review the work.' }
];

/* Owners and specialists. The PA and the bucket agents own tasks: one of
   them is a task's `[to::]`, the way an assignee is. A specialist is brought in
   from another bucket when a task crosses two, to give a view or do part of
   the work. It never owns a task, so a task's history is the only
   place they show, one line per call (core/history.py, read through
   /history.json). The shape is PACKAGES/work-streams/CONTRACT.md's "An item's
   history". */

/* A specialist's name as the board says it: `work-people-agent` is
   "Work people agent", the display half of the agent naming rule. */
function specialistName(slug){
  const words = String(slug || '').trim().replace(/-agent$/i, '').split(/[-_\s]+/).filter(Boolean);
  if (!words.length) return 'a specialist';
  const name = words.join(' ').toLowerCase();
  return name.charAt(0).toUpperCase() + name.slice(1) + ' agent';
}

/* One history event as a line: "Work ds agent asked the Work people agent to do
   part of the work". '' for anything that is not a call, so a kind added later
   is left out rather than drawn wrong. */
function historyLine(ev){
  if (!ev || ev.kind !== 'call' || !ev.called) return '';
  const by = ev.by === 'me' ? 'You' : (ev.by || 'Someone');
  return by + ' asked the ' + specialistName(ev.called) +
    (ev.did === 'view' ? ' for a view' : ' to do part of the work');
}

/* Hints match the tier descriptions in the file. Unknown tier names simply
   show no hint, so renaming a section in todo.md never breaks the board. */
const TIER_HINT = {
  'Backlog': 'no time pressure yet',
  'Reviewing': 'done, waiting for a look',
  'Later':   'no time pressure',
  'To do':   'two to four weeks out',
  'Next':    'after that',
  'Doing':   'current focus, next two weeks',
  'Now':     'current focus',
  'Done':    'ticked off',
  'Cancelled': 'decided against'
};

/* The file lists tiers Cancelled, Done → Backlog. The board shows them the
   other way round, so Cancelled is on the far right with Done beside it.
   allTiers() keeps those two first whatever order the buckets happen to hold
   their headings in. Who is doing a task is
   its assignee (`[to::]`), never a column of its own: Handed to AI went on 21
   Sep 2026, and a task an agent has stays in To do or Doing like any other. */
function boardColumns(){
  return allTiers().slice().reverse();
}

/* The four names above, and the synthetic Done column, are also written down in
   stream.json, which is this list's manifest under the work-item contract. Two
   copies of one vocabulary is exactly what that contract exists to stop, so
   this checks them against each other on boot and says so in the console if
   they have drifted.

   Checked rather than derived, deliberately, and it is worth saying why. These
   are `const`s read by twenty-odd scripts at the moment they first run, and the
   manifest arrives over the network. Deriving them would mean either blocking
   the board's first paint on a fetch or leaving every one of those scripts to
   cope with the names not existing yet, which is a real cost for a vocabulary
   that changes about once a year. A check costs nothing and catches the only
   thing that actually goes wrong: someone editing one and not the other.

   Silent when there is no manifest, because the static deployment has no
   /streams.json and a board with no helper behind it is a normal state. */
async function checkStreamManifest(){
  try {
    const res = await fetch(benchUrl('/streams.json'));
    if (!res.ok) return;
    const found = (await res.json()).streams || [];
    const mine = found.find(s => s.id === 'tasks');
    if (!mine) return;
    const drew = boardColumns();
    const says = (mine.lanes || []).map(l => l.lane);
    if (drew.join('|') !== says.join('|'))
      console.warn('[work-streams] the board draws columns this manifest does not name.' +
        '\n  board:    ' + drew.join(' | ') +
        '\n  manifest: ' + says.join(' | ') +
        '\n  One of stream.json and 02-state.js is out of date. See PACKAGES/work-streams/CONTRACT.md.');
    for (const e of mine.errors || []) console.warn('[work-streams] stream.json: ' + e);
  } catch (err) { /* no helper, or no package: both are normal */ }
}

