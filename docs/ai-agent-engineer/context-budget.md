# ১৭. Context-এর ভিড় মাপা

> **এই অধ্যায় শেষে পারবেন:** Agent-এর context-এ কে কত জায়গা নিচ্ছে তা মাপতে, আর চার রকম ভিড়ের অসুখ চিনে সবচেয়ে সস্তা ওষুধটি দিতে।
>
> **আগে জানা দরকার:** [পুরো loop](./the-loop), [ফল ছোট রাখা](./tool-results)

## গল্প দিয়ে শুরু

করিমের agent প্রথম ১০ ধাপে চমৎকার। ৪০ ধাপে সে যেন অন্য কেউ: ভুলে গেছে কাজটি কী ছিল, আগে বাতিল করা একটি উপায় আবার চেষ্টা করছে, আর মিতুর পুরোনো ঠিকানায় চিঠি লিখছে।

Model একই, নির্দেশ একই। বদলেছে শুধু তার **সামনে রাখা কাগজের স্তূপ**।

## সহজ করে ভাবুন: পড়ার টেবিল

পরীক্ষার আগের রাতে টেবিলে তিনটি বই, একটি খাতা: পড়া যায়। দুই মাসের পুরোনো কাগজ, তিন রকম notes, গত সপ্তাহের ভুল উত্তর, সব ছড়িয়ে থাকলে? টেবিল **বড়** করলে সমস্যা মেটে না। গোছালে মেটে।

Context window হলো টেবিল। Context engineering মানে টেবিল গোছানো: এই মুহূর্তে যা দরকার, শুধু তা-ই সামনে।

## কোডে দেখি

### ১. কে কত জায়গা নিচ্ছে

```python [context_tools.py]
import json

def size(thing):
    """A rough count: 4 letters is about 1 token in English."""
    return len(thing if isinstance(thing, str) else json.dumps(thing, ensure_ascii=False)) // 4

def who_uses(messages, cards=()):
    """Tokens by owner: instructions, tool cards, the person, the model, tool results."""
    names = {"system": "instructions", "user": "person", "assistant": "model", "tool": "tool results"}
    total = {"instructions": 0, "tool cards": size(list(cards)), "person": 0, "model": 0, "tool results": 0}
    for message in messages:
        total[names[message["role"]]] += size(message["content"] or "") + (size(message["tool_calls"]) if message.get("tool_calls") else 0)
    return total

def bars(total):
    whole = sum(total.values()) or 1
    for name, tokens in sorted(total.items(), key=lambda pair: -pair[1]):
        print(f"{name:13} {tokens:6,} {tokens / whole:4.0%} {'#' * round(30 * tokens / whole)}")

def clear_old(messages, keep=3, note="[old result removed, call the tool again if you need it]"):
    """Keep only the newest tool results. Returns a new list, the history itself stays whole."""
    places = [n for n, message in enumerate(messages) if message["role"] == "tool"]
    old = set(places[:-keep] if keep else places)
    return [message | {"content": note} if n in old and size(message["content"]) > size(note) else message for n, message in enumerate(messages)]
```

একটি ২০ ধাপের কাজ বানিয়ে দেখি:

```python
from agent import run
from context_tools import bars, clear_old, who_uses
from script import script
from toolkit import tool

@tool
def read_page(number: int) -> str:
    """Read one page of the supplier contract."""
    return f"Page {number}. " + "The supplier shall deliver the goods in good order and on time. " * 25

moves = [("read_page", {"number": n}) for n in range(1, 21)] + ["The late fee is on page 17."]
result = run("Which page of the contract talks about a late fee?", [read_page], model=script(*moves), max_steps=30, max_tokens=10**9)
bars(who_uses(result.messages, [read_page.card()]))
```

```text [আউটপুট]
tool results   8,040  93% ############################
model            542   6% ##
tool cards        73   1% 
instructions      24   0% 
person            12   0%
```

প্রায় সব agent-এ ছবিটি এমন: **tool-এর ফলই টেবিল ভরায়**, মানুষের কথা বা নির্দেশ নয়। তাই prompt ছোট করে লাভ সামান্য।

### ২. সবচেয়ে সস্তা ওষুধ: পুরোনো ফল সরানো

পাতা ৩-এর পুরো লেখা ২০ নম্বর ধাপে আর দরকার নেই। দরকার হলে আবার ডাকা যাবে:

```python
for keep in (20, 5, 3):
    print(f"keep {keep:2}: {sum(who_uses(clear_old(result.messages, keep)).values()):6,} tokens in front of the model")

lean = run("Which page of the contract talks about a late fee?", [read_page], model=script(*moves), max_steps=30, max_tokens=10**9, prepare=clear_old)
print(f"whole task: {result.tokens:,} -> {lean.tokens:,} tokens")
print("the full history is still here:", len(lean.messages[3]["content"]), "letters on page 1")
```

```text [আউটপুট]
keep 20:  8,618 tokens in front of the model
keep  5:  2,798 tokens in front of the model
keep  3:  2,022 tokens in front of the model
whole task: 85,617 -> 26,243 tokens
the full history is still here: 1608 letters on page 1
```

কোনো সারাংশ লাগেনি, কোনো model ডাকা হয়নি। আর আসল ইতিহাস অক্ষত, শুধু model-কে দেখানো কপিটি ছোট।

::: warning একটি লুকানো দাম
প্রতি পালায় একটি করে পুরোনো ফল মুছলে আলোচনার **মাঝখান** প্রতিবার বদলায়, আর provider-এর cache ভেঙে যায়। তাই একটু একটু নয়, জমতে দিন, তারপর একবারে অনেকগুলো মুছুন। হাতে-কলমে অংশে সেটি বানাবেন।
:::

### ৩. চারটি অসুখ

| অসুখ | লক্ষণ | ওষুধ |
| --- | --- | --- |
| **বিষ:** ভুল তথ্য ঢুকে গেছে | একই ভুল কথা বারবার ভিত্তি ধরে | ভুলটি মুছুন, শুধু "এটি ভুল" বলা যথেষ্ট নয় |
| **ভিড়:** অনেক কিছু, বেশিরভাগ অদরকারি | লক্ষ্য হারায়, পুরোনো কাজ আবার করে | সরানো, [গোটানো](./compaction) |
| **গুলানো:** অনেক কাছাকাছি tool বা উদাহরণ | ভুল tool | [কম tool](./many-tools) |
| **ঝগড়া:** দুই জায়গায় দুই কথা | এলোমেলো উত্তর | নতুনটি রেখে পুরোনোটি সরান |

শেষ অসুখটি আসল model-এ দেখি। একই আলোচনায় পুরোনো আর নতুন দাম:

```python
from llm import ask

OLD = "Price list: milk tea 20, lemon tea 25, cake 110."
NEW = "Price list: milk tea 25, lemon tea 30, cake 120."
QUESTION = "A guest takes 2 milk teas and 1 cake. Write the sum and the total in one short line."

def answer(*notes):
    return ask([{"role": "system", "content": "You are the till of a tea stall."}, {"role": "user", "content": "\n".join([*notes, QUESTION])}])

print("both lists:    ", answer(NEW, OLD))
print("with dates:    ", answer("(valid from December) " + NEW, "(valid until November, not used any more) " + OLD))
print("only the new:  ", answer(NEW))
```

```text [নমুনা আউটপুট]
both lists:     The sum is 70 (25+25+120) or 60 (20+20+110), and the total is 70 or 60 depending on which price list applies.
with dates:     The valid price list is from December (milk tea 25, cake 120), so the calculation is 2 × 25 + 120 = 170.
only the new:   The sum is 75 (25 + 25 + 120), and the total is 75.
```

ঠিক উত্তর ২ × ২৫ + ১২০ = ১৭০। দুটি তালিকা পাশাপাশি থাকলে model দ্বিধায়: "এটা, না হয় ওটা"। তারিখ দিতেই সে ঠিক তালিকাটি বেছেছে।

শেষেরটি মজার। দাম তিনটিই ঠিক (২৫, ২৫, ১২০), অথচ যোগফল ৭৫! এটি আর ঝগড়ার অসুখ নয়, model-এর **কাঁচা অঙ্ক**। পরিষ্কার context ভুল তথ্যের দরজা বন্ধ করে, অঙ্ক শেখায় না। যোগ-বিয়োগ দিন [tool-কে](./code-sandbox)।

### ৪. কী কোথায় বসবে

| জায়গা | কী রাখবেন | কেন |
| --- | --- | --- |
| শুরু | স্থায়ী নির্দেশ, tool | বদলায় না, তাই cache হয় |
| মাঝখান | ইতিহাস | সবচেয়ে কম চোখে পড়ে |
| শেষ | লক্ষ্য, এখনকার plan, তাজা ফল | সবচেয়ে বেশি নজর পায় |

তাই [পরিকল্পনার tool](./planning) প্রতিবার পুরো তালিকা ফেরত দেয়: লক্ষ্যটি শেষের দিকে উঠে আসে।

## বলুন তো, কোন অসুখ?

(ক) Agent তৃতীয় ধাপে ভুল করে ভেবেছে দোকান খুলনায়, এখন ২০ ধাপ ধরে খুলনার ভাড়া হিসাব করছে। (খ) ৪০টি test-এর পুরো log সামনে, আর সে প্রথম test-টিই আবার ঠিক করছে।

::: details উত্তর দেখুন
(ক) বিষ। ভুল বাক্যটি আলোচনায় থাকলে "না, ঢাকা" বলার পরেও টান থাকে। ভুল ধাপের আগে ফিরে গিয়ে সেখান থেকে শুরু করাই ভালো। (খ) ভিড়। সবুজ test-এর log কে চেয়েছে? শুধু লালগুলো দিন।
:::

## সাধারণ ভুল

**১. বড় window কিনে নিশ্চিন্ত।** জায়গা বাড়ে, মনোযোগ বাড়ে না, বিল বাড়ে।

**২. না মেপে prompt ছাঁটা।** ওপরের ছবিতে নির্দেশ ১%-এরও কম। আগে `bars`, তারপর কাঁচি।

**৩. আসল ইতিহাস মুছে ফেলা।** Debug, eval, আর ফিরে দেখার জন্য পুরোটা রাখুন। মুছবেন শুধু model-এর কপি থেকে।

## পাঁচ লাইনে সারাংশ

1. Context টেবিলের মতো: বড় নয়, গোছানো চাই।
2. জায়গা খায় tool-এর ফল।
3. সবচেয়ে সস্তা ওষুধ: পুরোনো ফল সরানো।
4. চার অসুখ: বিষ, ভিড়, গুলানো, ঝগড়া।
5. স্থায়ী জিনিস শুরুতে, তাজা জিনিস শেষে।

## নিজেকে যাচাই করুন

**১. ফল সরালে model তথ্যটি হারায়। কখন সমস্যা?**

::: details উত্তর
যখন আবার ডাকা যায় না বা দামি: একবারই আসা একটি code, দশ মিনিটের test। সেগুলো বাদ দিন সরানোর তালিকা থেকে, বা দরকারি অংশটি আগে [notes-এ](./progress-files) লিখিয়ে নিন।
:::

**২. "৪ অক্ষরে ১ token" বাংলা আলোচনায় ব্যবহার করলে?**

::: details উত্তর
অনেক কম দেখাবে, সীমা হঠাৎ পেরিয়ে যাবেন। Provider-এর `usage.prompt_tokens` থেকে নিজের ভাষার অনুপাত বের করে নিন।
:::

## হাতে-কলমে

Cache বাঁচানো সংস্করণ: `clear_in_blocks(messages, limit, keep)`, যা মোট আকার `limit` না পেরোলে কিছুই ছোঁয় না, পেরোলে একবারে অনেকগুলো সরায়। একই সরানো যেন পরের পালাতেও একই থাকে।

::: details সমাধান
```python
from context_tools import size

class BlockCleaner:
    def __init__(self, limit, keep=3):
        self.limit, self.keep, self.cleared = limit, keep, 0      # how many old results are gone for good

    def __call__(self, messages):
        places = [n for n, message in enumerate(messages) if message["role"] == "tool"]
        def view():
            gone = set(places[:self.cleared])
            return [message | {"content": "[old result removed]"} if n in gone else message for n, message in enumerate(messages)]
        if sum(size(message["content"] or "") for message in view()) > self.limit:
            self.cleared = max(self.cleared, len(places) - self.keep)
        return view()

cleaner, history = BlockCleaner(limit=4_000), []
def watch(messages):
    shown = cleaner(messages)
    history.append(cleaner.cleared)
    return shown

run("Find the late fee.", [read_page], model=script(*moves), max_steps=30, max_tokens=10**9, prepare=watch)
print(history)
print("the start changed", len(set(history)) - 1, "times in", len(history), "turns")
```

```text [আউটপুট]
[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 7, 7, 7, 7, 7, 7, 7, 14, 14, 14, 14]
the start changed 2 times in 21 turns
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- টেবিলে সবচেয়ে বেশি জায়গা কার?
- চার অসুখ আর ওষুধ?
- একটু একটু করে মোছা খারাপ কেন?
