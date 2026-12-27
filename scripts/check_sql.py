"""Run the code of a Database chapter and compare it with the output it prints.

Usage: python3 scripts/check_sql.py docs/database/joins.md [...]
       python3 scripts/check_sql.py --fill docs/database/joins.md   (write the real output where a block is "@@")
       python3 scripts/check_sql.py --down                          (remove the containers again)

Needs Docker and, for the Python blocks, `pip install "psycopg[binary,pool]" sqlalchemy duckdb redis pymongo`.
PostgreSQL runs in a container of its own, "cpdb-db", on port 5440, so your own databases are never touched.
Set LAB=2 (or any number up to 9) to check chapters side by side. Every chapter starts with an empty database
called play. A line "> **শুরু:** `play shop`" loads docs/public/database/shop.sql first.

```sql                          runs in psql, window 1
```sql [জানালা ২]                runs in a second psql that stays open, for the chapters about locks
```sql [জানালা ২: অপেক্ষা]       must still be waiting after a second
```text [জানালা ২-এর আউটপুট]     what that waiting window printed in the end
```python, ```python [name.py]  runs with one namespace per chapter
```bash                         runs in bash. Container names get the prefix cpdb-, ports change
```text [আউটপুট]                 must be the same. [নমুনা আউটপুট] is not compared (times, sizes, plans)
[চালাবেন না]                     is skipped
"""

import contextlib
import io
import os
import pathlib
import queue
import re
import subprocess
import sys
import tempfile
import threading
import time
import traceback

ROOT = pathlib.Path(__file__).resolve().parent.parent
LAB = os.environ.get("LAB", "")
PREFIX, PORT = f"cpdb{LAB}-", 5440 + 10 * int(LAB or 0)
DB = PREFIX + "db"
BLOCK = re.compile(r"^```(\S*)[ \t]*(.*?)\n(.*?)^```[ \t]*$", re.M | re.S)
NAMES = r"(?<![\w./:-])(?<!exec mysql )(db|db18|replica|cache|docs|docs2|docs3|mysql|shopnet|backups)(?!:\d|[\w./-])"
WINDOW = re.compile(r"জানালা ([১২৩])")
END = "@@end@@"


def sh(*command, **options):
    return subprocess.run(command, capture_output=True, text=True, **options)


def up():
    if sh("docker", "inspect", "-f", "{{.State.Running}}", DB).stdout.strip() == "true":
        return
    sh("docker", "rm", "-fv", DB)
    done = sh("docker", "run", "-d", "--name", DB, "-m", "1500m", "--shm-size", "256m", "-p", f"127.0.0.1:{PORT}:5432", "-e", "POSTGRES_PASSWORD=secret", "pgvector/pgvector:pg19")
    if done.returncode:
        sys.exit(done.stderr)
    ready()


def ready():
    for _ in range(120):
        if sh("docker", "exec", DB, "psql", "-h", "localhost", "-U", "postgres", "-c", "select 1").returncode == 0:
            return
        time.sleep(0.5)
    sys.exit("PostgreSQL did not start")


def down():
    for name in sh("docker", "ps", "-aq", "--filter", f"name=^{PREFIX}").stdout.split():
        sh("docker", "rm", "-fv", name)


def clean():
    """Remove what a chapter left behind: extra containers, databases, roles and settings."""
    for name in sh("docker", "ps", "-a", "--filter", f"name=^{PREFIX}", "--format", "{{.Names}}").stdout.split():
        if name != DB:
            sh("docker", "rm", "-fv", name)
    sh("docker", "network", "disconnect", "-f", PREFIX + "shopnet", DB)
    sh("docker", "start", DB)                               # a chapter may have stopped it
    ready()
    for kind in ("network", "volume"):
        for name in sh("docker", kind, "ls", "--filter", f"name=^{PREFIX}", "--format", "{{.Name}}").stdout.split():
            sh("docker", kind, "rm", name)
    names = lambda query: sh("docker", "exec", DB, "psql", "-U", "postgres", "-XAtc", query).stdout.split("\n")[:-1]
    for name in names("select datname from pg_database where not datistemplate and datname <> 'postgres'"):
        sh("docker", "exec", DB, "dropdb", "-U", "postgres", "--force", name)
    for name in names("select rolname from pg_roles where rolname !~ '^pg_' and rolname <> 'postgres'"):
        sh("docker", "exec", DB, "dropuser", "-U", "postgres", name)
    names("select pg_drop_replication_slot(slot_name) from pg_replication_slots where not active")
    sh("docker", "exec", DB, "psql", "-U", "postgres", "-c", "ALTER SYSTEM RESET ALL", "-c", "SELECT pg_reload_conf()")
    sh("docker", "exec", DB, "createdb", "-U", "postgres", "play")


class Window:
    """One psql that stays open."""

    def __init__(self):
        self.process = subprocess.Popen(["docker", "exec", "-i", DB, "bash", "-c", "stdbuf -oL psql -U postgres -X play 2>&1"],
                                        stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, bufsize=1)
        self.lines = queue.Queue()
        threading.Thread(target=lambda: [self.lines.put(line) for line in self.process.stdout], daemon=True).start()

    def send(self, code):
        self.process.stdin.write(code.rstrip() + f"\n\\echo {END}\n")
        self.process.stdin.flush()

    def read(self, seconds):
        """What it printed, or None when it is still busy after so many seconds."""
        printed, until = [], time.time() + seconds
        while (left := until - time.time()) > 0:
            try:
                line = self.lines.get(timeout=left)
            except queue.Empty:
                break
            if END in line:
                return "".join(printed) + line.split(END)[0]
            printed.append(line)
            if self.process.poll() is not None and self.lines.empty():
                return "".join(printed)
        for line in printed:
            self.lines.put(line)
        return None


def tidy(text):
    return "\n".join(line.rstrip() for line in text.strip("\n").splitlines())


def for_lab(code):
    lines = []
    for line in code.splitlines(keepends=True):
        if re.search(r"\bdocker\b|^\s+-", line):
            line = re.sub(NAMES, PREFIX + r"\1", line).replace("-it ", "-i ").replace(" postgres:19", " pgvector/pgvector:pg19")
            line = re.sub(r"-p (\d+):", lambda port: f"-p 127.0.0.1:{int(port[1]) - 5432 + PORT if port[1].startswith('54') else int(port[1]) + 20000 + 10 * int(LAB or 0)}:", line)
            # Inside the network the containers keep the names of the book.
            line = re.sub(rf"(--name {PREFIX}(\w+) --network )", r"--network-alias \2 \1", line)
            line = re.sub(rf"network connect (\S+ {PREFIX}(\w+))", r"network connect --alias \2 \1", line)
        lines.append(line)
    return "".join(lines)


def check(path, fill):
    page = path.read_text()
    blocks = list(BLOCK.finditer(page))
    clean()
    if start := re.search(r"^> \*\*শুরু:\*\* `play (\w+)`", page, re.M):
        done = sh("docker", "exec", "-i", DB, "psql", "-qU", "postgres", "play", input=(ROOT / f"docs/public/database/{start[1]}.sql").read_text())
        if done.stderr:
            print(done.stderr)
    windows, space, edits, bad = {}, {"__name__": "chapter"}, [], 0

    def window(label):
        name = found[1] if (found := WINDOW.search(label)) else "১"
        if name not in windows or windows[name].process.poll() is not None:
            windows[name] = Window()
        return windows[name]

    cache = pathlib.Path.home() / ".cache"               # a real disk: /tmp is often in memory, where fsync costs nothing
    cache.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=cache, prefix="check-sql-") as folder, contextlib.chdir(folder):
        sys.path.insert(0, folder)
        for at, block in enumerate(blocks):
            kind, label, code = block.groups()
            line = page.count("\n", 0, block.start()) + 1
            if "[চালাবেন না]" in label or kind not in ("sql", "python", "bash", "text"):
                continue
            started = time.time()
            if kind == "text":
                if not (label.startswith("[জানালা") and "আউটপুট" in label):
                    continue
                printed, target = window(label).read(60), block
            else:
                target = blocks[at + 1] if at + 1 < len(blocks) and blocks[at + 1][1] == "text" and re.search(r"^\[(নমুনা )?আউটপুট\]", blocks[at + 1][2]) else None
                if kind == "sql":
                    window(label).send(code)
                    printed = window(label).read(1 if "অপেক্ষা" in label else 300)
                    if "অপেক্ষা" in label:
                        if printed is not None:
                            bad += 1
                            print(f"{path.name}:{line} was not waiting: {printed}")
                        continue
                elif kind == "bash":
                    done = subprocess.run(["timeout", "120", "bash", "-c", for_lab(code)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, text=True)
                    if done.returncode == 124:
                        bad += 1
                        print(f"{path.name}:{line} took more than two minutes")
                    printed = re.sub(rf"\b{PREFIX}", "", done.stdout)
                else:
                    if named := re.fullmatch(r"\[(\w+\.py)\]", label.strip()):
                        pathlib.Path(named[1]).write_text(code)
                    code = code.replace("localhost/", f"localhost:{PORT}/").replace("localhost:6379", f"localhost:{26379 + 10 * int(LAB or 0)}").replace("localhost:27017", f"localhost:{47017 + 10 * int(LAB or 0)}").replace("localhost:3306", f"localhost:{23306 + 10 * int(LAB or 0)}")
                    if named:
                        pathlib.Path(named[1]).write_text(code)
                    out = io.StringIO()
                    try:
                        with contextlib.redirect_stdout(out):
                            exec(compile(code, f"{path.name}:{line}", "exec"), space)
                    except Exception:
                        if page[block.end():].lstrip().startswith("::: details"):
                            continue                        # a quiz: a piece of code that does not run alone
                        bad += 1
                        print(f"{path.name}:{line} failed")
                        traceback.print_exc(limit=-3, file=sys.stdout)
                    printed = out.getvalue()
            if printed is None:
                bad += 1
                print(f"{path.name}:{line} did not finish")
                break
            printed, took = tidy(printed), time.time() - started
            if target is None:
                # The error of a quiz is explained in the answer that follows.
                if re.search(r"^(ERROR|FATAL|psql: error|Error)", printed, re.M) and not page[block.end():].lstrip().startswith("::: details"):
                    bad += 1
                    print(f"{path.name}:{line} has an error and no output block:\n{printed}")
                continue
            if target[3].strip() == "@@" and fill:
                edits.append((target.start(3), target.end(3), printed + "\n"))
                print(f"--- {path.name}:{line} [{took:.1f}s]\n{printed}")
            elif "নমুনা" not in target[2] and tidy(target[3]) != printed:
                bad += 1
                print(f"--- {path.name}:{line} differs. Real output:\n{printed}")
        sys.path.remove(folder)
    for one in windows.values():
        one.process.kill()
    for start, end, text in reversed(edits):
        page = page[:start] + text + page[end:]
    if edits:
        path.write_text(page)
    print(f"{'FAIL' if bad else 'ok  '} {path.name}")
    return bad


if __name__ == "__main__":
    if "--down" in sys.argv:
        down()
        sys.exit()
    up()
    pages = [pathlib.Path(name).resolve() for name in sys.argv[1:] if not name.startswith("--")]
    sys.exit(1 if sum(check(page, "--fill" in sys.argv) for page in pages) else 0)
