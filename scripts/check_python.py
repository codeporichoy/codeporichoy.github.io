"""Run the Python blocks of a chapter and compare them with the output it prints.

Usage: python3 scripts/check_python.py docs/python/iter-gen.md [...]

Blocks in one chapter share a namespace, like cells in a notebook. A ```python
block is compared only when the next code block is ```text [আউটপুট]. Blocks
marked ```python [চালাবেন না] are skipped. Files the code writes go to a
temporary folder.
"""

import contextlib
import io
import re
import sys
import tempfile
import traceback

BLOCK = re.compile(r"^```(\S*)[ \t]*(.*?)\n(.*?)^```[ \t]*$", re.M | re.S)
OUTPUT = "[আউটপুট]"
SKIP = "[চালাবেন না]"


def check(path, workdir):
    with open(path, encoding="utf-8") as f:
        text = f.read()
    blocks = [
        (m[1], m[2], m[3], text.count("\n", 0, m.start()) + 1)
        for m in BLOCK.finditer(text)
    ]
    namespace = {"__name__": "chapter"}
    ran = compared = failed = 0
    # One stream for the whole chapter: a log handler keeps the stream it was given.
    captured = io.StringIO()

    for i, (lang, title, code, line) in enumerate(blocks):
        if lang != "python" or SKIP in title:
            continue
        ran += 1
        start = captured.tell()
        try:
            with contextlib.redirect_stdout(captured), contextlib.chdir(workdir):
                exec(compile(code, f"{path}:{line}", "exec"), namespace)
        except Exception:
            failed += 1
            print(f"{path}:{line}: raised\n{traceback.format_exc()}")
            continue

        following = blocks[i + 1] if i + 1 < len(blocks) else None
        if following and following[0] == "text" and OUTPUT in following[1]:
            compared += 1
            actual = captured.getvalue()[start:]
            if actual.rstrip() != following[2].rstrip():
                failed += 1
                print(f"{path}:{line}: output differs\n--- actual\n{actual}--- in chapter\n{following[2]}")

    print(f"{path}: {ran} blocks ran, {compared} outputs compared, {failed} failed")
    return failed


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    failures = 0
    for chapter in sys.argv[1:]:
        with tempfile.TemporaryDirectory() as workdir:
            failures += check(chapter, workdir)
    sys.exit(1 if failures else 0)
