'use strict';

/* =========================================================================
   4b. Reference sections. Overview is Tasks finished (12-reports.js) then three columns — Big rocks, This
       week and Quick wins.
       Dependency chain sits on Matrix, beside the nine cells.

   These used to be rendered as prose straight out of the markdown, which meant
   an entry was a sentence that happened to look like a task. Nothing connected
   it to the real card, so it could name a task that no longer existed and the
   view would show it happily. Since the tags moved onto the tasks, every entry
   here is built from a task or a sub-step, and clicking one opens it.
   ========================================================================= */

/* A prompt lives as a note under the thing it serves, the same way a suggested
   message does — see MSG_NOTE in core/todo.js, which reads the other one. */
const PROMPT_NOTE = /^\s*-\s+Prompt\s*:/i;
/* A ticket that needs raising. The board key in brackets says which one, the
   same shape as (draft) on a message: - Jira (PLAT): "Summary line". Leave the
   brackets off and every configured board is offered, which is the honest
   answer when it is not yet decided where the ticket belongs. */
const JIRA_NOTE   = /^\s*-\s+Jira(\s*\(([^)]*)\))?\s*:/i;
/* The ticket body, on the line under the Jira note it belongs to. "Description
   to paste" is what the first of these were written as, back when the board only
   carried the summary and the body really did have to be pasted. It still reads
   correctly, so it still parses — but `Description:` is the one to write now. */
const DESC_NOTE   = /^\s*-\s+Description(\s+to\s+paste)?\s*:/i;
/* The agenda for a recurring meeting. Unlike everything above it this is not one
   quoted line: what the owner pastes into the shared meeting notes is a bullet list, one
   bullet for the topic and one nested under it for the context, so the note is a
   heading and the block indented beneath it is the content.

      - Agenda:
        - ATLAS2027
          - Confirm the rescoped recommendation is agreed ...
        - Personal objectives
          - Shared 26 Aug, pending validation before Sage.

   No date on it, deliberately. The task's `[due:: ]` is the date of the next
   occurrence and the board rolls it forward itself, so a date here would be the
   same fact written twice with two chances to disagree. What the block holds is
   always the agenda for the meeting the task is currently pointing at, because
   rolling the task forward clears it. */
const AGENDA_NOTE = /^(\s*)-\s+Agenda\s*:/i;
/* Last meeting's agenda, kept for one cycle so the next one can be written
   against what was actually raised. Written by the roll, not by hand, which is
   why this one does carry a date: there is no field left pointing at it. */
const PREV_AGENDA_NOTE = /^(\s*)-\s+Previous agenda(\s*\(([^)]*)\))?\s*:/i;

/* One block-shaped note — an agenda — out of a run of note lines. Depth is what
   pairs them: a topic sits at the shallowest indent inside the block, and
   everything deeper under it is that topic's context. The block ends at the
   first line not indented past the heading, so an ordinary note can follow it. */
function readBlockNote(lines, head_re){
  const at = lines.findIndex(l => head_re.test(l));
  if (at < 0) return null;
  const head = head_re.exec(lines[at]);
  const headIndent = head[1].length;
  const block = [];
  for (let i = at + 1; i < lines.length; i++) {
    const l = lines[i];
    if (!l.trim()) continue;
    if (leadIndent(l) <= headIndent) break;
    block.push(l);
  }
  if (!block.length) return null;
  const topIndent = Math.min.apply(null, block.map(leadIndent));
  const topics = [];
  block.forEach(l => {
    const text = l.replace(/^\s*-\s+/, '').trimEnd();
    if (leadIndent(l) === topIndent) topics.push({ title: text, context: [] });
    else if (topics.length) topics[topics.length - 1].context.push(text);
  });
  if (!topics.length) return null;
  return { at, date: (head[3] || '').trim(), topics };
}
function readAgenda(lines){ return readBlockNote(lines, AGENDA_NOTE); }
function readPrevAgenda(lines){ return readBlockNote(lines, PREV_AGENDA_NOTE); }

/* What goes on the clipboard, in the shape the shared notes want rather than the
   shape this file wants. Three parts, and the first two are what the owner asked for:
   the meeting date as the title, a blank line, then the word Agenda, then the
   list. Both levels are real bullets — the topic and its context each being a
   bullet is the whole format, so neither can be plain indented text.

   Two flavours, because plain text alone does not survive the paste. Google Docs
   turns a leading "- " into a bullet only sometimes and drops the second level
   every time; given a text/html flavour it reads the <ul> and produces real
   nested bullets. Every clipboard that cannot read HTML still gets the text. */
function agendaClipboard(ag, when){
  const title = when ? longDate(when) : '';
  const text = (title ? title + '\n\n' : '') + 'Agenda\n' +
    ag.topics.map(t =>
      ['- ' + t.title].concat(t.context.map(c => '  - ' + c)).join('\n')
    ).join('\n');
  const html =
    (title ? '<p><strong>' + esc(title) + '</strong></p><p><br></p>' : '') +
    '<p>Agenda</p><ul>' +
    ag.topics.map(t =>
      '<li>' + mdInline(t.title) +
      (t.context.length
        ? '<ul>' + t.context.map(c => '<li>' + mdInline(c) + '</li>').join('') + '</ul>'
        : '') +
      '</li>').join('') +
    '</ul>';
  return { text, html };
}
/* Long form, because this one is a document title rather than a chip: "Wednesday,
   2 September 2026" reads as a heading where dueLabel's "Wed, 2 Sept 2026" reads
   as a tag. */
function longDate(s){
  const d = parseDue(s);
  if (!d) return '';
  return d.toLocaleDateString(undefined, { weekday:'long', day:'numeric', month:'long', year:'numeric' });
}

function noteMeta(lines){
  const meta = { message: '', draft: false, prompt: '', jira: null, agenda: null };
  lines.forEach(l => {
    if (MSG_NOTE.test(l))    { meta.message = quoted(l); meta.draft = /\(draft\)/i.test(l); }
    else if (PROMPT_NOTE.test(l)) { meta.prompt = quoted(l); }
  });
  /* Also a second pass, for the same reason as a description: an agenda is a
     block of lines rather than one line, so it cannot be read line by line. */
  meta.agenda = readAgenda(lines);
  /* Read in a second pass: a description sits on the line after the note it
     belongs to, so this cannot be decided one line at a time. */
  const tickets = readJiraRun(lines, '');
  if (tickets.length) meta.jira = tickets[0];
  return meta;
}

/* One Jira note as a board key and a summary. The key is whatever sat in the
   brackets, upper-cased so `plat` and `PLAT` are the same board; an empty key
   means every board is offered. */
function readJira(line){
  const m = JIRA_NOTE.exec(line);
  const key = (m && m[2] ? m[2] : '').trim().toUpperCase();
  return { key, summary: quoted(line), description: '', raw: line, descRaw: '' };
}

/* Jira notes out of one run of note lines, each taking the description written
   under it. Order is what pairs them: a description belongs to the last Jira
   note seen, so a step carrying two tickets keeps two separate bodies rather
   than both of them collapsing onto the first. */
function readJiraRun(lines, where){
  const out = [];
  lines.forEach(l => {
    if (JIRA_NOTE.test(l)) out.push(Object.assign(readJira(l), { where }));
    else if (DESC_NOTE.test(l) && out.length) { out[out.length - 1].description = quoted(l); out[out.length - 1].descRaw = l; }
  });
  return out;
}

/* Every task and sub-step as one flat list. The reference sections all filter
   this, so an entry can never exist without the thing it points at. */
function allItems(){
  const out = [];
  state.doc.buckets.forEach((b, bi) => {
    const color = bucketColor(b.name, bi);
    b.tiers.forEach(tier => tier.tasks.forEach(t => {
      const parts = splitBody(t);
      const own = noteMeta(parts.notes);
      out.push({
        id: t.id, task: t, sub: null, color,
        bucket: b.name, tier: tier.name, parent: '',
        title: t.title, done: t.done,
        due: t.due, start: t.start, to: t.to, impact: t.impact, effort: t.effort,
        urgent: t.urgent, week: t.week, rank: t.rank,
        slug: t.slug, blockedBy: t.blockedBy || [],
        message: own.message, draft: own.draft, prompt: own.prompt, jira: own.jira,
        agenda: own.agenda, prevAgenda: readPrevAgenda(parts.notes),
        repeat: readRepeat(t.repeat)
      });
      parts.steps.forEach(s => {
        const meta = noteMeta(s.notes);
        out.push({
          id: t.id, task: t, sub: s, color,
          bucket: b.name, tier: tier.name, parent: t.title,
          title: s.clean, done: s.done || t.done,
          due: s.due,
          /* A step cannot begin before the task it sits inside can, so it takes
             the later of its own start and its parent's. */
          start: laterOf(s.start, t.start),
          /* Who does a step is the step's own answer, never the parent's: a
             task handed to an agent does not hand every step in it over too. */
          to: s.to, impact: '', effort: '',
          urgent: false, week: s.week, rank: s.rank,
          slug: s.slug, blockedBy: s.blockedBy,
          message: meta.message, draft: meta.draft, prompt: meta.prompt, jira: meta.jira,
          /* A step can carry its own agenda, but the cycle is the task's — the
             meeting is the task, the steps are what happens inside it. */
          agenda: meta.agenda, prevAgenda: null, repeat: readRepeat(t.repeat)
        });
      });
    }));
  });
  return out;
}

function itemBySlug(items, slug){ return items.find(i => i.slug === slug) || null; }

/* Which of the things an item waits on are still outstanding. A blocker that is
   not ticked yet blocks it. So does a slug that names nothing in the file: the owner
   cannot act on a dependency the owner cannot even look up, so an unresolvable one
   counts the same as an unfinished one.

   A sub-step carries no blocked-by tag of its own, but it cannot start before
   the task it sits inside can, so it inherits its parent's. */
function unresolvedBlockersFor(items, slugs){
  return (slugs || []).filter(slug => {
    const src = itemBySlug(items, slug);
    return !src || !src.done;
  });
}
function unresolvedBlockers(items, it){
  const own = it.blockedBy || [];
  const inherited = it.sub ? (it.task.blockedBy || []) : [];
  return unresolvedBlockersFor(items, own.concat(inherited));
}
function actionable(items, it){ return unresolvedBlockers(items, it).length === 0; }

/* Same rule as actionable, asked the other way round: not "should this be
   suggested" but "can this be ticked off right now". A task cannot be marked
   done while something it waits on is still open — the tick means the work
   is finished, and it cannot be if a dependency it needed first is not.
   Unticking is never gated; only the move onto Done is. Returns a status-line
   message naming what it is still waiting on, or '' if nothing is in the way. */
function blockedMessage(items, slugs){
  const unresolved = unresolvedBlockersFor(items, slugs);
  if (!unresolved.length) return '';
  const names = unresolved.map(slug => {
    const src = itemBySlug(items, slug);
    return src ? src.title : ('#' + slug);
  });
  return 'still waiting on ' + names.join(', ') + ' — finish that first';
}
/* Shown at the card, not the header status line — see .toasts above. Stacks
   if fired more than once before the first clears; each one clears itself. */
function showToast(msg, kind){
  const host = $('#toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = 'toast' + (kind ? ' ' + kind : '');
  el.textContent = msg;
  host.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 200);
  }, 3200);
}
function byDue(a, b){
  if (!a.due && !b.due) return 0;
  if (!a.due) return 1;
  if (!b.due) return -1;
  return a.due < b.due ? -1 : a.due > b.due ? 1 : 0;
}

/* ---- The small bordered card every reference renders as ---- */

function refChips(it){
  const chips = [];
  /* First, because on a recurring task how often it comes round is what frames
     every other tag on the card: the deadline is the next occurrence. */
  if (it.repeat) chips.push({ tone: 'neutral', text: it.repeat.label, title: 'Recurring ' + it.repeat.label });
  const si = startInfo(it.start);
  // A dashed `Pill` — see cardModel()'s startdate comment.
  if (si) chips.push({ pill: 'neutral', cls: 'startdate', text: si.label + ' · ' + si.note });
  const di = dueInfo(it.due, it.tier === WAIT_COL);
  if (di) chips.push({ tone: DUE_TONE[di.cls] || 'neutral', text: di.label + (di.note ? ' · ' + di.note : '') });
  if (it.urgent) chips.push({ tone: 'urgent', text: 'urgent' });
  if (it.impact) chips.push({ tone: 'neutral', text: IMPACT_EMOJI[it.impact] || it.impact, title: it.impact + ' impact' });
  if (it.effort) chips.push({ tone: 'neutral', text: it.effort });
  /* A person shows by face alone, as on the board's card (cardModel()). */
  const to = it.to && it.to.trim();
  if (to && isPersonEmail(to)) {
    const label = 'Delegated to ' + assigneeLabel(to);
    chips.push({ tone: 'accent', text: '', title: label, label, avatarOnly: true,
      avatarHTML: personAvatarSvg(to.toLowerCase(), personFullName(to.toLowerCase()), 20) });
  } else if (to) chips.push({ tone: 'accent', text: '→ ' + to, title: 'Delegated to ' + to });
  return chips;
}

/* These sections are the only place the five views exist now, so a card has to
   be somewhere the owner can work rather than just read: tick it here, open it here,
   drop it out of the week here. The tick writes to the task or the sub-step,
   whichever the card was built from, so the board and the file agree instantly.

   What one card says, as data for RefCard (kanban/ui/OverviewBodies.tsx).
   opts.message says whether to include the body text. */
function refModel(it, opts){
  opts = opts || {};
  /* This card is a copy shown away from its own column, so the column itself —
     what the board would otherwise say just by where the card sits — has to
     be spelled out here instead. Same "bucket · tier" order the matrix hover
     preview already uses, so the two read as the same fact. */
  const where = [it.parent, columnOf(it, it.tier)].filter(Boolean).join(' · ');
  let body = '';
  if (opts.message && it.message) {
    body += messageHTML(it.message, { draft: it.draft });
  }
  /* An agenda, on the same terms as a message: it is the whole of what the card
     is for, so it only shows where the section asked for it. */
  if (opts.agenda && it.agenda) body += agendaHTML(it.agenda, it.due);
  /* A ticket to raise is worth acting on from wherever the card is showing, so
     unlike a message or a prompt this needs no opts flag to turn it on. */
  if (it.jira) body += jiraHTML(it.jira);

  return {
    id: it.id,
    sub: it.sub ? it.sub.line : null,
    color: it.color,
    done: !!it.done,
    title: it.title,
    bucket: it.bucket,
    where,
    chips: refChips(it),
    bodyHTML: body,
    unweek: !!opts.unweek,
    quickDismiss: opts.quickDismiss ? quickKey(it) : null
  };
}

/* One section's blocks, drawn by RefSection. `n` is what the head counts. */
function refSectionBody(blocks, n, sort){
  return { body: BoardUI.h(BoardUI.RefSection, { blocks, on: refActions }), count: n, sort: sort || null };
}

/* ---- Capping how many cards one Overview column shows ----
   A column that scrolls past the fold is not an overview any more, it is the
   board again with extra steps — so each one stops at a card count the owner can
   actually take in, and says how many were left off rather than quietly
   shrinking. Nothing is lost: the full list is still the board and the other
   views, this is only about what one glance at Overview shows. */
const OV_CARD_LIMIT = 8;
function capCards(items, limit){
  limit = limit || OV_CARD_LIMIT;
  if (items.length <= limit) return { shown: items, hidden: 0 };
  return { shown: items.slice(0, limit), hidden: items.length - limit };
}
/* The same cap spent across several groups in one column — Quick wins and
   Delegate both split into sub-groups — so the column's total stays capped
   rather than each sub-group getting its own budget. Earlier groups keep
   their cards; a group hit once the budget is spent shrinks or disappears,
   in the order it would already have rendered. */
function capGroups(groups, limit){
  limit = limit || OV_CARD_LIMIT;
  let budget = limit, hidden = 0;
  const shown = groups.map(g => {
    if (budget <= 0) { hidden += g.length; return []; }
    if (g.length <= budget) { budget -= g.length; return g; }
    hidden += g.length - budget;
    const s = g.slice(0, budget);
    budget = 0;
    return s;
  });
  return { shown, hidden };
}
function moreBlock(hidden){ return hidden ? [{ kind: 'more', hidden }] : []; }

/* ---- The five sections, each built from its tag ---- */

function weekSection(items){
  const live = items.filter(i => i.week).sort(byDue);
  if (!live.length) return refSectionBody([{ kind: 'empty', which: 'week' }], 0);
  const m = live.filter(i => i.effort === 'M' && !i.done).length;
  const blocks = [];
  if (m > 2) blocks.push({ kind: 'warn',
    text: m + ' M-effort items this week. The ceiling is two once meetings are counted.' });
  const { shown, hidden } = capCards(live);
  blocks.push({ kind: 'cards', cards: shown.map(i => refModel(i, { unweek:true })) });
  return refSectionBody(blocks.concat(moreBlock(hidden)), live.length);
}

/* A quick win has to be something the owner can act on right now. Anything still
   waiting on an unfinished blocker is not a win, it is a reminder that the owner cannot
   start — so it is left out. The count of what was held back is shown, because
   a section that quietly shrinks looks like a section with nothing in it.

   Anything delegated to the Implement agent is left out too, as when Delegate to
   Claude listed it beside this column and the same card in both read as two jobs
   when it is one. Quick wins is what is left for the owner to do themself.

   Backlog is left out entirely, the same call the matrix makes with HELD_TIER —
   it has been parked on purpose, so however small it is, it is not a real
   priority and not something to surface here.

   What is left is ordered by byPriority, the dependency chain's own
   assessment: a two-minute message that happens to unblock a big rock outranks
   one that unblocks nothing, the same way the chain ranks a blocked card by
   what is riding on it rather than its own score alone. */
/* Quick wins' second order: due-date-first rather than grouped/priority, the
   same toggle shape sortMode()/setSortMode() (03-tier-one-impact-effort.js)
   already gives the board's own columns — needing a key of its own since
   "Quick wins" is not a board column name, the same reason PROJECT_SORT_KEY
   exists rather than sharing state.sort. Grouped/priority is the default. */
const QUICK_SORT_KEY = 'bench-quickwins-sort';
function readQuickSortMode(){
  try { return localStorage.getItem(QUICK_SORT_KEY) === 'due' ? 'due' : 'priority'; }
  catch (e) { return 'priority'; }
}
let quickSortState = readQuickSortMode();
function quickSortMode(){ return quickSortState; }
function setQuickSortMode(mode){
  quickSortState = mode === 'due' ? 'due' : 'priority';
  try { localStorage.setItem(QUICK_SORT_KEY, quickSortState); } catch (e) {}
}
/* An attribute rather than a prop: the click is answered by the delegated
   listener in 25-archiving.js, like every other control in these columns. */
function quickSortBtn(){
  const due = quickSortMode() === 'due';
  return BoardUI.h('button', {
    className: 'sortbtn' + (due ? ' on' : ''), type: 'button', 'data-quicksort': '',
    title: due
      ? 'Showing the nearest deadline first, undated at the bottom. Click to sort by what is worth doing first.'
      : 'Grouped by what it costs, worth doing first inside each. Click to sort by due date instead.'
  }, due ? 'by due date' : 'grouped');
}

function quickSection(items){
  // Work given to an agent is the agent's, and Backlog is not a real priority —
  // neither belongs here.
  const implementing = i => !!agentOf(i.to);
  const open = items.filter(i => !i.done && !implementing(i) && i.tier !== HELD_TIER);
  // Two separate reasons something is not a quick win yet: it waits on another
  // task, or its start date has not arrived. Neither is about the deadline —
  // an overdue task is the most actionable thing on the list, not the least.
  const actionableNow = open.filter(i => actionable(items, i) && !notYet(i.start));
  const live = quickSortMode() === 'due' ? actionableNow.slice().sort(byDue) : byPriority(items, actionableNow).order;
  const heldByDep = open.filter(i => !actionable(items, i)).length;
  const heldByDate = open.filter(i => actionable(items, i) && notYet(i.start)).length;
  const heldByBacklog = items.filter(i => !i.done && !implementing(i) && i.tier === HELD_TIER).length;
  const isS = i => i.sub === null && i.effort === 'S';
  const seen = new Set();
  const take = arr => arr.filter(i => { const k = i.id + '|' + i.title; if (seen.has(k)) return false; seen.add(k); return true; });

  const dismissed = quickDismissedSet();
  const notDismissed = i => !dismissed.has(quickKey(i));

  const reasons = [];
  if (heldByDep)  reasons.push({ n: heldByDep, text: 'waiting on another task' });
  if (heldByDate) reasons.push({ n: heldByDate, text: 'not startable yet' });
  if (heldByBacklog) reasons.push({ n: heldByBacklog, text: 'parked in ' + HELD_TIER });
  const note = reasons.length ? [{ kind: 'held', parts: reasons }] : [];

  if (quickSortMode() === 'due') {
    /* Flat once sorted by due date: the four groups below answer "what kind of
       win is this", which stops meaning anything once the order is "what is
       nearest" — a due-date read is one list rather than four short ones, the
       same call the entry that asked for this made. */
    const preAll = take(live);
    const all = preAll.filter(notDismissed);
    const dismissedShown = preAll.length - all.length;
    const capped = capCards(all);
    const cards = capped.shown.map(i => refModel(i, {
      agenda: !!(i.repeat && i.agenda && i.sub === null),
      message: !!i.message,
      quickDismiss: true
    }));
    const dismissedNote = dismissedShown ? [{ kind: 'dismissed', n: dismissedShown }] : [];
    return refSectionBody(
      cards.length
        ? note.concat([{ kind: 'cards', cards }], moreBlock(capped.hidden), dismissedNote)
        : note.concat(dismissedNote, [{ kind: 'empty', which: 'quick' }]),
      all.length, quickSortBtn());
  }

  /* Meetings first, and before the messages, because a standing meeting is the
     one thing here with a time on it rather than a deadline: 9:15 on Wednesday
     passes whether or not the agenda was ready. Nearest first.

     Only the ones with an agenda written, because the group is what the owner can clear
     in a gap and a written agenda is one paste from cleared. A recurring meeting
     with nothing on it yet is still on the board with its date, and it is still
     in the other groups if it is small — but it is not a quick win, it is the
     work. Nothing here says whether an agenda exists: the tick on the card is
     what says that, so a second answer to the same question is not wanted. */
  const preMeetings = take(live.filter(i => i.repeat && i.agenda && i.sub === null).sort(byDue));
  const preMessages = take(live.filter(i => i.message));
  /* A small task with an agent is the agent's. Anything else small is the
     owner's, or waits on the person it names. */
  const preTalk     = take(live.filter(i => isS(i) && !agentOf(i.to)));

  /* Dismissed here, not filtered out of `open` above: a dismissal is a
     preference about this list, not a fact about the task, so it must not
     touch heldByDep/heldByDate/heldByBacklog, which describe the task itself. */
  const meetings = preMeetings.filter(notDismissed);
  const messages = preMessages.filter(notDismissed);
  const talk     = preTalk.filter(notDismissed);
  const dismissedShown = (preMeetings.length - meetings.length) + (preMessages.length - messages.length) +
    (preTalk.length - talk.length);

  const capped = capGroups([meetings, messages, talk]);
  const [sMeetings, sMessages, sTalk] = capped.shown;

  const out = [
    { kind: 'group', label: 'Costs one paste, before the meeting',
      cards: sMeetings.map(i => refModel(i, { agenda:true, quickDismiss:true })) },
    { kind: 'group', label: 'Costs one message, already written',
      cards: sMessages.map(i => refModel(i, { message:true, quickDismiss:true })) },
    { kind: 'group', label: 'Costs one conversation', cards: sTalk.map(i => refModel(i, { quickDismiss:true })) }
  ].filter(g => g.cards.length);
  const dismissedNote = dismissedShown ? [{ kind: 'dismissed', n: dismissedShown }] : [];
  /* The count in the head is what is actually in the column — after the
     dismissals, before the cap, since a card hidden by the cap is still one of
     them and says so in its own "more" line. */
  const n = meetings.length + messages.length + talk.length;
  return refSectionBody(
    out.length
      ? note.concat(out, moreBlock(capped.hidden), dismissedNote)
      : note.concat(dismissedNote, [{ kind: 'empty', which: 'quick' }]),
    n, quickSortBtn());
}

function bigRocksSection(items){
  const rocks = items.filter(i => i.sub === null && i.impact === 'high' && i.effort === 'L' && !i.done);
  if (!rocks.length) return refSectionBody([{ kind: 'empty', which: 'rocks' }], 0);
  const { shown, hidden } = capCards(rocks);
  return refSectionBody([{ kind: 'cards', cards: shown.map(i => refModel(i)) }].concat(moreBlock(hidden)), rocks.length);
}

/* An item's own impact. Sub-steps are never scored, so one takes the score of
   the task it sits in — that is the work it is part of. */
function itemImpact(it){
  return IMPACT_N[it.impact || (it.sub ? it.task.impact : '')] || 0;
}

/* What is riding on a blocked card: its own impact, or the impact of anything
   still waiting on it, whichever is higher. A small task holding up a big one
   is worth unpicking for the big one's sake, and that carries down a chain, so
   this follows the whole tail rather than one step of it. `seen` is copied at
   each step, which keeps it to the current path and stops a circular
   blocked-by from looping forever. */
function chainWeight(waiters, it, seen){
  seen = seen ? new Set(seen) : new Set();
  let best = itemImpact(it);
  if (!it.slug || seen.has(it.slug)) return best;
  seen.add(it.slug);
  (waiters.get(it.slug) || []).forEach(o => {
    best = Math.max(best, chainWeight(waiters, o, seen));
  });
  return best;
}

/* Slug → everything still waiting on it, across every open item. Built once
   and shared: both the chain and quick wins ask the same question — "what
   does finishing this actually unblock" — and re-deriving the answer per
   caller would be the same walk of the list twice. */
function waitersMap(items){
  const waiters = new Map();
  items.forEach(o => {
    if (o.done) return;
    unresolvedBlockers(items, o).forEach(sl => {
      if (!waiters.has(sl)) waiters.set(sl, []);
      waiters.get(sl).push(o);
    });
  });
  return waiters;
}

/* Heaviest first — the same assessment the dependency chain uses, reused
   wherever "what's actually worth doing first" is the question. Ties go to
   whichever frees the most tasks, then to the nearest date. Weight is looked
   up from a precomputed map rather than called fresh per comparison, since a
   sort calls its comparator O(n log n) times and chainWeight walks the whole
   downstream chain on every call. Returns the order and the weights it was
   computed from, since a caller sometimes needs to explain a card's position,
   not just show it. */
function byPriority(items, list){
  const waiters = waitersMap(items);
  const weight = new Map(list.map(i => [i, chainWeight(waiters, i, null)]));
  const order = list.slice().sort((a, b) => {
    const wd = weight.get(b) - weight.get(a);
    if (wd) return wd;
    const fd = (waiters.get(b.slug) || []).length - (waiters.get(a.slug) || []).length;
    if (fd) return fd;
    return byDue(a, b);
  });
  return { order, weight };
}

function chainSection(items){
  const blocked = items.filter(i => i.blockedBy.length && !i.done);
  const { order, weight } = byPriority(items, blocked);

  const ticket = it => ({
    id: it.id, color: it.color, title: it.title, done: !!it.done,
    bucket: it.bucket, where: columnOf(it, it.tier) || ''
  });
  const entries = order.map(i => ({
    target: ticket(i),
    blockers: i.blockedBy.map(slug => {
      const src = itemBySlug(items, slug);
      return src ? ticket(src) : { slug, color: '', title: '', bucket: '', where: '', done: false };
    }),
    holdsHigher: weight.get(i) > itemImpact(i)
  }));
  return { body: BoardUI.h(BoardUI.ChainBody, { entries }), count: blocked.length };
}

/* ---- Small shared renderers ---- */

/* Three things that only make sense once the marks below have gone: a URL
   written on its own, a `[key:: value]` tag, and a `[placeholder]` still
   waiting to be filled in. One pass rather than three, with links, code spans
   and `[[wikilinks]]` matched first and handed straight back — so nothing
   here reaches inside a link that was already made, a span meant to read
   literally, or the one bracket form the file format uses for something else.

   Each match keeps every character it was written with, brackets included.
   That is not only honest about what is in the file — clicking a rendered
   note drops the caret into that exact text, and the arithmetic that finds
   the spot (rawOffsetForVisible in the drawer) works by counting characters
   that survive rendering. A chip that dropped its brackets would be two
   characters the count could not see. */
const MD_LATE_RE = new RegExp([
  '<a\\b[^>]*>[\\s\\S]*?<\\/a>',                   // a link the pass below already made
  '<code>[\\s\\S]*?<\\/code>',                     // meant to read literally
  '\\[\\[[^\\]\\n]*\\]\\]',                        // a wikilink, which is not a placeholder
  '(https?:\\/\\/[^\\s<>()]+[^\\s<>().,;:!?\'"])',  // 1: a URL on its own
  '(\\[[A-Za-z][\\w-]*::[^\\]]*\\])',              // 2: [key:: value]
  '(\\[[^\\[\\]\\n]+\\](?!\\())'                   // 3: [placeholder]
].join('|'), 'g');

function mdInline(s){
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[\s(])_([^_]+)_/g, '$1<em>$2</em>')
    // A lone "[path]" placeholder — see claudeHref above — has no following
    // (url), so it never matches this. MD_LATE_RE picks it up instead.
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(MD_LATE_RE, (whole, url, tag, hole) => {
      if (url) return '<a href="' + url + '" target="_blank" rel="noopener">' + url + '</a>';
      if (tag) return '<em class="mdtag">' + tag + '</em>';
      if (hole) return '<em class="mdhole">' + hole + '</em>';
      return whole;
    });
}
/* The same link opens in a new tab when Tenon's Markdown drew it. The React
   views draw a title through kanban/ui/InlineMd.tsx, whose links carry no
   target of their own, and a plain click on one would take the board's tab
   away. Capture phase, so the target is set before the browser follows it. */
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('.mdinline a[href]');
  if (a) { a.target = '_blank'; a.rel = 'noopener'; }
}, true);
/* A prompt is written to be handed to Claude, so the board can do the handing
   rather than leaving it as a copy-and-paste. claude.ai/new?q= opens a fresh
   chat with the text already sitting in the box, unsent — which is the point,
   because most of these prompts still have a [path] to fill in before they go.
   Only prompts get this. A suggested message is for a person, not for Claude. */
function claudeHref(text){
  return 'https://claude.ai/new?q=' + encodeURIComponent(text);
}
function claudeLink(text){
  return '<a class="toclaude" href="' + claudeHref(text) + '" target="_blank" rel="noopener"' +
         ' title="Opens a new Claude chat with this prompt in the box, unsent">Open in Claude</a>';
}

/* ---- Chats on a task ----
   The engine and the modal itself live in ai_chat/ now, loaded above as
   AIChat — see ai_chat/README.md for the shape of that module and why it
   never stores a transcript of its own.

   What stays here is this board's own business: minting and persisting the
   `chat:` tag on a task line (that marks the list dirty, same as any other
   edit), drawing the "Chats" field inside the drawer, and wiring this
   board's shared click handler to the widget's API.

   A task carries a list rather than one conversation, because the work on a
   task is not one conversation. Reading the 360 responses, drafting the
   message that comes out of it and checking last quarter's wording are
   three, and keeping them apart is the point — each stays short enough to
   be worth resuming. */

// The stub below is the no-engine case, not a parked feature: on this machine
// server.py's AI_CHAT_DIR resolves to ../PACKAGES/ai_chat_engine and /claude.json
// answers, so the real AIChat loads and the buttons draw. Where that sibling
// folder is missing, or its dist/ was never built — a checkout of this repo on
// its own, or the board served statically — /ai-chat/ai-chat.js 404s and AIChat is never defined. Falling
// straight through to AIChat.create() would throw at the top level and stop the
// rest of this script (loadFile() included) from ever running, and the board
// would sit on the start screen forever with no error shown. The stub keeps
// every call site working with the feature simply switched off, the same
// "no engine, no buttons, not a crash" rule server.py already follows.
// A session getting filed, a run finishing, or the modal closing can all
// leave the drawer showing a stale "running" badge or an empty chat list —
// this is the one place that redraws it. It is also where a prompt run
// waiting to learn its own session id (see onPromptRunSend below) finds it:
// whichever row under its key wasn't there a moment ago, stamped before this
// moves on to the ordinary redraw.
function onSessionsChanged(index){
  if (state.pendingPromptRun) {
    const p = state.pendingPromptRun;
    const had = new Set((state.chats[p.key] || []).map(r => r.id));
    const fresh = ((index || {})[p.key] || []).find(r => !had.has(r.id));
    if (fresh) { notePrompt(p.key, fresh.id, p.raw); state.pendingPromptRun = null; }
  }
  state.chats = index || {};
  if (state.pendingChat) {
    const want = state.pendingChat;
    state.pendingChat = '';
    openChatByKey(want);
  }
  if (state.openTask) openDrawer(state.openTask);
}
/* Fired the instant a message leaves the composer, before any reply — the
   one moment "a prompt was actually run" rather than merely opened can be
   told apart from "the modal was opened and closed again". See "A prompt is
   used up by being run": this has to be on send rather than on the Ask Claude
   click that opens the modal, because opening one and closing it again must
   leave the prompt on the task. */
function onPromptRunSend(payload){
  const p = state.pendingPromptRun;
  if (!p || payload.session || payload.key !== p.key) return;
  const task = tasksByChatKey()[p.key];
  if (task) { removeBodyLine(task, p.raw); refreshView(); }
  // pendingPromptRun stays set, now waiting on onSessionsChanged above to
  // learn the session id the line's text gets recorded against.
}
function onChatChange(){ if (state.openTask) openDrawer(state.openTask); }
// The status fetch on load is the first time claudeOn() can go from false to
// true — the Ask Claude button on every prompt only exists once this has
// answered, so the whole view needs a redraw, not just the drawer.
function onChatStatusChanged(cfg){
  state.chatsOn = !!cfg;
  if (state.doc) renderView();
}

/* Where a chat window sits and how big it is, remembered the same way the
   drawer's own width and the timeline's label column are — a drag the owner does
   once should not repeat itself. Every chat opens at the last rect saved. */
function loadChatRect(){
  try {
    const raw = localStorage.getItem('bench-chat-rect');
    return raw ? JSON.parse(raw) : null;
  } catch (e) { return null; }
}
function saveChatRect(rect){
  try { localStorage.setItem('bench-chat-rect', JSON.stringify(rect)); } catch (e) {}
}

/* One AIChat instance per open chat, the way ai_canvas keeps one per card, so
   several can be open at once, each a free-floating window. Nothing docks to
   the bottom edge since 13 Oct 2026, when the PA bar there gave way to the
   focus prompt (10a-focus-prompt.js). The
   `hub` instance is never opened: it holds the status and the sessions index
   the drawer reads, and files and forgets sessions. Each chat window is its
   own instance in `chatWins`, found again by its session id, or by its owner
   key while it is a new chat not sent yet, and is taken down when it closes — unless a run is still
   going, in which case it stays hidden until the run ends, so closing a
   window never stops the work inside it. */
const chatWins = new Map();   // counter → { inst, newFor }
let chatWinSeq = 0;
let chatZ = 100;

function findChatWin(sessionId, ownerKey){
  for (const w of chatWins.values()) {
    const s = w.inst.session();
    if (sessionId ? s === sessionId : (!s && w.newFor === ownerKey)) return w.inst;
  }
  return null;
}

function focusChatWin(inst){
  for (const w of chatWins.values()) w.inst.setActive(w.inst === inst);
  inst.setZIndex(++chatZ);
}

function reapChatWins(){
  for (const [k, w] of chatWins) {
    const inst = w.inst;
    if (inst.isOpen() || inst.running()) continue;
    chatWins.delete(k);
    // After the event that closed it has finished, not inside it.
    setTimeout(() => inst.destroy(), 0);
  }
}

/* ---- The reply chime ----
   Every chat that replies plays a short sound when the reply is over: a soft
   two-note rise for done, one low note for an error or a stop. Drawn with Web
   Audio, so no file ships. Settings > Chime switches it off (`chime` in
   data/settings.json). The setting is read once; saving Settings reloads the page.

   Each chime is paired with a browser notification (notifyChime), so a reply
   that finishes while the tab is behind another window can still be seen. It
   asks for permission once, on a send (a user gesture), and does nothing when
   that is refused or the browser has no Notification. Clicking it brings the
   tab and then the chat or card the reply belongs to to the front. */
let chimeCtx = null, chimeAllowed = null;

function chimeOn(){
  if (chimeAllowed === null) {
    chimeAllowed = true;
    fetch(benchUrl('/settings.json')).then(r => r.json()).then(s => { chimeAllowed = !s || s.chime !== false; }).catch(() => {});
  }
  return chimeAllowed;
}

function playChime(kind){
  if (!chimeOn()) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  try {
    if (!chimeCtx) chimeCtx = new Ctx();
    if (chimeCtx.state === 'suspended') chimeCtx.resume();
    const notes = kind === 'done' ? [[659.25, 0], [880, 0.12]] : [[196, 0]];
    const t0 = chimeCtx.currentTime + 0.02;
    for (const [freq, at] of notes) {
      const osc = chimeCtx.createOscillator(), gain = chimeCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0 + at);
      gain.gain.exponentialRampToValueAtTime(0.12, t0 + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + (kind === 'done' ? 0.4 : 0.5));
      osc.connect(gain);
      gain.connect(chimeCtx.destination);
      osc.start(t0 + at);
      osc.stop(t0 + at + 0.55);
    }
  } catch (e) { /* no sound is not worth a broken reply */ }
}

function askNotifyPermission(){
  if (!chimeOn() || typeof Notification === 'undefined' || Notification.permission !== 'default') return;
  try { Notification.requestPermission(); } catch (e) { /* refused or unsupported: the chime still plays */ }
}

function notifyChime(kind, body, onClick){
  if (!chimeOn() || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    const n = new Notification(kind === 'done' ? 'Bench: reply finished' : 'Bench: reply failed', { body: body || '' });
    n.onclick = () => {
      try { window.focus(); if (onClick) onClick(); } catch (e) { /* nothing to bring forward */ }
      n.close();
    };
  } catch (e) { /* a notification is not worth a broken reply */ }
}

/* Wraps a window's run so the chime knows how it ended: an error line, a
   result flagged as an error, a stop or a thrown error is "error", anything
   else "done". */
function chimeWatch(run, ended){
  return async function*(payload, signal){
    let kind = 'done';
    try {
      for await (const line of run(payload, signal)) {
        if (line.indexOf('"board_error"') !== -1 || line.indexOf('"is_error":true') !== -1) {
          try {
            const d = JSON.parse(line);
            if (d.type === 'board_error' || (d.type === 'result' && d.is_error)) kind = 'error';
          } catch (e) { /* not a line to judge */ }
        }
        yield line;
      }
    } catch (e) {
      kind = 'error';
      throw e;
    } finally {
      if (signal && signal.aborted) kind = 'error';
      ended(kind);
    }
  };
}

/* What `@` in a chat offers: every task on the current list, Done included.
   The window shows the title; Claude gets the whole card as it is written in
   todo.md, with its bucket and state in front, and the link that opens it. */
const MENTION_CAP = 20;
function taskMention(t, bucket, stateName){
  return {
    id: taskKey(t),
    title: t.title,
    context: 'Bucket: ' + bucket + '\nState: ' + stateName + '\n\n' + serializeTask(t).join('\n'),
    link: '#!task=' + encodeTaskKey(taskKey(t)),
  };
}
function taskMentions(query){
  if (!state.doc) return [];
  const q = String(query || '').trim().toLowerCase();
  const hits = [];
  let order = 0;
  state.doc.buckets.forEach(b => b.tiers.forEach(ti => ti.tasks.forEach(t => {
    const text = t.title.toLowerCase();
    const at = q ? text.indexOf(q) : 0;
    if (at < 0) return;
    // Starts with it, then a word starts with it, then it sits inside a word;
    // open tasks ahead of Done ones, then board order.
    const rank = !q || at === 0 ? 0 : /\s/.test(text[at - 1]) ? 1 : 2;
    hits.push({ rank, done: t.done ? 1 : 0, order: order++, t, bucket: b.name, st: columnOf(t, ti.name) });
  })));
  hits.sort((a, b) => a.rank - b.rank || a.done - b.done || a.order - b.order);
  return hits.slice(0, MENTION_CAP).map(h => taskMention(h.t, h.bucket, h.st));
}

/* The chat engine's own requests (status, sessions, forget), under the board's
   base like everything else the board asks for. Its default paths are
   ai_chat_engine's, the routes server.py answers. */
const CHAT_ENDPOINTS = {
  status: benchUrl('/claude.json'), sessions: benchUrl('/claude/sessions.json'),
  transcript: benchUrl('/claude/transcript.json'), forget: benchUrl('/claude/forget'), run: benchUrl('/claude'),
};

function makeChatWin(newFor){
  let inst;
  // How the last run ended, and whether the window was running at its last
  // change: a change from running to not is the reply finishing.
  let lastEnd = 'done', wasRunning = false, lastTitle = '';
  // Set when a message goes out on the PA's key and cleared once the run it
  // started has ended — see "The PA panel" below. A PA conversation the focus
  // prompt started can be opened again as a window, through a `#!chat=` link,
  // and carried on there, so this is kept per window.
  // It holds what was asked, so the reply read back afterwards is matched to
  // this send rather than to an earlier turn — see paReadReply().
  let paWaiting = null;
  inst = AIChat.create({
    endpoints: CHAT_ENDPOINTS,
    windowed: true,
    thinkingOrbs: true,
    ownerLabel: chatOwnerLabel,
    // The PA's doing:/done: lines are the focus prompt's status, not part of
    // the conversation: taken out of what a window shows. See paStripStatus().
    // A PA run also carries the person's own words, for the shared board's
    // second check (the window's prompt is them, plus the preface on a first
    // message). paWaiting lives here, per window, so it is added here.
    transport: { run: chimeWatch((payload, signal) => chatRunStripped(
      (paWaiting && payload && payload.owner === PA_KEY) ? Object.assign({}, payload, { words: paWaiting.ask || '' }) : payload,
      signal), k => { lastEnd = k; }), transcript: chatTranscriptStripped },
    readOnlyHelp: '',
    // "Can write" in the head, drawn only while the list's claude.json has
    // "work": true. The server holds a writing run to its cwd and refuses
    // every data/*/todo.md, so the list still only changes through the board.
    writeSwitch: true,
    writeNote: chatWriteNote,
    onSessionsChanged,
    mentions: taskMentions,
    onSend: p => {
      lastTitle = chatOwnerLabel(p.key) || String(p.ask || '').replace(/\s+/g, ' ').trim().slice(0, 60);
      askNotifyPermission();
      if (p.key === PA_KEY) { paWaiting = { ask: p.ask || '' }; paBeforeSend(); }
      onPromptRunSend(p);
      // Last, so a throw above cannot leave it set with no run behind it. The
      // run starts straight after this. The engine tells the host about a
      // change only when a session list loads, which a resumed session never
      // triggers mid-run, so the start is noted here.
      wasRunning = true;
    },
    onChange: () => {
      const running = inst.running();
      if (wasRunning && !running) {
        playChime(lastEnd);
        notifyChime(lastEnd, lastTitle, () => {
          if (inst.dockState() === 'minimised') inst.expand();
          if (inst.isOpen()) focusChatWin(inst);
        });
      }
      wasRunning = running;
      if (paWaiting && !inst.running()) { const sent = paWaiting; paWaiting = null; paAfterReply(inst, sent); }
      reapChatWins(); onChatChange();
    },
    onRectChange: saveChatRect,
    onFocus: () => focusChatWin(inst),
  });
  const saved = loadChatRect();
  if (saved) inst.setRect(saved);
  inst.loadStatus();
  chatWins.set(++chatWinSeq, { inst, newFor });
  return inst;
}

function chatWriteNote(on){
  return on
    ? '(Writing is now switched on for this conversation: you can create and edit files inside this list\'s project folders (the list\'s projects folder when set, otherwise data/<list>/projects/), and nothing outside them. ' +
      'Anything said earlier about not being able to write no longer holds. The lists\' todo.md files stay refused: ' +
      'for a change to the list, end your reply with a fenced pa-changes block as before, and the board applies it.)'
    : '(Writing is now switched off again for this conversation: you can read, but not create or edit files.)';
}

function openChatWin(ownerId, ownerKey, sessionId, seed, o){
  const found = findChatWin(sessionId, ownerKey);
  if (found && found.isOpen()) {
    // Asked for again: brought forward.
    focusChatWin(found);
    return found;
  }
  const inst = found || makeChatWin(sessionId ? '' : ownerKey);
  if (sessionId) inst.openSession(ownerId, ownerKey, sessionId);
  else inst.openNew(ownerId, ownerKey, seed, o);
  focusChatWin(inst);
  return inst;
}

function chatOwnerLabel(taskId){
  if (taskId === PA_KEY) return 'The board · Julia';
  const loc = state.doc && locate(taskId);
  return loc ? loc.task.title : '';
}

const hub = (typeof AIChat !== 'undefined') ? AIChat.create({
  endpoints: CHAT_ENDPOINTS,
  windowed: true,
  thinkingOrbs: true,
  ownerLabel: chatOwnerLabel,
  // Worth explaining once, on the button that starts a chat, not on every
  // task's Chats section — see the Ask Claude / New chat tooltips.
  readOnlyHelp: '',
  onSessionsChanged, onSend: onPromptRunSend, onChange: onChatChange, onStatusChanged: onChatStatusChanged,
}) : null;

const chat = hub ? {
  available: hub.available,
  home: hub.home,
  sessionsFor: hub.sessionsFor,
  newOwnerKey: hub.newOwnerKey,
  forget: hub.forget,
  loadSessions: hub.loadSessions,
  loadStatus: hub.loadStatus,
  openNew: (ownerId, ownerKey, seed, o) => { openChatWin(ownerId, ownerKey, '', seed, o); },
  openSession: (ownerId, ownerKey, sessionId) => { openChatWin(ownerId, ownerKey, sessionId, ''); },
  isOpen: () => [...chatWins.values()].some(w => w.inst.isOpen()),
  closeChat: () => { for (const w of chatWins.values()) if (w.inst.isOpen()) w.inst.closeChat(); },
} : {
  available: () => false,
  renderSection: () => '',
  newOwnerKey: () => '',
  openNew: () => {},
  openSession: () => {},
  forget: () => Promise.resolve(),
  loadSessions: () => Promise.resolve(),
  loadStatus: () => {},
  /* Both of these are the board's, not the module's: the listener below calls
     them on every click, and a board loaded without ai_chat_engine would throw
     on the first one otherwise. */
  isOpen: () => false,
  closeChat: () => {},
};

/* A board link posted in a chat opens its card in this tab. The href differs
   from this page only after the `#`, which is what the hashchange listener in
   25-archiving.js already wakes on and what parseHash() already reads — so the
   opening is done, and all that is left is getting the chat window out of the
   way of the drawer underneath it.

   On document rather than on the chat window, which the module owns and
   replaces. A link to another page, or to this one's `#board`, is left alone:
   only a fragment naming a card or a session is a reason to close. */
document.addEventListener('click', e => {
  const a = e.target.closest && e.target.closest('a[href]');
  if (!a || !chat.isOpen()) return;
  let url;
  try { url = new URL(a.getAttribute('href'), location.href); } catch (_) { return; }
  if (url.origin !== location.origin || url.pathname !== location.pathname) return;
  if (!/!(task|chat)=/.test(url.hash)) return;
  chat.closeChat();
});

function claudeOn(){ return chat.available() && !state.locked; }

/* ---- The PA panel ----
   A chat about the whole list, owned by the board rather than by a card. See
   IMPROVEMENTS.md, "There is no way to talk to the PA while the board is in
   front of you." Since 13 Oct 2026 it is reached through the focus prompt
   (10a-focus-prompt.js), about one held element at a time, rather than a bar
   docked in the bottom-right corner. Its one fixed key is both the owner id and the owner key the
   sessions index files it under, so every path that turns an owner into a
   task (locate(), tasksByChatKey(), chatKeyFor()) simply finds none, and
   chatOwnerLabel() names it instead. It is never written onto a task line:
   no `chat:` tag, nothing marked dirty by opening it.

   No lock comes with it. `pa` writes todo.md while this tab autosaves the
   same file, so the two take turns: before a message goes out, anything
   unsaved here is saved; once the reply has landed, todo.md is read back
   from disk if it moved, through reload() — the same path the Reload button
   and a save refused with a 409 take — so a `pa` write is never saved over.
   The server's If-Match check on every PUT covers an edit made here while
   the reply is still coming. */
const PA_KEY = 'board-pa';
let paSaving = Promise.resolve();

/* The first message of a PA conversation, wrapped. The status lines it asks
   for are what the focus prompt shows while the reply comes in and once it has
   landed; paStripStatus() takes them out of anything else that shows the
   reply. */
function paPreface(ask){
  const ds = state.dataset || '';
  return '/pa ' + ask + '\n\n' +
    '(Sent from the to-do board\'s Julia prompt, a conversation about the list that starts either from one element the owner is holding on the board, ' +
    'which the "Focused element" line names, or from the whole list, which the "No focused element" line says. The owner\'s words follow that line. ' +
    'The list on screen is ' + (ds ? 'data/' + ds + '/todo.md, the dataset data/.current names' : 'the one data/.current names') +
    '. The board saved its unsaved changes before this message. This chat cannot write todo.md: for any change to the list, ' +
    'end your reply with a fenced pa-changes block, as the pa skill\'s "From a board chat" section describes, and the board applies it. ' +
    (BINDER_URL ? '' : 'Binder is not set up on this board, so there is no lead: leave `lead` out of every change. ') +
    PA_STATUS_ASK + ')';
}

/* What every reply in a PA conversation opens and closes with. Said in full in
   the first message and repeated short on each one after it. */
const PA_STATUS_ASK =
  'Start every reply in this conversation with one line "doing: <5 to 8 words, -ing form>" saying what you are about to do, ' +
  'and end it with one line "done: <one line, past tense, 10 words at most>" saying what you did, both before any pa-changes block. ' +
  'The board shows those two lines as the prompt\'s status.';
const PA_STATUS_AGAIN = '(As before: open with a "doing:" line and close with a "done:" line, before any pa-changes block.)';

/* The two status lines, read out of a reply as far as it has come. A run's
   text arrives a block at a time, never half a line, so `doing` can be read
   off the first block. */
function paStatusLines(text){
  const lines = String(text || '').split('\n');
  let doing = '', done = '';
  for (const l of lines) {
    const m = /^\s*doing:\s*(.+?)\s*$/i.exec(l);
    if (m) { doing = m[1]; break; }
    if (l.trim()) break;
  }
  for (const l of lines) { const m = /^\s*done:\s*(.+?)\s*$/i.exec(l); if (m) done = m[1]; }
  return { doing, done };
}

/* A reply with its doing: and done: lines taken out, for a window showing a
   PA conversation. Only a first line and a done: line on its own are touched,
   so a reply that never had them reads as it always did. */
function paStripStatus(text){
  return String(text || '')
    .replace(/^\s*doing:[^\n]*(\n+|$)/i, '')
    .replace(/(^|\n)[ \t]*done:[^\n]*(\n|$)/gi, '$1')
    .replace(/\n{3,}/g, '\n\n');
}

/* ---- The chat engine's run, read by the board ----
   The same POST and the same stream-json lines the engine's own transport
   reads (ai_chat_engine/src/transport.ts), kept here as well for two callers:
   the focus prompt, which runs the PA with no window, and every chat window,
   whose run and transcript go through the two wrappers below so a PA
   conversation's status lines never show in one. The engine's messages for a
   run that fails are kept word for word. */
async function* claudeRunLines(payload, signal){
  let res;
  try {
    res = await fetch(benchUrl('/claude'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Board': '1' },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (e) {
    throw new Error(signal && signal.aborted ? 'Stopped.' : 'Could not reach the helper — is it still running?');
  }
  if (!res.ok) {
    let msg = 'The helper refused it (HTTP ' + res.status + ')';
    try { const j = await res.json(); if (j && j.error) msg = j.error; } catch (e) { /* not JSON */ }
    throw new Error(msg);
  }
  if (!res.body) {
    // A stubbed fetch in a test hands back a plain body: read it whole.
    for (const line of (await res.text()).split('\n')) if (line.trim()) yield line.trim();
    return;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buf += dec.decode(chunk.value, { stream: true });
      let nl;
      while ((nl = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, nl).trim();
        buf = buf.slice(nl + 1);
        if (line) yield line;
      }
    }
  } catch (e) {
    throw new Error('The answer stopped coming: ' + ((e && e.message) || e));
  }
  if (buf.trim()) yield buf.trim();
}

/* One stream line with the status lines taken out of its text, for a PA run. */
function paStripLine(line){
  let d;
  try { d = JSON.parse(line); } catch (e) { return line; }
  if (d && d.type === 'assistant' && d.message && Array.isArray(d.message.content)) {
    d.message.content = d.message.content.map(b => b && b.type === 'text' ? Object.assign({}, b, { text: paStripStatus(b.text).trim() }) : b);
    return JSON.stringify(d);
  }
  if (d && d.type === 'result' && typeof d.result === 'string') {
    d.result = paStripStatus(d.result).trim();
    return JSON.stringify(d);
  }
  return line;
}

async function* chatRunStripped(payload, signal){
  const pa = payload && payload.owner === PA_KEY;
  for await (const line of claudeRunLines(payload, signal)) yield pa ? paStripLine(line) : line;
}

/* A transcript read back for a window: a turn the focus prompt sent, or any
   turn of a conversation filed under the PA's key, loses its status lines. */
async function chatTranscriptStripped(sessionId, cwd){
  const d = await getJSON('/claude/transcript.json?session=' + encodeURIComponent(sessionId) + '&cwd=' + encodeURIComponent(cwd || ''));
  const pa = (state.chats[PA_KEY] || []).some(r => r.id === sessionId);
  (d && d.turns || []).forEach(t => {
    if (!pa && !/\(Focused element:/.test(t.ask || '')) return;
    if (t.reply) t.reply = paStripStatus(t.reply).trim();
    if (Array.isArray(t.parts)) t.parts = t.parts.map(x => x && x.type === 'text' ? Object.assign({}, x, { text: paStripStatus(x.text).trim() }) : x);
  });
  return d;
}

function paBeforeSend(){
  if (state.locked || !state.doc || !state.dirty) return;
  paSaving = saveFile(true).catch(() => {});
}

/* Once a PA run has ended: todo.md read back if it moved, then the reply's
   pa-changes applied. A window's reply is read back from the transcript; the
   focus prompt, which read the reply off the stream itself, hands it in as
   `reply` and gets back what the board did with it. */
async function paAfterReply(inst, sent, reply){
  await paSaving;
  if (state.locked || !state.doc || modalEl) return;
  const { stamp, hash } = await diskVersion();
  const moved = !!stamp && ((hash && state.diskHash) ? hash !== state.diskHash : stamp !== state.diskStamp);
  if (moved) {
    const quiet = !hasOwnChanges();
    if (quiet) closeDrawer();                      // ids are rebuilt by the parse
    await reload();
    if (quiet) autoStatus('reloaded — Julia changed todo.md');
  }
  if (reply === undefined) {
    if (!inst) return;
    reply = await paReadReply(inst, sent);
  }
  if (!reply || state.locked || !state.doc || modalEl) return;
  // Signed in, the server's second check decides whether the changes apply
  // now or wait for the person (kanban/pa_check.py). No verdict is a hold.
  if (state.who && paChangesFromReply(reply).found) {
    const sid = (sent && sent.session) || (inst && inst.session ? inst.session() : '');
    let verdict = null;
    try { verdict = sid ? await getJSON('/claude/pa-check.json?session=' + encodeURIComponent(sid)) : null; }
    catch (e) { verdict = null; }               // a 404 or a failed fetch: no verdict
    const items = (verdict && Array.isArray(verdict.items)) ? verdict.items : paChangesFromReply(reply).items;
    const block = '```pa-changes\n' + JSON.stringify(items) + '\n```';
    if (!verdict || verdict.hold !== false) {
      paHoldChanges(inst, block, (verdict && verdict.why) || 'the check could not be read');
      return;
    }
    reply = block;
  }
  const out = applyPaChanges(reply);
  paShowOutcome(inst, out);
  return out;
}

/* ---- pa-changes: the PA asks, the board writes ----
   See IMPROVEMENTS.md, "A chat started on the board has no safe way to ask the
   PA for a change to the list." A board chat runs in Ask mode and cannot write
   todo.md, and should not: this tab holds the whole document and autosaves it.
   So `pa` ends its reply with a fenced block of requests instead,

     ```pa-changes
     [{ "kind": "move", "task": "k3x9qa", "column": "Doing" }]
     ```

   and the board reads it out of the reply, checks every request against the
   kinds below, and applies what passes through its own edit path as one
   undo step. The block stays in the reply as written, so what was asked for is
   on screen next to what the board says it did. The format is documented for
   the skill in agents/pa_agent/skills/pa/SKILL.md, "From a board chat"; change
   the two together.

   The reply is read back from the session's transcript rather than from the
   chat window, which does not hand its turns to the host. The run has ended by
   the time this runs, but the CLI's last write can trail it, so it asks a few
   times, and only takes a turn whose ask is the one just sent. A turn applied
   once is remembered and never applied again. */
const PA_CHANGE_KINDS = ['move', 'tick', 'date', 'add', 'edit', 'step', 'note', 'open', 'view', 'filter'];
/* Requests that change what the board shows and nothing in the file. They run
   even on a locked tab, and after every edit in the block, so an `open` lands
   on the card as it now is. */
const PA_ACTION_KINDS = ['open', 'view', 'filter'];
const PA_STEP_ACTIONS = ['tick', 'date', 'add', 'edit'];
const PA_EDIT_FIELDS = ['title', 'impact', 'effort', 'due', 'start', 'to', 'theme', 'lead', 'urgent', 'week'];
const PA_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const paApplied = new Set();

async function paReadReply(inst, sent){
  const sid = inst.session ? inst.session() : '';
  if (!sid) return '';
  const row = (state.chats[PA_KEY] || []).find(r => r.id === sid);
  const ask = String((sent && sent.ask) || '').trim();
  for (let i = 0; i < 5; i++) {
    try {
      const d = await getJSON('/claude/transcript.json?session=' + encodeURIComponent(sid) +
        '&cwd=' + encodeURIComponent((row && row.cwd) || ''));
      const turns = (d && d.turns) || [];
      const last = turns[turns.length - 1];
      if (last && last.reply && (!ask || String(last.ask || '').includes(ask))) {
        const key = sid + '#' + turns.length;
        if (paApplied.has(key)) return '';
        paApplied.add(key);
        return last.reply;
      }
    } catch (e) { /* not written yet, or gone */ }
    await new Promise(r => setTimeout(r, 400));
  }
  return '';
}

/* The last pa-changes block in a reply. `found` is false when there is none,
   which is the ordinary case: most replies change nothing. */
function paChangesFromReply(text){
  const re = /```pa-changes[^\n]*\n([\s\S]*?)```/g;
  let m, body = null;
  while ((m = re.exec(String(text || '')))) body = m[1];
  if (body === null) return { found: false, items: [], error: '' };
  let data;
  try { data = JSON.parse(body); }
  catch (e) { return { found: true, items: [], error: 'the pa-changes block is not valid JSON' }; }
  if (data && !Array.isArray(data) && Array.isArray(data.changes)) data = data.changes;
  if (!Array.isArray(data)) return { found: true, items: [], error: 'the pa-changes block is not a list' };
  return { found: true, items: data, error: '' };
}

/* A top-level task by its `id:` first, then by its exact title, then by the
   title ignoring case. Two tasks answering to one name is refused rather than
   guessed at. */
function paFindTask(ref){
  const want = String(ref == null ? '' : ref).trim();
  if (!want || !state.doc) return { error: 'no task named' };
  const all = [];
  for (const b of state.doc.buckets) for (const ti of b.tiers) for (const t of ti.tasks) all.push(t);
  const lower = want.toLowerCase();
  const tries = [
    all.filter(t => t.stableId && t.stableId === lower),
    all.filter(t => t.title === want),
    all.filter(t => String(t.title).toLowerCase() === lower),
  ];
  for (const hits of tries) {
    if (hits.length === 1) return { task: hits[0] };
    if (hits.length > 1) return { error: 'more than one task is called "' + want + '"' };
  }
  return { error: 'no task "' + want + '"' };
}

function paColumn(name){
  const want = String(name || '').trim().toLowerCase();
  const names = allTiers().concat(RESERVED_TIERS);
  return names.find(n => n.toLowerCase() === want) || '';
}
function paBucket(name){
  const want = String(name || '').trim().toLowerCase();
  return state.doc.buckets.find(b => b.name.toLowerCase() === want) || null;
}
function paOneLine(v){ return typeof v === 'string' && !/[\r\n]/.test(v); }

/* A field's new value, checked, or an error. The same values the drawer's own
   controls can set. */
function paFieldValue(field, value){
  /* A lead is a Binder organisation, so with no Binder set up it is refused
     rather than stored: the drawer has no field for it either. */
  if (field === 'lead' && !BINDER_URL) return { error: 'lead needs Binder, which this install does not have set up' };
  if (field === 'title') return paOneLine(value) && value.trim() ? { value: value.trim() } : { error: 'a title must be one non-empty line' };
  if (field === 'impact') return ['', 'low', 'med', 'high'].includes(value) ? { value } : { error: 'impact is low, med, high or ""' };
  if (field === 'effort') return ['', 'S', 'M', 'L'].includes(value) ? { value } : { error: 'effort is S, M, L or ""' };
  if (field === 'due' || field === 'start') return value === '' || PA_DATE_RE.test(String(value)) ? { value } : { error: field + ' must be YYYY-MM-DD or ""' };
  if (field === 'urgent' || field === 'week') return typeof value === 'boolean' ? { value } : { error: field + ' must be true or false' };
  if (field === 'to' || field === 'theme') return paOneLine(value) ? { value: value.trim() } : { error: field + ' must be one line' };
  if (field === 'lead') return paOneLine(value) ? { value: leadSlug(value) } : { error: 'lead must be one line' };
  return { error: 'unknown field "' + field + '"' };
}

/* Moves a task to a column, ticking or unticking it the way a drop on the
   board does: into Cancelled ticks it, dated today, with no blocked check,
   since a task can be decided against whatever it waits on. Returns an
   error, or ''. */
function paMoveTo(t, column, bucket){
  if (column === DONE_COL) {
    const msg = blockedMessage(allItems(), t.blockedBy || []);
    if (msg) return msg;
    if (bucket) paMoveTo(t, TODO_TIER, bucket);
    finishTask(t);
    t.dirty = true;
    return '';
  }
  tickForColumn(t, column);
  const loc = locate(t.id);
  const target = ensureTier(bucket || loc.bucket, column);
  if (target !== loc.tier) {
    loc.tier.tasks.splice(loc.index, 1);
    target.tasks.unshift(t);
  }
  t.dirty = true;
  return '';
}

/* A step by its `id:` or its text, under one task. */
function paFindStep(t, ref){
  const want = String(ref == null ? '' : ref).replace(/\s+/g, ' ').trim();
  if (!want) return { error: 'no step named' };
  const lower = want.toLowerCase();
  const steps = subSteps(t);
  const tries = [
    steps.filter(s => s.stableId && s.stableId === lower),
    steps.filter(s => s.clean === want),
    steps.filter(s => s.clean.toLowerCase() === lower),
  ];
  for (const hits of tries) {
    if (hits.length === 1) return { step: hits[0] };
    if (hits.length > 1) return { error: 'more than one step under "' + t.title + '" is called "' + want + '"' };
  }
  return { error: 'no step "' + want + '" under "' + t.title + '"' };
}

/* Text that goes onto a line the file reads tags and boxes out of. A tag typed
   into it would be read as one, so dates go in their own fields. */
function paPlainLine(v, what){
  if (!paOneLine(v) || !v.trim()) return { error: what + ' must be one non-empty line' };
  if (/`|\[[A-Za-z-]+::/.test(v)) return { error: what + ' cannot carry tags or backticks' };
  return { value: v.trim() };
}

/* One step: tick it, date it, add one under a task, or reword one. The step is
   named by `step` (its `id:` or its text), and `task` narrows it; a step's
   `id:` alone is enough. */
function paApplyStep(req){
  const action = String(req.action || '');
  if (!PA_STEP_ACTIONS.includes(action)) return { error: 'step needs an action: ' + PA_STEP_ACTIONS.join(', ') };
  let t = null, step = null;
  if (req.task !== undefined && req.task !== '') {
    const found = paFindTask(req.task);
    if (found.error) return { error: found.error };
    t = found.task;
  }
  if (action === 'add') {
    if (!t) return { error: 'adding a step needs the task' };
    const text = paPlainLine(req.text, 'a step');
    if (text.error) return { error: text.error };
    const dates = {};
    for (const f of ['due', 'start']) {
      if (req[f] === undefined) continue;
      const v = paFieldValue(f, req[f]);
      if (v.error) return { error: v.error };
      dates[f] = v.value;
    }
    const p = bodyParts(t);
    p.subs.push('  - [ ] ' + text.value + ' `id:' + mintId(idsInDoc(state.doc)) + '`');
    rebuildBody(t, p.notes, p.subs, p.subsAt);
    const line = t.body.findIndex(l => l.indexOf(text.value + ' `id:') > -1);
    if (Object.keys(dates).length) {
      const f = readSub(t, line);
      Object.assign(f, dates);
      writeSub(t, line, f);
    }
    t.dirty = true;
    return { done: 'added a step "' + text.value + '" to "' + t.title + '"' };
  }
  if (t) {
    const f = paFindStep(t, req.step);
    if (f.error) return { error: f.error };
    step = f.step;
  } else {
    const hit = locateSub(String(req.step == null ? '' : req.step).trim().toLowerCase());
    if (!hit || !hit.loc) return { error: 'no step with id "' + (req.step || '') + '"; name the task as well' };
    t = hit.loc.task; step = hit.step;
  }
  const label = '"' + step.clean + '" under "' + t.title + '"';
  if (action === 'tick') {
    const on = req.done !== false;
    if (on && !step.done) {
      const msg = blockedMessage(allItems(), (step.blockedBy || []).concat(t.blockedBy || []));
      if (msg) return { error: msg };
    }
    if (step.done !== on) toggleSub(t, step.line);
    t.dirty = true;
    return { done: (on ? 'ticked ' : 'unticked ') + label };
  }
  if (action === 'date') {
    const f = readSub(t, step.line);
    const said = [];
    for (const k of ['due', 'start']) {
      if (req[k] === undefined) continue;
      const v = paFieldValue(k, req[k]);
      if (v.error) return { error: v.error };
      f[k] = v.value;
      said.push(k + ' ' + (v.value || 'cleared'));
    }
    if (!said.length) return { error: 'a step date needs due or start' };
    writeSub(t, step.line, f);
    return { done: 're-dated ' + label + ': ' + said.join(', ') };
  }
  const text = paPlainLine(req.text, 'a step');
  if (text.error) return { error: text.error };
  const f = readSub(t, step.line);
  f.title = text.value;
  writeSub(t, step.line, f);
  return { done: 'reworded ' + label + ' to "' + text.value + '"' };
}

/* A note on a task: one line added after the ones already there, or, with
   `replaces` naming an existing note line's text, that line swapped. */
function paApplyNote(req, t){
  const text = paOneLine(req.text) && req.text.trim() ? req.text.trim() : '';
  if (!text) return { error: 'a note must be one non-empty line' };
  if (/^\[[ xX]\]/.test(text)) return { error: 'a note cannot start with a tick box' };
  const p = bodyParts(t);
  if (req.replaces !== undefined) {
    const want = String(req.replaces).replace(/^\s*-\s*/, '').trim();
    const hits = [];
    p.notes.forEach((l, i) => { if (l.replace(/^\s*-\s*/, '').trim() === want && /^\s{0,2}-\s/.test(l)) hits.push(i); });
    if (hits.length !== 1) return { error: hits.length ? 'more than one note reads "' + want + '"' : 'no note reads "' + want + '"' };
    p.notes[hits[0]] = p.notes[hits[0]].replace(/^(\s*-\s*).*$/, '$1' + text);
    rebuildBody(t, p.notes, p.subs, p.subsAt);
    t.dirty = true;
    return { done: 'reworded a note on "' + t.title + '"' };
  }
  p.notes.splice(p.subsAt, 0, '  - ' + text);
  rebuildBody(t, p.notes, p.subs, p.subsAt + 1);
  t.dirty = true;
  return { done: 'added a note to "' + t.title + '"' };
}

/* The three requests that only change what the board shows. Each returns the
   line to report and a `later` to run once the edits are drawn. */
function paApplyAction(req){
  const kind = String(req.kind || '');
  if (!state.doc) return { error: 'no list is open' };
  if (kind === 'open') {
    const ref = req.task !== undefined ? req.task : req.step;
    const key = String(ref == null ? '' : ref).trim();
    const sub = key && locateSub(key.toLowerCase());
    const found = sub ? { task: sub.loc.task } : paFindTask(key);
    if (found.error) return { error: found.error };
    const open = sub ? sub.step.stableId : (found.task.stableId || found.task.title);
    return { done: 'opened "' + (sub ? sub.step.clean : found.task.title) + '"', later: () => openTaskByKey(open) };
  }
  if (kind === 'view') {
    const want = String(req.view || '').trim().toLowerCase();
    const def = viewDefs().find(d => d.id === want);
    if (!def) return { error: 'no view "' + (req.view || '') + '"; the views are ' + viewDefs().map(d => d.id).join(', ') };
    return { done: 'switched to the ' + def.id + ' view', later: () => { state.view = def.id; syncHash(true); renderView(); } };
  }
  const raw = req.buckets !== undefined ? req.buckets : req.bucket;
  const names = (Array.isArray(raw) ? raw : [raw]).map(n => String(n == null ? '' : n).trim()).filter(Boolean);
  if (!names.length) return { error: 'filter needs a bucket, a list of buckets, or "all"' };
  const picked = [];
  if (!(names.length === 1 && names[0].toLowerCase() === 'all')) {
    for (const n of names) {
      const b = paBucket(n);
      if (!b) return { error: 'no bucket "' + n + '"' };
      picked.push(b.name);
    }
  }
  return {
    done: picked.length ? 'filtered to ' + picked.join(', ') : 'showing every bucket',
    later: () => { state.bucketFilter = new Set(picked); renderTabs(); refreshView(); },
  };
}

/* One request, applied, or refused with a reason. Returns { done } or
   { error }, where done is a short line saying what happened. */
function paApplyOne(req){
  if (!req || typeof req !== 'object' || Array.isArray(req)) return { error: 'a request must be an object' };
  const kind = String(req.kind || '');
  if (!PA_CHANGE_KINDS.includes(kind)) return { error: 'unknown kind "' + kind + '"' };
  if (PA_ACTION_KINDS.includes(kind)) return paApplyAction(req);
  if (kind === 'step') return paApplyStep(req);

  if (kind === 'add') {
    if (!paOneLine(req.title) || !req.title.trim()) return { error: 'add needs a one-line title' };
    const bucket = req.bucket ? paBucket(req.bucket) : state.doc.buckets[0];
    if (!bucket) return { error: 'no bucket "' + req.bucket + '"' };
    const column = req.column ? paColumn(req.column) : TODO_TIER;
    if (!column || isTickedCol(column)) return { error: 'add cannot go into "' + (req.column || '') + '"' };
    const t = { id: uid(), done: false, title: req.title.trim(), bold: true, impact: '', effort: '', due: '', start: '', to: '', theme: '', lead: '',
                urgent: false, week: false, slug: '', blockedBy: [], rank: null, extra: [], body: [], raw: '', dirty: true };
    for (const f of PA_EDIT_FIELDS) {
      if (f === 'title' || req[f] === undefined) continue;
      const v = paFieldValue(f, req[f]);
      if (v.error) return { error: v.error };
      t[f] = v.value;
    }
    if (req.note !== undefined) {
      if (!paOneLine(req.note)) return { error: 'a note must be one line' };
      if (req.note.trim()) t.body.push('  - ' + req.note.trim());
    }
    t.stableId = mintId(idsInDoc(state.doc));
    ensureTier(bucket, column).tasks.push(t);
    return { done: 'added "' + t.title + '" to ' + bucket.name + ' · ' + column };
  }

  const found = paFindTask(req.task);
  if (found.error) return { error: found.error };
  const t = found.task;

  if (kind === 'note') return paApplyNote(req, t);
  if (kind === 'move') {
    const column = paColumn(req.column);
    if (!column) return { error: 'no column "' + (req.column || '') + '"' };
    const bucket = req.bucket ? paBucket(req.bucket) : null;
    if (req.bucket && !bucket) return { error: 'no bucket "' + req.bucket + '"' };
    const err = paMoveTo(t, column, bucket);
    return err ? { error: err } : { done: 'moved "' + t.title + '" to ' + (bucket ? bucket.name + ' · ' : '') + column };
  }
  if (kind === 'tick') {
    const on = req.done !== false;
    if (on) {
      const msg = blockedMessage(allItems(), t.blockedBy || []);
      if (msg) return { error: msg };
    }
    setDone(t, on);
    return { done: (on ? 'ticked "' : 'unticked "') + t.title + '"' };
  }
  if (kind === 'date') {
    const said = [];
    for (const f of ['due', 'start']) {
      if (req[f] === undefined) continue;
      const v = paFieldValue(f, req[f]);
      if (v.error) return { error: v.error };
      said.push([f, v.value]);
    }
    if (!said.length) return { error: 'date needs due or start' };
    said.forEach(([f, v]) => { t[f] = v; });
    t.dirty = true;
    return { done: 're-dated "' + t.title + '": ' + said.map(([f, v]) => f + ' ' + (v || 'cleared')).join(', ') };
  }
  // edit
  const field = String(req.field || '');
  if (!PA_EDIT_FIELDS.includes(field)) return { error: 'unknown field "' + field + '"' };
  const v = paFieldValue(field, req.value);
  if (v.error) return { error: v.error };
  const was = t.title;
  t[field] = v.value;
  t.dirty = true;
  return { done: 'set ' + field + ' on "' + was + '" to ' + JSON.stringify(v.value) };
}

/* Everything in the block, as one undo step. A burst of edits still open from
   just before is closed first, and this one is closed straight after, so the
   Undo button takes back exactly the PA's changes and nothing either side. */
function applyPaChanges(reply){
  const parsed = paChangesFromReply(reply);
  const out = { found: parsed.found, applied: [], refused: [] };
  if (!parsed.found) return out;
  if (parsed.error) { out.refused.push(parsed.error); return out; }
  if (!state.doc) { out.refused.push('no list is open'); return out; }

  const later = [];
  let edited = false;
  const edits = parsed.items.filter(r => !(r && PA_ACTION_KINDS.includes(String(r.kind || ''))));
  if (edits.length && !state.locked && undoTimer !== null) { clearTimeout(undoTimer); undoTimer = null; undoBaseline = docText(); }
  for (const req of parsed.items) {
    const isAction = req && PA_ACTION_KINDS.includes(String(req.kind || ''));
    if (!isAction && state.locked) { if (!out.refused.includes('the board is locked')) out.refused.push('the board is locked'); continue; }
    const r = paApplyOne(req);
    if (r.error) { out.refused.push(r.error); continue; }
    out.applied.push(r.done);
    if (r.later) later.push(r.later);
    else edited = true;
  }
  if (edited) {
    markDirty();
    clearTimeout(undoTimer); undoTimer = null; undoBaseline = docText();
    refreshView();
    if (state.openTask && locate(state.openTask)) openDrawer(state.openTask);
  }
  later.forEach(fn => fn());
  return out;
}

/* What the board did with the block: on the chat's own header, so it sits
   with the reply, on the status line, and a toast for anything refused. */
function paShowOutcome(inst, out){
  if (!out || !out.found) { if (inst && inst.setHeader) inst.setHeader(null); return; }
  const n = out.applied.length, r = out.refused.length;
  const line = (n ? n + ' change' + (n === 1 ? '' : 's') + ' applied' : 'nothing applied') +
    (r ? ' · ' + r + ' refused: ' + out.refused.join('; ') : '');
  if (inst && inst.setHeader) inst.setHeader({ subtitle: line });
  $('#status').textContent = 'Julia: ' + (n ? out.applied.join('; ') : 'nothing applied') + (r ? ' — ' + r + ' refused' : '');
  if (r) showToast('Julia\'s change refused: ' + out.refused.join('; '), 'blocked');
}

/* Changes the shared board's check held: listed, with why, and applied only
   when the person accepts. Undo still takes them back as one step. */
function paHoldChanges(inst, block, why){
  const items = paChangesFromReply(block).items;
  const rows = items.map(it => '<li>' + esc(paDescribe(it)) + '</li>').join('');
  showModal('Apply Julia\'s changes?',
    esc('They wait for you because ' + why + '.'),
    '<ul class="pa-held">' + rows + '</ul>',
    [{ label: 'Not now' },
     { label: 'Apply ' + items.length + ' change' + (items.length === 1 ? '' : 's'), primary: true,
       run: () => paShowOutcome(inst, applyPaChanges(block)) }]);
  if (inst && inst.setHeader) inst.setHeader({ subtitle: 'changes waiting for you' });
}

/* One change in plain words, for the held list. */
function paDescribe(it){
  if (!it || typeof it !== 'object') return String(it);
  const what = it.task || it.step || it.title || '';
  const rest = Object.keys(it).filter(k => !['kind', 'task', 'step', 'title'].includes(k))
    .map(k => k + ' ' + JSON.stringify(it[k])).join(', ');
  return (it.kind || 'change') + (what ? ' "' + what + '"' : '') + (rest ? ': ' + rest : '');
}

/* A top-level task by its exact title — the only thing durable enough to
   name a task from outside todo.md, since t.id is 'a counter reset on every
   load and would not survive a task moving between two loads. Used by
   drainAttachQueue() below: /pa-attach can only tell the board which task by
   what it saw when it ran, and by the time the board next loads, that is
   what it still has to go on. */
function findTaskByTitle(title){
  if (!title || !state.doc) return null;
  for (const b of state.doc.buckets) for (const ti of b.tiers) for (const t of ti.tasks) {
    if (t.title === title) return t;
  }
  return null;
}

/* What /pa-attach, or a session picked up from a terminal while the board
   was closed, left in data/<dataset>/attach-queue.json — see
   attach_queue_path() in server.py for why the skill cannot write this
   itself. Called only from loadFile(), after state.locked is confirmed
   false: this mints a `chat:` key through the ordinary edit path for any
   task that needs one, which is a write to todo.md and must never run on a
   demo, a backup preview, or a locked tab.

   An entry whose task cannot be found by title — renamed or deleted since
   the skill ran — is written back rather than dropped, so nothing queued is
   silently lost; it simply waits for the next load, in case the rename gets
   undone or was itself a mistake. */
async function drainAttachQueue(){
  if (!chat.available()) return;
  let items;
  try {
    items = await getJSON('/attach-queue.json');
  } catch (err) { return; }
  if (!Array.isArray(items) || !items.length) return;

  const left = [];
  let filed = 0;
  for (const item of items) {
    const task = item && findTaskByTitle(item.title);
    if (!task || !item.session || !item.cwd) { left.push(item); continue; }
    const key = chatKeyFor(task, true);
    try {
      await postJSON('/claude/attach', { owner: key, session: item.session, cwd: item.cwd, title: item.title || '' });
      filed++;
    } catch (err) { left.push(item); }
  }
  if (!filed) return;

  await postJSON('/attach-queue.json', left).catch(() => {});
  await chat.loadSessions();
  $('#status').textContent = filed + ' conversation' + (filed === 1 ? '' : 's') +
    ' attached from ' + (filed === 1 ? 'the terminal' : 'terminal sessions') + ' — save to apply';
}

/* What an agent asks of a sub-task, applied through the board's own edit path.
   An agent never writes todo.md, so when it finishes it leaves "tick sub-task
   <id>" in data/<dataset>/tick-queue.json (core/tick_queue.py) and this reads
   the file on every load.

   Three rules decide what happens to each request. It is applied only when it
   comes from the agent the sub-task is assigned to (`[to::]`), so no agent can
   tick a review and approve its own work; a request from anyone else is refused
   and cleared, since waiting would not change the answer. A sub-task still
   waiting on an unfinished blocker is refused the same way, and one already
   ticked is cleared without a word. And the Implement tick is the one
   that moves the card, to Reviewing: a ticked Plan leaves it in Doing, because
   the work has only started.

   A request whose sub-task is not in this list is left where it is rather than
   dropped, the way attach-queue.json leaves a title that has been renamed. What
   was dealt with is removed by id, so a request that arrived while this ran is
   not written over.

   Nothing approves a plan or a piece of work but the owner: a Review the plan
   or Review the work sub-task is assigned to the owner, so no agent's tick
   can reach it, and the board ticks none on the agent's behalf. The agent a
   sub-task is assigned to is a bucket's agent ("Personal family agent"). */

/* The other request on the queue: hand a task over. The bucket agents leave one
   for a task carrying `[to::]` an agent with none of the sub-tasks a handover
   lays out (unhanded() in agents/bucket-agent/bucket_work.py), which is how a tag
   written straight into the file becomes a real handover rather than a card that
   looks delegated with nobody working it. It is done by handOver(), the same
   function the drawer's Delegate to calls, so the card gets exactly what it would
   have got from the owner. Applied only while the task's `[to::]` still names that
   agent: a tag taken off or changed since is the owner's later word. handOver() itself
   does nothing to a task already handed over. Returns 'wait' while the task is
   not in this list, 'handed' when the sub-tasks were laid out, or 'cleared'. */
function drainHandover(it){
  const want = String(it.handover || '').trim().toLowerCase();
  let t = null;
  for (const b of state.doc.buckets)
    for (const tier of b.tiers)
      for (const x of tier.tasks) if (!t && x.stableId === want) t = x;
  if (!t) return 'wait';
  const who = agentOf(it.to);
  if (t.done || !who || agentOf(t.to) !== who) return 'cleared';
  return handOver(t, who) ? 'handed' : 'cleared';
}

/* The third request: move a card to Reviewing, with a link to its draft. The
   content strategist agent's evening run leaves one per post it writes
   (AGENTS/content-strategist-agent/hooks.py), since it may not write todo.md
   either. Narrow on purpose: only on the `content` list, only from that agent
   and only into Reviewing, so it says "this draft is ready" and cannot be used
   to rearrange a board. Anything else is refused and cleared. The draft goes on
   the card as `- Draft: <path>`, replacing an older one, above any sub-tasks.
   Returns 'wait' while the card is not in this list, then 'moved', 'linked'
   (already in Reviewing, link added), 'refused' or 'cleared'. */
const MOVE_DATASET = 'content';
const MOVE_AGENT = 'Content strategist agent';
function drainMove(it){
  if (state.dataset !== MOVE_DATASET || String(it.by || '').trim() !== MOVE_AGENT ||
      String(it.column || '').trim() !== WAIT_COL) return 'refused';
  const want = String(it.move || '').trim().toLowerCase();
  let t = null;
  for (const b of state.doc.buckets)
    for (const tier of b.tiers)
      for (const x of tier.tasks) if (!t && x.stableId === want) t = x;
  if (!t) return 'wait';
  if (t.done) return 'cleared';
  let linked = false;
  const draft = String(it.draft || '').trim();
  if (/^\/\S.*\.md$/.test(draft) && !t.body.some(l => l.trim() === '- Draft: ' + draft)) {
    const line = '  - Draft: ' + draft;
    const old = t.body.findIndex(l => /^ {2}- Draft:/.test(l));
    const step = subSteps(t)[0];
    if (old > -1) t.body[old] = line;
    else t.body.splice(step ? step.line : t.body.length, 0, line);
    linked = true;
  }
  const cur = locate(t.id);
  if (cur && cur.tier.name !== WAIT_COL && !isTickedCol(cur.tier.name)) {
    cur.tier.tasks.splice(cur.index, 1);
    ensureTier(cur.bucket, WAIT_COL).tasks.unshift(t);
    return 'moved';
  }
  return linked ? 'linked' : 'cleared';
}

/* What a drain applied leaves its queue only with the save that writes it.
   The ids ride on the document, by queue, and go out with its next save
   (saveFile()), and the server takes them out of the queue once that save has
   landed (clear_queued() in kanban/server.py). Kept on the document rather
   than the tab, so whatever replaces the document from the file (a reload,
   the watcher, a tab closed before it saved) forgets them with it, and they
   wait to be applied again. What was refused, or was already done in a list
   with nothing of this tab's to save, is cleared at once. */
function queuedOn(doc){
  if (!doc.queued) doc.queued = { tick: [], add: [] };
  return doc.queued;
}
function holdQueued(kind, ids){
  if (!ids.length) return;
  const held = queuedOn(state.doc)[kind];
  ids.forEach(id => { if (held.indexOf(id) < 0) held.push(id); });
}
/* After a save that held them has landed. */
function unqueue(doc, sent){
  if (!doc || !doc.queued) return;
  ['tick', 'add'].forEach(k => { doc.queued[k] = doc.queued[k].filter(id => sent[k].indexOf(id) < 0); });
}

/* New tasks the Offdesk core asked for (the PA or one of its agents, through
   bench_mcp), left in data/<dataset>/add-queue.json by core/add_queue.py and
   applied here through the board's own edit path, since nothing else writes
   todo.md. Each entry's id is the new task's `id:`, so it is added once: a
   task already carrying that id means it was added before and only the entry
   is cleared. One the board cannot add (its bucket has gone, a column only the
   owner fills) is sent back as refused with why, and stays in the file
   unapplied. What was added is cleared by the save that writes it (queuedOn()).
   Who asked goes in the log through the server (credit_core()). */
let addDraining = false;
async function drainAddQueue(){
  if (addDraining) return;
  addDraining = true;
  try { await drainAddQueueOnce(); } finally { addDraining = false; }
}
function addFromQueue(it, taken){
  const id = String(it.id || '').trim().toLowerCase();
  if (!/^[a-z0-9]{6}$/.test(id)) return 'not an id the board can write';
  if (taken.has(id)) return 'added';
  if (it.op) return changeFromQueue(it, id, taken);
  const title = String(it.title || '').replace(/\s+/g, ' ').trim();
  if (!title || /`|::/.test(title)) return 'not a title the board can write';
  const want = String(it.bucket || '').trim().toLowerCase();
  const bucket = state.doc.buckets.find(b => b.name.toLowerCase() === want);
  if (!bucket) return 'no bucket called ' + String(it.bucket || '').slice(0, 60);
  const col = String(it.column || TODO_TIER).trim();
  const tier = bucket.tiers.find(x => x.name.toLowerCase() === col.toLowerCase());
  const name = tier ? tier.name : [TODO_TIER, BACKLOG_TIER].find(x => x.toLowerCase() === col.toLowerCase());
  if (!name) return 'no column called ' + col.slice(0, 60) + ' in ' + bucket.name;
  if (name === DOING_TIER || name === WAIT_COL || isTickedCol(name)) return 'only the owner puts a task in ' + name;
  const t = parseTask(['- [ ] **' + title + '**']);
  t.due = /^\d{4}-\d{2}-\d{2}$/.test(String(it.due || '')) ? String(it.due) : '';
  t.refs = (Array.isArray(it.refs) ? it.refs : []).map(r => String(r).trim()).filter(r => readRef(r));
  t.stableId = id;
  t.dirty = true;
  ensureTier(bucket, name).tasks.push(t);
  taken.add(id);
  return 'new';
}
/* A change to a task already on the board, from a person's own PA or key
   (kanban/server_core.py change(), which checked it against the board when it
   was asked): `op` is edit, note, agenda, sub, sub_edit or delete, `task` the
   task's id. Applied the way the drawer would make it. Each is safe to apply
   twice, for a drain whose clean-up was lost: a field is set, a note or a topic
   already there is not written again, a new sub-task carries the entry's id,
   and a task already gone is gone. Returns 'changed', 'added' (nothing left to
   do) or why it cannot be applied. */
function taskByStableId(sid){
  for (const b of state.doc.buckets)
    for (const tier of b.tiers)
      for (let i = 0; i < tier.tasks.length; i++)
        if (tier.tasks[i].stableId === sid) return { bucket: b, tier, index: i, task: tier.tasks[i] };
  return null;
}
const QUEUE_COLUMNS = () => [TODO_TIER, BACKLOG_TIER, DOING_TIER, WAIT_COL, DONE_COL, CANCELLED_COL];
const AGENDA_HEAD_RE = /^(\s*)-\s+Agenda\s*:\s*$/i;
function queuedText(v){ return String(v == null ? '' : v).replace(/\s+/g, ' ').trim(); }
function queuedDate(v){ const s = String(v || ''); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : ''; }
function queuedPlain(v){ return !!v && !/`|::/.test(v); }
function queuedPad(n){ return ' '.repeat(n); }
function noteAtSteps(t, line){
  const p = bodyParts(t);
  p.notes.splice(p.subsAt, 0, line);
  rebuildBody(t, p.notes, p.subs, p.subsAt + 1);
}
function agendaFromQueue(t, it){
  const topic = queuedText(it.topic);
  if (!queuedPlain(topic)) return 'not a topic the board can write';
  let h = t.body.findIndex(l => AGENDA_HEAD_RE.test(l));
  if (h < 0) {
    if (it.remove) return 'added';
    noteAtSteps(t, '  - Agenda:');
    h = t.body.findIndex(l => AGENDA_HEAD_RE.test(l));
  }
  const hi = leadIndent(t.body[h]);
  let end = h + 1;
  while (end < t.body.length && t.body[end].trim() && leadIndent(t.body[end]) > hi) end++;
  const topicAt = [];
  for (let i = h + 1; i < end; i++) if (leadIndent(t.body[i]) === hi + 2) topicAt.push(i);
  const same = topicAt.find(i => t.body[i].trim().replace(/^-\s*/, '').trim().toLowerCase() === topic.toLowerCase());
  if (it.remove) {
    if (same === undefined) return 'added';
    let stop = same + 1;
    while (stop < end && leadIndent(t.body[stop]) > hi + 2) stop++;
    t.body.splice(same, stop - same);
  } else {
    if (same !== undefined) return 'added';
    const lines = [queuedPad(hi + 2) + '- ' + topic];
    const context = queuedText(it.context);
    if (context && queuedPlain(context)) lines.push(queuedPad(hi + 4) + '- ' + context);
    t.body.splice(end, 0, ...lines);
  }
  return 'changed';
}
function moveFromQueue(loc, it){
  const t = loc.task;
  const want = String(it.bucket || loc.bucket.name).toLowerCase();
  const bucket = state.doc.buckets.find(b => b.name.toLowerCase() === want);
  if (!bucket) return 'no bucket called ' + String(it.bucket).slice(0, 60);
  const col = String(it.column || loc.tier.name);
  const tier = bucket.tiers.find(x => x.name.toLowerCase() === col.toLowerCase());
  const name = tier ? tier.name : QUEUE_COLUMNS().find(x => x.toLowerCase() === col.toLowerCase());
  if (!name) return 'no column called ' + col.slice(0, 60) + ' in ' + bucket.name;
  /* Done and Cancelled tick it, anything else unticks it, and into Cancelled
     dates the tick today: what dragging it there does (tickForColumn()). */
  tickForColumn(t, name);
  if (bucket !== loc.bucket || name !== loc.tier.name) {
    loc.tier.tasks.splice(loc.tier.tasks.indexOf(t), 1);
    ensureTier(bucket, name).tasks.unshift(t);
  }
  return 'changed';
}
function changeFromQueue(it, id, taken){
  const op = String(it.op);
  if (op === 'sub_edit') {
    const found = locateSub(String(it.sub || '').trim().toLowerCase());
    if (!found) return 'no sub-task with id ' + String(it.sub || '').slice(0, 20);
    const t = found.loc.task, f = readSub(t, found.step.line);
    if ('title' in it) {
      const title = queuedText(it.title);
      if (!queuedPlain(title)) return 'not a title the board can write';
      f.title = title;
    }
    if ('to' in it) f.to = queuedText(it.to);
    if ('due' in it) f.due = queuedDate(it.due);
    if ('done' in it && f.done !== (it.done === true)) {
      f.done = it.done === true;
      f.doneOn = f.done ? ymd(today()) : '';
      if (f.done) f.doing = false;
    }
    writeSub(t, found.step.line, f);
    return 'changed';
  }
  const loc = taskByStableId(String(it.task || '').trim().toLowerCase());
  if (!loc) return op === 'delete' ? 'added' : 'no task with id ' + String(it.task || '').slice(0, 20);
  const t = loc.task;
  if (op === 'delete') {
    if (state.openTask === t.id) closeDrawer();
    loc.tier.tasks.splice(loc.index, 1);
    return 'changed';
  }
  if (op === 'note') {
    const text = queuedText(it.text);
    if (!queuedPlain(text)) return 'not a note the board can write';
    if (t.body.some(l => l.trim() === '- ' + text)) return 'added';
    noteAtSteps(t, '  - ' + text);
  } else if (op === 'agenda') {
    const r = agendaFromQueue(t, it);
    if (r !== 'changed') return r;
  } else if (op === 'sub') {
    const title = queuedText(it.title);
    if (!queuedPlain(title)) return 'not a title the board can write';
    const p = bodyParts(t);
    const indent = p.subs.length ? (SUB_RE.exec(p.subs[0]) || ['', '  '])[1] : '  ';
    const due = queuedDate(it.due), to = queuedText(it.to);
    p.subs.push(indent + '- [ ] ' + title + (due ? ' [due:: ' + due + ']' : '') + (to ? ' [to:: ' + to + ']' : '') +
      ' `id:' + id + '`');
    rebuildBody(t, p.notes, p.subs, p.subsAt);
    taken.add(id);
  } else if (op === 'edit') {
    if ('title' in it) {
      const title = queuedText(it.title);
      if (!queuedPlain(title)) return 'not a title the board can write';
      t.title = title;
    }
    if ('due' in it) t.due = queuedDate(it.due);
    if ('start' in it) t.start = queuedDate(it.start);
    if ('impact' in it) t.impact = ['high', 'med', 'low'].includes(it.impact) ? it.impact : '';
    if ('effort' in it) t.effort = ['S', 'M', 'L'].includes(it.effort) ? it.effort : '';
    if ('to' in it) t.to = queuedText(it.to);
    if ('bucket' in it || 'column' in it) {
      t.dirty = true;
      const r = moveFromQueue(loc, it);
      if (r !== 'changed') return r;
    }
  } else return 'not a change the board knows: ' + op.slice(0, 20);
  t.dirty = true;
  return 'changed';
}
async function drainAddQueueOnce(){
  if (state.locked || !state.doc) return;
  let items;
  try {
    items = await getJSON('/add-queue.json');
  } catch (err) { return; }
  if (!Array.isArray(items) || !items.length) return;
  const taken = idsInDoc(state.doc);
  const done = [], refused = {};
  let added = 0, changed = 0;
  for (const it of items) {
    if (!it || !it.id) continue;
    const r = addFromQueue(it, taken);
    if (r === 'new') { added++; done.push(it.id); }
    else if (r === 'changed') { changed++; done.push(it.id); }
    else if (r === 'added') done.push(it.id);
    else refused[it.id] = r;
  }
  if (!done.length && !Object.keys(refused).length) return;
  if (added || changed) { markDirty(); refreshView(); }
  const hold = hasOwnChanges();
  if (hold) holdQueued('add', done);
  if (!hold || Object.keys(refused).length)
    await postJSON('/add-queue.json', { done: hold ? [] : done, refused }).catch(() => {});
  if (added || changed) {
    const was = /save to apply|refused/.test($('#status').textContent) ? $('#status').textContent + '; ' : '';
    const said = [added ? added + ' task' + (added === 1 ? '' : 's') + ' added' : '',
      changed ? changed + ' change' + (changed === 1 ? '' : 's') + ' made' : ''].filter(Boolean).join(', ');
    $('#status').textContent = was + said + ' through Offdesk — save to apply';
  }
}

/* Drained on load, when the tab comes back into focus, and once when a run this
   tab started finishes (20-loading-saving.js), so a plan written by a run the
   board did not start still gets its `Plan:` line without a reload. One drain at
   a time: two overlapping would both read the queue before either had posted
   what it dealt with, and tick the same sub-task twice. */
let tickDraining = false;
async function drainTickQueue(){
  if (tickDraining) return;
  tickDraining = true;
  try { await drainTickQueueOnce(); } finally { tickDraining = false; }
  drainAddQueue();
}

async function drainTickQueueOnce(){
  if (state.locked || !state.doc) return;
  let items;
  try {
    items = await getJSON('/tick-queue.json');
  } catch (err) { return; }
  if (!Array.isArray(items) || !items.length) return;
  /* A bucket agent's name is only an agent's once the list's buckets are known. */
  await bucketAgentsLoaded();

  const dealt = [], no = [];
  let ticked = 0, refused = 0, moved = 0, handed = 0, drafts = 0;
  for (const it of items) {
    if (!it || !it.id) continue;
    if (it.handover) {
      const r = drainHandover(it);
      if (r === 'wait') continue;
      dealt.push(it.id);
      if (r === 'handed') handed++;
      continue;
    }
    if (it.move) {
      const r = drainMove(it);
      if (r === 'wait') continue;
      if (r === 'refused') { no.push(it.id); refused++; continue; }
      dealt.push(it.id);
      if (r === 'moved' || r === 'linked') drafts++;
      continue;
    }
    const found = locateSub(String(it.sub || '').trim().toLowerCase());
    if (!found) continue;
    const { loc, step } = found;
    const t = loc.task;
    const f = readSub(t, step.line);
    const who = agentOf(it.by);
    if (!f || f.done) { dealt.push(it.id); continue; }
    /* A tick through the Offdesk core says whose it is in `as`: the person by
       email, or `agent:<name>`, and only the sub-task assigned to exactly that
       is ticked (core/tick_queue.py). One with no `[to::]` is the owner's own,
       ticked only when the server marked the request as the owner's through
       the PA (`owner`). Otherwise the agent rule below. */
    const to = String(f.to || '').trim().toLowerCase();
    const mine = it.as ? (to ? to === String(it.as).trim().toLowerCase() : it.owner === true)
      : !!who && agentOf(f.to) === who;
    if (!mine ||
        blockedMessage(allItems(), (f.blockedBy || []).concat(t.blockedBy || []))) {
      no.push(it.id); refused++; continue;
    }
    f.done = true; f.doneOn = ymd(today()); f.doing = false;
    writeSub(t, step.line, f);
    ticked++;
    /* A plan that has been written says where, on the review waiting behind it,
       so opening that review can read it: a `Plan:` note, like `Project:`. */
    const rel = String(it.plan || '').trim();
    if (rel && /^[\w./-]+\.md$/.test(rel) && f.slug) {
      const rv = subSteps(t).find(x => (x.blockedBy || []).indexOf(f.slug) > -1);
      if (rv) {
        const now = stepNoteText(t, rv.line).split('\n').filter(l => !/^- Plan:/i.test(l));
        setStepNoteText(t, rv.line, now.concat('- Plan: plans/' + rel).filter(Boolean).join('\n'));
      }
    }
    dealt.push(it.id);
    if (/-implement$/.test(f.slug || '') && !t.done) {
      const cur = locate(t.id);
      if (cur && cur.tier.name !== WAIT_COL && !isTickedCol(cur.tier.name)) {
        cur.tier.tasks.splice(cur.index, 1);
        ensureTier(cur.bucket, WAIT_COL).tasks.unshift(t);
        moved++;
      }
    }
  }
  if (!dealt.length && !no.length) return;
  if (ticked || handed || drafts) { markDirty(); refreshView(); }
  const hold = hasOwnChanges();
  if (hold) holdQueued('tick', dealt);
  if (!hold || no.length)
    await postJSON('/tick-queue.json', { done: hold ? [] : dealt, refused: no }).catch(() => {});
  if (ticked || refused) {
    $('#status').textContent = (ticked
      ? 'agents ticked ' + ticked + ' sub-task' + (ticked === 1 ? '' : 's') +
        (moved ? ', ' + moved + ' card' + (moved === 1 ? '' : 's') + ' into ' + WAIT_COL : '') +
        ' — save to apply'
      : '') + (refused ? (ticked ? '; ' : '') + refused + ' request' + (refused === 1 ? '' : 's') + ' refused' : '');
  }
  if (handed) {
    const was = ticked || refused ? $('#status').textContent + '; ' : '';
    $('#status').textContent = was + 'handed over ' + handed + ' task' + (handed === 1 ? '' : 's') +
      ' tagged to an agent with no handover — save to apply';
  }
  if (drafts) {
    const was = ticked || refused || handed ? $('#status').textContent + '; ' : '';
    $('#status').textContent = was + drafts + ' draft' + (drafts === 1 ? '' : 's') + ' ready, moved into ' +
      WAIT_COL + ' — save to apply';
  }
}

/* The task's key, writing one onto the line if this is the first chat on it.
   That marks the list dirty, which is right — a task that has conversations
   under it is a task whose line has changed. */
function chatKeyFor(t, make){
  if (t.chat) return t.chat;
  if (!make) return '';
  t.chat = chat.newOwnerKey();
  t.dirty = true;
  markDirty();
  return t.chat;
}

/* The task's Chats field, drawn with cvCardHTML — a stack of conversation
   cards under the task they belong to. Wired below in handleAsk. The package's own
   list section, renderSection, went with its rewrite in React, and this
   host had stopped calling it long before. A rule ahead of it marks it as its own section rather than one more
   field, the same as the two suggestion lists below it — but only when
   there is something to show: with no chat engine at all, chat.available()
   is false and a bare rule with nothing under it would be a dead end. */
function chatSection(t){
  if (!chat.available()) return '';
  const key = t.chat || '';
  // state.chats rather than chat.sessionsFor(): the board's own cached copy
  // of the sessions index, kept current by onSessionsChanged — sessionsFor()
  // answers from the chat window's own index, which only fills in once loadSessions()
  // has actually run.
  const rows = (key && state.chats[key] || [])
    .slice().sort((a, b) => String(b.updated || '').localeCompare(String(a.updated || '')));
  const cards = rows.map(row => cvCardHTML(row, key, t.title)).join('');
  const body =
    '<div class="cvstack">' +
      (cards || emptyState('None yet.')) + '</div>';
  const actions =
    '<button type="button" class="btn outline small aic-addsub" data-owner="' + esc(t.id) + '">New chat…</button>' +
    '<button type="button" class="btn outline small aic-addsub aic-attach" data-owner="' + esc(t.id) +
      '">Attach a session…</button>';
  // The cards inside are the shared package's and stay that way; the heading
  // around them is the drawer's, drawn by sideSection() the same as every
  // other section in that column — it used to come from chat.css instead and
  // was a size down and a shade fainter than its neighbours for no reason
  // anyone had chosen.
  return sideSection('AI processes', 'chats', body, rows.length, false, actions);
}

/* ---- Attaching a session that started elsewhere ----
   The other half of "attaching a session that started in the
   terminal": /pa-attach handles the case where you are already in the
   conversation; this is the case where you are already looking at the task
   instead, and want to reach for a conversation Claude Code has on disk but
   this board has never filed.

   No queue needed here — unlike /pa-attach, which cannot touch todo.md at
   all, this runs inside the board that is the one thing allowed to write it,
   so chatKeyFor() mints the key and /claude/attach files the session in the
   same click. */
async function openAttachPicker(taskId){
  const loc = locate(taskId);
  if (!loc || !claudeOn()) return;
  const overlay = document.createElement('div');
  overlay.className = 'attachpick-wrap';
  overlay.innerHTML = '<div class="attachpick" role="dialog" aria-label="Attach a session">' +
    '<header>Attach a session' +
      '<button type="button" class="attachpick-close" aria-label="Close">×</button>' +
    '</header>' +
    '<div class="attachpick-search-wrap">' +
      '<input type="search" class="attachpick-search" placeholder="Search sessions…" aria-label="Search sessions">' +
    '</div>' +
    '<div class="attachpick-body"><p class="aic-none">Loading…</p></div>' +
  '</div>';
  document.body.appendChild(overlay);
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  overlay.onclick = e => { if (e.target === overlay) close(); };
  overlay.querySelector('.attachpick-close').onclick = close;

  const body = overlay.querySelector('.attachpick-body');
  const searchBox = overlay.querySelector('.attachpick-search');

  const render = (sessions, term) => {
    if (!overlay.isConnected) return;   // closed while the list was loading
    if (!sessions.length) {
      body.innerHTML = '<p class="aic-none">' +
        (term ? 'Nothing matches that.' : 'Nothing on disk that isn’t filed against a task already.') +
        '</p>';
      return;
    }
    body.innerHTML = sessions.map(s =>
      '<button type="button" class="attachpick-row" data-session="' + esc(s.id) + '"' +
        ' data-cwd="' + esc(s.cwd) + '" data-title="' + esc(s.title || '') + '">' +
        '<span class="attachpick-title">' + esc(s.title || 'Untitled conversation') + '</span>' +
        '<span class="attachpick-meta">' + esc(cvWhen(s.updated)) + ' · ' + esc(s.cwd) + '</span>' +
      '</button>'
    ).join('');
    body.querySelectorAll('.attachpick-row').forEach(row => {
      row.onclick = async () => {
        body.querySelectorAll('.attachpick-row').forEach(r => r.disabled = true);
        const key = chatKeyFor(loc.task, true);
        try {
          await postJSON('/claude/attach', {
            owner: key, session: row.dataset.session,
            cwd: row.dataset.cwd, title: row.dataset.title
          });
        } catch (err) { /* nothing to do — the drawer just won't show it */ }
        close();
        await chat.loadSessions();
        refreshView();
        openDrawer(taskId);
      };
    });
  };

  const load = async term => {
    let sessions = [];
    try {
      const q = term ? '?q=' + encodeURIComponent(term) : '';
      sessions = (await getJSON('/claude/attachable.json' + q)).sessions || [];
    } catch (err) { sessions = []; }
    render(sessions, term);
  };

  // Debounced rather than one request per keystroke — the filter runs
  // server-side, over every session on disk, not just the ones on screen.
  let debounceTimer = null;
  searchBox.oninput = () => {
    clearTimeout(debounceTimer);
    const term = searchBox.value.trim();
    debounceTimer = setTimeout(() => load(term), 200);
  };

  await load('');
  if (overlay.isConnected) searchBox.focus();
}

/* A prompt written on the task starts its own conversation, seeded with the
   prompt but not sent — most of them still have a [path] to fill in, and one
   that fired on click would send the placeholder.

   raw is the exact markdown line the prompt came from, the same text a
   manual Dismiss would remove. Opening the modal does not touch it — see "A
   prompt is used up by being run" — it only marks this as
   the run to watch for: if the first message actually sent on this owner
   key matches, onSend above deletes the line, and onSessionsChanged records
   the prompt against whatever session id that send turns out to create. */
function askFromPrompt(taskId, text, raw){
  const loc = locate(taskId);
  if (!loc) return;
  const key = chatKeyFor(loc.task, true);
  state.pendingPromptRun = raw ? { key, raw } : null;
  refreshView();
  chat.openNew(taskId, key, text);
}

// The task's own title and description, so a fresh chat opens with something
// to work from rather than a blank box — seeded the same unsent way
// askFromPrompt() seeds an authored prompt.
/* The same identity pick.key_of() uses on the Python side: the task's own id,
   falling back to its title for a list from before ids existed. Kept as one
   line here rather than imported, the same as every other small piece of
   format knowledge this file already carries its own copy of. */
function briefKeyFor(t){
  return t.stableId || t.title;
}

/* A cached briefing, written by agents/bucket-agent/brief.py — direction,
   what's done, what's still needed — read exactly as cached, never
   re-validated here. Empty for a task never briefed yet. */
function taskBriefing(t){
  return (state.briefings[briefKeyFor(t)] || {}).text || '';
}

function taskDescription(t){
  const briefing = taskBriefing(t);
  if (briefing) return t.title + '\n\n' + briefing;
  const notes = dedent(bodyParts(t).notes);
  return notes ? t.title + '\n\n' + notes : t.title;
}

function newChat(taskId){
  const loc = locate(taskId);
  if (!loc) return;
  const key = chatKeyFor(loc.task, true);
  // Not seeded from a suggestion, so nothing here is "a prompt run" — a
  // stale pending one from a modal opened and abandoned must not have its
  // line deleted by a send that has nothing to do with it.
  state.pendingPromptRun = null;
  refreshView();
  chat.openNew(taskId, key, taskDescription(loc.task));
}

/* The drawer's "New chat with this task": an ordinary chat on the task, with
   the task itself already attached rather than described in the box. */
function newChatWithTask(taskId){
  const loc = locate(taskId);
  if (!loc) return;
  const key = chatKeyFor(loc.task, true);
  state.pendingPromptRun = null;
  refreshView();
  chat.openNew(taskId, key, '', { attach: [taskMention(loc.task, loc.bucket.name, columnOf(loc.task, loc.tier.name))] });
}

/* The list on a task and the prompt's "Ask Claude" button both land here,
   sharing the listener the drawer and board already use for everything else.
   The card itself — .cvbody to open, .cvclose to take it off the board — is
   drawn by cvCardHTML() in 11-chat-cards.js and wired only from here; there
   is no second wiring of the same markup. */
function handleAsk(e){
  const ask = e.target.closest('.askclaude');
  if (ask) { askFromPrompt(ask.dataset.task, ask.dataset.ask || '', ask.dataset.raw || ''); return; }
  const body = e.target.closest('.cvbody');
  if (body) { openCard(body); return; }
  const close = e.target.closest('.cvclose');
  if (close) { closeCard(close.dataset.owner, close.dataset.session); return; }
  const fresh = e.target.closest('.aic-addsub');
  if (fresh && !fresh.classList.contains('aic-attach')) { newChat(fresh.dataset.owner); return; }
  const attach = e.target.closest('.aic-attach');
  if (attach) openAttachPicker(attach.dataset.owner);
}



