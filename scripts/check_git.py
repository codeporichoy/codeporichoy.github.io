"""Run the bash blocks of a Git chapter and compare them with the output it prints.

Usage: python3 scripts/check_git.py [--write] docs/git/foundations.md [...]

A chapter runs as one shell session in a temporary home folder, so `cd` and
files carry over between blocks. The clock, name and email are fixed, which
makes commit hashes repeatable. A ```bash block is compared only when the next
code block is ```text [আউটপুট]. Blocks marked ```bash [চালাবেন না] are skipped.
With --write, an output block that holds only @@ is filled in.
"""

import os
import re
import subprocess
import sys
import tempfile

BLOCK = re.compile(r"^```(\S*)[ \t]*(.*?)\n(.*?)^```[ \t]*$", re.M | re.S)
OUTPUT = "[আউটপুট]"
SKIP = "[চালাবেন না]"
MARK = "@@block"
HOME = "/home/rina"

# Every git command happens one minute after the previous one, starting on
# 5 January 2026, 10:00 in Dhaka.
SETUP = """
__now=1767585600
git() {
  __now=$((__now + 60))
  GIT_AUTHOR_DATE="$__now +0600" GIT_COMMITTER_DATE="$__now +0600" command git "$@"
}
command git config --global user.name "Rina"
command git config --global user.email "rina@example.com"
command git config --global init.defaultBranch main
command git config --global core.editor true
"""


def run(codes):
    """Return what each block prints, stdout and stderr together."""
    parts = [SETUP]
    for n, code in enumerate(codes):
        parts.append(f"printf '\\n{MARK} {n}\\n'\n{code}")
    with tempfile.TemporaryDirectory() as home:
        env = {
            "PATH": os.environ["PATH"], "HOME": home, "TZ": "Asia/Dhaka", "LC_ALL": "C.UTF-8",
            "GIT_CONFIG_NOSYSTEM": "1", "GIT_PAGER": "cat", "GIT_TERMINAL_PROMPT": "0", "TERM": "dumb",
        }
        done = subprocess.run(
            ["bash", "-s"], input="\n".join(parts), cwd=home, env=env, text=True,
            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, timeout=120,
        )
        text = done.stdout.replace(os.path.realpath(home), HOME).replace(home, HOME)
    found = re.split(rf"\n{MARK} \d+\n", text)[1:]
    if len(found) != len(codes):
        sys.exit(f"the shell stopped after block {len(found)} of {len(codes)}\n{text[-800:]}")
    return ["\n".join(line.rstrip() for line in out.strip("\n").split("\n")) for out in found]


def check(path, write):
    with open(path, encoding="utf-8", newline="") as f:
        text = f.read()
    blocks = list(BLOCK.finditer(text))
    live = [i for i, b in enumerate(blocks) if b[1] == "bash" and SKIP not in b[2]]
    printed = dict(zip(live, run([blocks[i][3] for i in live]))) if live else {}

    compared = failed = 0
    changes = []
    for i, actual in printed.items():
        following = blocks[i + 1] if i + 1 < len(blocks) else None
        if not (following and following[1] == "text" and OUTPUT in following[2]):
            continue
        if write and following[3].strip() == "@@":
            changes.append((following.start(3), following.end(3), actual + "\n"))
            continue
        compared += 1
        if actual.rstrip() != following[3].rstrip():
            failed += 1
            line = text.count("\n", 0, blocks[i].start()) + 1
            print(f"{path}:{line}: output differs\n--- actual\n{actual}\n--- in chapter\n{following[3]}")
    for start, end, new in reversed(changes):
        text = text[:start] + new + text[end:]
    if changes:
        with open(path, "w", encoding="utf-8", newline="") as f:
            f.write(text)
    print(f"{path}: {len(live)} blocks ran, {compared} outputs compared, {failed} failed")
    return failed


if __name__ == "__main__":
    write = "--write" in sys.argv
    chapters = [a for a in sys.argv[1:] if a != "--write"]
    if not chapters:
        sys.exit(__doc__)
    sys.exit(1 if sum(check(chapter, write) for chapter in chapters) else 0)
