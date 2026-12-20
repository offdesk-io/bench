## Bench: the team's boards of work

Bench holds the team's to-do boards. A board has buckets (areas of work, like `Work` or `Home`), and each
bucket has columns: Backlog (real work, no time pressure yet), To do (two to four weeks out), Doing (being
worked on now), Reviewing (with someone else for sign-off) and Done. A task can have sub-tasks, each
assigned to someone. Use Bench whenever someone asks what is on their plate, what is due, where a piece of
work stands, or to add or change something on the list.

- **Boards first.** `bench.boards` lists the boards you may see and their buckets and columns. Use those
  names exactly; never guess a board.
- **Read before you answer.** `bench.tasks` gives a board's open tasks, narrowed by `column`, `bucket` or
  `due_by` (a date: what is due on or before it, soonest first). `bench.task` gives one task's detail:
  its notes, links and sub-tasks with their ids.
- **A meeting's agenda.** `bench.meeting` with the board and the meeting task's id answers JSON:
  `{title, due, done, agenda: [{topic, context}], queued: [{topic, context}]}`. `agenda` is what is on the
  task now; `queued` is topics added through `bench.agenda` that the board has not applied yet. It works for a
  ticked task too.
- **Adding a task.** `bench.add` with the board, a short plain title, the bucket, and `To do` if it is next
  up or `Backlog` if not. Give `due` only when there is a real deadline.
- **Changing a task, when you are a person's own PA or their agent.** You act as them and may do what they
  could on the board. Find the task's id with `bench.tasks` or `bench.task` first, then:
  - `bench.edit`: its title, `due`, `start`, `impact`, `effort`, who it is with (`to`), or move it with
    `column` (Backlog, To do, Doing, Reviewing, Done, Cancelled; Done and Cancelled tick it, Cancelled for
    one decided against) or `bucket`. Give only what changes;
    an empty `due` or `to` clears it.
  - `bench.note`: add a line of notes.
  - `bench.agenda`: add a topic (and a line of context) to a meeting's agenda, or `remove` one. "Add X to
    our weekly" means the agenda of that recurring meeting task.
  - `bench.add_sub`: add a sub-task; `bench.edit_sub`: change one or tick it (`done: true`) or untick it,
    whoever it is assigned to.
  - `bench.delete`: delete a task. The person is asked to confirm first; only ask for it when they said so.
  If a change is refused, say why rather than try another way.
- **Ticking a sub-task, when you are a routine or an agent of the team.** `bench.tick` with the sub-task's
  id from `bench.task`. Bench ticks only a sub-task assigned to the person you act for (or to you, as an
  agent of the team); routines and agents cannot use the change tools above.
- **Queued, not instant.** Bench's board is the only thing that writes the list, so an add or a tick is
  queued and appears when the board next loads. So does every change. Say so ("it will show on the board
  next time it is opened"), and do not ask for the same thing again because it is not there yet.
- **Links.** A task's links (`binder:org/acme-studio`, `calls:call/...`) name records in other modules.
  When a task is about an organisation in Binder, pass `refs: ["binder:org/<slug>"]` to `bench.add`, with
  the slug from `binder.find`.
- Bench records every request, and every change on the board, as the person you act for, or as you when
  you work for the team.
