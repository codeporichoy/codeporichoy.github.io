"""Run the code of the AI role books (AI Engineer, AI Agent Engineer) and compare it with the printed output.

    npm run docs:check-ai -- docs/ai-engineer/chunking.md

Needs Ollama on localhost:11434 with `qwen3.5:4b` and `embeddinggemma`, and:
    pip install openai pydantic numpy tiktoken httpx pypdf reportlab pillow "fastapi[standard]" mcp langgraph langchain-openai "psycopg[binary]" pgvector
The pgvector chapter also needs its Docker container (the command is in the chapter).
The AI Agent Engineer book also needs `pip install a2a-sdk playwright langgraph-checkpoint-sqlite opentelemetry-sdk`, `playwright install chromium`,
and Docker with `python:3.14-slim` for the chapters that run code in a sandbox.
All chapters in one call must be from the same book, because two books may use the same module name.

- All ```python blocks of a chapter share one namespace, from top to bottom.
- ```python [name.py] blocks of every chapter are importable as modules.
- A ```text [আউটপুট] block must match exactly.
- A ```text [নমুনা আউটপুট] block comes from a model or a clock: it is run and shown, not compared.
- ```python [চালাবেন না] blocks are skipped.
"""
import contextlib
import io
import pathlib
import re
import sys
import tempfile
import traceback

BLOCK = re.compile(r"^```(\S*)[ \t]*(.*?)\n(.*?)^```[ \t]*$", re.M | re.S)


def write_modules(book, folder):
    for page in sorted(book.glob("*.md")):
        for lang, label, body in BLOCK.findall(page.read_text()):
            name = re.fullmatch(r"\[(\w+\.py)\]", label.strip())
            if lang == "python" and name:
                (folder / name[1]).write_text(body)


def check(page):
    text = page.read_text()
    blocks = list(BLOCK.finditer(text))
    space, printed, bad = {"__name__": "chapter"}, io.StringIO(), 0
    with tempfile.TemporaryDirectory() as work:
        for block, after in zip(blocks, [*blocks[1:], None]):
            if block[1] != "python" or "চালাবেন না" in block[2]:
                continue
            line = text.count("\n", 0, block.start()) + 1
            start = printed.tell()
            try:
                with contextlib.redirect_stdout(printed), contextlib.chdir(work):
                    exec(compile(block[3], f"{page.name}:{line}", "exec"), space)
            except Exception:
                bad += 1
                print(f"FAIL {page.name}:{line}\n{traceback.format_exc(limit=-2)}")
            got = printed.getvalue()[start:].rstrip()
            if not (after and after[1] == "text" and "আউটপুট" in after[2]):
                if got:
                    print(f"note {page.name}:{line} prints, but no output block follows")
            elif "নমুনা" in after[2]:
                print(f"look {page.name}:{line}\n{got}")
            elif got != after[3].rstrip():
                bad += 1
                print(f"DIFF {page.name}:{line}\n--- page\n{after[3].rstrip()}\n--- now\n{got}")
    print(f"{'ok  ' if not bad else 'BAD '} {page.name}")
    return bad


if __name__ == "__main__":
    pages = [pathlib.Path(a).resolve() for a in sys.argv[1:]]
    if not pages:
        sys.exit(__doc__)
    if len({page.parent for page in pages}) > 1:
        sys.exit("Give chapters of one book at a time.")
    with tempfile.TemporaryDirectory() as modules:
        write_modules(pages[0].parent, pathlib.Path(modules))
        sys.path.insert(0, modules)
        sys.exit(1 if sum(map(check, pages)) else 0)
