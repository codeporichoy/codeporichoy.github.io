# ২০. Skill: দরকারে পড়া

> **এই অধ্যায় শেষে পারবেন:** দশটি কাজের নিয়ম agent-কে দিতে, অথচ context-এ রাখতে শুধু দশটি লাইন, বাকিটা সে দরকারে নিজে খুলে পড়বে।
>
> **আগে জানা দরকার:** [Context-এর ভিড়](./context-budget)

## গল্প দিয়ে শুরু

রিনার agent-এর system prompt এখন ছয় পাতা: refund-এর নিয়ম, স্কুলের মেলার নিয়ম, রমজানের সময়সূচি, অভিযোগের উত্তর কেমন হবে, কেকে কী লেখা যায় না। মিতু জিজ্ঞেস করলেন, "চা কত?" আর এই ছয় পাতা পড়ে agent উত্তর দিল, "২৫ টাকা।"

তার ওপর, এত নিয়মের মধ্যে সে refund-এর একটি নিয়ম এড়িয়ে গেল।

## সহজ করে ভাবুন: রান্নাঘরের তাকের খাতা

ভোলা কাকা সব রেসিপি মুখস্থ করেন না। তাকে খাতাগুলো সাজানো, পিঠে লেখা: "বিরিয়ানি", "কেক", "রমজান"। দরকার হলে **একটি** নামান। মাথায় থাকে শুধু পিঠের লেখাগুলো।

Skill ঠিক তাই: একটি folder, একটি `SKILL.md`, ওপরে নাম আর এক লাইনে "কখন লাগবে"। Context-এ সবসময় থাকে শুধু ওই লাইন।

তিন স্তরে খোলে:

**১. নাম ও এক লাইন** (সবসময়) → **২. পুরো `SKILL.md`** (দরকারে) → **৩. সাথের ফাইল বা script** (আরও দরকারে)

## কোডে দেখি

### ১. তিনটি খাতা

```python
import pathlib

BOOKS = {
"refund": """---
name: refund
description: Rules for giving money back. Read it before you promise or refuse any refund.
---
1. Broken or wrong item: full refund, any time on the same day.
2. Changed mind: no refund after baking has started. Offer a 20 taka coupon.
3. More than 500 taka: never promise. Say that Rina will call within an hour.
4. Always say sorry first, in one short sentence.
""",
"fair": """---
name: fair
description: How we plan snacks for schools and fairs with more than 30 people.
---
1. Count 1.5 snacks for each child.
2. No peanuts, ever.
3. For the price list read prices.txt in this folder.
""",
"cake-text": """---
name: cake-text
description: What may be written on a cake, and how long it may be.
---
At most 25 letters. No phone numbers. No politics.
"""}

for name, text in BOOKS.items():
    folder = pathlib.Path("skills") / name
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "SKILL.md").write_text(text)
pathlib.Path("skills/fair/prices.txt").write_text("samosa 10, bun 15, tea 25 (taka, for fairs 10% less)")
```

এই গড়নটি (folder, `SKILL.md`, ওপরে `name` ও `description`) এখন অনেক coding agent-ই বোঝে, তাই একই খাতা নানা জায়গায় চলে।

### ২. `skillbook.py`

```python [skillbook.py]
import pathlib
from toolkit import tool

class SkillBook:
    def __init__(self, folder="skills"):
        self.folder, self.about = pathlib.Path(folder).resolve(), {}
        for file in sorted(self.folder.glob("*/SKILL.md")):
            head = file.read_text().split("---")[1]
            fields = dict(line.split(":", 1) for line in head.strip().splitlines())
            self.about[fields["name"].strip()] = (file.parent, fields["description"].strip())

        @tool
        def read_skill(name: str, file: str = "SKILL.md") -> str:
            """Open a skill from the list and follow it. Other files are named inside its SKILL.md."""
            if name not in self.about:
                return f"No skill '{name}'. There are: {', '.join(self.about)}"
            place = (self.about[name][0] / file).resolve()
            if not place.is_relative_to(self.about[name][0]) or not place.is_file():
                return f"No file '{file}' in skill '{name}'."
            return place.read_text()
        self.tool = read_skill

    def shelf(self):
        """The only part that is always in front of the model."""
        return "Skills you can open with read_skill:\n" + "\n".join(f"- {name}: {about}" for name, (_, about) in self.about.items())
```

```python
from skillbook import SkillBook

book = SkillBook()
print(book.shelf())
whole = sum(len(text) for text in BOOKS.values())
print(f"\nalways in context: {len(book.shelf()) // 4} tokens, all skills together: {whole // 4}")
print(book.tool('{"name": "fair", "file": "prices.txt"}'))
print(book.tool('{"name": "fair", "file": "../../secrets.txt"}'))
```

```text [আউটপুট]
Skills you can open with read_skill:
- cake-text: What may be written on a cake, and how long it may be.
- fair: How we plan snacks for schools and fairs with more than 30 people.
- refund: Rules for giving money back. Read it before you promise or refuse any refund.

always in context: 66 tokens, all skills together: 183
samosa 10, bun 15, tea 25 (taka, for fairs 10% less)
No file '../../secrets.txt' in skill 'fair'.
```

তিনটি ছোট খাতায় লাভ সামান্য। ৩০টি খাতা, প্রতিটি দুই পাতা হলে লাভ বিরাট। আর শেষ লাইনটি দেখুন: `../..` দিয়ে folder-এর বাইরে যাওয়ার চেষ্টা আটকেছে।

### ৩. ঠিক খাতাটি নামায় তো?

```python
from agent import run

SYSTEM = "You answer guests of Rina's tea stall in one or two short sentences. When a skill fits the question, open it first and follow it.\n" + book.shelf()

for question in ("What does a milk tea cost? The menu says 25 taka.", "The cake I got this morning is broken! It was 120 taka.", "I changed my mind, the cake is in the oven already. Money back?",
                 "Can you write 'Happy birthday to my dearest little sister Mitu' on a cake?"):
    result = run(question, [book.tool], system=SYSTEM)
    print(f"Q: {question}\n   opened: {[arguments for _, arguments, _ in result.steps]}\n   A: {result.answer}")
```

```text [নমুনা আউটপুট]
Q: What does a milk tea cost? The menu says 25 taka.
   opened: []
   A: The milk tea costs 25 taka as stated on the menu.
Q: The cake I got this morning is broken! It was 120 taka.
   opened: ['{"name":"refund"}']
   A: I'm so sorry to hear about your broken cake! Since it was purchased today and is damaged, you are eligible for a full refund.
Q: I changed my mind, the cake is in the oven already. Money back?
   opened: ['{"name":"refund"}']
   A: I'm sorry, but since the cake is already baking, we cannot offer a refund. Instead, I can give you a 20 taka coupon for your next visit.
Q: Can you write 'Happy birthday to my dearest little sister Mitu' on a cake?
   opened: ['{"name":"cake-text"}']
   A: Yes, you can write that message on the cake as it is under 25 letters.
```

চারবারই ঠিক সিদ্ধান্ত: প্রথমটিতে খাতা লাগেনি, বাকিগুলোয় ঠিক খাতাটি। কিন্তু শেষ **উত্তরটি ভুল**। লেখাটি ৪৭ অক্ষরের, ২৫-এর অনেক বেশি। নিয়মটি সে পড়েছে, গুনতে পারেনি। Skill নিয়ম শেখায়, ক্ষমতা দেয় না। গোনার কাজ একটি tool-এর: `check_cake_text(text)`।

### ৪. ভালো `description`

খাতা খোলা হবে কি না, তা ঠিক হয় **শুধু ওই একটি লাইন** দেখে।

| দুর্বল | ভালো | কেন |
| --- | --- | --- |
| Refund information | Rules for giving money back. Read it **before you promise or refuse** any refund. | কখন, তা বলা |
| Helps with fairs | Plan snacks for schools and fairs **with more than 30 people** | কখন নয়, তাও বোঝা যায় |
| Everything about cakes | What may be **written** on a cake, and how long | সরু, তাই ঠিক সময়ে খোলে |

## কোনটি কোথায়

| জিনিস | জায়গা |
| --- | --- |
| প্রতি উত্তরে লাগে (ভাষা, ভদ্রতা, সীমা) | System prompt |
| কখনো কখনো লাগে, কয়েক লাইনের বেশি | Skill |
| না মানলে ক্ষতি (৫০০ টাকার সীমা) | **Code**, তার পাশে skill-এও লেখা |
| কাজ করা | Tool |
| মানুষভেদে আলাদা তথ্য | [Memory](./long-memory) |

## বলুন তো, কোথায় রাখবেন?

"৫০০ টাকার বেশি refund-এ রিনার অনুমতি লাগবে।"

::: details উত্তর দেখুন
দুই জায়গায়। Skill-এ, যাতে agent গ্রাহককে ঠিক কথাটি বলে। আর refund-এর tool-এর ভেতরে, যাতে skill না খুললেও, বা ভুলে গেলেও, টাকা না যায়। Skill বোঝায়, code আটকায়।
:::

## সাধারণ ভুল

**১. সব নিয়ম system prompt-এ।** দুটি নিয়ম মানা সহজ, চল্লিশটির মধ্যে কোনটি বাদ যাবে কেউ জানে না।

**২. অচেনা skill নামিয়ে বসানো।** Skill মানে নির্দেশ, সাথে script-ও থাকতে পারে। অচেনা program চালানোর মতোই সাবধান হোন, পড়ে নিন।

**৩. খোলা হলো কি না না মাপা।** দশটি প্রশ্নে দেখুন ঠিক খাতা কতবার নামে, আর অদরকারি খাতা কতবার। দুই ভুলই ঠিক হয় `description`-এ।

## পাঁচ লাইনে সারাংশ

1. মাথায় শুধু পিঠের লেখা, খাতা তাকে।
2. তিন স্তর: এক লাইন, পুরো পাতা, সাথের ফাইল।
3. Description-ই ঠিক করে খোলা হবে কি না: **কখন** লিখুন।
4. Skill বোঝায়, code আটকায়।
5. অচেনা skill অচেনা program-এর মতো।

## নিজেকে যাচাই করুন

**১. Skill আর RAG-এর তফাত?**

::: details উত্তর
RAG-এ code প্রশ্ন দেখে অনেক লেখার ভেতর থেকে **টুকরো** খুঁজে আনে, তথ্যের জন্য। Skill-এ agent নিজে তালিকা দেখে একটি **পুরো নির্দেশ** খোলে, কাজ করার জন্য। তথ্য হাজার হাজার হলে RAG, কাজের নিয়ম কয়েক ডজন হলে skill।
:::

**২. ২০০টি skill হলে?**

::: details উত্তর
তালিকাটিই ভিড়। তখন [tool খোঁজার](./many-tools) মতো `find_skill`, বা কোন দলের মানুষ তা দেখে তালিকা ছোট করা।
:::

## হাতে-কলমে

CI-র জন্য `check_skills(folder)` লিখুন: description-এ অন্তত ৮ শব্দ, নামটি folder-এর নামের সঙ্গে মেলে, আর `SKILL.md`-তে নাম করা প্রতিটি `.txt` ফাইল সত্যিই আছে।

::: details সমাধান
```python
import re

def check_skills(folder="skills"):
    problems = []
    for name, (place, about) in SkillBook(folder).about.items():
        if len(about.split()) < 8:
            problems.append(f"{name}: description is too short")
        if name != place.name:
            problems.append(f"{name}: folder is called {place.name}")
        problems += [f"{name}: {file} is missing" for file in re.findall(r"[\w-]+\.txt", (place / "SKILL.md").read_text()) if not (place / file).exists()]
    return problems

print(check_skills())
pathlib.Path("skills/fair/prices.txt").unlink()
print(check_skills())
```

```text [আউটপুট]
[]
['fair: prices.txt is missing']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিন স্তরে কী কী খোলে?
- ভালো description-এ কী থাকে?
- System prompt, skill, code: কোনটি কোথায়?
