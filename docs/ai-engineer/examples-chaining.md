# ৯. উদাহরণ দেখানো ও কাজ ভাগ করা

> **এই অধ্যায় শেষে পারবেন:** কথায় বোঝানো কঠিন এমন কাজ উদাহরণ দিয়ে শেখাতে, আর বড় কাজকে ছোট ছোট যাচাইযোগ্য ধাপে ভাঙতে।
>
> **আগে জানা দরকার:** [ভালো prompt](./prompting)

## গল্প দিয়ে শুরু

রান্নাঘরের দেয়ালে ছোট একটি পর্দা। ভোলা কাকা সেখানে এক নজরে পড়তে চান: `T4: MT x2`, মানে ৪ নম্বর টেবিলে দুটি milk tea। মিতু আধ পাতা নিয়ম লিখলেন। Model সুন্দর করে লিখল, "Three green teas to Table 2"। ভোলা কাকা চশমা খুঁজতে গেলেন।

শেষে রিনা পুরোনো তিনটি লাইন দেখালেন, "এমন"। মিতু সেগুলোই prompt-এ বসালেন। মিলে গেল।

## সহজ করে ভাবুন: রান্না শেখা

"লবণ স্বাদমতো" পড়ে কেউ রান্না শেখে না। মায়ের পাশে তিনদিন দাঁড়ালে শেখে। উদাহরণ সেই তিনদিন। একে বলে **few-shot prompting**।

## কোডে দেখি

### ১. উদাহরণ ছাড়া, উদাহরণসহ

```python
from llm import ask

RULE = "Turn what the waiter shouted into one line for the kitchen screen. Write only the line."
EXAMPLES = [
    ("two milk tea to table 4", "T4: MT x2"),
    ("one green tea no sugar and three samosa, table 1", "T1: GT x1 -sugar, SN x3"),
    ("a lemon tea extra hot, home delivery", "HOME: LT x1 +hot"),
]
TESTS = [("three green tea to table 2", "T2: GT x3"),
         ("one milk tea no sugar and a samosa, home delivery", "HOME: MT x1 -sugar, SN x1"),
         ("two lemon tea extra hot and a green tea, table 7", "T7: LT x2 +hot, GT x1")]

def screen(text, examples=()):
    shown = "\n\n".join(f"Shout: {m}\nScreen: {line}" for m, line in examples)
    return ask(f"{RULE}\n\n{shown}\n\nShout: {text}\nScreen:")

for text, want in TESTS:
    print(f"want     {want}\nwithout  {screen(text)}\nwith     {screen(text, EXAMPLES)}\n")
```

```text [নমুনা আউটপুট]
want     T2: GT x3
without  Three green teas to Table 2
with     T2: GT x3

want     HOME: MT x1 -sugar, SN x1
without  One milk tea (no sugar) and a samosa, home delivery
with     HOME: MT x1 -sugar, SN x1

want     T7: LT x2 +hot, GT x1
without  Table 7: 2 lemon teas (extra hot), 1 green tea
with     T7: LT x2 +hot, GT x1
```

`-sugar`, `+hot`, `HOME`: কোনো নিয়ম লেখা হয়নি, তিনটি উদাহরণ থেকেই ধরেছে। আর উদাহরণ সব সারায় না: "অভিযোগটি কতটা জরুরি, ১ থেকে ৩" কাজে পাঁচটি উদাহরণ দিয়েও এই ছোট model-এর নম্বর আমাদের পরীক্ষায় একটুও ভালো হয়নি। গড়ন শেখানো সহজ, **বিচারবুদ্ধি** শেখানো কঠিন। তাই মেপে দেখুন।

### ২. ভালো উদাহরণ কেমন

- **কঠিনগুলো দিন।** সহজটি model এমনিতেই পারে।
- **সব দলের**, মোটামুটি সমান সংখ্যায়। শুধু অভিযোগের উদাহরণ দিলে সবকিছু অভিযোগ মনে হয়।
- **গড়ন হুবহু এক।** উদাহরণে দাঁড়ি থাকলে উত্তরেও দাঁড়ি আসবে।
- সাধারণত ৩ থেকে ৮টি। আর **test-এর উদাহরণ prompt-এ নয়**, তাহলে পরীক্ষার আগেই উত্তর বলে দেওয়া।

শেষটি যন্ত্র দিয়ে ধরুন:

```python
def leaked(examples, tests):
    shown = {m.lower().strip() for m, _ in examples}
    return [m for m, _ in tests if m.lower().strip() in shown]

print(leaked(EXAMPLES, TESTS), leaked(EXAMPLES, TESTS + [EXAMPLES[0]]))
```

```text [আউটপুট]
[] ['two milk tea to table 4']
```

### ৩. বড় কাজ ভাগ করা: prompt chaining

একটি prompt-এ "review পড়ো, সমস্যা বের করো, গুরুত্ব দাও, বাংলায় উত্তর লেখো" বললে কোথায় ভুল হলো বোঝা যায় না। ভাগ করলে মাঝের ফল দেখা যায়, আর **যেটুকু code পারে তা code করে**।

```mermaid
flowchart LR
  R[Review] --> A[১. সমস্যা বের করা] --> B{২. code: জানা সমস্যা?}
  B -->|হ্যাঁ| C[৩. নিয়ম ধরে উত্তর লেখা]
  B -->|না| D[রিনার কাছে]
```

```python
POLICY = {
    "late": "Delivery fee is returned.",
    "broken": "A new one is sent free.",
    "cold": "A new cup is free on the next visit.",
}

def find_problem(review):
    answer = ask(f"""Which problem does this review describe? Answer with one word.
late: the order took too long.
broken: something arrived damaged.
cold: food or drink was not hot.
other: anything else, also things that are not about an order.

Review: {review}""")
    return answer.strip(" .").lower()

def write_reply(review, promise):
    return ask(f"Reply to this review from a tea stall in one or two short sentences. Say sorry, then give exactly this promise and no other: {promise}\n\nReview: {review}")

def handle(review):
    problem = find_problem(review)
    if problem not in POLICY:
        return problem, "-> Rina"
    return problem, write_reply(review, POLICY[problem])

for review in ("Waited 2 hours for a sandwich", "The mug arrived in three pieces", "Someone parked in front of my gate"):
    print(handle(review))
```

```text [নমুনা আউটপুট]
('late', 'We are so sorry you had to wait that long for your sandwich. Please rest assured that the delivery fee will be fully refunded to you.')
('broken', 'We are so sorry to hear that your mug arrived broken. A new one is sent free.')
('other', '-> Rina')
```

প্রথমে আমরা শুধু "late, broken, cold or other" লিখেছিলাম, আর gate-এর অভিযোগটিকেও model বলেছিল `late`। প্রতিটি ঘরের **মানে** এক লাইনে লিখতেই ঠিক হলো।

কী প্রতিশ্রুতি দেওয়া হবে, সেটি ঠিক করল **একটি dictionary**, model নয়। Model শুধু ভাষাটা দিল।

### ৪. একসাথে চালানো

ধাপগুলো একে অন্যের ওপর নির্ভর না করলে অপেক্ষা কেন?

```python
import asyncio, time

async def step(name, seconds):
    await asyncio.sleep(seconds)
    return name

async def main():
    start = time.perf_counter()
    done = await asyncio.gather(step("problem", 0.3), step("language", 0.2), step("mood", 0.3))
    print(done, f"{time.perf_counter() - start:.1f}s instead of 0.8s")

asyncio.run(main())
```

```text [আউটপুট]
['problem', 'language', 'mood'] 0.3s instead of 0.8s
```

আসল ডাকে একই জিনিস `AsyncOpenAI` দিয়ে ([Python async](/python/async))।

## বলুন তো, সফলতা কত?

তিন ধাপের শিকল, প্রতি ধাপ ৯৫% ঠিক, মাঝে কোনো যাচাই নেই।

```python
print(f"{0.95 ** 3:.0%}, and with 8 steps {0.95 ** 8:.0%}")
```

::: details উত্তর দেখুন
```text [আউটপুট]
86%, and with 8 steps 66%
```
ভাগ করলেই ভালো হয় না। ভাগ করে মাঝে **যাচাই** বসালে ভালো হয়, যেমন ওপরের `if problem not in POLICY`।
:::

## সাধারণ ভুল

**১. সব কাজে শিকল।** এক ডাকে ঠিকঠাক হলে ভাগ করবেন না। প্রতি ধাপে সময় আর টাকা।

**২. আসল গ্রাহকের নাম-নম্বরসহ উদাহরণ।** Prompt-এর উদাহরণ একদিন অন্যের উত্তরে বেরোতে পারে। বদলে দিন।

**৩. উদাহরণ দিয়ে নিয়ম না বলা।** দুটো একসাথে সবচেয়ে ভালো।

## পাঁচ লাইনে সারাংশ

1. কথায় বোঝানো কঠিন হলে উদাহরণ দেখান।
2. কঠিন, সব দলের, একই গড়নের উদাহরণ।
3. Test-এর উদাহরণ prompt-এ নয়।
4. বড় কাজ ভাগ করুন, মাঝে যাচাই বসান।
5. সিদ্ধান্ত code-এ, ভাষা model-এ।

## নিজেকে যাচাই করুন

**১. ৫০টি ভালো উদাহরণ আছে। সব prompt-এ দেবেন?**

::: details উত্তর
খরচ বাড়বে। একটি ভালো পথ: নতুন message-এর সবচেয়ে কাছের ৫টি খুঁজে দেওয়া, [embedding](./embeddings) দিয়ে। আর বাকিগুলো দিয়ে মাপা।
:::

**২. Chain-এর শেষ উত্তর ভুল। কোথায় দেখবেন?**

::: details উত্তর
মাঝের ফলগুলোতে, প্রথম ধাপ থেকে। তাই প্রতি ধাপের ঢোকা-বেরোনো log রাখুন ([অধ্যায় ৪০](./observability))।
:::

## হাতে-কলমে

লম্বা লেখার সারাংশ: লেখাকে ভাগ করুন, প্রতি ভাগের সারাংশ, তারপর সারাংশগুলোর সারাংশ (**map-reduce**)। `ask` বাইরে থেকে দিন, নকল দিয়ে পরীক্ষা করুন।

::: details সমাধান
```python
def summarize_long(text, ask, size=8):
    words = text.split()
    parts = [" ".join(words[i:i + size]) for i in range(0, len(words), size)]
    if len(parts) == 1:
        return ask("Summarize: " + text)
    return summarize_long(" ".join(ask("Summarize: " + part) for part in parts), ask, size)

calls = []
def fake(prompt):
    calls.append(prompt)
    return " ".join(prompt.split()[1:3])

print(summarize_long(" ".join(f"w{n}" for n in range(40)), fake), "calls:", len(calls))
```

```text [আউটপুট]
w0 w1 calls: 8
```

প্রতি ধাপে কিছু খুঁটিনাটি হারায়। Window-তে ধরলে পুরোটা একবারে দেওয়াই ভালো।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ভালো উদাহরণের চারটি গুণ?
- Chaining কখন লাভ, কখন ক্ষতি?
- কোন সিদ্ধান্ত model-কে দেবেন না?
