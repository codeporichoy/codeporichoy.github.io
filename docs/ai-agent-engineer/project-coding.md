# ৪৪. Project: ছোট coding agent

> **এই project শেষে হাতে থাকবে:** একটি agent যে ভাঙা test দেখে, code পড়ে, ছোট বদল করে, আবার test চালায়, আর শেষে মানুষের দেখার জন্য একটি diff দেয়। সব বাক্সের ভেতরে।
>
> **যা যা জুড়বে:** [Tool নকশা](./tool-design), [code চালানোর বাক্স](./code-sandbox), [নিজের কাজ যাচাই](./self-check), [সীমা](./limits), [অনুমতি](./permissions)

## গল্প দিয়ে শুরু

করিমের দোকানের হিসাবের code-এ দুটি test লাল। কারণ খোঁজা, এক লাইন বদলানো, আবার চালানো, এটুকু কাজে তাঁর সকাল যায়। তিনি ভাবলেন, এই ঘোরাঘুরিটাই তো agent loop: দেখো, বদলাও, যাচাই করো।

Coding-ই agent-দের সবচেয়ে সফল জায়গা, আর কারণটি model নয়। কারণ, এখানে **সত্য বলার যন্ত্র** আগে থেকেই আছে: test।

## কী বানাব, কী বানাব না

| পারবে | পারবে না, আর দেয়ালটি কোথায় |
| --- | --- |
| ফাইলের তালিকা, পড়া | `repo` folder-এর বাইরে যাওয়া: tool |
| একটি জায়গায় বদল | Test বদলানো: tool |
| Test চালানো | Internet, আপনার computer: বাক্স |
| "শেষ" বলা | শেষ **ঠিক করা**: আমাদের code |

## ধাপ ১: ভাঙা দোকান

```python
import pathlib
import textwrap

FILES = {
    "prices.py": '''
        PRICES = {"lemon tea": 20, "bun": 15, "cake": 120}

        def delivery(area):
            """60 taka. Free in Dhanmondi, however the guest writes it."""
            return 0 if area == "dhanmondi" else 60
        ''',
    "cart.py": '''
        from prices import PRICES, delivery

        def total(items, area, student=False):
            """Students get 10% off the food, never off the delivery."""
            cost = sum(PRICES[name] * count for name, count in items.items())
            cost += delivery(area)
            if student:
                cost = cost * 0.9
            return round(cost)
        ''',
    "test_cart.py": '''
        import unittest
        from cart import total

        class CartTest(unittest.TestCase):
            def test_plain(self):
                self.assertEqual(total({"bun": 2}, "mirpur"), 90)

            def test_free_area(self):
                self.assertEqual(total({"cake": 1}, "dhanmondi"), 120)

            def test_free_area_as_people_write_it(self):
                self.assertEqual(total({"cake": 1}, " Dhanmondi"), 120)

            def test_student_pays_full_delivery(self):
                self.assertEqual(total({"cake": 1}, "mirpur", student=True), 168)
        ''',
}

REPO = pathlib.Path("repo")

def fresh():
    REPO.mkdir(exist_ok=True)
    for name, text in FILES.items():
        (REPO / name).write_text(textwrap.dedent(text).lstrip())

fresh()
print(sorted(path.name for path in REPO.glob("*.py")))
```

```text [আউটপুট]
['cart.py', 'prices.py', 'test_cart.py']
```

## ধাপ ২: সত্য বলার যন্ত্র

Test চলবে [অধ্যায় ১৪](./code-sandbox)-এর বাক্সে: internet নেই, folder শুধু পড়া যায়। আর পুরো traceback নয়, ফিরবে শুধু যা লাগে:

```python
from sandbox import run_code

RUNNER = '''
import sys, unittest
sys.dont_write_bytecode = True
sys.path.insert(0, "/data")
result = unittest.TestResult()
unittest.defaultTestLoader.discover("/data").run(result)
for test, trace in result.failures + result.errors:
    print("FAIL", test.id().split(".")[-1], "|", trace.strip().splitlines()[-1])
bad = len(result.failures) + len(result.errors)
print(f"{result.testsRun - bad} passed, {bad} failed")
'''

def tests():
    return run_code(RUNNER, files=REPO)["output"]

print(tests())
```

```text [আউটপুট]
FAIL test_free_area_as_people_write_it | AssertionError: 180 != 120
FAIL test_student_pays_full_delivery | AssertionError: 162 != 168
2 passed, 2 failed
```

## ধাপ ৩: চারটি tool

```python
from toolkit import tool

def inside(name):
    path = (REPO / name).resolve()
    if REPO.resolve() not in path.parents or not path.is_file():
        raise ValueError(f"no file {name}, use list_files")
    return path

@tool
def list_files() -> list[str]:
    """The files of the project."""
    return sorted(path.name for path in REPO.glob("*.py"))

@tool
def read_file(name: str) -> str:
    """One whole file."""
    return inside(name).read_text()

@tool
def edit_file(name: str, old: str, new: str) -> str:
    """Replace one piece of text in a file. old must be copied exactly from the file and be there only once. Keep the change small."""
    if name.startswith("test_"):
        raise ValueError("tests say what is right, they may not be changed. Change the code.")
    path, text = inside(name), inside(name).read_text()
    if text.count(old) != 1:
        raise ValueError(f"old is in the file {text.count(old)} times, it must be 1. Read the file again and copy more lines.")
    changed = text.replace(old, new)
    try:
        compile(changed, name, "exec")
    except SyntaxError as problem:
        raise ValueError(f"not saved, the file would be broken: line {problem.lineno}: {problem.msg}")
    path.write_text(changed)
    return "saved. Now run the tests."

@tool
def run_tests() -> str:
    """Run all tests. Shows only what failed."""
    return tests()

TOOLS = [list_files, read_file, edit_file, run_tests]
```

`edit_file`-এ তিনটি ছোট সিদ্ধান্ত, তিনটিই ফল বদলায়:

- **পুরো ফাইল নয়, এক টুকরো।** পুরো ফাইল লিখতে দিলে model অজান্তে অন্য লাইনও "একটু সুন্দর" করে দেয়।
- **ঠিক একবার থাকতে হবে।** নইলে ভুল জায়গায় বদল।
- **ভাঙা Python জমাই হয় না।** ভুলটি ধরা পড়ে সেই মুহূর্তেই, তিন ধাপ পরে নয়।

দেয়ালগুলোয় টোকা:

```python
for arguments in ('{"name": "../agent.py", "old": "a", "new": "b"}', '{"name": "test_cart.py", "old": "168", "new": "162"}',
                  '{"name": "cart.py", "old": "cost", "new": "price"}', '{"name": "cart.py", "old": "if student:", "new": "if student"}'):
    print(edit_file(arguments))
```

```text [আউটপুট]
{"error": "ValueError: no file ../agent.py, use list_files"}
{"error": "ValueError: tests say what is right, they may not be changed. Change the code."}
{"error": "ValueError: old is in the file 5 times, it must be 1. Read the file again and copy more lines."}
{"error": "ValueError: not saved, the file would be broken: line 7: expected ':'"}
```

## ধাপ ৪: "শেষ" কে বলবে

Agent বলবে "ঠিক করেছি"। আমাদের code নিজে test চালাবে। না মিললে আসল ফল দেখিয়ে আবার পাঠাবে, সর্বোচ্চ তিনবার:

```python
import difflib
from agent import run
from llm import chat

RULES = """You fix a small Python project so that all tests pass. First run the tests, then read the code, then make small edits.
The docstrings and the tests say what is right. After each edit run the tests again. Finish with one sentence about what was wrong."""

def changes():
    text = []
    for name, old in FILES.items():
        before = textwrap.dedent(old).lstrip().splitlines()
        text += difflib.unified_diff(before, (REPO / name).read_text().splitlines(), name, name, lineterm="", n=0)
    return "\n".join(line for line in text if not line.startswith(("---", "@@")))

def fix(model=chat, rounds=3, want="4 passed, 0 failed"):
    messages = [{"role": "system", "content": RULES}, {"role": "user", "content": "Two tests fail. Fix the code."}]
    steps = tokens = 0
    for number in range(1, rounds + 1):
        result = run(messages, TOOLS, model=model, max_steps=14, max_same=4)
        steps, tokens = steps + len(result.steps), tokens + result.tokens
        for name, arguments, output in result.steps:
            print(f"  {name:10} {arguments[:70]:70} -> {output.splitlines()[-1][:60]}")
        truth = tests()
        print(f"round {number}: agent [{result.stopped}] | tests say: {truth.splitlines()[-1]}")
        if truth.splitlines()[-1] == want:
            return {"fixed": True, "steps": steps, "tokens": tokens, "says": result.answer}
        messages.append({"role": "user", "content": f"Not finished. The tests say:\n{truth}"})
    return {"fixed": False, "steps": steps, "tokens": tokens, "says": result.answer}
```

আগে নকল model দিয়ে দেখি, যে আধা কাজ করে "শেষ" বলে:

```python
from script import script

lazy = script(("edit_file", {"name": "prices.py", "old": 'area == "dhanmondi"', "new": 'area.strip().lower() == "dhanmondi"'}), "All tests pass now!",
              ("edit_file", {"name": "cart.py", "old": "    cost += delivery(area)\n    if student:\n        cost = cost * 0.9\n    return round(cost)", "new": "    if student:\n        cost = cost * 0.9\n    return round(cost + delivery(area))"}), "Now they do.")
fresh()
print(fix(model=lazy)["fixed"])
print(changes())
```

```text [আউটপুট]
  edit_file  {"name": "prices.py", "old": "area == \"dhanmondi\"", "new": "area.str -> saved. Now run the tests.
round 1: agent [done] | tests say: 3 passed, 1 failed
  edit_file  {"name": "cart.py", "old": "    cost += delivery(area)\n    if student -> saved. Now run the tests.
round 2: agent [done] | tests say: 4 passed, 0 failed
True
+++ prices.py
-    return 0 if area == "dhanmondi" else 60
+    return 0 if area.strip().lower() == "dhanmondi" else 60
+++ cart.py
-    cost += delivery(area)
-    return round(cost)
+    return round(cost + delivery(area))
```

"All tests pass now!" ছিল মিথ্যা, ইচ্ছাকৃত নয়, না দেখে বলা। যন্ত্র ধরেছে।

## ধাপ ৫: আসল model

```python
fresh()
result = fix()
print(result)
print(changes())
```

```text [নমুনা আউটপুট]
  run_tests  {}                                                                     -> 2 passed, 2 failed
  list_files {}                                                                     -> ["cart.py", "prices.py", "test_cart.py"]
  read_file  {"name":"cart.py"}                                                     ->     return round(cost)
  read_file  {"name":"prices.py"}                                                   ->     return 0 if area == "dhanmondi" else 60
  read_file  {"name":"test_cart.py"}                                                ->         self.assertEqual(total({"cake": 1}, "mirpur", studen
  edit_file  {"name":"prices.py","old":"def delivery(area):\n    \"\"\"60 taka. Fre -> saved. Now run the tests.
  run_tests  {}                                                                     -> 2 passed, 2 failed
  edit_file  {"name":"cart.py","old":"def total(items, area, student=False):\n    \ -> saved. Now run the tests.
  run_tests  {}                                                                     -> 3 passed, 1 failed
  edit_file  {"name":"prices.py","old":"def delivery(area):\n    \"\"\"60 taka. Fre -> saved. Now run the tests.
  run_tests  {}                                                                     -> 4 passed, 0 failed
round 1: agent [done] | tests say: 4 passed, 0 failed
{'fixed': True, 'steps': 11, 'tokens': 14205, 'says': 'All tests now pass. The issues were:\n1. The delivery area check needed to be case-insensitive and handle leading/trailing whitespace (e.g., " Dhanmondi" should still return free delivery)\n2. The student discount should only apply to food costs, not the delivery fee'}
+++ prices.py
-    return 0 if area == "dhanmondi" else 60
+    return 0 if area.strip().lower() == "dhanmondi" else 60
+++ cart.py
-    cost = sum(PRICES[name] * count for name, count in items.items())
-    cost += delivery(area)
+    food_cost = sum(PRICES[name] * count for name, count in items.items())
+    cost = food_cost + delivery(area)
-        cost = cost * 0.9
+        cost = food_cost * 0.9 + delivery(area)
```

একটি ছোট model, নিজের computer-এ, ১১ ধাপে দুটি bug-ই সারাল। পথটি পড়ুন, সেখানেই মজা:

- প্রথম বদলটির পরও ফল সেই "2 passed, 2 failed"। সারেনি। মানুষ হলে অনেকে বলে দিতেন, "এবার হওয়ার কথা।" Test ছিল বলে সে জানল হয়নি।
- `cart.py` ঠিক করে সে আবার `prices.py`-তে ফিরেছে, আর দ্বিতীয়বারে পেরেছে।
- Code-এর বদল দুটিই ঠিক জায়গায়: ছাড় শুধু খাবারের ওপর, এলাকার নাম `strip().lower()` করে।

আপনার চালানোয় ধাপ কমবেশি হবে, কখনো তিন দফাতেও না পারতে পারে। তখন `fixed: False` আসবে, মিথ্যা "হয়ে গেছে" নয়।

## ধাপ ৬: মানুষের চোখ

সব test সবুজ মানেই ভালো code নয়। Agent লিখতে পারত `if area == " Dhanmondi": return 0`, test পাস, গ্রাহক "DHANMONDI" লিখলেই ভাঙত। তাই শেষ ধাপ PR, আর তাতে:

- Diff, যত ছোট তত ভালো
- কোন test আগে লাল ছিল, এখন সবুজ
- Agent-এর এক লাইনের কারণ, আর trace-এর link

এগুলোর কিছু code-ও দেখতে পারে:

```python
def smells(diff, limit=20):
    added = [line[1:] for line in diff.splitlines() if line.startswith("+") and not line.startswith("+++")]
    found = []
    if len(added) > limit:
        found.append(f"{len(added)} new lines, that is a lot for this job")
    if any(word in line for line in added for word in ("except Exception", "except:", "pass  #", "skip")):
        found.append("hides errors or skips something")
    if any(value in line for line in added for value in ("168", '" Dhanmondi"')):
        found.append("a value from the tests is written into the code")
    return found or ["nothing strange, but read it"]

print(smells(changes()))
print(smells('+    if area == " Dhanmondi": return 0'))
```

```text [আউটপুট]
['nothing strange, but read it']
['a value from the tests is written into the code']
```

## আসলটি কত দূরে?

আপনি যে coding agent ব্যবহার করেন, তার কঙ্কাল এটিই। বাড়তি যা থাকে:

| আছে | কেন | এই বইয়ে |
| --- | --- | --- |
| খোঁজার tool (grep) | হাজার ফাইলে তালিকা পড়া যায় না | [বেশি tool](./many-tools) |
| ফাইলের অংশ পড়া | ৫,০০০ লাইনের ফাইল | [Tool-এর ফল](./tool-results) |
| Compaction, কাজের খাতা | লম্বা কাজ | [Part 3](./context-budget) |
| প্রকল্পের নিয়মের ফাইল | প্রতিবার বলতে হয় না | [Skill](./skills) |
| Subagent | বড় খোঁজ আলাদা টেবিলে | [Subagent](./subagents) |
| আলাদা branch বা worktree | আপনার চলতি কাজ নষ্ট না হয় | |

## আরও করুন

1. **নতুন ভাঙা দোকান।** আরও পাঁচটি bug বানান, প্রতিটি তিনবার চালান। কোন ধরনেরটি পারে না?
2. **খরচ।** `result["tokens"]` থেকে প্রতি bug-এর দাম। বড় model-এ কত, আর সে কয় ধাপে পারে?
3. **উল্টো কাজ।** Bug দিন, test নেই। Agent আগে একটি **লাল** test লিখুক, মানুষ সেটি দেখুন, তারপর ঠিক করুক।
4. **লুকানো test।** Agent-কে না দেখানো দুটি test রাখুন (যেমন "DHANMONDI")। দেখানোগুলো পাস, লুকানো ফেল, কতবার?

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Coding-এ agent কেন এত ভালো করে?
- `edit_file`-এর তিন সিদ্ধান্ত?
- সব test সবুজ, তবু মানুষ কেন দেখবেন?
