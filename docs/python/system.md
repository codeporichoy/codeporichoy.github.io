# ৪৮. OS ও Command Line Tool

> **এই অধ্যায় শেষে পারবেন:** Python দিয়ে ফাইল গোছাতে, অন্য প্রোগ্রাম চালাতে, আর নিজের কমান্ড লাইন টুল বানাতে।
>
> **আগে জানা দরকার:** [ফাইল](./file-handling), [Exception](./exceptions)

## গল্প দিয়ে শুরু

প্রতি শুক্রবার আপনি একই কাজ করেন: ছবির ফোল্ডার খোলা, মাস অনুযায়ী ভাগ করা, zip বানানো, পুরনোগুলো মোছা। ২০ মিনিট। Python কম্পিউটারের হাত-পা নাড়াতে পারে, আপনি শুধু একবার শিখিয়ে দিন।

## সহজ করে ভাবুন: অফিসের সহকারী

`pathlib` ও `shutil` ফাইলপত্র সামলায়, `subprocess` অন্য বিভাগকে (অন্য প্রোগ্রাম) দিয়ে কাজ করিয়ে আনে, `argparse` আপনার নির্দেশ বুঝে নেয়, আর exit code দিয়ে জানায় কাজ হলো কি না।

## কোডে দেখি

### ১. পরিবেশ চেনা

```python
import os
import sys
from pathlib import Path

print(sys.version_info >= (3, 10))
print(Path.cwd().is_dir(), Path.home().is_dir())
print(os.environ.get("NAI_EMON_KICHU", "ডিফল্ট"))
```

```text [আউটপুট]
True
True True
ডিফল্ট
```

`sys.platform` বলে কোন OS: `"linux"`, `"darwin"` (macOS), `"win32"`।

### ২. ফাইল গোছানো

```python
import shutil

inbox = Path("inbox")
inbox.mkdir()
for name in ["a.jpg", "b.pdf", "c.jpg"]:
    (inbox / name).write_text("x")

for file in sorted(inbox.iterdir()):
    folder = inbox / file.suffix.lstrip(".")
    folder.mkdir(exist_ok=True)
    shutil.move(file, folder / file.name)

print(sorted(p.relative_to(inbox).as_posix() for p in inbox.rglob("*") if p.is_file()))

archive = shutil.make_archive("backup", "zip", inbox)
print(Path(archive).name)
```

```text [আউটপুট]
['jpg/a.jpg', 'jpg/c.jpg', 'pdf/b.pdf']
backup.zip
```

`rglob` ভেতরের সব ফোল্ডারেও খোঁজে। `shutil.copy2` কপি, `shutil.disk_usage("/")` ডিস্কের হিসাব।

⚠️ `shutil.rmtree(folder)` পুরো ফোল্ডার মুছে দেয়, **Recycle Bin-এও যায় না**। আগে path ছাপিয়ে নিজের চোখে দেখুন।

### ৩. অন্য প্রোগ্রাম চালানো

```python
import subprocess

result = subprocess.run(
    [sys.executable, "-c", "print('আমি আলাদা প্রোগ্রাম')"],
    capture_output=True, text=True, encoding="utf-8", timeout=30, check=True,
    env={**os.environ, "PYTHONIOENCODING": "utf-8"},
)
print(result.stdout.strip(), "| code", result.returncode)

try:
    subprocess.run([sys.executable, "-c", "raise SystemExit(3)"], check=True)
except subprocess.CalledProcessError as error:
    print("ব্যর্থ, code", error.returncode)
```

```text [আউটপুট]
আমি আলাদা প্রোগ্রাম | code 0
ব্যর্থ, code 3
```

- কমান্ড দিন **লিস্ট** হিসেবে। তাহলে ফাইলের নামে ফাঁকা জায়গা বা `;` থাকলেও বিপদ নেই।
- `check=True`: ব্যর্থ হলে exception। না দিলে চুপচাপ এগিয়ে যায়।
- `timeout`: আটকে গেলে ছেড়ে দাও।

**Exit code:** ০ মানে সফল, বাকি সব ব্যর্থ। নিজের প্রোগ্রাম থেকে দিতে `sys.exit(1)`।

### ৪. নিজের কমান্ড লাইন টুল

```python
import argparse

def build_parser():
    parser = argparse.ArgumentParser(description="পুরনো ফাইল খোঁজে")
    parser.add_argument("folder", type=Path)
    parser.add_argument("--days", type=int, default=30, help="কত দিনের পুরনো")
    parser.add_argument("--delete", action="store_true", help="সত্যিই মুছবে")
    return parser

args = build_parser().parse_args(["downloads", "--days", "7"])
print(args.folder, args.days, args.delete)
```

```text [আউটপুট]
downloads 7 False
```

বাস্তবে `parse_args()` খালি রাখুন, সে নিজেই `sys.argv` পড়ে। `--help`, টাইপ যাচাই, ভুলের বার্তা, সব বিনামূল্যে। খেয়াল করুন: মোছার মতো কাজ **ডিফল্টে বন্ধ**, চাইতে হয় `--delete` দিয়ে।

### ৫. ভদ্রভাবে থামা: signal

আপনি `Ctrl+C` চাপলে, কিংবা server বা Docker প্রোগ্রাম বন্ধ করতে চাইলে OS একটি **signal** পাঠায়। কাজের মাঝখানে মারা না গিয়ে হাতের কাজটুকু সেরে থামা যায়:

```python
import signal

stopping = False

def ask_to_stop(number, frame):
    global stopping
    stopping = True
    print("থামতে বলা হয়েছে:", signal.Signals(number).name)

previous = signal.signal(signal.SIGTERM, ask_to_stop)

for job in range(1, 100):
    if job == 3:
        signal.raise_signal(signal.SIGTERM)   # পরীক্ষার জন্য নিজেকেই পাঠাচ্ছি
    print("কাজ", job, "শেষ")
    if stopping:
        break

signal.signal(signal.SIGTERM, previous)
```

```text [আউটপুট]
কাজ 1 শেষ
কাজ 2 শেষ
থামতে বলা হয়েছে: SIGTERM
কাজ 3 শেষ
```

৩ নম্বর কাজ অর্ধেকে থামেনি। Handler-এ শুধু একটি পতাকা তুলুন, ভারী কাজ নয়।

| Signal | কে পাঠায় | Python-এ না ধরলে |
| --- | --- | --- |
| `SIGINT` | `Ctrl+C` | `KeyboardInterrupt` |
| `SIGTERM` | `kill`, Docker, systemd | সাথে সাথে বন্ধ, `finally`-ও চলে না |
| `SIGKILL` | `kill -9` | ধরা যায় না |

`docker stop` আগে `SIGTERM` পাঠায়, ডিফল্টে ১০ সেকেন্ড পর `SIGKILL`। Windows-এ signal খুব সীমিত, সেখানে মূলত `Ctrl+C`। শুধু সেটুকু লাগলে `except KeyboardInterrupt:`-ই যথেষ্ট।

## বলুন তো, সমস্যা কোথায়?

```python [চালাবেন না]
name = input("কোন ফাইল? ")
subprocess.run(f"cat {name}", shell=True)
```

::: details উত্তর দেখুন
কেউ লিখল `notes.txt; rm -rf ~`। `shell=True` দুটোই চালাবে! লিখুন `subprocess.run(["cat", name])`। আর এখানে তো Python নিজেই পারে: `Path(name).read_text()`।
:::

## সাধারণ ভুল

**১. যা Python পারে তার জন্য subprocess।** `ls`, `cp`, `mkdir`-এর বদলে `pathlib`/`shutil`। Windows-এও চলবে।

**২. `os.system(...)`।** আউটপুট পাওয়া যায় না, আর shell-এর ঝুঁকি থাকে। `subprocess.run`।

**৩. `os.chdir` দিয়ে ঘোরা।** পুরো প্রোগ্রামের "এখন কোথায়" বদলে যায়। পুরো path ব্যবহার করুন, বা `run(..., cwd=folder)`।

**৪. প্রথমবারেই সত্যি সত্যি মোছা।** আগে শুধু "কী কী মুছব" দেখান (dry run)।

## পাঁচ লাইনে সারাংশ

1. ফাইল: `pathlib`, `shutil`।
2. অন্য প্রোগ্রাম: `subprocess.run([...], check=True, timeout=...)`।
3. বাইরের ইনপুটে `shell=True` নয়।
4. নিজের টুল: `argparse`।
5. বিপজ্জনক কাজ ডিফল্টে বন্ধ, আগে dry run।

## নিজেকে যাচাই করুন

**১. `result.stdout` খালি, অথচ terminal-এ লেখা দেখা গেছে। কেন?**

::: details উত্তর
`capture_output=True` দেননি, তাই `stdout` হলো `None`। অথবা লেখাটি stderr-এ গেছে: `result.stderr` দেখুন।
:::

**২. প্রতি রাতে নিজে থেকে চালাতে?**

::: details উত্তর
Linux/macOS-এ `cron`, Windows-এ Task Scheduler। venv-এর Python-এর পুরো path দিন, আর log রাখুন।
:::

## হাতে-কলমে

`cleanup.py` সম্পূর্ণ করুন: নির্দিষ্ট দিনের চেয়ে পুরনো ফাইলের তালিকা ও মোট সাইজ দেখাবে, `--delete` দিলে তবেই মুছবে।

::: details মূল অংশ
```python
import time

def old_files(folder, days, now=None):
    limit = (now or time.time()) - days * 86400
    return [p for p in folder.rglob("*") if p.is_file() and p.stat().st_mtime < limit]

old = inbox / "jpg" / "a.jpg"
os.utime(old, (0, 0))
print([p.name for p in old_files(inbox, days=7)])
```

```text [আউটপুট]
['a.jpg']
```
`os.utime` ফাইলের সময় বদলে পরীক্ষা সহজ করেছে।
:::

## রিভিশন

- কমান্ড লিস্ট হিসেবে দেওয়া নিরাপদ কেন?
- Exit code ০ মানে কী?
- Dry run কী, কখন লাগে?
