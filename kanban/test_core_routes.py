#!/usr/bin/env python3
"""The routes the Offdesk core's tools use, under /offdesk/, with the core's token.

    python3 kanban/test_core_routes.py

No browser. It starts kanban/server.py as a process on free ports (never 8765
or 8766) over a throwaway data root, signed in (BENCH_AUTH=header) and on the
Mac (BENCH_AUTH unset), with BENCH_CORE_TOKEN_KEY set and without, and talks
to it the way bench_mcp does: `Authorization: Bearer <token>` and `X-Board: 1`.
The real data/ and data/.current are never read or written.

What it holds to:

  * /offdesk/ answers only with a good token: none, a bad one, an expired one and
    any token while the key is unset are 401, and sign-in headers never stand
    in for one there; a bad key refuses to start;
  * everywhere else the Authorization header changes nothing;
  * a person sees the boards access.json lets them see (named, or through the
    teams they last signed in with), an agent of the team only boards that
    list it under `agents`, and a board outside that is a 404 like one that
    does not exist;
  * a board's tasks, by column, bucket or due date, and one task's detail with
    its sub-tasks and references, the lead read as binder:org/<slug>;
  * an add is queued in add-queue.json with who asked (a routine as
    `<email> via routine:<id>`), checked first (bucket, column, title, date,
    refs), and never writes todo.md;
  * a tick is queued in tick-queue.json, only for a sub-task assigned to
    whoever the token acts for, and never writes todo.md;
  * the board's own drain routes for both queues read and clear what was
    refused, or found already done;
  * a save holding queue entries (`queued`) clears them only once it is
    written, credits them to whoever they acted for, and logs each by id,
    kind and board, never its text.
"""

import base64
import hashlib
import hmac
import json
import os
import shutil
import sys
import tempfile
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(os.path.dirname(HERE), "core"))
from test_board_access import Server, as_json, seed  # noqa: E402
import board_access  # noqa: E402

PASS, FAIL = [], []
KEY = bytes(range(32))
# This checkout's server, whatever BENCH_ROOT the shell running the suite names.
HERE_ROOT = {"BENCH_ROOT": os.path.dirname(HERE)}
BOARD = {"X-Board": "1", "Content-Type": "application/json"}
TODO = """# To-do

## 1. Work

### Cancelled

- [x] **Dropped idea** `done:2026-11-10` `id:gggggg`

### Done

### Reviewing

### Doing

- [ ] **Send the deck** [impact:: high] [effort:: S] [due:: 2026-12-01] [lead:: acme-studio] [ref:: calls:call/x-1] `id:aaaaaa`
  - Background in the shared folder.
  - [ ] Draft it [to:: ana@example.com] `id:s00001`
  - [ ] Check it [to:: rui@example.com] `id:s00002`
  - [x] Book the room [to:: ana@example.com] `done:2026-11-20` `id:s00003`
  - [ ] Ask the digest [to:: agent:digest] `id:s00004`
  - [ ] Nobody's step `id:s00005`

### To do

- [ ] **Order badges** [due:: 2026-11-28] `id:bbbbbb`

### Backlog

- [ ] **Someday** `id:cccccc`

---

## 2. Home

### To do

- [ ] **Fix the shelf** [due:: 2026-12-20] `id:dddddd`
- [x] **Paint the hall** `done:2026-11-12` `cancelled:2026-11-11` `id:hhhhhh`
"""


def ok(label, cond, detail=""):
    print("  %s %s%s" % ("ok  " if cond else "FAIL", label, "" if cond else "  — %s" % detail))
    (PASS if cond else FAIL).append(label)


def b64(b):
    return base64.urlsafe_b64encode(b).rstrip(b"=").decode()


def token(sub="ana@example.com", agent="pa", exp=None, key=KEY, teams=None):
    claims = {"sub": sub, "agent": agent, "exp": exp or int(time.time()) + 300}
    if teams is not None:
        claims["teams"] = teams
    body = b64(json.dumps(claims, separators=(",", ":")).encode())
    return body + "." + b64(hmac.new(key, body.encode(), hashlib.sha256).digest())


def bearer(sub="ana@example.com", agent="pa", **kw):
    return {"Authorization": "Bearer " + token(sub, agent, **kw)}


def setup(data):
    seed(data, "work", TODO)
    seed(data, "private", "# To-do\n\n## 1. Mine\n\n### To do\n\n- [ ] **Secret** `id:eeeeee`\n")
    seed(data, "open", "# To-do\n\n## 1. Open\n\n### To do\n\n- [ ] **Shared** `id:ffffff`\n")
    board_access.write(os.path.join(data, "work"), {"owner": "owner@example.com", "people": ["ana@example.com"],
                                                    "teams": [], "agents": ["digest", "helper"]})
    board_access.write(os.path.join(data, "private"), {"owner": "owner@example.com", "people": [], "teams": []})
    board_access.write(os.path.join(data, "open"), {"owner": "owner@example.com", "people": [],
                                                    "teams": ["offdesk"]})


def read(path):
    try:
        with open(path, encoding="utf-8") as fh:
            return fh.read()
    except OSError:
        return None


def token_checks(srv, data):
    for name, headers in (("no token", {}), ("a bad one", bearer(key=b"x" * 32)),
                          ("an expired one", bearer(exp=int(time.time()) - 5)),
                          ("not a bearer", {"Authorization": "Basic " + token()}),
                          ("sign-in headers instead", {"X-Offdesk-Email": "ana@example.com",
                                                       "X-Offdesk-Teams": "offdesk"})):
        code, _, _ = srv.ask("GET", "/offdesk/boards.json", headers)
        ok("/offdesk/ with %s is 401" % name, code == 401, "got %d" % code)
    code, body, _ = srv.ask("GET", "/offdesk/boards.json", bearer("routine:r1"))
    ok("a sub that is neither a person nor agent:<name> is 401", code == 401, "got %d %s" % (code, body))
    code, _, _ = srv.ask("POST", "/offdesk/add", dict(bearer()), {"board": "work", "title": "x"})
    ok("a POST without X-Board is 403", code == 403, "got %d" % code)
    code, _, headers = srv.ask("HEAD", "/offdesk/boards.json", bearer())
    ok("HEAD is not one of the routes: 405, saying GET", code == 405 and "GET" in (headers.get("Allow") or ""),
       "got %d" % code)


def read_checks(srv, data):
    code, body, _ = srv.ask("GET", "/offdesk/boards.json", bearer())
    got = as_json(body) or {}
    names = [b["name"] for b in got.get("boards", [])]
    ok("Ana sees the board that names her, and no other", code == 200 and names == ["work"], body)
    work = got["boards"][0] if got.get("boards") else {}
    ok("with its buckets and their columns",
       [b["name"] for b in work.get("buckets", [])] == ["Work", "Home"]
       and "To do" in work["buckets"][0]["columns"], work)
    ok("Cancelled last on every bucket, whether or not the file has the heading yet",
       [b["columns"] for b in work.get("buckets", [])]
       == [["Backlog", "To do", "Doing", "Reviewing", "Done", "Cancelled"], ["To do", "Cancelled"]], work)
    board_access.remember_person(data, "rui@example.com", "Rui", ["offdesk"])
    code, body, _ = srv.ask("GET", "/offdesk/boards.json", bearer("rui@example.com"))
    ok("the teams Rui last signed in with count for nothing", (as_json(body) or {}).get("boards") == [], body)
    code, body, _ = srv.ask("GET", "/offdesk/boards.json", bearer("rui@example.com", teams=["offdesk"]))
    names = [b["name"] for b in (as_json(body) or {}).get("boards", [])]
    ok("Rui's PA turn sees the team's board through the teams its token names", names == ["open"], body)
    code, body, _ = srv.ask("GET", "/offdesk/boards.json", bearer("rui@example.com", "routine:r1", teams=["offdesk"]))
    ok("Rui's routine does not, teams claim or not", (as_json(body) or {}).get("boards") == [], body)
    code, body, _ = srv.ask("GET", "/offdesk/boards.json", bearer("agent:digest", "digest"))
    names = [b["name"] for b in (as_json(body) or {}).get("boards", [])]
    ok("the digest agent sees only the board listing it", names == ["work"], body)
    code, body, _ = srv.ask("GET", "/offdesk/boards.json", bearer("agent:other", "other"))
    ok("another agent sees none", (as_json(body) or {}).get("boards") == [], body)

    code, body, _ = srv.ask("GET", "/offdesk/tasks.json?board=private", bearer())
    ok("a board outside Ana's access is a 404", code == 404, "got %d" % code)
    code, body2, _ = srv.ask("GET", "/offdesk/tasks.json?board=nothing", bearer())
    ok("the same as one that does not exist", code == 404 and as_json(body) == as_json(body2), body2)

    code, body, _ = srv.ask("GET", "/offdesk/tasks.json?board=work", bearer())
    tasks = (as_json(body) or {}).get("tasks", [])
    ok("every open task on the board", [t["id"] for t in tasks] == ["aaaaaa", "bbbbbb", "cccccc", "dddddd"], body)
    deck = tasks[0] if tasks else {}
    ok("each with its bucket, column, dates and references",
       deck.get("bucket") == "Work" and deck.get("column") == "Doing" and deck.get("due") == "2026-12-01"
       and deck.get("refs") == ["binder:org/acme-studio", "calls:call/x-1"] and deck.get("subtasks") == [4, 1],
       deck)
    code, body, _ = srv.ask("GET", "/offdesk/tasks.json?board=work&column=to%20do", bearer())
    ok("by column, any case", [t["id"] for t in (as_json(body) or {}).get("tasks", [])] == ["bbbbbb", "dddddd"], body)
    code, body, _ = srv.ask("GET", "/offdesk/tasks.json?board=work&bucket=Home", bearer())
    ok("by bucket", [t["id"] for t in (as_json(body) or {}).get("tasks", [])] == ["dddddd"], body)
    code, body, _ = srv.ask("GET", "/offdesk/tasks.json?board=work&due_by=2026-12-01", bearer())
    ok("due by a date, soonest first",
       [t["id"] for t in (as_json(body) or {}).get("tasks", [])] == ["bbbbbb", "aaaaaa"], body)
    code, body, _ = srv.ask("GET", "/offdesk/tasks.json?board=work&due_by=soon", bearer())
    ok("a due_by that is not a date is 400", code == 400, "got %d" % code)
    code, body, _ = srv.ask("GET", "/offdesk/tasks.json?board=work&column=Nowhere", bearer())
    ok("a column the board does not have is 400, naming the ones it has",
       code == 400 and "To do" in body, "%d %s" % (code, body))

    code, body, _ = srv.ask("GET", "/offdesk/task.json?board=work&id=aaaaaa", bearer())
    t = as_json(body) or {}
    ok("one task's detail", code == 200 and t.get("title") == "Send the deck" and t.get("impact") == "high", body)
    ok("its notes", t.get("notes") == ["Background in the shared folder."], t.get("notes"))
    subs = t.get("subtasks") or []
    ok("its sub-tasks with ids, who and whether done",
       [(s["id"], s["to"], s["done"]) for s in subs] == [
           ("s00001", "ana@example.com", False), ("s00002", "rui@example.com", False),
           ("s00003", "ana@example.com", True), ("s00004", "agent:digest", False), ("s00005", "", False)], subs)
    ok("an open task is not cancelled", t.get("cancelled") == "" and t.get("done_on") == "", t)
    code, body, _ = srv.ask("GET", "/offdesk/tasks.json?board=work&column=cancelled&done=1", bearer())
    ok("by column, Cancelled: the task under the heading and the one still carrying the old tag",
       [t["id"] for t in (as_json(body) or {}).get("tasks", [])] == ["gggggg", "hhhhhh"], body)
    code, body, _ = srv.ask("GET", "/offdesk/task.json?board=work&id=gggggg", bearer())
    t = as_json(body) or {}
    ok("a task under Cancelled reports its done date as the day it was cancelled",
       t.get("column") == "Cancelled" and t.get("cancelled") == "2026-11-10" and t.get("done_on") == "2026-11-10", t)
    code, body, _ = srv.ask("GET", "/offdesk/task.json?board=work&id=hhhhhh", bearer())
    t = as_json(body) or {}
    ok("one with the old tag reads as Cancelled, dated the day the tag says",
       t.get("column") == "Cancelled" and t.get("cancelled") == "2026-11-11" and t.get("done") is True, t)
    code, _, _ = srv.ask("GET", "/offdesk/task.json?board=work&id=zzzzzz", bearer())
    ok("a task that is not there is 404", code == 404, "got %d" % code)
    code, _, _ = srv.ask("GET", "/offdesk/task.json?board=private&id=eeeeee", bearer())
    ok("a task on a board outside access is 404", code == 404, "got %d" % code)


def add_checks(srv, data):
    before = read(os.path.join(data, "work", "todo.md"))
    queue = os.path.join(data, "work", "add-queue.json")
    body = {"board": "work", "title": "Call Acme back", "bucket": "work", "column": "backlog",
            "due": "2026-12-03", "refs": ["binder:org/acme-studio"]}
    code, got, _ = srv.ask("POST", "/offdesk/add", dict(bearer("ana@example.com", "routine:r1"), **BOARD), body)
    e = as_json(got) or {}
    ok("an add is queued", code == 202 and e.get("queued") is True and len(e.get("id", "")) == 6, got)
    q = json.load(open(queue))
    ok("in add-queue.json, with who asked as <email> via the routine",
       len(q) == 1 and q[0]["by"] == "ana@example.com via routine:r1" and q[0]["title"] == "Call Acme back"
       and q[0]["bucket"] == "Work" and q[0]["column"] == "Backlog" and q[0]["refs"] == ["binder:org/acme-studio"]
       and q[0]["id"] == e.get("id"), q)
    ok("todo.md is not written", read(os.path.join(data, "work", "todo.md")) == before)
    code, got, _ = srv.ask("POST", "/offdesk/add", dict(bearer("agent:digest", "digest"), **BOARD),
                           {"board": "work", "title": "From the digest", "bucket": "Home"})
    q = json.load(open(queue))
    ok("an agent of the team is recorded as agent:<name>, the column To do by default",
       code == 202 and q[-1]["by"] == "agent:digest" and q[-1]["column"] == "To do", q[-1:])
    for why, extra, code_want in (
            ("no title", {"title": " "}, 400), ("a title over two lines", {"title": "a\nb"}, 400),
            ("a title carrying a tag", {"title": "x [due:: 2026-01-01]"}, 400),
            ("a title with a backtick", {"title": "x `urgent`"}, 400),
            ("a bucket the board does not have", {"bucket": "Nope"}, 400),
            ("no bucket on a board with two", {"bucket": None}, 400),
            ("Doing, which only the owner sets", {"column": "Doing"}, 400),
            ("Reviewing", {"column": "Reviewing"}, 400), ("Done", {"column": "Done"}, 400),
            ("Cancelled", {"column": "Cancelled"}, 400),
            ("a column the bucket does not have", {"column": "Later"}, 400),
            ("a due date that is not one", {"due": "2026-02-30"}, 400),
            ("a ref that is not one", {"refs": ["acme"]}, 400),
            ("a ref with an underscore in its module", {"refs": ["my_mod:org/x"]}, 400),
            ("a ref swallowing a tag", {"refs": ["binder:org/x[to::y"]}, 400),
            ("a ref with a byte-order mark", {"refs": ["binder:org/x\ufeff"]}, 400),
            ("a ref with a trailing newline", {"refs": ["binder:org/x\n"]}, 400),
            ("refs that are not a list", {"refs": "binder:org/x"}, 400),
            ("more than ten refs", {"refs": ["binder:org/x%d" % i for i in range(11)]}, 400),
            ("an unknown key", {"rank": 1}, 400),
            ("a board outside access", {"board": "private", "bucket": "Mine"}, 404)):
        payload = dict({"board": "work", "title": "Fine", "bucket": "Work"}, **extra)
        payload = {k: v for k, v in payload.items() if v is not None}
        code, got, _ = srv.ask("POST", "/offdesk/add", dict(bearer(), **BOARD), payload)
        ok("refused: %s (%d)" % (why, code_want), code == code_want, "got %d %s" % (code, got))
    ok("nothing refused was queued", len(json.load(open(queue))) == 2)
    filler = [dict(e, id="f%05d" % i) for i, e in enumerate([json.load(open(queue))[0]] * 98)]
    json.dump(json.load(open(queue)) + filler, open(queue, "w"))
    code, got, _ = srv.ask("POST", "/offdesk/add", dict(bearer(), **BOARD), {"board": "work", "title": "One more",
                                                                              "bucket": "Work"})
    ok("past a hundred waiting on a board, an add is 429", code == 429 and "100" in got, "got %d %s" % (code, got))
    json.dump(json.load(open(queue))[:2], open(queue, "w"))
    seed(data, "solo", "# To-do\n\n## 1. Only\n\n### To do\n\n- [ ] **One** `id:gggggg`\n")
    board_access.write(os.path.join(data, "solo"), {"owner": "ana@example.com", "people": [], "teams": []})
    code, got, _ = srv.ask("POST", "/offdesk/add", dict(bearer(), **BOARD), {"board": "solo", "title": "Two"})
    ok("a board with one bucket needs none named", code == 202, "got %d %s" % (code, got))
    ids = [x["id"] for x in json.load(open(os.path.join(data, "solo", "add-queue.json")))]
    ok("and the id is not one the board already has", ids and ids[0] != "gggggg", ids)


def tick_checks(srv, data):
    before = read(os.path.join(data, "work", "todo.md"))
    queue = os.path.join(data, "work", "tick-queue.json")
    code, got, _ = srv.ask("POST", "/offdesk/tick", dict(bearer("ana@example.com", "routine:r1"), **BOARD),
                           {"board": "work", "sub": "S00001"})
    q = json.load(open(queue)) if os.path.exists(queue) else []
    ok("Ana's routine asks to tick Ana's sub-task: queued", code == 202 and (as_json(got) or {}).get("queued"), got)
    ok("in tick-queue.json, acting as Ana, recorded as via the routine",
       len(q) == 1 and q[0]["sub"] == "s00001" and q[0]["as"] == "ana@example.com"
       and q[0]["by"] == "ana@example.com via routine:r1", q)
    ok("todo.md is not written", read(os.path.join(data, "work", "todo.md")) == before)
    for why, sub, who, want in (("someone else's", "s00002", bearer(), 403),
                                ("nobody's", "s00005", bearer(), 403),
                                ("already ticked", "s00003", bearer(), 409),
                                ("not on the board", "zzzzzz", bearer(), 404),
                                ("not an id", "x", bearer(), 400),
                                ("an agent's own, by another agent the board lists", "s00004",
                                 bearer("agent:helper", "helper"), 403),
                                ("an agent's own, by an agent the board does not list", "s00004",
                                 bearer("agent:other", "other"), 404)):
        code, got, _ = srv.ask("POST", "/offdesk/tick", dict(who, **BOARD), {"board": "work", "sub": sub})
        ok("a tick of a sub-task %s is %d" % (why, want), code == want, "got %d %s" % (code, got))
    code, got, _ = srv.ask("POST", "/offdesk/tick", dict(bearer("agent:digest", "digest"), **BOARD),
                           {"board": "work", "sub": "s00004"})
    q = json.load(open(queue))
    ok("the digest agent ticks the step assigned to agent:digest",
       code == 202 and q[-1]["as"] == "agent:digest" and q[-1]["by"] == "agent:digest", q[-1:])
    ok("nothing refused was queued", len(q) == 2, q)
    # A sub-task with no [to::] is the board owner's: the owner may tick it, through the PA only.
    code, got, _ = srv.ask("POST", "/offdesk/tick", dict(bearer("owner@example.com", "routine:r9"), **BOARD),
                           {"board": "work", "sub": "s00005"})
    ok("the owner's routine may not tick a sub-task assigned to nobody", code == 403, "got %d %s" % (code, got))
    code, got, _ = srv.ask("POST", "/offdesk/tick", dict(bearer("owner@example.com", "helper"), **BOARD),
                           {"board": "work", "sub": "s00005"})
    ok("nor the owner's own agent", code == 403, "got %d %s" % (code, got))
    code, got, _ = srv.ask("POST", "/offdesk/tick", dict(bearer("owner@example.com", "pa"), **BOARD),
                           {"board": "work", "sub": "s00005"})
    q = json.load(open(queue))
    ok("the owner through the PA ticks a sub-task assigned to nobody, marked as the owner's",
       code == 202 and len(q) == 3 and q[-1]["as"] == "owner@example.com" and q[-1].get("owner") is True, q[-1:])
    ok("other ticks are not marked as the owner's", all("owner" not in e for e in q[:2]), q)


def change_checks(srv, data):
    before = read(os.path.join(data, "work", "todo.md"))
    queue = os.path.join(data, "work", "add-queue.json")
    start = len(json.load(open(queue))) if os.path.exists(queue) else 0

    def ask(body, who=None):
        code, got, _ = srv.ask("POST", "/offdesk/change", dict(who or bearer(), **BOARD), dict({"board": "work"}, **body))
        return code, got, json.load(open(queue))[-1] if os.path.exists(queue) else {}

    code, got, e = ask({"op": "agenda", "task": "AAAAAA", "topic": "Buy  milk", "context": "For the office."})
    ok("Ana's PA adds an agenda topic: queued with the task's id, as Ana",
       code == 202 and e["op"] == "agenda" and e["task"] == "aaaaaa" and e["topic"] == "Buy milk"
       and e["context"] == "For the office." and e["as"] == "ana@example.com" and e["by"] == "ana@example.com"
       and (as_json(got) or {}).get("task") == "Send the deck", got)
    code, got, e = ask({"op": "edit", "task": "bbbbbb", "column": "doing", "due": "", "impact": "high", "to": "ana"})
    ok("an edit may move a task into Doing, clear its date and give it to a board person by name",
       code == 202 and e["column"] == "Doing" and e["bucket"] == "Work" and e["due"] == "" and e["impact"] == "high"
       and e["to"] == "ana@example.com", got)
    code, got, e = ask({"op": "edit", "task": "dddddd", "column": "Done"})
    ok("or into Done", code == 202 and e["column"] == "Done" and e["bucket"] == "Home", got)
    code, got, e = ask({"op": "edit", "task": "dddddd", "column": "cancelled"})
    ok("or into Cancelled, which Home has no heading for yet",
       code == 202 and e["column"] == "Cancelled" and e["bucket"] == "Home", got)
    code, got, e = ask({"op": "sub", "task": "aaaaaa", "title": "Book the van", "to": "owner@example.com",
                        "due": "2026-12-02"})
    ok("a sub-task is queued with an id of its own",
       code == 202 and e["op"] == "sub" and len(e["id"]) == 6 and e["to"] == "owner@example.com", got)
    code, got, e = ask({"op": "sub_edit", "sub": "s00002", "done": True})
    ok("someone else's sub-task may be ticked by a person's PA, named with its task",
       code == 202 and e["sub"] == "s00002" and e["task"] == "aaaaaa" and e["done"] is True, got)
    code, got, e = ask({"op": "note", "task": "cccccc", "text": "Waiting on the quote."})
    ok("a note", code == 202 and e["text"] == "Waiting on the quote.", got)
    code, got, e = ask({"op": "delete", "task": "cccccc"}, bearer("ana@example.com", "local:laptop"))
    ok("a delete, here from Ana's key, recorded as via it",
       code == 202 and e["op"] == "delete" and e["by"] == "ana@example.com via local:laptop", got)
    ok("todo.md is not written", read(os.path.join(data, "work", "todo.md")) == before)
    queued = len(json.load(open(queue)))
    ok("each one was queued", queued == start + 8, queued)
    for why, body, who, want in (
            ("from a routine", {"op": "note", "task": "aaaaaa", "text": "x"}, bearer("ana@example.com", "routine:r1"), 403),
            ("from an agent of the team", {"op": "note", "task": "aaaaaa", "text": "x"}, bearer("agent:digest", "digest"), 403),
            ("an op Bench does not know", {"op": "archive", "task": "aaaaaa"}, None, 400),
            ("a key the op does not take", {"op": "note", "task": "aaaaaa", "text": "x", "due": "2026-12-01"}, None, 400),
            ("a task not on the board", {"op": "note", "task": "zzzzzz", "text": "x"}, None, 404),
            ("a sub-task not on the board", {"op": "sub_edit", "sub": "zzzzzz", "done": True}, None, 404),
            ("an edit changing nothing", {"op": "edit", "task": "aaaaaa"}, None, 400),
            ("a sub-task edit changing nothing", {"op": "sub_edit", "sub": "s00001"}, None, 400),
            ("a sub-task with no title", {"op": "sub", "task": "aaaaaa"}, None, 400),
            ("a title carrying a tag", {"op": "edit", "task": "aaaaaa", "title": "x [due:: 2026-01-01]"}, None, 400),
            ("a note over two lines", {"op": "note", "task": "aaaaaa", "text": "a\nb"}, None, 400),
            ("someone not on the board", {"op": "edit", "task": "aaaaaa", "to": "rui"}, None, 400),
            ("an impact that is not one", {"op": "edit", "task": "aaaaaa", "impact": "huge"}, None, 400),
            ("a column the board cannot have", {"op": "edit", "task": "aaaaaa", "column": "Later"}, None, 400),
            ("taking off a topic the agenda does not have", {"op": "agenda", "task": "aaaaaa", "topic": "Nope",
                                                             "remove": True}, None, 404),
            ("done that is not true or false", {"op": "sub_edit", "sub": "s00001", "done": "yes"}, None, 400),
            ("a board outside access", {"op": "note", "task": "eeeeee", "text": "x", "board": "private"}, None, 404)):
        code, got, _ = ask(body, who)
        ok("a change %s is %d" % (why, want), code == want, "got %d %s" % (code, got))
    ok("nothing refused was queued", len(json.load(open(queue))) == queued)
    json.dump(json.load(open(queue))[:start], open(queue, "w"))


def board_drain_checks(srv, data):
    """The board's POST /add-queue.json: what it dealt with comes out, what it refused stays with a reason."""
    queue = os.path.join(data, "_test", "add-queue.json")
    sys.path.insert(0, os.path.join(os.path.dirname(HERE), "core"))
    import add_queue
    a = add_queue.append({"title": "One", "column": "To do", "bucket": "Tasks"}, "ana@example.com", path=queue)
    b = add_queue.append({"title": "Two", "column": "To do", "bucket": "Gone"}, "ana@example.com", path=queue)
    c = add_queue.append({"title": "Three", "column": "To do", "bucket": "Tasks"}, "ana@example.com", path=queue)
    code, got, _ = srv.ask("GET", "/add-queue.json")
    ok("the board reads what waits", [x["id"] for x in as_json(got) or []] == [a["id"], b["id"], c["id"]], got)
    code, got, _ = srv.ask("POST", "/add-queue.json", None, {"done": [a["id"]], "refused": {b["id"]: "no bucket"}})
    ok("a POST without X-Board is refused", code == 403, "got %d" % code)
    code, got, _ = srv.ask("POST", "/add-queue.json", BOARD, {"done": [a["id"]], "refused": {b["id"]: "no bucket"}})
    left = add_queue.read(queue)
    ok("what it dealt with comes out, what it refused stays with why",
       code == 200 and [x["id"] for x in left] == [b["id"], c["id"]] and left[0]["refused"] == "no bucket", left)
    code, got, _ = srv.ask("GET", "/add-queue.json")
    ok("and the board is not offered it again", [x["id"] for x in as_json(got) or []] == [c["id"]], got)
    code, got, _ = srv.ask("POST", "/add-queue.json", BOARD, {"done": "x"})
    ok("a body that is not {done, refused} is 400", code == 400, "got %d" % code)
    import tick_queue
    tq = os.path.join(data, "_test", "tick-queue.json")
    t1 = tick_queue.append("s00001", "ana@example.com", path=tq)
    t2 = tick_queue.append("s00002", "ana@example.com", path=tq)
    t3 = tick_queue.append("s00003", "ana@example.com", path=tq)
    code, got, _ = srv.ask("POST", "/tick-queue.json", BOARD, {"done": [t1["id"]], "refused": [t2["id"]]})
    ok("the tick queue's drain route clears what was dealt with and what was refused",
       code == 200 and [e["id"] for e in tick_queue.read(tq)] == [t3["id"]], got)
    code, got, _ = srv.ask("POST", "/tick-queue.json", BOARD, {"done": [], "refused": "x"})
    ok("and a refused that is not a list is 400", code == 400, "got %d" % code)


def queued_save_checks(root):
    """A save holding queue entries clears them once it is written, credits what
    they changed to whoever they acted for, and logs each by id, kind and board;
    a save refused clears nothing."""
    import add_queue
    import tick_queue
    data = os.path.join(root, "queued-save")
    seed(data, "work", TODO)
    board_access.write(os.path.join(data, "work"), {"owner": "owner@example.com", "teams": [], "agents": [],
                                                    "people": ["ana@example.com", "rui@example.com"]})
    with open(os.path.join(data, ".current"), "w") as fh:
        fh.write("work")
    folder = os.path.join(data, "work")
    todo_md, aq, tq = (os.path.join(folder, n) for n in ("todo.md", "add-queue.json", "tick-queue.json"))
    new = add_queue.append({"title": "Queued badge order", "column": "To do", "bucket": "Work"},
                           "ana@example.com via routine:r1", path=aq, acting_for="ana@example.com")
    other = add_queue.append({"title": "Not in this save", "column": "To do", "bucket": "Work"}, "ana@example.com", path=aq)
    gone = add_queue.append({"title": "Into a gone bucket", "column": "To do", "bucket": "Gone"}, "ana@example.com", path=aq)
    tick = tick_queue.append("s00002", "rui@example.com via routine:r2", path=tq, assignee="rui@example.com")
    owner = {"X-Offdesk-Email": "owner@example.com", "X-Offdesk-Name": "Owner", "Content-Type": "application/json"}
    srv = Server(data, "header", HERE_ROOT)
    ok("a signed-in server for the queued save starts", srv.wait())
    try:
        base = open(todo_md, encoding="utf-8").read()
        mine = (base.replace("  - [ ] Check it [to:: rui@example.com] `id:s00002`",
                             "  - [x] Check it [to:: rui@example.com] `done:2026-12-18` `id:s00002`")
                    .replace("\n### Backlog", "- [ ] **Queued badge order** `id:%s`\n\n### Backlog" % new["id"]))
        queued = {"tick": [tick["id"]], "add": [new["id"]]}
        code, _, _ = srv.ask("PUT", "/data/todo.md", owner,
                             {"text": mine, "base": base, "board": "elsewhere", "queued": queued})
        ok("a save refused whole clears nothing from either queue",
           code == 409 and len(add_queue.read(aq)) == 3 and len(tick_queue.read(tq)) == 1, "got %d" % code)
        code, _, _ = srv.ask("PUT", "/data/todo.md", owner, {"text": mine, "base": base, "queued": {"tick": "x"}})
        ok("a save whose queued is not lists of ids is 400", code == 400, "got %d" % code)
        code, body, _ = srv.ask("PUT", "/data/todo.md", owner,
                                {"text": mine, "base": base, "board": "work", "queued": queued})
        ok("the save holding them writes", code == 200, "%d %s" % (code, body[:200]))
        ok("what it held leaves its queue, and nothing else does",
           [e["id"] for e in add_queue.read(aq)] == [other["id"], gone["id"]] and tick_queue.read(tq) == [],
           json.dumps([add_queue.read(aq), tick_queue.read(tq)]))
        now = open(todo_md, encoding="utf-8").read()
        added = next((l for l in now.split("\n") if "Queued badge order" in l), "")
        ok("the task it added is created by whoever the request acted for (credit_core)",
           "`created-by:ana@example.com`" in added and "owner@example.com" not in added, added)
        card = next((l for l in now.split("\n") if "Send the deck" in l), "")
        ok("the card the tick changed is edited by whoever the tick acted for", "`edited-by:rui@example.com`" in card, card)
        code, _, _ = srv.ask("POST", "/add-queue.json", dict(owner, **{"X-Board": "1"}),
                             {"done": [], "refused": {gone["id"]: "no bucket called Gone"}})
        ok("a refusal is still cleared at once", code == 200 and add_queue.read(aq)[-1].get("refused"), "got %d" % code)
    finally:
        out = srv.stop()
    ok("the log names each entry applied or refused, by id, kind and board",
       "add-queue: applied %s (add) on work" % new["id"] in out
       and "tick-queue: applied %s (tick) on work" % tick["id"] in out
       and "add-queue: refused %s (add) on work" % gone["id"] in out, out[-800:])
    ok("and never what it said", "Queued badge order" not in out and "Into a gone bucket" not in out, out[-800:])


def main():
    root = tempfile.mkdtemp(prefix="bench-core-routes-")
    try:
        data = os.path.join(root, "signed-in")
        setup(data)
        srv = Server(data, "header", dict(HERE_ROOT, BENCH_CORE_TOKEN_KEY=KEY.hex()))
        ok("signed-in server with the core's key starts", srv.wait())
        try:
            token_checks(srv, data)
            read_checks(srv, data)
            add_checks(srv, data)
            tick_checks(srv, data)
            change_checks(srv, data)
            code, _, _ = srv.ask("GET", "/datasets.json", bearer())
            ok("outside /offdesk/ a token is not a sign-in", code == 401, "got %d" % code)
            code, body, _ = srv.ask("GET", "/datasets.json", dict(bearer(key=b"x" * 32), **{
                "X-Offdesk-Email": "ana@example.com"}))
            ok("and a bad one beside sign-in headers changes nothing", code == 200, "got %d" % code)
        finally:
            srv.stop()

        queued_save_checks(root)

        mac = os.path.join(root, "mac")
        setup(mac)
        seed(mac, "_test", "# To-do\n\n## 1. Tasks\n\n### To do\n\n- [ ] A task\n")
        with open(os.path.join(mac, ".current"), "w") as fh:
            fh.write("_test")
        srv = Server(mac, None, dict(HERE_ROOT, BENCH_CORE_TOKEN_KEY=KEY.hex(), TODOS_SHOW_HIDDEN="1"))
        ok("the Mac board with the core's key starts", srv.wait())
        try:
            code, body, _ = srv.ask("GET", "/offdesk/boards.json", bearer())
            names = [b["name"] for b in (as_json(body) or {}).get("boards", [])]
            ok("on the Mac a token still sees only what access.json allows", names == ["work"], body)
            board_drain_checks(srv, mac)
        finally:
            srv.stop()

        nokey = os.path.join(root, "nokey")
        setup(nokey)
        srv = Server(nokey, "header", HERE_ROOT)
        ok("a server without the key starts", srv.wait())
        try:
            code, _, _ = srv.ask("GET", "/offdesk/boards.json", bearer())
            ok("without the key every token is 401", code == 401, "got %d" % code)
        finally:
            srv.stop()

        srv = Server(nokey, "header", dict(HERE_ROOT, BENCH_CORE_TOKEN_KEY="zz" * 32))
        started = srv.wait()
        out = srv.stop()
        ok("a bad key refuses to start, naming it", not started and "BENCH_CORE_TOKEN_KEY" in out, out[-300:])
    finally:
        shutil.rmtree(root, ignore_errors=True)
    print("%d passed" % len(PASS))
    if FAIL:
        print("%d failed" % len(FAIL))
        sys.exit(1)


if __name__ == "__main__":
    main()
