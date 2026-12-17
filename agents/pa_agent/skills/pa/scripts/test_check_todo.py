#!/usr/bin/env python3
"""Proof that check_todo.py's slug check sees done-archive.md.

Archiving (kanban/js/25-archiving.js) runs on its own now, hourly, so a task
that has been ticked off for more than ARCHIVE_DAYS quietly leaves todo.md.
Before archived_slugs() existed in check_todo.py, its slug left with it, and
check_slugs() had no way to tell an archived task's #slug from a typo — every
blocked-by: pointing at work that had simply finished and aged out read as a
dangling reference. See IMPROVEMENTS.md, "check_todo.py has no archive
reader."

    python3 test_check_todo.py

No JavaScript counterpart: there is no board-side equivalent of this script
to keep in step with, the same reason core/test_reports.py stands alone.
"""

import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import check_todo  # noqa: E402

FAILED = []


def check(name, got, want):
    ok = got == want
    print(("  ok  " if ok else " FAIL ") + " " + name)
    if not ok:
        FAILED.append("%s\n    got  %r\n    want %r" % (name, got, want))


TODO = """# To-do

## 1. Design System

### To do

- [ ] **Ship the button variant** [impact:: high] [effort:: M] `blocked-by:gate` `#ship`
- [ ] **Waits on a real typo** [impact:: high] [effort:: S] `blocked-by:nosuchslug`
"""

# Same shape archive_done() (kanban/server.py) actually writes: a dated
# "## Archived" section, then one "### Bucket · Tier" heading per group,
# each carrying ordinary finished task lines.
ARCHIVE = """# Finished and archived

Tasks lifted out of todo.md once they had been ticked off for more than a
month. Newest section last. Nothing here is ever deleted.

## Archived 2026-09-01

### Design System · Done

- [x] **Ship the audit gate** [impact:: high] [effort:: M] `done:2026-07-01` `#gate`
"""


def _write(tmp, path_bits, text):
    path = os.path.join(tmp, *path_bits)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)
    return path


def test_blocked_by_an_archived_slug_is_not_dangling():
    tmp = tempfile.mkdtemp(prefix="check-todo-archive-")
    try:
        todo_path = _write(tmp, ("todo.md",), TODO)
        _write(tmp, ("backups", "done-archive.md"), ARCHIVE)

        archived = check_todo.archived_slugs(todo_path)
        check("the archived task's slug is read", archived, {"gate"})

        lines = TODO.splitlines()
        tasks = check_todo.parse_tasks(lines)
        findings = check_todo.check_slugs(tasks, archived)
        fixes = [f for f in findings if f.severity == "FIX"]

        check("no FIX for the slug that resolves in the archive",
              any("#gate" in str(f) for f in fixes), False)
        check("a slug that really doesn't exist anywhere is still caught",
              any("nosuchslug" in str(f) for f in fixes), True)
        check("exactly one dangling reference remains",
              len(fixes), 1)
    finally:
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)


def test_missing_archive_reads_as_empty_not_an_error():
    tmp = tempfile.mkdtemp(prefix="check-todo-noarchive-")
    try:
        todo_path = _write(tmp, ("todo.md",), TODO)
        # No backups/done-archive.md written at all — a brand new dataset,
        # or one that has never had anything age out yet.
        archived = check_todo.archived_slugs(todo_path)
        check("no archive on disk is an empty set, not a crash", archived, set())

        lines = TODO.splitlines()
        tasks = check_todo.parse_tasks(lines)
        findings = check_todo.check_slugs(tasks, archived)
        fixes = [f for f in findings if f.severity == "FIX"]
        check("both dangling references are caught with no archive to check",
              sorted(str(f).split("`")[1] for f in fixes if "`" in str(f)),
              sorted(["#gate", "#nosuchslug"]))
    finally:
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)


REUSED = """# To-do

## 1. Design System

### To do

- [ ] **Reuses an already-archived slug** [impact:: high] [effort:: M] `#gate`
"""


def test_a_live_slug_reusing_an_archived_one_is_flagged():
    tmp = tempfile.mkdtemp(prefix="check-todo-collide-")
    try:
        todo_path = _write(tmp, ("todo.md",), REUSED)
        _write(tmp, ("backups", "done-archive.md"), ARCHIVE)

        archived = check_todo.archived_slugs(todo_path)
        lines = REUSED.splitlines()
        tasks = check_todo.parse_tasks(lines)
        findings = check_todo.check_slugs(tasks, archived)
        check("a live slug already used in the archive is a CHECK, not silent",
              any("also carried by a task already in done-archive.md" in str(f)
                  for f in findings),
              True)
    finally:
        import shutil
        shutil.rmtree(tmp, ignore_errors=True)


HANDOVER = """# To-do

## 1. Design System

### Doing

- [ ] **Handed over** [to:: Plan agent] `id:ab12cd`
  - [ ] Plan [to:: Plan agent] `#ab12cd-plan` `id:aa0001`
- [ ] **Tagged by hand** [to:: Plan agent] `id:ef34gh`
- [ ] **Tagged for the Implement agent** [to:: Implement agent] `id:ij56kl`
- [ ] **Tagged with no id** [to:: Plan agent]
- [x] **Tagged and done** [to:: Plan agent] `id:mn78op`
- [ ] **Bucket agent, no handover** [to:: Work and career tenon agent] `id:qr90st`
- [ ] **Bucket agent, handed over** [to:: Work and career tenon agent] `id:uv12wx`
  - [ ] Implement [to:: Work and career tenon agent] `#uv12wx-implement` `id:bb0001`
- [ ] **Bucket agent, no id** [to:: Work and career tenon agent]
"""


def test_a_tag_with_no_handover_says_who_hands_it_over():
    found = check_todo.check_handover_hygiene(HANDOVER.splitlines(), HANDOVER)
    got = sorted((f.line_no, f.severity) for f in found)
    check("each tag with no handover is a CHECK on its own line, and nothing else",
          got, [(9, "CHECK"), (10, "CHECK"), (11, "CHECK"), (13, "CHECK"), (16, "CHECK")])
    text = {f.line_no: f.message for f in found}
    check("an old agent's tag with an id points at the handover migration",
          "bucket_handover_migration.py" in text.get(9, ""), True)
    check("naming the sub-task the Implement agent's handover makes",
          "`ij56kl-implement`" in text.get(10, ""), True)
    check("a tag with no id says the board gives it one first",
          "The board gives it an id" in text.get(11, ""), True)
    check("a bucket agent with no handover points at pa-bucket-setup",
          "pa-bucket-setup" in text.get(13, ""), True)
    check("a bucket agent already handed over is left alone", 14 in text, False)
    check("a bucket agent tag with no id says the board gives it one",
          "The board gives it an id" in text.get(16, ""), True)


CANCELS = """# To-do

## 1. Home

### Cancelled

- [x] **Decided against** `done:2026-12-01` `id:ca0001`
- [ ] **Under Cancelled, not ticked** `id:ca0002`
  - [ ] An open step under it

### Done

- [x] **Still has the old tag** `done:2026-12-02` `cancelled:2026-12-02` `id:ca0003`
- [x] **No longer relevant** `done:2026-12-03` `archived:2026-12-03` `id:ca0004`

### To do

- [ ] **Archived but open** `archived:2026-12-04` `id:ca0005`
- [ ] **A step carries the old tag**
  - [x] Dropped step `done:2026-12-05` `cancelled:2026-12-05`
"""


def test_cancelling_is_the_heading_not_the_tag():
    lines = CANCELS.splitlines()
    found = check_todo.check_cancelled(check_todo.parse_tasks(lines))
    got = sorted((f.line_no, f.severity) for f in found)
    check("the old tag on a task and on a step, an open task under Cancelled and an open archived: are FIXes",
          got, [(8, "FIX"), (13, "FIX"), (18, "FIX"), (20, "FIX")])
    text = {f.line_no: f.message for f in found}
    check("the old tag says to move it under Cancelled", "### Cancelled" in text.get(13, ""), True)
    check("an open task under Cancelled says to tick it", "not ticked" in text.get(8, ""), True)
    check("a ticked task under Cancelled and a ticked archived: one are left alone",
          (7 in text, 14 in text), (False, False))


def test_the_calendar_is_the_checked_lists():
    """A list with no memory folder of its own reads its own profile's
    holidays, never the owner's; an inheriting list keeps the owner's."""
    import datetime as dt
    import json
    import shutil
    tmp = tempfile.mkdtemp(prefix="check-todo-cal-")
    saved = os.environ.get("TODOS_DATA_ROOT")
    os.environ["TODOS_DATA_ROOT"] = tmp
    try:
        for name in ("work", "demo"):
            os.makedirs(os.path.join(tmp, name))
            open(os.path.join(tmp, name, "todo.md"), "w").close()
        with open(os.path.join(tmp, "profile.md"), "w", encoding="utf-8") as fh:
            fh.write("# PA profile\n\n## About\n\n- Holidays: UK\n")
        with open(os.path.join(tmp, "demo", "profile.md"), "w", encoding="utf-8") as fh:
            fh.write("# PA profile\n\n## About\n\n- Holidays: PT\n")
        with open(os.path.join(tmp, "settings.json"), "w", encoding="utf-8") as fh:
            json.dump({"boards": {"demo": {"memory_root": None}}}, fh)
        portugal_day, bank_holiday = dt.date(2026, 6, 10), dt.date(2026, 8, 31)
        check_todo.use_board(os.path.join(tmp, "work", "todo.md"))
        check("an inheriting list keeps the owner's calendar",
              (bool(check_todo.working_day_problem(portugal_day)), bool(check_todo.working_day_problem(bank_holiday))),
              (False, True))
        check_todo.use_board(os.path.join(tmp, "demo", "todo.md"))
        check("a list kept apart reads its own profile's calendar",
              (bool(check_todo.working_day_problem(portugal_day)), bool(check_todo.working_day_problem(bank_holiday))),
              (True, False))
    finally:
        check_todo.REGIONS = None
        if saved is None:
            os.environ.pop("TODOS_DATA_ROOT", None)
        else:
            os.environ["TODOS_DATA_ROOT"] = saved
        shutil.rmtree(tmp, ignore_errors=True)


def test_pushing_code_is_not_contacting_anyone():
    """`push \\w+ to` is for nudging a person ("Push Amy to sign off"). A step
    that pushes code somewhere is not a message to anyone, and flagging it
    asked for a suggested message nobody could write."""
    contact = lambda s: bool(check_todo.CONTACT_STEP.search(s))
    check("pushing a person to act is contact",
          contact("Push Amy to sign off the tokens"), True)
    check("pushing it to a branch is not",
          contact("Push it to a branch, merged with main, and open a PR"), False)
    check("pushing the fix to main is not",
          contact("Push the fix to main"), False)
    check("pushing changes to GitHub is not",
          contact("Push changes to GitHub"), False)
    check("asking someone is still contact",
          contact("Ask Tiago whose work it is"), True)


def test_a_message_to_someone_with_no_language_is_flagged():
    """people.md is read through memory_file(), so the memory folder wins and
    data/<list>/ is the fallback. Made-up people only."""
    import json
    import shutil
    tmp = tempfile.mkdtemp(prefix="check-todo-lang-")
    saved = os.environ.get("TODOS_DATA_ROOT")
    os.environ["TODOS_DATA_ROOT"] = tmp
    try:
        mem = os.path.join(tmp, "_memory")
        for name in ("work", "demo"):
            os.makedirs(os.path.join(tmp, name))
            open(os.path.join(tmp, name, "todo.md"), "w").close()
        with open(os.path.join(tmp, "work", "people.md"), "w", encoding="utf-8") as fh:
            fh.write("# People\n\n## Ada Example\n\n- Language: Portuguese\n\n"
                     "## Bo Sample\n\n- Role: designer\n")
        os.makedirs(os.path.join(mem, "bench", "demo"))
        with open(os.path.join(mem, "bench", "demo", "people.md"), "w", encoding="utf-8") as fh:
            fh.write("- **Cy Mock** - Language: English\n- **Di Fake**\n")
        with open(os.path.join(tmp, "settings.json"), "w", encoding="utf-8") as fh:
            json.dump({"boards": {"demo": {"memory_root": mem}}}, fh)
        work = check_todo.people_on_file(os.path.join(tmp, "work", "todo.md"))
        check("data/ fallback reads a language per person",
              work, {"Ada Example": "Portuguese", "Bo Sample": ""})
        demo = check_todo.people_on_file(os.path.join(tmp, "demo", "todo.md"))
        check("memory folder is read first, bullet form",
              demo, {"Cy Mock": "English", "Di Fake": ""})
        check("a todo.md outside the data root is not checked",
              check_todo.people_on_file(os.path.join(tmp, "x", "elsewhere", "todo.md")), None)

        def flagged(*steps):
            lines = []
            for body in steps:
                lines += ["- [ ] " + body, "  - Suggested message: \"Hi\""]
            return len(check_todo.check_message_language(lines, work))
        check("a person with a language is fine",
              flagged("**Ask** [to:: Ada Example]"), 0)
        check("a person listed with no language is flagged",
              flagged("**Ask** [to:: Bo Sample]"), 1)
        check("a person not on file is flagged",
              flagged("**Ask** [to:: Nobody Known]"), 1)
        check("a person named in the step, not tagged, is read from people.md",
              flagged("**Ask Bo Sample about it**"), 1)
        check("an agent is not a person",
              flagged("**Ask** [to:: Work people agent]"), 0)
        check("no addressee at all is left alone",
              flagged("**Ask someone**"), 0)
        check("no note, no flag",
              len(check_todo.check_message_language(["- [ ] **x** [to:: Bo Sample]"], work)), 0)
    finally:
        if saved is None:
            os.environ.pop("TODOS_DATA_ROOT", None)
        else:
            os.environ["TODOS_DATA_ROOT"] = saved
        shutil.rmtree(tmp, ignore_errors=True)


def main():
    test_cancelling_is_the_heading_not_the_tag()
    test_a_message_to_someone_with_no_language_is_flagged()
    test_pushing_code_is_not_contacting_anyone()
    test_the_calendar_is_the_checked_lists()
    test_a_tag_with_no_handover_says_who_hands_it_over()
    test_blocked_by_an_archived_slug_is_not_dangling()
    test_missing_archive_reads_as_empty_not_an_error()
    test_a_live_slug_reusing_an_archived_one_is_flagged()
    print()
    if FAILED:
        for f in FAILED:
            print("FAIL " + f)
        print("%d failed" % len(FAILED))
        return 1
    print("all checks passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
