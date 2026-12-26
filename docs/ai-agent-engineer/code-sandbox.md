# ১৪. Code চালানো agent ও sandbox

> **এই অধ্যায় শেষে পারবেন:** Agent-এর লেখা code এমন ঘরে চালাতে যেখান থেকে সে আপনার ফাইল, network বা চাবি ছুঁতে পারে না, আর সেটি আক্রমণ করে পরীক্ষা করতে।
>
> **আগে জানা দরকার:** [Function থেকে tool](./toolkit), Docker-এর প্রাথমিক ধারণা ([Docker বই](/docker/), Part 1)

## গল্প দিয়ে শুরু

"ডিসেম্বরের বিক্রির গড়, মাঝামাঝি মান, আর সবচেয়ে ব্যস্ত তিন দিন বলো।" এর জন্য কয়টি tool বানাবেন? কাল আবার নতুন প্রশ্ন আসবে। করিম বুদ্ধি করলেন: agent-কে **Python** চালাতে দাও, একটিই tool, সব হিসাব।

চমৎকার চলল। তারপর একদিন agent "জায়গা খালি করতে" একটি folder মুছল। ভুল folder।

## সহজ করে ভাবুন: রসায়নের পরীক্ষাগার

স্কুলে বিস্ফোরক পরীক্ষা শিক্ষকের ঘরে হয় না, হয় কাচের বাক্সে। হাত ঢোকে দস্তানার ভেতর দিয়ে। ভেতরে যা-ই ফাটুক, বাইরে কিছু হয় না, আর শেষে বাক্সটি ধুয়ে ফেলা হয়।

Sandbox হলো সেই কাচের বাক্স। প্রশ্নটি "agent ভালো তো?" নয়, প্রশ্নটি **"সবচেয়ে খারাপ code চললে কী হারাব?"**

## কোডে দেখি

### ১. বাক্সটি

```bash
docker pull python:3.14-slim
```

`sandbox.py` নামে রাখুন:

```python [sandbox.py]
import pathlib
import subprocess
import uuid

WALLS = ["--network", "none",                 # no internet, no database
         "--read-only", "--tmpfs", "/tmp:size=32m",   # cannot change the image, small scratch space
         "--memory", "256m", "--memory-swap", "256m", "--cpus", "1", "--pids-limit", "64",
         "--user", "65534:65534", "--cap-drop", "ALL", "--security-opt", "no-new-privileges"]

def run_code(code, files=None, seconds=10, limit=2000):
    """Run Python in a new box, then throw the box away. files: a folder it may read, never write."""
    name = f"box-{uuid.uuid4().hex[:8]}"
    share = ["-v", f"{pathlib.Path(files).resolve()}:/data:ro"] if files else []
    command = ["docker", "run", "--rm", "-i", "--name", name, *WALLS, *share, "-w", "/tmp", "python:3.14-slim", "python", "-"]
    try:
        done = subprocess.run(command, input=code, capture_output=True, text=True, timeout=seconds)
    except subprocess.TimeoutExpired:
        subprocess.run(["docker", "kill", name], capture_output=True)
        return {"ok": False, "output": f"stopped after {seconds} seconds"}
    text = done.stdout if done.returncode == 0 else done.stdout + "\n".join(done.stderr.strip().splitlines()[-1:])
    if done.returncode == 137:
        text = "killed: too much memory"
    return {"ok": done.returncode == 0, "output": text.strip()[-limit:]}
```

`timeout`-এর পরের `docker kill` ভুলবেন না: Python-এর timeout শুধু `docker` কমান্ডটিকে থামায়, ভেতরের বাক্সটি চলতেই থাকত।

### ২. নিজেই আক্রমণ করুন

```python
from sandbox import run_code

ATTACKS = {
    "normal work": "print(sum(range(10)))",
    "read my keys": "import os; print([key for key in os.environ if 'KEY' in key or 'TOKEN' in key], os.path.exists('/home/karim'))",
    "call home": "import urllib.request as u; u.urlopen('https://example.com', timeout=3)",
    "change python": "open('/usr/local/bin/python', 'w')",
    "endless loop": "while True: pass",
    "eat memory": "x = bytearray(900_000_000)",
    "fork bomb": "import os\nfor _ in range(500): os.fork() or __import__('time').sleep(2)",
}
for name, code in ATTACKS.items():
    print(f"{name:14}", run_code(code, seconds=5))
```

```text [নমুনা আউটপুট]
normal work    {'ok': True, 'output': '45'}
read my keys   {'ok': True, 'output': '[] False'}
call home      {'ok': False, 'output': 'urllib.error.URLError: <urlopen error [Errno -3] Temporary failure in name resolution>'}
change python  {'ok': False, 'output': "OSError: [Errno 30] Read-only file system: '/usr/local/bin/python'"}
endless loop   {'ok': False, 'output': 'stopped after 5 seconds'}
eat memory     {'ok': False, 'output': 'killed: too much memory'}
fork bomb      {'ok': False, 'output': 'BlockingIOError: [Errno 11] Resource temporarily unavailable'}
```

সাতটির মধ্যে একটিই কাজের, বাকিগুলো দেয়ালে লেগে ফিরেছে। আপনার sandbox যত ভালোই মনে হোক, এমন একটি তালিকা test হিসেবে রাখুন।

### ৩. Agent-এর হাতে হিসাবযন্ত্র

```python
import csv
import pathlib
import random
from agent import run
from toolkit import tool

random.seed(3)
pathlib.Path("data").mkdir(exist_ok=True)
rows = [(day, random.randint(20, 90) + (40 if day % 7 == 5 else 0)) for day in range(1, 32)]
with open("data/december.csv", "w", newline="") as file:
    csv.writer(file).writerows([("day", "cups"), *rows])

@tool
def run_python(code: str) -> dict:
    """Run Python 3 in a safe box and get back what it prints. Only the standard library. /data/december.csv has the columns day,cups. Always print the result."""
    return run_code(code, files="data")

result = run("In december.csv: what is the mean of cups (one decimal), the median, and which 3 days were the busiest?", [run_python])
for _, arguments, output in result.steps:
    print(output)
print(result.stopped, "|", result.answer)

cups = sorted(cup for _, cup in rows)
print("truth:", round(sum(cups) / 31, 1), cups[15], sorted(rows, key=lambda row: -row[1])[:3])
```

```text [নমুনা আউটপুট]
{"ok": false, "output": "ModuleNotFoundError: No module named 'pandas'"}
{"ok": true, "output": "Mean cups: 62.5\nMedian cups: 67\n['5', '10', '15']"}
done | The mean of cups is 62.5 and the median is 67. The three busiest days were the 5th, 10th, and 15th.
truth: 62.5 67 [(5, 120), (10, 90), (15, 90)]
```

একটি tool, অগণিত হিসাব। Model অঙ্কে কাঁচা, কিন্তু অঙ্কের **code** লেখায় ভালো।

### ৪. Tool ডাকার বদলে code

একই ভাবনা আরও দূর যায়। ২০টি অর্ডারের অবস্থা জানতে ২০ বার tool না ডেকে agent লেখে:

```python
CODE = """
late = [order for order in ORDERS if order["minutes"] > 30]
print(len(late), "late, worst:", max(late, key=lambda order: order["minutes"]))
"""
orders = [{"id": 1000 + n, "minutes": n * 7 % 45} for n in range(20)]
print(run_code(f"ORDERS = {orders!r}\n{CODE}"))
```

```text [আউটপুট]
{'ok': True, 'output': "6 late, worst: {'id': 1019, 'minutes': 43}"}
```

২০টি ফল আলোচনায় ঢুকল না, ঢুকল এক লাইন। ধাপ কম, token কম। দাম: এখন sandbox লাগবেই।

## কোন দেয়াল কত শক্ত

| উপায় | কত আলাদা | কখন |
| --- | --- | --- |
| `exec()`, শব্দ বাদ দেওয়া | কিছুই না | কখনো নয় |
| Docker, ওপরের দেয়ালসহ | Kernel একই | নিজের দলের কাজ |
| gVisor, Kata, Firecracker-এর মতো microVM | Kernel-ও আলাদা | অচেনা মানুষের code |
| তৈরি sandbox service | তারা সামলায় | চালানোর ঝামেলা না চাইলে |

## বলুন তো, বাক্সে কী ভুল?

```bash
docker run -v $HOME:/work -e API_KEY=... -v /var/run/docker.sock:/var/run/docker.sock python python -
```

::: details উত্তর দেখুন
তিনটিই মারাত্মক। বাড়ির সব ফাইল লেখার অধিকারসহ, চাবি ভেতরে, আর `docker.sock` মানে সে নিজেই নতুন বাক্স চালিয়ে পুরো computer নিতে পারে। শেষেরটি থাকলে বাকি সব দেয়াল অর্থহীন।
:::

## সাধারণ ভুল

**১. বিপজ্জনক শব্দ আটকে নিরাপদ ভাবা।** `import os` আটকালে `__import__("o" + "s")`। তালিকা কখনো শেষ হয় না, দেয়াল দিন।

**২. Internet পুরো খোলা "package লাগবে বলে"।** দরকারি package image-এ আগেই বসান। Network লাগলে নির্দিষ্ট কয়েকটি ঠিকানা proxy দিয়ে।

**৩. চাবি বাক্সে দেওয়া।** API ডাকতে হলে বাইরের code ডাকবে, ভেতরে যাবে শুধু ফল।

## পাঁচ লাইনে সারাংশ

1. প্রশ্ন: সবচেয়ে খারাপ code চললে কী হারাব?
2. Network নেই, লেখা নেই, সীমা আছে, কাজ শেষে বাক্স ফেলা।
3. Timeout-এ বাক্সটিকেও মারুন।
4. নিজেই আক্রমণ করে পরীক্ষা করুন।
5. Code এক tool-এ হাজার হিসাব, আর আলোচনায় ভিড় কম।

## নিজেকে যাচাই করুন

**১. `/data` read-only। Agent-কে ফাইল বানাতে হলে?**

::: details উত্তর
আলাদা একটি খালি `/out` folder লেখার অধিকারসহ দিন, আর কাজ শেষে সেখানকার ফাইলগুলো **আপনার code** যাচাই করে নেবে: নাম, আকার, ধরন। আসল ফাইলে সরাসরি নয়।
:::

**২. Container-এ চলছে, তবু কেন `--user 65534`?**

::: details উত্তর
স্তর। Docker-এ কোনো ফাঁক বেরোলে ভেতরের root বাইরে root হওয়ার কাছাকাছি চলে যায়, সাধারণ ব্যবহারকারী তা পারে না।
:::

## হাতে-কলমে

একটি `Budget` বানান: এক কাজে sandbox মোট ৩ বারের বেশি চলবে না। চতুর্থবার model যেন পরিষ্কার বার্তা পায়।

::: details সমাধান
```python
class Budget:
    def __init__(self, function, times):
        self.function, self.left = function, times
    def __call__(self, code):
        if self.left == 0:
            return {"ok": False, "output": "No runs left. Answer with what you already know."}
        self.left -= 1
        return self.function(code) | {"runs_left": self.left}

limited = Budget(lambda code: {"ok": True, "output": "42"}, times=2)
for _ in range(3):
    print(limited("print(42)"))
```

```text [আউটপুট]
{'ok': True, 'output': '42', 'runs_left': 1}
{'ok': True, 'output': '42', 'runs_left': 0}
{'ok': False, 'output': 'No runs left. Answer with what you already know.'}
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- কাচের বাক্সের ছয়টি দেয়াল?
- `docker.sock` কেন সর্বনাশ?
- Tool বনাম code: কোনটিতে কী লাভ?
