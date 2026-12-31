"""Run the commands of a Networking chapter and compare them with the output it prints.

Usage: python3 scripts/check_net.py docs/networking/basics.md [...]
       python3 scripts/check_net.py --fill docs/networking/basics.md   (write the real output where a block is "@@")

Needs Docker. The image "netlab" is built from docs/public/networking the first time. Each chapter gets a container
of its own that is removed afterwards. Everything happens inside it, your own network is never touched.

```bash                          runs in window 1, a shell inside the lab
```bash [জানালা ২]                runs in a second shell and is left running
```text [জানালা ২-এর আউটপুট]     what that second shell has printed since the last look
```bash [name.sh], ```python [name.py], ```text [name.conf]   saved as a file in /root
```text [আউটপুট]                 must be the same. [নমুনা আউটপুট] is not compared (times, random numbers)
[নিজের কম্পিউটারে], [চালাবেন না]   skipped
"""

import os
import pathlib
import queue
import re
import subprocess
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor

ROOT = pathlib.Path(__file__).resolve().parent.parent
LAB = ROOT / "docs/public/networking"
BLOCK = re.compile(r"^```(\S*)[ \t]*(.*?)\n(.*?)^```[ \t]*$", re.M | re.S)
FILE = re.compile(r"\[([\w.-]+\.\w+)\]")
SKIP = re.compile(r"নিজের কম্পিউটারে|চালাবেন না")
RIGHTS = ["--cap-add", "NET_ADMIN", "--cap-add", "SYS_ADMIN", "--security-opt", "apparmor=unconfined", "--security-opt", "systempaths=unconfined"]


def sh(*command, **options):
    return subprocess.run(command, capture_output=True, text=True, **options)


class Window:
    def __init__(self, box):
        self.shell = subprocess.Popen(["docker", "exec", "-i", box, "bash"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        self.lines, self.count = queue.Queue(), 0
        threading.Thread(target=self.read, daemon=True).start()
        self.type(". /etc/lab/lab.sh")

    def read(self):
        for line in self.shell.stdout:
            self.lines.put(line.decode(errors="replace"))

    def type(self, code):
        self.shell.stdin.write((code.rstrip("\n") + "\n").encode())
        self.shell.stdin.flush()

    def run(self, code, limit=30):
        self.count += 1
        end = f"@@end{self.count}@@"
        self.type(code + f"\necho; echo '{end}'")
        out, until = [], time.time() + limit
        while time.time() < until:
            try:
                line = self.lines.get(timeout=0.5)
            except queue.Empty:
                continue
            if line.strip() == end:
                return "".join(out).removesuffix("\n")
            out.append(line)
        return "".join(out) + "\n[the command did not end]"

    def so_far(self):
        time.sleep(0.6)
        out = []
        while not self.lines.empty():
            out.append(self.lines.get())
        return "".join(out)


def tidy(text):
    return "\n".join(line.rstrip() for line in text.replace("\t", "        ").strip("\n").split("\n"))


def check(path, fill):
    page = path.read_text()
    box = f"cpnet-{path.stem}-{os.getpid()}"
    started = sh("docker", "run", "-d", "--init", "--rm", "--name", box, "--hostname", "lab", "-m", "700m", *RIGHTS, "-v", f"{LAB}/lab.sh:/etc/lab/lab.sh:ro", "netlab", "sleep", "3600")
    if started.returncode:
        return f"{path.name}: {started.stderr}"
    report, last, count, wrong, changes = [], None, 0, 0, []
    try:
        first, second = Window(box), None
        for block in BLOCK.finditer(page):
            kind, title, body = block[1], block[2], block[3]
            name = FILE.search(title)
            if SKIP.search(title):
                last = None
            elif "আউটপুট" in title:
                got = second.so_far() if "জানালা ২" in title else last
                if got is None:
                    continue
                got, count = tidy(got), count + 1
                if body.strip() == "@@":
                    changes.append((block.start(3), block.end(3), got + "\n"))
                elif "নমুনা" not in title and tidy(body) != got:
                    wrong += 1
                    report.append(f"  line {page[:block.start()].count(chr(10)) + 1}\n--- page\n{tidy(body)}\n--- real\n{got}")
            elif name:
                subprocess.run(["docker", "exec", "-i", box, "bash", "-c", f"cat > /root/{name[1]}"], input=body.encode())
            elif kind == "bash" and "জানালা ২" in title:
                second = second or Window(box)
                second.so_far()
                second.type(body)
                time.sleep(1.2)
            elif kind == "bash":
                last = first.run(body)
    finally:
        sh("docker", "rm", "-f", box)
    if fill and changes:
        for start, end, text in reversed(changes):
            page = page[:start] + text + page[end:]
        path.write_text(page)
    return "\n".join([f"{path.name}: {count} outputs, {wrong} different" + (f", {len(changes)} filled" if fill else ""), *report])


if __name__ == "__main__":
    fill = "--fill" in sys.argv
    pages = [pathlib.Path(name).resolve() for name in sys.argv[1:] if not name.startswith("--")]
    if not pages:
        sys.exit(__doc__)
    if sh("docker", "image", "inspect", "netlab").returncode and subprocess.run(["docker", "build", "-t", "netlab", str(LAB)]).returncode:
        sys.exit(1)
    with ThreadPoolExecutor(3) as pool:
        results = list(pool.map(lambda page: check(page, fill), pages))
    print("\n".join(results))
    sys.exit(any(" 0 different" not in result for result in results))
