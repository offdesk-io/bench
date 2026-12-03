#!/usr/bin/env python3
"""The routes behind the Memory page: a board's about text, its people and one
read that gathers what the page shows.

    python3 kanban/test_memory_routes.py

No browser and no running board. One half starts a `Handler` of its own with
`dataset_dir()` and `current_dataset()` pointed at a temporary folder, the way
test_bucket_brief.py does. The other starts kanban/server.py signed in
(BENCH_AUTH=header) over a throwaway data root. Nothing under the real data/
is read or written.

What it holds to:

  * /about.json and PUT /about round-trip a board's company text, and a board
    with no about.md reads as empty text rather than an error;
  * PUT /people rewrites only the people table of an existing people.md and
    keeps its headings, prose and other tables, and creates the file when it
    is not there; the extra columns come back on /people.json;
  * /memory.json carries about, people, every bucket with its brief, and the
    profile, in one reply;
  * with a memory folder in settings.json, about and people are read from
    the data/ copy until the memory folder has its own, and every save lands
    in the memory folder and leaves the data/ copy as it was;
  * a board with a memory folder of its own, or none, reads and writes its
    files and its profile there and never the owner's;
  * the settings route takes `boards`, one key at a time, refuses unknown
    lists, keys and folders, and marks boards.md; signed in it names only the
    boards the person can see, with no path, and cannot be saved;
  * a write that is not from the board is refused, and a person who cannot see
    a board gets the refusal the other per-board routes give;
  * signed in, everyone with an account on a board is in its team under their
    address whatever a save sends, with the role, team and reports-to they set
    in their own Settings (written into people.md on every board they are on),
    and nobody else can change or remove them; everyone else is a row anyone
    edits; each person's notes are theirs alone and never reach people.md,
    and any note people.md holds is moved to the owner at start-up and
    before anyone reads the team or the file;
  * on the Mac the team is people.md as it was, notes included, and the
    profile has no account lines.
"""

import json
import os
import shutil
import sys
import tempfile
import threading
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HERE = os.path.join(ROOT, "kanban")
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "core"))

import server  # noqa: E402
from test_board_access import Server, seed, access, BOARD  # noqa: E402

OWNER = {"X-Offdesk-Email": "owner@example.com", "X-Offdesk-Name": "Owner", "X-Offdesk-Teams": "shared"}
OTHER = {"X-Offdesk-Email": "other@example.com", "X-Offdesk-Name": "Other", "X-Offdesk-Teams": "shared,spare"}

PASS = []
FAIL = []


def ok(label, cond, detail=""):
    (PASS if cond else FAIL).append(label if cond else
                                    (label + (" — " + detail if detail else "")))


def request(base, method, path, body=None, headers=None):
    req = urllib.request.Request(base + path, method=method,
                                 data=json.dumps(body).encode("utf-8") if body is not None else None,
                                 headers=headers or {})
    try:
        with urllib.request.urlopen(req) as res:
            return res.status, json.loads(res.read().decode("utf-8") or "null")
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8")
        try:
            return err.code, json.loads(raw)
        except ValueError:
            return err.code, raw


FROM_BOARD = {"Content-Type": "application/json", "X-Board": "1"}

PEOPLE_MD = """# People

Who is who on this list.

| Name | Role | Team | Reports to | Pronouns |
| --- | --- | --- | --- | --- |
| **Ana** | Lead Designer | Web | Anu | she |
| Anu | Manager | Web | | |

Some prose between the tables.

## Often confused

| Name | Not to be confused with |
| --- | --- |
| Dave | David |

The end.
"""

LIST = ("# To-do\n\n## 1. People\n\n### To do\n\n- [ ] A task\n\n## 2. Money\n\n### To do\n\n"
        "## Context\n\nNotes.\n")


def in_process(root):
    tmp = os.path.join(root, "memory-test")
    os.makedirs(tmp)
    with open(os.path.join(tmp, "todo.md"), "w", encoding="utf-8") as fh:
        fh.write(LIST)
    server.dataset_dir = lambda name=None: tmp
    server.current_dataset = lambda: "memory-test"
    # The list's memory files are looked up under the data root, which is
    # `root` here, so the real data/ and its settings.json are never read.
    server.DATA_ROOT = root
    os.makedirs(os.path.join(tmp, "buckets", "people"))
    with open(os.path.join(tmp, "buckets", "people", "people.md"), "w", encoding="utf-8") as fh:
        fh.write("# People brief\n")
    httpd = server.BoardHTTPServer(("127.0.0.1", 0), server.Handler)
    base = "http://127.0.0.1:%d" % httpd.server_address[1]
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    try:
        # --- about ------------------------------------------------------------
        code, got = request(base, "GET", "/about.json")
        ok("a board with no about.md reads as empty text", code == 200 and got["text"] == "" and got["exists"] is False,
           "%s %s" % (code, got))
        code, got = request(base, "PUT", "/about", {"text": "A studio of four.\n\nWe build things."}, FROM_BOARD)
        ok("the about text can be saved", code == 200 and got.get("ok") is True, "%s %s" % (code, got))
        code, got = request(base, "GET", "/about.json")
        ok("and reads back whole", got["text"] == "A studio of four.\n\nWe build things." and got["exists"] is True)
        ok("in about.md beside the list", os.path.isfile(os.path.join(tmp, "about.md")))
        ok("with no temp file left", not os.path.exists(os.path.join(tmp, "about.md.tmp")))
        code, _ = request(base, "PUT", "/about", {"text": "x"}, {"Content-Type": "application/json"})
        ok("an about write not from the board is refused", code == 403, "got %s" % code)
        code, _ = request(base, "PUT", "/about", {"nope": 1}, FROM_BOARD)
        ok("an about write with no text is refused", code == 400, "got %s" % code)

        # --- people: no file yet -----------------------------------------------
        code, got = request(base, "GET", "/people.json")
        ok("no people.md reads as nobody", code == 200 and got == {"people": []}, "%s %s" % (code, got))
        rows = [{"name": "Ana", "role": "Lead Designer", "team": "Web", "reports_to": "Anu", "notes": "she/her"},
                {"name": "Anu", "role": "Manager", "team": "Web", "reports_to": "", "notes": ""}]
        code, got = request(base, "PUT", "/people", {"people": rows}, FROM_BOARD)
        ok("people.md is created when it is missing", code == 200 and os.path.isfile(os.path.join(tmp, "people.md")),
           "%s %s" % (code, got))
        with open(os.path.join(tmp, "people.md"), encoding="utf-8") as fh:
            made = fh.read()
        ok("with a header and the table", made.startswith("# People\n\n| Name | Role | Team | Reports to | Notes |"), made)
        code, got = request(base, "GET", "/people.json")
        ok("the extra columns come back", got["people"] == rows, str(got))

        # --- people: an existing file ------------------------------------------
        with open(os.path.join(tmp, "people.md"), "w", encoding="utf-8") as fh:
            fh.write(PEOPLE_MD)
        code, got = request(base, "GET", "/people.json")
        ana = got["people"][0]
        ok("name and role still come back", ana["name"] == "Ana" and ana["role"] == "Lead Designer", str(ana))
        ok("with team and reports_to read from the header", ana["team"] == "Web" and ana["reports_to"] == "Anu", str(ana))
        ok("the confusable-names table is not read as people", [p["name"] for p in got["people"]] == ["Ana", "Anu"])
        rows = [{"name": "Ana", "role": "Principal Designer", "team": "Web", "reports_to": "Anu", "notes": "on leave"},
                {"name": "Anu", "role": "Manager", "team": "Web", "reports_to": "", "notes": ""},
                {"name": "Bo", "role": "Engineer", "team": "Dev", "reports_to": "Anu", "notes": ""}]
        code, got = request(base, "PUT", "/people", {"people": rows}, FROM_BOARD)
        ok("the people table can be rewritten", code == 200 and [p["name"] for p in got["people"]] == ["Ana", "Anu", "Bo"],
           "%s %s" % (code, got))
        with open(os.path.join(tmp, "people.md"), encoding="utf-8") as fh:
            after = fh.read()
        ok("the heading, prose and other table are untouched",
           after.startswith("# People\n\nWho is who on this list.\n\n| Name | Role | Team | Reports to | Pronouns | Notes |")
           and "\nSome prose between the tables.\n\n## Often confused\n\n| Name | Not to be confused with |\n"
               "| --- | --- |\n| Dave | David |\n\nThe end.\n" in after, after)
        ok("a column the file already had is kept", "| she |" in after and "**Ana**" in after, after)
        ok("a changed role is written", "Principal Designer" in after and "| Lead Designer |" not in after)
        ok("a new person is added", "| Bo | Engineer | Dev | Anu |" in after, after)
        code, _ = request(base, "PUT", "/people", {"people": [{"name": "A"}, {"name": "A"}]}, FROM_BOARD)
        ok("a person listed twice is refused", code == 400, "got %s" % code)
        code, _ = request(base, "PUT", "/people", {"people": [{"name": " "}]}, FROM_BOARD)
        ok("a person with no name is refused", code == 400, "got %s" % code)
        code, _ = request(base, "PUT", "/people", {"people": rows}, {"Content-Type": "application/json"})
        ok("a people write not from the board is refused", code == 403, "got %s" % code)
        code, got = request(base, "PUT", "/people", {"people": [{"name": "Pipe | Man", "role": "a\nb"}]}, FROM_BOARD)
        ok("a pipe or line break in a cell cannot split the row",
           code == 200 and got["people"][0]["name"] == "Pipe / Man" and got["people"][0]["role"] == "a b", str(got))

        # --- two people tables: refused, nothing written --------------------------
        split = PEOPLE_MD + "\n| Name | Role |\n| --- | --- |\n| Zed | Intern |\n"
        with open(os.path.join(tmp, "people.md"), "w", encoding="utf-8") as fh:
            fh.write(split)
        code, got = request(base, "PUT", "/people", {"people": rows}, FROM_BOARD)
        ok("a file with two people tables is refused with 409",
           code == 409 and got.get("error") == "people.md has more than one people table; tidy it by hand first",
           "%s %s" % (code, got))
        with open(os.path.join(tmp, "people.md"), encoding="utf-8") as fh:
            ok("and nothing is written", fh.read() == split)

        # --- a linked file is written through ------------------------------------
        real = os.path.join(root, "memory-folder")
        os.makedirs(real)
        target = os.path.join(real, "people.md")
        with open(target, "w", encoding="utf-8") as fh:
            fh.write(PEOPLE_MD)
        link = os.path.join(tmp, "people.md")
        os.remove(link)
        os.symlink(target, link)
        code, got = request(base, "PUT", "/people", {"people": rows}, FROM_BOARD)
        ok("a linked people.md saves", code == 200, "%s %s" % (code, got))
        ok("the link is still a link", os.path.islink(link))
        with open(target, encoding="utf-8") as fh:
            ok("and the file it points at holds the save", "| Bo | Engineer | Dev | Anu |" in fh.read())
        ok("with no temp file left in either folder",
           not [f for d in (tmp, real) for f in os.listdir(d) if f.endswith(".tmp")])
        os.remove(link)
        with open(link, "w", encoding="utf-8") as fh:
            fh.write("# People\n")
        with open(os.path.join(tmp, "about.md"), "w", encoding="utf-8") as fh:
            fh.write("A studio of four.\n\nWe build things.")

        # --- context -----------------------------------------------------------
        code, got = request(base, "GET", "/context.json")
        ok("a board with no context.md reads as empty text", code == 200 and got["text"] == "" and got["exists"] is False,
           "%s %s" % (code, got))
        code, got = request(base, "PUT", "/context", {"text": "Ana is away.\n"}, FROM_BOARD)
        ok("the context can be saved", code == 200 and got.get("ok") is True, "%s %s" % (code, got))
        code, got = request(base, "GET", "/context.json")
        ok("and reads back", got["text"] == "Ana is away.\n" and got["exists"] is True, str(got))
        ok("in context.md beside the list", os.path.isfile(os.path.join(tmp, "context.md")))
        code, _ = request(base, "PUT", "/context", {"text": "x"}, {"Content-Type": "application/json"})
        ok("a context write not from the board is refused", code == 403, "got %s" % code)
        code, _ = request(base, "PUT", "/context", {"nope": 1}, FROM_BOARD)
        ok("a context write with no text is refused", code == 400, "got %s" % code)
        code, got = request(base, "GET", "/memory.json")
        ok("memory.json carries it", got["context"] == {"text": "Ana is away.\n", "exists": True}, str(got.get("context")))
        os.remove(os.path.join(tmp, "context.md"))

        # --- memory.json --------------------------------------------------------
        code, got = request(base, "GET", "/memory.json")
        ok("memory.json answers", code == 200, "%s %s" % (code, got))
        ok("it names the board", got["board"] == "memory-test")
        ok("and carries the about text", got["about"] == {"text": "A studio of four.\n\nWe build things.", "exists": True})
        ok("and the people", got["people"] == [], str(got["people"]))
        ok("and every bucket in file order", [b["name"] for b in got["buckets"]] == ["People", "Money"], str(got["buckets"]))
        people_b = got["buckets"][0]
        ok("a bucket carries heading, slug and brief text",
           people_b["heading"] == "1. People" and people_b["slug"] == "people" and people_b["text"] == "# People brief\n"
           and people_b["exists"] is True, str(people_b))
        ok("a bucket with no brief has empty text", got["buckets"][1]["text"] == "" and got["buckets"][1]["exists"] is False)
        ok("and the profile with its sections", set(got["profile"]) >= {"name", "about", "sections", "hints"}, str(list(got["profile"])))
        ok("todo.md's Context is not in it", "Notes." not in json.dumps(got))
        with open(os.path.join(tmp, "todo.md"), encoding="utf-8") as fh:
            ok("and todo.md is untouched", fh.read() == LIST)

        # --- with a memory folder ---------------------------------------------
        memory = os.path.join(root, "MEMORY")
        os.makedirs(memory)
        with open(os.path.join(root, "settings.json"), "w", encoding="utf-8") as fh:
            json.dump({"memory_root": memory}, fh)
        there = os.path.join(memory, "bench", "memory-test")
        with open(os.path.join(tmp, "people.md"), "w", encoding="utf-8") as fh:
            fh.write(PEOPLE_MD)
        code, got = request(base, "GET", "/about.json")
        ok("with a memory folder and no copy in it, about reads the list's own",
           code == 200 and got["text"] == "A studio of four.\n\nWe build things.", "%s %s" % (code, got))
        code, got = request(base, "GET", "/people.json")
        ok("and so do people", [p["name"] for p in got["people"]] == ["Ana", "Anu"], str(got))
        code, got = request(base, "PUT", "/about", {"text": "Moved."}, FROM_BOARD)
        ok("an about save with a memory folder answers", code == 200, "%s %s" % (code, got))
        with open(os.path.join(there, "about.md"), encoding="utf-8") as fh:
            ok("and lands in the memory folder", fh.read() == "Moved.")
        with open(os.path.join(tmp, "about.md"), encoding="utf-8") as fh:
            ok("leaving the list's own copy as it was", fh.read() == "A studio of four.\n\nWe build things.")
        code, got = request(base, "GET", "/about.json")
        ok("the memory folder's copy is read from then on", got["text"] == "Moved.", str(got))
        code, got = request(base, "PUT", "/people", {"people": rows}, FROM_BOARD)
        ok("a people save with a memory folder answers", code == 200 and [p["name"] for p in got["people"]] == ["Ana", "Anu", "Bo"],
           "%s %s" % (code, got))
        with open(os.path.join(there, "people.md"), encoding="utf-8") as fh:
            moved = fh.read()
        ok("lands in the memory folder, keeping the rest of the file it was read from",
           "| Bo | Engineer | Dev | Anu |" in moved and "## Often confused" in moved, moved)
        with open(os.path.join(tmp, "people.md"), encoding="utf-8") as fh:
            ok("and the list's own people.md is not written", fh.read() == PEOPLE_MD)
        code, got = request(base, "GET", "/memory.json")
        ok("memory.json reads both from the memory folder",
           got["about"]["text"] == "Moved." and [p["name"] for p in got["people"]] == ["Ana", "Anu", "Bo"], str(got))
        code, got = request(base, "PUT", "/context", {"text": "Moved context."}, FROM_BOARD)
        ok("a context save with a memory folder answers", code == 200, "%s %s" % (code, got))
        with open(os.path.join(there, "context.md"), encoding="utf-8") as fh:
            ok("and lands in the memory folder", fh.read() == "Moved context.")
        ok("leaving the list's own folder without one", not os.path.exists(os.path.join(tmp, "context.md")))
        code, got = request(base, "GET", "/context.json")
        ok("the memory folder's copy is read from then on", got["text"] == "Moved context.", str(got))

        # --- a board with a memory folder of its own, then none ------------------
        os.makedirs(os.path.join(memory, "me"))
        with open(os.path.join(memory, "me", "profile.md"), "w", encoding="utf-8") as fh:
            fh.write("# PA profile\n\n## About\n\n- Name: Owner\n")
        code, got = request(base, "GET", "/memory.json")
        ok("an inheriting board shows the owner's profile", got["profile"]["name"] == "Owner", str(got["profile"]))
        own = os.path.join(root, "OWN")
        os.makedirs(own)
        with open(os.path.join(root, "settings.json"), "w", encoding="utf-8") as fh:
            json.dump({"memory_root": memory, "boards": {"memory-test": {"memory_root": own}}}, fh)
        code, got = request(base, "GET", "/memory.json")
        ok("a board with its own folder reads nothing from the owner's",
           got["about"]["text"] == "A studio of four.\n\nWe build things." and got["profile"]["name"] == ""
           and got["profile"]["needs_setup"] is True, str(got))
        code, got = request(base, "PUT", "/about", {"text": "Own."}, FROM_BOARD)
        with open(os.path.join(own, "bench", "memory-test", "about.md"), encoding="utf-8") as fh:
            ok("and saves into its own folder", code == 200 and fh.read() == "Own.")
        with open(os.path.join(there, "about.md"), encoding="utf-8") as fh:
            ok("leaving the owner's folder as it was", fh.read() == "Moved.")
        with open(os.path.join(root, "settings.json"), "w", encoding="utf-8") as fh:
            json.dump({"memory_root": memory, "boards": {"memory-test": {"memory_root": None}}}, fh)
        code, got = request(base, "GET", "/memory.json")
        ok("a board with none reads data/ only",
           got["about"]["text"] == "A studio of four.\n\nWe build things." and got["profile"]["name"] == "", str(got))
        code, got = request(base, "PUT", "/profile-basics.json", {"name": "Demo"}, FROM_BOARD)
        ok("its profile saves beside the list", code == 200 and got["name"] == "Demo"
           and os.path.isfile(os.path.join(tmp, "profile.md")), "%s %s" % (code, got))
        with open(os.path.join(memory, "me", "profile.md"), encoding="utf-8") as fh:
            ok("and the owner's profile is not written", "Demo" not in fh.read())
        code, got = request(base, "PUT", "/profile-basics.json", {"country": "PT"}, FROM_BOARD)
        import owner_profile
        ok("its banners go by its own profile's calendar",
           code == 200 and server.board_holiday_regions("memory-test") == ("PT:",)
           and owner_profile.holiday_regions(root) != ("PT:",), "%s %s" % (code, got))

        # --- the settings route takes boards -----------------------------------
        os.environ["AGENTS_FENCES"] = os.path.join(root, "fences.json")
        with open(os.path.join(root, "settings.json"), "w", encoding="utf-8") as fh:
            json.dump({"memory_root": memory}, fh)
        code, got = request(base, "GET", "/settings.json")
        ok("with no boards setting, settings carry none", code == 200 and "boards" not in got, "%s %s" % (code, got))
        body = {"boards": {"memory-test": {"memory_root": own, "banners": False, "agents": False}}}
        code, got = request(base, "PUT", "/settings.json", body, FROM_BOARD)
        ok("boards can be saved", code == 200 and got.get("boards") == body["boards"], "%s %s" % (code, got))
        code, got = request(base, "GET", "/settings.json")
        ok("and read back", got.get("boards") == body["boards"], str(got))
        with open(os.path.join(memory, "boards.md"), encoding="utf-8") as fh:
            ok("boards.md marks the board's agents off", "- memory-test (current, agents off)" in fh.read())
        code, got = request(base, "PUT", "/settings.json", {"boards": {"memory-test": {"memory_root": None}}}, FROM_BOARD)
        ok("one key changes and the rest stay", code == 200 and got["boards"]["memory-test"] ==
           {"memory_root": None, "banners": False, "agents": False}, "%s %s" % (code, got))
        with open(os.path.join(root, "settings.json"), encoding="utf-8") as fh:
            kept = fh.read()
        for bad, why in (({"boards": {"nobody": {}}}, "no list called nobody"),
                         ({"boards": {"memory-test": {"colour": "red"}}}, "unknown setting colour"),
                         ({"boards": {"memory-test": {"memory_root": "relative"}}}, "full path"),
                         ({"boards": {"memory-test": {"memory_root": os.path.join(root, "gone")}}}, "no folder"),
                         ({"boards": {"memory-test": {"banners": "off"}}}, "true or false"),
                         ({"boards": ["memory-test"]}, "must be an object")):
            code, got = request(base, "PUT", "/settings.json", bad, FROM_BOARD)
            ok("a bad boards value is refused: %s" % why, code == 400 and why in got.get("error", ""),
               "%s %s" % (code, got))
        with open(os.path.join(root, "settings.json"), encoding="utf-8") as fh:
            ok("and nothing refused is written", fh.read() == kept)
        code, _ = request(base, "PUT", "/settings.json", body, {"Content-Type": "application/json"})
        ok("a settings write not from the board is refused", code == 403, "got %s" % code)
        code, got = request(base, "PUT", "/settings.json", {"boards": {"memory-test": None}}, FROM_BOARD)
        ok("null clears the board's settings", code == 200 and "boards" not in got, "%s %s" % (code, got))
        with open(os.path.join(memory, "boards.md"), encoding="utf-8") as fh:
            ok("and boards.md drops the mark", "- memory-test (current): " in fh.read())
        os.remove(os.path.join(root, "settings.json"))
    finally:
        httpd.shutdown()
        httpd.server_close()


def signed_in(root):
    data = os.path.join(root, "signed-in")
    seed(data, "shared", LIST)
    access(data, "shared", OWNER["X-Offdesk-Email"], teams=["shared"])
    seed(data, "own-board", LIST)
    access(data, "own-board", OWNER["X-Offdesk-Email"])
    with open(os.path.join(data, "own-board", "about.md"), "w", encoding="utf-8") as fh:
        fh.write("SECRET-ABOUT")
    outsider = {"X-Offdesk-Email": "nobody@example.com", "X-Offdesk-Name": "Nobody"}
    own = os.path.join(root, "SERVER-ONLY-FOLDER")
    os.makedirs(own)
    with open(os.path.join(data, "settings.json"), "w", encoding="utf-8") as fh:
        json.dump({"boards": {"shared": {"memory_root": own, "banners": False},
                              "own-board": {"agents": False}}}, fh)
    srv = Server(data, "header")
    ok("the signed-in server starts", srv.wait())
    try:
        code, body, _ = srv.ask("GET", "/settings.json", dict(OTHER))
        got = json.loads(body) if code == 200 else {}
        ok("signed in, boards name only those the person can see, and no path",
           got.get("boards") == {"shared": {"memory_root": "SERVER-ONLY-FOLDER", "banners": False}}
           and root not in body, "%d %s" % (code, body[:300]))
        code, _, _ = srv.ask("PUT", "/settings.json", dict(OWNER, **BOARD), {"boards": {"shared": {"agents": False}}})
        ok("signed in, boards cannot be saved", code == 403, "got %d" % code)
        os.remove(os.path.join(data, "settings.json"))
        code, body, _ = srv.ask("GET", "/memory.json", dict(OWNER))
        ok("a person who can see a board reads its memory", code == 200, "%d %s" % (code, body[:200]))
        code, body, _ = srv.ask("PUT", "/about", dict(OTHER, **BOARD), {"text": "mine"})
        ok("a team member can write the shared board's about text", code == 200, "%d %s" % (code, body[:200]))
        with open(os.path.join(data, "shared", "about.md"), encoding="utf-8") as fh:
            ok("into the board they are on", fh.read() == "mine")
        for method, path, body in (("GET", "/memory.json", None), ("GET", "/about.json", None),
                                   ("PUT", "/about", {"text": "x"}), ("PUT", "/people", {"people": []})):
            code, text, _ = srv.ask(method, path, dict(outsider, **BOARD), body)
            ok("%s %s is refused for someone with no board" % (method, path), code == 404 and "SECRET" not in text,
               "%d %s" % (code, text[:200]))
        # Another person sees their own board, never the owner's: their current
        # board falls to the one they can see, so the owner's about text does not leak.
        code, text, _ = srv.ask("GET", "/memory.json", dict(OTHER))
        ok("a board outside someone's access never shows in their memory", "SECRET-ABOUT" not in text, text[:200])
        code, text, _ = srv.ask("PUT", "/about", dict(OTHER, **{"X-Board": "1", "Content-Type": "application/json"}),
                                {"text": "overwrite"})
        with open(os.path.join(data, "own-board", "about.md"), encoding="utf-8") as fh:
            ok("and their write never lands on it", fh.read() == "SECRET-ABOUT")
    finally:
        srv.stop()


TEAM_MD = """# People

| Name | Role | Team | Reports to | Notes |
| --- | --- | --- | --- | --- |
| owner@example.com | Lead | Core |  | Owner's old note |
| Ana | Client |  |  | Old note on Ana |
"""


def read_file(path):
    with open(path, encoding="utf-8") as fh:
        return fh.read()


def team_checks(root):
    data = os.path.join(root, "team")
    seed(data, "team", LIST)
    access(data, "team", OWNER["X-Offdesk-Email"], people=[OTHER["X-Offdesk-Email"]])
    people_md = os.path.join(data, "team", "people.md")
    with open(people_md, "w", encoding="utf-8") as fh:
        fh.write(TEAM_MD)
    srv = Server(data, "header")
    ok("the team server starts", srv.wait())
    ok("at start-up the notes people.md held leave it", "Old note" not in read_file(people_md)
       and "Owner's old note" not in read_file(people_md), read_file(people_md))
    ok("and the other cells stay", "| owner@example.com | Lead | Core |" in read_file(people_md), read_file(people_md))

    def team(who):
        code, body, _ = srv.ask("GET", "/memory.json", dict(who))
        return {p["name"]: p for p in (json.loads(body) if code == 200 else {}).get("people", [])}, body

    def put(who, rows):
        code, body, _ = srv.ask("PUT", "/people", dict(who, **BOARD), {"people": rows})
        return code, body

    try:
        for who in (OWNER, OTHER):
            srv.ask("GET", "/whoami", who)
        got, body = team(OTHER)
        ok("signed in, the accounts come first, then everyone else",
           list(got) == ["owner@example.com", "other@example.com", "Ana"], body[:300])
        ok("an account row says so, and so does a row with none",
           got["owner@example.com"]["account"] is True and got["other@example.com"]["account"] is True
           and got["Ana"]["account"] is False, body[:300])
        ok("an account with no lines of its own shows what people.md had", got["owner@example.com"]["role"] == "Lead")
        ok("people.md's old notes are not shown to someone else", "Old note" not in body and "Owner's old note" not in body)
        got, _ = team(OWNER)
        ok("they are shown to the board's owner as theirs",
           got["owner@example.com"]["notes"] == "Owner's old note" and got["Ana"]["notes"] == "Old note on Ana")

        # Notes written into people.md while the server runs (by hand, or a
        # copy from before) leave it before the first read, whichever it is.
        for how in ("/people.json", "/data/people.md", "/memory.json"):
            with open(people_md, "w", encoding="utf-8") as fh:
                fh.write(TEAM_MD.replace("Old note on Ana", "Fresh note on Ana via " + how))
            code, body, _ = srv.ask("GET", how, dict(OTHER))
            ok("someone else reading %s sees no note people.md held" % how,
               code == 200 and "Fresh note" not in body and "Owner's old note" not in body, "%d %s" % (code, body[:300]))
            ok("  and the file keeps none after it", "Fresh note" not in read_file(people_md), read_file(people_md))
        got, _ = team(OWNER)
        ok("the owner has each one, after the note they already had",
           got["Ana"]["notes"] == "Old note on Ana / Fresh note on Ana via /people.json / "
                                  "Fresh note on Ana via /data/people.md / Fresh note on Ana via /memory.json"
           and got["owner@example.com"]["notes"] == "Owner's old note", got["Ana"]["notes"])
        code, body, _ = srv.ask("HEAD", "/data/people.md", dict(OTHER))
        ok("reading people.md moves nothing twice", got == team(OWNER)[0], body)

        # The other person tries to remove the owner and rewrite their role.
        code, body = put(OTHER, [
            {"name": "other@example.com", "role": "Boss", "team": "", "reports_to": "", "notes": "Me, myself"},
            {"name": "Ana", "role": "Client", "team": "Acme", "reports_to": "", "notes": "Other's note on Ana"},
            {"name": "Bob", "role": "Supplier", "team": "", "reports_to": "", "notes": ""}])
        ok("a team save signed in goes through", code == 200, "%d %s" % (code, body[:200]))
        got, body = team(OTHER)
        ok("an account left out of the save is still there", "owner@example.com" in got, body[:300])
        ok("and nobody else can change an account's role", got["owner@example.com"]["role"] == "Lead"
           and got["other@example.com"]["role"] == "", body[:300])
        ok("a row with no account is edited and added as on the Mac",
           got["Ana"]["team"] == "Acme" and got["Bob"]["role"] == "Supplier", body[:300])
        ok("the saver reads back their own notes",
           got["Ana"]["notes"] == "Other's note on Ana" and got["other@example.com"]["notes"] == "Me, myself")
        text = read_file(people_md)
        ok("people.md has every row, accounts included",
           all(n in text for n in ("owner@example.com", "other@example.com", "| Ana |", "| Bob |")), text)
        ok("and none of the saver's notes", "Other's note" not in text and "Me, myself" not in text, text)
        ok("a save leaves no notes in people.md", "Old note" not in text and "Owner's old note" not in text, text)
        got, body = team(OWNER)
        ok("the owner never sees another person's notes", "Other's note" not in body and "Me, myself" not in body, body[:300])

        # Their own Settings is where an account's role is set.
        code, body, _ = srv.ask("PUT", "/profile-basics.json", dict(OTHER, **BOARD),
                                {"about": {"role": "Designer", "team": "Studio", "reports_to": "owner@example.com"}})
        ok("a person sets their own role, team and reports-to", code == 200
           and json.loads(body)["about"].get("role") == "Designer", "%d %s" % (code, body[:200]))
        got, _ = team(OWNER)
        ok("and the team shows them to everyone", got["other@example.com"]["role"] == "Designer"
           and got["other@example.com"]["team"] == "Studio"
           and got["other@example.com"]["reports_to"] == "owner@example.com")
        ok("written into people.md for the PA", "| other@example.com | Designer | Studio | owner@example.com |"
           in read_file(people_md), read_file(people_md))

        # The owner saving the team as it is keeps their notes their own.
        rows = [dict((k, v) for k, v in p.items() if k in ("name", "role", "team", "reports_to", "notes"))
                for p in team(OWNER)[0].values()]
        code, body = put(OWNER, rows)
        ok("the owner's save goes through", code == 200, "%d %s" % (code, body[:200]))
        text = read_file(people_md)
        ok("and leaves no notes in people.md", "Owner's old note" not in text and "Old note on Ana" not in text, text)
        got, _ = team(OWNER)
        ok("the owner keeps them as their own",
           got["owner@example.com"]["notes"] == "Owner's old note" and got["Ana"]["notes"].startswith("Old note on Ana"))
        got, body = team(OTHER)
        ok("and the other person's notes are as they left them",
           got["Ana"]["notes"] == "Other's note on Ana" and "Owner's old note" not in body)
        ok("each person's notes are kept apart from the board", "Old note" not in "".join(
            read_file(os.path.join(dp, f)) for dp, _, fs in os.walk(os.path.join(data, "team")) for f in fs
            if f.endswith((".md", ".json"))))
        code, _ = put(OTHER, [{"name": "Ana", "notes": "x" * 1001}])
        ok("a note over a thousand characters is refused", code == 400)
    finally:
        srv.stop()

    # The Mac board: people.md is the team, notes and all, and nobody has an account.
    mac = os.path.join(root, "mac")
    seed(mac, "team", LIST)
    with open(os.path.join(mac, "team", "people.md"), "w", encoding="utf-8") as fh:
        fh.write(TEAM_MD)
    srv = Server(mac, None)
    ok("the Mac server starts", srv.wait())
    try:
        code, body, _ = srv.ask("GET", "/memory.json")
        got = json.loads(body) if code == 200 else {}
        ok("on the Mac the team is people.md's rows as they were",
           got.get("people") == [{"name": "owner@example.com", "role": "Lead", "team": "Core", "reports_to": "",
                                  "notes": "Owner's old note"},
                                 {"name": "Ana", "role": "Client", "team": "", "reports_to": "", "notes": "Old note on Ana"}],
           body[:400])
        ok("and the profile has no account lines",
           not set(got.get("profile", {}).get("about", {})) & {"role", "team", "reports_to"}, body[:400])
        code, body, _ = srv.ask("PUT", "/people", BOARD, {"people": [{"name": "Ana", "notes": "New note"}]})
        ok("a Mac save writes notes into people.md and removes whoever was left out", code == 200
           and "| Ana |" in read_file(os.path.join(mac, "team", "people.md"))
           and "New note" in read_file(os.path.join(mac, "team", "people.md"))
           and "owner@example.com" not in read_file(os.path.join(mac, "team", "people.md")), body[:200])
    finally:
        srv.stop()


def main():
    root = tempfile.mkdtemp(prefix="memory-test-")
    try:
        in_process(root)
        signed_in(root)
        team_checks(root)
    finally:
        shutil.rmtree(root, ignore_errors=True)
    for label in FAIL:
        print("FAIL", label)
    print("%d passed, %d failed" % (len(PASS), len(FAIL)))
    return 1 if FAIL else 0


if __name__ == "__main__":
    sys.exit(main())
