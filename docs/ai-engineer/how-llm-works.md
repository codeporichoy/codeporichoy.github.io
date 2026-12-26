# ২. LLM কীভাবে কাজ করে

> **এই অধ্যায় শেষে পারবেন:** LLM কেন একই প্রশ্নে আলাদা উত্তর দেয় আর কেন আত্মবিশ্বাস নিয়ে ভুল বলে, নিজের বানানো ছোট একটি model দিয়ে বোঝাতে।
>
> **আগে জানা দরকার:** [প্রথম AI app](./first-app)

## গল্প দিয়ে শুরু

করিম model-কে জিজ্ঞেস করলেন, রিনার দোকান কবে খুলেছিল। উত্তর এলো, সুন্দর বাক্যে, একটি সালসহ। রিনা হেসে বললেন, "ও জানল কীভাবে? আমি তো কাউকে বলিনি।"

সালটি ভুল। কিন্তু model মিথ্যা বলেনি। সে তার **একমাত্র কাজটি** করেছে: এমন লেখা, যা এখানে মানায়।

## সহজ করে ভাবুন: বাক্য শেষ করার খেলা

কেউ বলল, "আকাশ আজ খুব ..."। আপনার মাথায় এলো "নীল" বা "মেঘলা"। "সিঙ্গারা" এলো না। আপনি হিসাব করেননি, হাজার হাজার বাক্য শুনে অভ্যাস হয়েছে।

LLM এই খেলার সবচেয়ে বড় খেলোয়াড়। বিশাল পরিমাণ লেখা থেকে শিখেছে, এ পর্যন্ত যা লেখা আছে তার **পরের টুকরোটি** কী হতে পারে। একটি বসায়, তারপর সেটিসহ আবার আন্দাজ, আবার।

```mermaid
flowchart LR
  T[এ পর্যন্ত লেখা] --> M[Model] --> P[পরের টুকরোর সম্ভাবনা] --> C[একটি বাছাই] -->|জুড়ে দিয়ে আবার| T
```

## কোডে দেখি

### ১. বিশ লাইনের language model

সবচেয়ে সরল রূপ: শুধু **শেষ শব্দটি** দেখে, গুনে গুনে।

```python
import random
from collections import Counter, defaultdict

TEXT = """rina sells hot tea . rina sells sweet cake . mitu drinks hot tea .
karim drinks hot coffee . mitu eats sweet cake . rina sells hot coffee . karim drinks hot tea ."""

words = TEXT.split()
after = defaultdict(Counter)
for now, following in zip(words, words[1:]):
    after[now][following] += 1

def chances(word):
    total = sum(after[word].values())
    return {w: round(n / total, 2) for w, n in after[word].most_common()}

print("after 'hot':  ", chances("hot"))
print("after 'sells':", chances("sells"))
```

```text [আউটপুট]
after 'hot':   {'tea': 0.6, 'coffee': 0.4}
after 'sells': {'hot': 0.67, 'sweet': 0.33}
```

কেউ বলে দেয়নি যে চা গরম হয়। গুনতে গিয়েই এসেছে। আসল LLM-এর তফাত দুটি: শুধু শেষ শব্দ নয়, হাজার হাজার শব্দ পেছনে তাকায় (**attention**), আর গোনা নয়, কোটি কোটি সংখ্যায় (**parameter**) শেখা।

### ২. লেখানো

```python
def write(start, rng, length=12):
    line = [start]
    while len(line) < length and line[-1] != ".":
        options = after[line[-1]]
        line.append(rng.choices(list(options), options.values())[0])
    return " ".join(line)

taught = {line.strip() + " ." for line in " ".join(words).split(" .") if line.strip()}
for line in sorted({write("mitu", random.Random(seed)) for seed in range(30)}):
    print("taught " if line in taught else "NEW    ", line)
```

```text [আউটপুট]
NEW     mitu drinks hot coffee .
taught  mitu drinks hot tea .
taught  mitu eats sweet cake .
```

প্রতিটি বাক্যই শুদ্ধ। কিন্তু `NEW` লেখাগুলো আমরা কখনো শেখাইনি, আর সত্যি কি না তা model জানেও না। **মানানসই আর সত্যি, দুটি আলাদা জিনিস।** এটিই hallucination-এর গোড়া।

### ৩. Temperature: কতটা সাহসী

সবচেয়ে সম্ভাব্যটিই সব সময় নেব, নাকি মাঝে মাঝে অন্যটিও?

```python
def warm(chance, temperature):
    raw = {w: p ** (1 / temperature) for w, p in chance.items()}
    total = sum(raw.values())
    return {w: round(r / total, 2) for w, r in raw.items()}

for temperature in (0.2, 1, 3):
    print(temperature, warm(chances("sells"), temperature))
```

```text [আউটপুট]
0.2 {'hot': 0.97, 'sweet': 0.03}
1 {'hot': 0.67, 'sweet': 0.33}
3 {'hot': 0.56, 'sweet': 0.44}
```

ছোট temperature-এ বড়টি আরও বড়, বড় temperature-এ সব প্রায় সমান। কাজের নিয়ম: তথ্য তোলা বা ভাগ করার কাজে **০**, বিজ্ঞাপনের নাম ভাবতে একটু বেশি।

### ৪. আসল model-এ একই জিনিস

```python
from llm import ask

for temperature in (0, 1.5):
    names = [ask("Suggest one name for a tea stall. Only the name.", temperature=temperature, seed=seed) for seed in range(3)]
    print(temperature, names)
```

```text [নমুনা আউটপুট]
0 ['Brew & Bean', 'Brew & Bean', 'Brew & Bean']
1.5 ['Steamy Leaves', 'Sipping Sunsets', 'Brewed by Heart']
```

`seed` এলোমেলোর শুরুর সংখ্যা, একই seed-এ সাধারণত একই ফল। তবু `temperature=0` মানে **"সব সময় হুবহু এক" নয়**: model-এর version বা যন্ত্র বদলালে শব্দ বদলাতে পারে। তাই test লিখবেন অর্থ ধরে, হুবহু লেখা ধরে নয়।

### ৫. না জানলেও থামে না

```python
question = "In which year did Rina open her tea stall in Mirpur? Answer with only the year."
print(ask(question))
print(ask("If you cannot know the answer, write exactly: I do not know.\n\n" + question))
```

```text [নমুনা আউটপুট]
1980
I do not know.
```

::: tip কী ঘটল?
প্রথম প্রশ্নে model-কে একটি সাল দিতে **বাধ্য** করা হয়েছে, তাই সাল বানানোই সবচেয়ে "মানানসই" উত্তর। দ্বিতীয়টিতে বেরোনোর একটি দরজা দেওয়া হলো। দরজা রাখা সাহায্য করে, কিন্তু নিশ্চয়তা দেয় না। নিশ্চয়তার জন্য [RAG আর উদ্ধৃতি](./grounding)।
:::

## তিন ধাপে তৈরি

| ধাপ | কী শেখে | ফল |
| --- | --- | --- |
| Pre-training | বিশাল লেখায় পরের টুকরো আন্দাজ | ভাষা আর দুনিয়ার অনেক কিছু জানে, কথা শোনে না |
| Instruction tuning | প্রশ্ন আর ভালো উত্তরের জোড়া | নির্দেশ মানে |
| পছন্দ থেকে শেখা (RLHF ও অন্যরা) | কোন উত্তর ভালো | ভদ্র, কাজের, নিরাপদ |

শেখা একদিন থেমে যায়, সেটি **knowledge cutoff**। তার পরের খবর, আর আপনার দোকানের নিয়ম, model জানে না। জানাতে হবে আপনাকে।

## বলুন তো, আউটপুট কী?

```python
print(chances("."))
```

::: details উত্তর দেখুন
```text [আউটপুট]
{'rina': 0.33, 'mitu': 0.33, 'karim': 0.33}
```
দাঁড়ির পরে কে বাক্য শুরু করে, সেটিই গোনা। আর `after["mango"]`? খালি। ছোট model কিছুই বলতে পারে না। বড় model সেখানেও **কিছু একটা** বলবে, বিপদটি সেখানেই।
:::

## সাধারণ ভুল

**১. "Model database থেকে খুঁজে আনে"।** না, ভেতরে কোনো টেবিল নেই। তাই হুবহু উদ্ধৃতি, link আর সংখ্যা সবচেয়ে বেশি ভুল হয়।

**২. "আত্মবিশ্বাসী মানে ঠিক"।** সুরটিও শেখা, ভুলেও সুর একই।

**৩. অঙ্ক করতে দেওয়া।** ছোট যোগ পারে, বড় হিসাবে পিছলে যায়। হিসাব করবে code, [tool](./tool-calling) দিয়ে।

## পাঁচ লাইনে সারাংশ

1. LLM পরের টুকরো আন্দাজ করে, বারবার।
2. শিখেছে কী মানায়, কী সত্যি তা নয়।
3. Temperature কম মানে স্থির, বেশি মানে বৈচিত্র্য।
4. "জানি না" বলার দরজা রাখুন।
5. শেখার শেষ তারিখের পরের কিছু আর আপনার নিজের তথ্য, আপনাকেই দিতে হবে।

## নিজেকে যাচাই করুন

**১. Temperature ০ দিলে hallucination বন্ধ?**

::: details উত্তর
না। তখন সবচেয়ে সম্ভাব্য লেখাটি আসে, আর সেটি ভুল হতে পারে। শুধু প্রতিবার একই ভুল।
:::

**২. আমাদের ছোট model "rina sells hot"-এর পরে কেন cake বলে না?**

::: details উত্তর
সে শুধু "hot" দেখে, আর লেখায় hot-এর পরে cake কখনো আসেনি। আসল model পুরো বাক্য দেখে, আর না দেখা জোড়াকেও অর্থ দেখে সম্ভাবনা দেয়।
:::

## হাতে-কলমে

মাত্র শেষ শব্দ নয়, শেষ **দুটি** শব্দ দেখে, এমন model বানান। বাক্য কি বেশি ঠিক হলো, নাকি শুধু মুখস্থ?

::: details সমাধান
```python
pairs = defaultdict(Counter)
for a, b, c in zip(words, words[1:], words[2:]):
    pairs[a, b][c] += 1

print(dict(pairs["sells", "hot"]))
print(dict(pairs["drinks", "hot"]))
print("pairs with only one choice:", sum(len(c) == 1 for c in pairs.values()), "of", len(pairs))
```

```text [আউটপুট]
{'tea': 1, 'coffee': 1}
{'tea': 2, 'coffee': 1}
pairs with only one choice: 10 of 17
```

অর্ধেকের বেশি জোড়ার পরে একটিই পথ, মানে সেখানে model শুধু মুখস্থ বলছে। বেশি পেছনে তাকাতে হলে **অনেক** বেশি লেখা লাগে। এজন্যই আসল model এত লেখা পড়ে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- LLM প্রতি ধাপে কী করে?
- Hallucination কেন হয়?
- Temperature কোন কাজে কত?
