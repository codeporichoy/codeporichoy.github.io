# ১৯. ফাইলে অগ্রগতি লেখা

> **এই অধ্যায় শেষে পারবেন:** এমন agent বানাতে যে মাঝপথে বন্ধ হলে, বা context ভরে গেলে, একটি নতুন agent এসে ঠিক সেখান থেকে ধরে।
>
> **আগে জানা দরকার:** [Compaction](./compaction), [আগে পরিকল্পনা](./planning)

## গল্প দিয়ে শুরু

রিনার ২০০টি রেসিপি ইংরেজি থেকে বাংলায় নিতে হবে। এক agent এক বসায় পারবে না: ৪০টির পর context ভরে যায়, আর মাঝে একবার বিদ্যুৎ গেল।

করিম আলোচনা গোটানোর চেষ্টা করছিলেন। মিতু বললেন, "আমরা হলে কী করতাম? দরজায় একটি কাগজ টাঙাতাম, আর যে আসত সে দেখে পরেরটি ধরত।"

কথাটি এত সহজ যে অনেকে এড়িয়ে যান: **মাথা ভুলে যেতে পারে, যদি কাগজ থাকে।**

## সহজ করে ভাবুন: রিলে দৌড়

রিলেতে একজন পুরো পথ দৌড়ান না। প্রত্যেকে তাজা পায়ে নিজের অংশ দৌড়ান, আর হাতে দেন একটি **লাঠি**। লাঠি পড়ে গেলে দৌড় শেষ। আমাদের লাঠি হলো অগ্রগতির ফাইল। প্রতিটি agent তাজা, খালি context নিয়ে শুরু করে, লাঠি পড়ে, একটি অংশ শেষ করে, লাঠি হালনাগাদ করে, থামে।

## কোডে দেখি

### ১. লাঠি

```python [progress.py]
import json
import os
import pathlib

class Progress:
    """The state of a long job, on disk. Every save is all or nothing."""

    def __init__(self, path, jobs=()):
        self.path = pathlib.Path(path)
        if self.path.exists():
            self.data = json.loads(self.path.read_text())
        else:
            self.data = {"jobs": {name: {"state": "todo", "tries": 0} for name in jobs}, "notes": []}
            self.save()

    def save(self):
        draft = self.path.with_suffix(".draft")
        with open(draft, "w") as file:
            json.dump(self.data, file, ensure_ascii=False, indent=1)
            file.flush()
            os.fsync(file.fileno())
        os.replace(draft, self.path)

    def next(self, max_tries=3):
        """A half finished job comes first, then the next new one."""
        open_jobs = [(name, job) for name, job in self.data["jobs"].items() if job["state"] in ("doing", "todo") and job["tries"] < max_tries]
        open_jobs.sort(key=lambda pair: pair[1]["state"] != "doing")
        if not open_jobs:
            return None
        name, job = open_jobs[0]
        job["state"], job["tries"] = "doing", job["tries"] + 1
        self.save()
        return name

    def finish(self, name, proof):
        self.data["jobs"][name] |= {"state": "done", "proof": proof}
        self.save()

    def note(self, text):
        if text not in self.data["notes"]:
            self.data["notes"].append(text)
            self.save()

    def count(self):
        states = [job["state"] for job in self.data["jobs"].values()]
        return {state: states.count(state) for state in ("done", "doing", "todo")}
```

`save`-এর দুই ধাপ লক্ষ করুন: আগে খসড়া, তারপর এক লাফে বদল (`os.replace`)। সরাসরি লিখলে আর মাঝখানে বিদ্যুৎ গেলে লাঠিটিই আধখানা থেকে যেত।

### ২. দৌড়

প্রতিটি কাজে **নতুন** agent, খালি context। Prompt-এ যায় শুধু এই কাজটি আর আগের দৌড়বিদদের notes:

```python
import pathlib
from agent import run
from progress import Progress
from script import script
from toolkit import tool

RECIPES = {f"recipe_{n}": f"Boil {n} cups of milk." for n in range(1, 7)}
OUT = pathlib.Path("bangla")
OUT.mkdir(exist_ok=True)

class PowerCut(Exception):
    pass

def translate(name, progress, model):
    @tool
    def read_recipe() -> str:
        """Read the recipe you must translate."""
        return RECIPES[name]

    @tool
    def save_translation(text: str) -> str:
        """Save the finished translation."""
        (OUT / f"{name}.txt").write_text(text)
        return "saved"

    @tool
    def leave_note(text: str) -> str:
        """Leave a short tip for the colleagues who do the next recipes."""
        progress.note(text)
        return "noted"

    notes = "\n".join(f"- {note}" for note in progress.data["notes"]) or "- none yet"
    return run(f"Translate the recipe {name} into Bangla. First read it with read_recipe, then store your text with save_translation. Only a saved text counts.\nTips from colleagues:\n{notes}", [read_recipe, save_translation, leave_note], model=model)

def relay(progress, make_model, cut_after=None):
    done = 0
    while name := progress.next():
        if done == cut_after:
            raise PowerCut(name)
        translate(name, progress, make_model(name))
        file = OUT / f"{name}.txt"
        if file.exists() and file.stat().st_size > 0:        # believe the disk, not the agent
            progress.finish(name, proof=str(file))
            done += 1

def pretend(name):
    number = name.split("_")[1]
    return script(("read_recipe", {}), ("save_translation", {"text": f"{number} কাপ দুধ জ্বাল দিন।"}), ("leave_note", {"text": "cup = কাপ"}), "done")

try:
    relay(Progress("jobs.json", RECIPES), pretend, cut_after=3)
except PowerCut as name:
    print("power cut during", name, Progress("jobs.json").count())

relay(Progress("jobs.json"), pretend)
print("after coming back:", Progress("jobs.json").count(), Progress("jobs.json").data["notes"])
print(Progress("jobs.json").data["jobs"]["recipe_4"])
```

```text [আউটপুট]
power cut during recipe_4 {'done': 3, 'doing': 1, 'todo': 2}
after coming back: {'done': 6, 'doing': 0, 'todo': 0} ['cup = কাপ']
{'state': 'done', 'tries': 2, 'proof': 'bangla/recipe_4.txt'}
```

`recipe_4`-এর `tries` দুই: মাঝপথে থেমেছিল, তাই সেটিই আগে ধরা হয়েছে। আর `max_tries` থাকায় একটি বিষাক্ত কাজ পুরো রাত আটকে রাখতে পারবে না।

### ৩. ছোট একটি আসল দৌড়

```python
from llm import chat

RECIPES = {"tea": "Boil 2 cups of milk. Add 1 spoon of tea leaves.", "cake": "Mix 3 eggs with 1 cup of sugar."}
progress = Progress("real.json", RECIPES)
relay(progress, lambda name: chat)
print(progress.count())
for name in RECIPES:
    file = OUT / f"{name}.txt"
    print(name, "->", file.read_text() if file.exists() else "nothing saved")
print("notes:", progress.data["notes"])
```

```text [নমুনা আউটপুট]
{'done': 2, 'doing': 0, 'todo': 0}
tea -> ২ কাপ দুধ উবাই। ১ চামচ চা পাতা যোগ করুন।
cake -> ৩টি ডিম এবং ১ কাপ চিনি মিশিয়ে নিন।
notes: []
```

ছোট model-এর বাংলা কাঁচা হতে পারে, সেটি এই অধ্যায়ের বিষয় নয়। দেখার জিনিস হলো দুটি কাজ, দুটি তাজা context, একটি লাঠি।

### ৪. লাঠিতে কী থাকে, কী থাকে না

| থাকে | থাকে না |
| --- | --- |
| কোনটি হয়েছে, **প্রমাণসহ** | পুরো আলোচনা |
| পরেরটি কী | চাবি, password |
| শেখা জিনিস ("test চালাতে `make db` আগে") | "ভালো চলছে!" |
| সিদ্ধান্ত ও কারণ | যা code বা git-এই লেখা আছে |

Coding agent-এর জন্য git নিজেই একটি চমৎকার লাঠি: প্রতিটি শেষ হওয়া অংশে একটি commit। নতুন agent `git log` পড়েই জানে কী হয়েছে, আর ভুল হলে ফেরাও যায়।

## বলুন তো, বিপদ কোথায়?

দুটি agent একসাথে একই `jobs.json` নিয়ে দৌড়াচ্ছে।

::: details উত্তর দেখুন
দুজনেই একই "next" পাবে, একই কাজ দুবার হবে, আর যে পরে save করবে সে অন্যেরটি মুছে দেবে। একজনের জন্য ফাইল যথেষ্ট। কয়েকজন হলে database আর তালা ([অধ্যায় ২৮](./background))।
:::

## সাধারণ ভুল

**১. Agent-এর কথায় টিক।** "Saved!" শুনে নয়, ফাইল দেখে।

**২. অংশগুলো খুব বড়।** এক context-এ শেষ হয় না এমন অংশ মানে মাঝপথে মরা। এক অংশ = এক বসায় শেষ, আর আলাদা করে যাচাই করা যায়।

**৩. Notes ফুলতে দেওয়া।** সবাই লিখলে, কেউ না মুছলে, notes-ই নতুন ভিড়। ২০ লাইনের সীমা দিন।

## পাঁচ লাইনে সারাংশ

1. মাথা ভুলুক, কাগজ থাকুক।
2. প্রতিটি অংশে তাজা agent, খালি context।
3. লাঠিতে: কী হয়েছে, প্রমাণ, পরেরটি, শেখা জিনিস।
4. Save মানে পুরোটা, নয়তো কিছুই না।
5. বারবার ব্যর্থ কাজ সরিয়ে রাখুন।

## নিজেকে যাচাই করুন

**১. Compaction আর অগ্রগতির ফাইল, কোনটি কখন?**

::: details উত্তর
কাজটি ভাগ করা গেলে ফাইল, কারণ প্রতিবার তাজা শুরু আর কিছু ঝাপসা হয় না। একটানা একটি চিন্তার কাজ, ভাগ করা যায় না, তখন compaction। বড় কাজে দুটোই: ভাগের ভেতরে compaction, ভাগের মাঝে ফাইল।
:::

**২. Agent-কে সরাসরি `jobs.json` লিখতে দিলাম না কেন?**

::: details উত্তর
তাহলে সে নিজেই নিজেকে "done" দিতে পারত, বা JSON ভেঙে ফেলত। টিক দেয় `relay`, প্রমাণ দেখে।
:::

## হাতে-কলমে

তিনবারেও না হওয়া কাজগুলোর তালিকা মানুষকে দিতে হবে। `stuck(progress, max_tries)` লিখুন, আর এমন একটি কাজ দিয়ে পরীক্ষা করুন যেটি কখনো save করে না।

::: details সমাধান
```python
def stuck(progress, max_tries=3):
    return [name for name, job in progress.data["jobs"].items() if job["state"] != "done" and job["tries"] >= max_tries]

RECIPES = {"good": "Boil water.", "bad": "???"}
progress = Progress("mixed.json", RECIPES)
relay(progress, lambda name: script(("save_translation", {"text": "পানি ফোটান।"}), "done") if name == "good" else script("I cannot read this."))
print(progress.count(), "needs a person:", stuck(progress))
```

```text [আউটপুট]
{'done': 1, 'doing': 1, 'todo': 0} needs a person: ['bad']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- রিলের লাঠিতে কী থাকে?
- `os.replace` কেন?
- ফাইল না compaction, কোনটি কখন?
