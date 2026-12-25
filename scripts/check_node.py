"""Run the code of a Node.js chapter and compare it with the output it prints.

Usage: python3 scripts/check_node.py [--write] docs/nodejs/express.md [...]
       python3 scripts/check_node.py --down      (remove the labs again)

Everything runs in containers called "codeporichoy-node1" and so on, never on
your own computer. Databases that a chapter talks to on localhost start next to
it, share its network, and publish no ports. Up to four chapters run at once.

A chapter is one folder, /home/rina/app, that starts with a package.json of
type "module". Its blocks run from top to bottom:

- Any block with a file name, such as ```js [app.js], is saved under that name.
  A ```js or ```ts block without a name is saved as main.js or main.ts.
- ```text [আউটপুট] after a js or ts block is what `node <file>` prints.
- ```bash blocks run in one shell. ```text [আউটপুট] may follow.
- ```bash [Terminal ১] keeps running, for servers. A new block for the same
  terminal stops the old one first, and "# Ctrl+C" only stops it.
  ```text [Terminal ১] is what that terminal printed since the last look.
- Blocks marked [চালাবেন না], and bash blocks that start with "docker", are skipped.

Stack trace lines inside Node.js itself are left out. Dates, durations and random
ids are ignored when comparing. With --write, output
blocks that hold only @@ are filled in.
"""

import json
import os
import queue
import re
import subprocess
import sys
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

BLOCK = re.compile(r"^```(\S*)[ \t]*(.*?)\n(.*?)^```[ \t]*$", re.M | re.S)
OUTPUT, SKIP, EMPTY = "আউটপুট", "চালাবেন না", "@@\n"
IMAGE, LABS = "codeporichoy-node", 4
HOME = "/home/rina/app"
# npm installs the versions of this day, so that a check next year still tells the truth.
VERSIONS_OF = "2026-12-25"

DOCKERFILE = rf"""
FROM node:26.15.1
RUN apt-get update -qq && apt-get install -y -qq jq procps >/dev/null
RUN useradd -m rina && mkdir /npm-cache && chown rina /npm-cache
# On a real terminal curl shows no progress bar; without one it would.
RUN printf 'silent\nshow-error\n' > /home/rina/.curlrc
ENV TZ=Asia/Dhaka LC_ALL=C.UTF-8 NO_COLOR=1 npm_config_cache=/npm-cache npm_config_before={VERSIONS_OF} \
    npm_config_fund=false npm_config_audit=false npm_config_update_notifier=false npm_config_prefer_offline=true
USER rina
"""

# port: (image, options, arguments, command that succeeds when it is ready)
SERVICES = {
    "5432": ("postgres:18-alpine", ["-e", "POSTGRES_PASSWORD=secret"], [], "pg_isready -h 127.0.0.1"),
    "6379": ("redis:8-alpine", [], [], "redis-cli ping"),
    "27017": ("mongo:8", [], ["--replSet", "rs0"],
              "mongosh --quiet --eval 'try{rs.status().ok}catch(e){rs.initiate({_id:\"rs0\",members:[{_id:0,host:\"localhost:27017\"}]}).ok};if(!db.hello().isWritablePrimary)quit(1)'"),
    # Not rabbitmq-diagnostics: too early, it leaves a cookie file that stops the server from starting.
    "5672": ("rabbitmq:4-alpine", [], [], "nc -z 127.0.0.1 5672"),
    "1025": ("axllent/mailpit:latest", [], [], "/mailpit readyz"),
}

SAME = [
    (r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b", "ID"),
    (r"\d{4}-\d\d-\d\d[T ][\d:.]+(?:Z|[+-]\d\d:?\d\d)?|\w{3}, \d\d \w{3} \d{4} [\d:]+ GMT", "DATE"),
    (r"\b1[789]\d{8}(?:\d{3})?\b", "EPOCH"),
    (r"\b\d+(?:\.\d+)? ?(?:ms|s|MB|kB|KB|µs|(?:milli)?seconds?)\b", "AMOUNT"),
    (r"(duration_ms |\"ms\":)[\d.]+", "AMOUNT"),
    (r"\b(?:pid|process) \d+|\(node:\d+\)", "PID"),
    (r"[ \t]+", " "),
]
# Lines of a stack trace inside Node.js itself. They say nothing to a reader.
INTERNAL = re.compile(r"^ +at .*node:\w+.*\n", re.M)


def docker(*command, **options):
    return subprocess.run(["docker", *command], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, **options)


class Terminal:
    """A shell inside the lab whose output can be read while a command still runs."""

    def __init__(self, lab):
        self.lab, self.text, self.seen = lab, "", 0
        self.shell = subprocess.Popen(
            ["docker", "exec", "-i", "-w", HOME, lab, "bash"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
        )
        threading.Thread(target=self._read, daemon=True).start()
        self.pid = self.run("echo $$").strip()

    def _read(self):
        while chunk := self.shell.stdout.read1(65536):
            self.text += chunk.decode("utf-8", "replace")

    def _send(self, code):
        mark = f"@@{uuid.uuid4().hex}"
        # Commands must not read the rest of the script as their input.
        self.shell.stdin.write(f"{{\n{code}\n}} </dev/null 2>&1\nprintf '{mark}\\n'\n".encode())
        self.shell.stdin.flush()
        return mark

    def run(self, code, timeout=180):
        start, mark = len(self.text), self._send(code)
        end = time.time() + timeout
        while mark not in self.text:
            if time.time() > end or self.shell.poll() is not None:
                raise RuntimeError(f"did not finish: {code[:200]}\n{self.text[start:][-1500:]}")
            time.sleep(0.02)
        return self.text[start:self.text.index(mark)]

    def begin(self, code):
        self.stop()
        self.seen = len(self.text)
        self._send(code)

    def look(self):
        """What was printed since the last look, once it has been quiet for a moment."""
        end, size = time.time() + 12, -1
        while time.time() < end and (len(self.text) != size or len(self.text) == self.seen):
            size = len(self.text)
            time.sleep(0.7)
        out, self.seen = self.text[self.seen:], len(self.text)
        return re.sub(r"@@[0-9a-f]{32}\n", "", out)

    def stop(self):
        docker("exec", self.lab, "pkill", "-INT", "-P", self.pid)
        for _ in range(100):
            if docker("exec", self.lab, "pgrep", "-P", self.pid).returncode:
                return
            time.sleep(0.1)
        docker("exec", self.lab, "pkill", "-KILL", "-P", self.pid)


def build():
    done = docker("build", "-q", "-t", IMAGE, "-", input=DOCKERFILE)
    if done.returncode:
        sys.exit(done.stdout)


def fresh(lab, code):
    """A new container for one chapter, with the databases it mentions."""
    remove(lab)
    # The npm cache is a volume: chapters share it, and it survives until --down.
    made = docker("run", "-d", "--init", "--name", lab, "--hostname", "lab", "--memory", "3g",
                  "-v", f"{IMAGE}-cache:/npm-cache", IMAGE, "sleep", "infinity")
    if made.returncode:
        raise RuntimeError(made.stdout)
    wanted = [port for port in SERVICES if re.search(rf"\b{port}\b", code)]
    for port in wanted:
        image, options, arguments, _ = SERVICES[port]
        made = docker("run", "-d", "--name", f"{lab}-{port}", "--network", f"container:{lab}", *options, image, *arguments)
        if made.returncode:
            raise RuntimeError(made.stdout)
    for port in wanted:
        for _ in range(90):
            if docker("exec", f"{lab}-{port}", "sh", "-c", SERVICES[port][3]).returncode == 0:
                break
            time.sleep(0.7)
        else:
            raise RuntimeError(f"{SERVICES[port][0]} did not start")
    package = json.dumps({"name": "app", "version": "1.0.0", "type": "module"}, indent=2)
    docker("exec", "-i", lab, "sh", "-c", f"mkdir -p {HOME} && cat > {HOME}/package.json", input=package + "\n")


def remove(lab):
    docker("rm", "-fv", *[f"{lab}-{port}" for port in SERVICES], lab)


def plain(text):
    for pattern, word in SAME:
        text = re.sub(pattern, word, text)
    return text.strip()


def is_file(title):
    return bool(re.fullmatch(r"[\w./@()\[\]-]*(?:\.\w+|Dockerfile)", title))


def check(path, lab, write):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    blocks = [(b[1], b[2].strip().removeprefix("[").removesuffix("]"), b[3], b) for b in BLOCK.finditer(text)]
    fresh(lab, "\n".join(b[2] for b in blocks))
    main, terminals, changes = Terminal(lab), {}, []
    report, ran, compared, failed = [], 0, 0, 0

    for i, (lang, title, body, match) in enumerate(blocks):
        if SKIP in title or lang == "mermaid" or (lang == "bash" and body.startswith("docker")):
            continue
        following = blocks[i + 1] if i + 1 < len(blocks) else ("", "", "", None)
        wants_output = following[0] == "text" and following[1] == OUTPUT
        actual, target = None, following
        try:
            if lang == "bash":
                ran += 1
                if title.startswith("Terminal"):
                    terminal = terminals.setdefault(title, None) or Terminal(lab)
                    terminals[title] = terminal
                    if body.strip() == "# Ctrl+C":
                        terminal.stop()
                    else:
                        terminal.begin(body)
                    # Without printed output, still wait until the server had time to start.
                    actual = terminal.look() if wants_output or body.strip() != "# Ctrl+C" else None
                    if not wants_output and body.strip() != "# Ctrl+C":
                        terminal.seen -= len(actual)
                else:
                    actual = main.run(body)
            elif lang == "text" and title.startswith("Terminal"):
                actual, target = terminals[title].look(), blocks[i]
                wants_output = True
            elif is_file(title) or lang in ("js", "ts"):
                name = title if is_file(title) else f"main.{lang}"
                put = f'mkdir -p "$(dirname "{name}")" && cat > "{name}"'
                done = docker("exec", "-i", "-w", HOME, lab, "sh", "-c", put, input=body)
                if done.returncode:
                    raise RuntimeError(done.stdout)
                if wants_output:
                    ran += 1
                    actual = main.run(f'(cd {HOME} && node "{name}")')
        except RuntimeError as error:
            failed += 1
            report.append(f"{path}:{text.count(chr(10), 0, match.start()) + 1}: {error}")
            break
        if not wants_output or actual is None:
            continue
        actual = "\n".join(line.rstrip() for line in INTERNAL.sub("", actual).strip("\n").split("\n"))
        _, _, shown, where = target
        if write and shown == EMPTY:
            changes.append((where, where[0].replace(EMPTY, actual + "\n")))
            continue
        compared += 1
        if plain(actual) != plain(shown):
            failed += 1
            line = text.count("\n", 0, where.start()) + 1
            report.append(f"{path}:{line}: output differs\n--- actual\n{actual}\n--- in chapter\n{shown}")

    if changes:
        for where, now in reversed(changes):
            text = text[:where.start()] + now + text[where.end():]
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
    remove(lab)
    print("\n".join([*report, f"{path}: {ran} blocks ran, {compared} outputs compared, {failed} failed"]), flush=True)
    return failed


def main(paths, write):
    build()
    labs = queue.Queue()
    for n in range(LABS):
        labs.put(f"{IMAGE}{os.environ.get('LAB', '')}{n + 1}")

    def one(path):
        lab = labs.get()
        try:
            return check(path, lab, write)
        finally:
            remove(lab)
            labs.put(lab)

    with ThreadPoolExecutor(LABS) as pool:
        return sum(pool.map(one, paths))


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--write"]
    if args == ["--down"]:
        names = docker("ps", "-aq", "--filter", f"name=^{IMAGE}").stdout.split()
        if names:
            docker("rm", "-fv", *names)
        docker("volume", "rm", f"{IMAGE}-cache")
        docker("rmi", IMAGE)
    elif args:
        sys.exit(1 if main(args, "--write" in sys.argv) else 0)
    else:
        sys.exit(__doc__)
