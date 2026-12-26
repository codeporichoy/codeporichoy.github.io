# ৪১. খরচ ও গতি: cache, routing

> **এই অধ্যায় শেষে পারবেন:** মান না কমিয়ে বিল আর অপেক্ষা, দুটোই কমাতে, আর কোন কৌশল আগে তা হিসাব করে বলতে।
>
> **আগে জানা দরকার:** [Token ও বিল](./tokens), [খরচের খাতা](./observability)

## গল্প দিয়ে শুরু

রিনা বললেন, "মাসে ৪০ হাজার টাকা শুধু AI-তে? ছোট model নাও।" করিম খাতা খুলে দেখালেন: প্রতি প্রশ্নে একই ৩,০০০ token-এর নিয়মাবলি বারবার পড়ানো হচ্ছে, আর দিনের ৩০% প্রশ্ন হুবহু এক, "কয়টা পর্যন্ত খোলা?"

Model বদলাতে হয়নি। বিল নামল ৯ হাজারে।

## সহজ করে ভাবুন: চায়ের দোকানের বুদ্ধি

- সকালে একবারে দুধ জ্বাল দিয়ে রাখা: **prompt cache**
- একই গ্রাহকের একই চা, আবার জিজ্ঞেস নয়: **উত্তরের cache**
- সাধারণ চা ছোট ভাই বানায়, বিশেষ চা মামা: **routing**
- রাতের হিসাব সকালে দিলেই চলে: **batch**

## কোডে দেখি

### ১. Prompt cache: শুরুটা এক রাখুন

Provider শেষ-দেখা prompt-এর **শুরু থেকে হুবহু এক** অংশটুকু মনে রাখে, আর সেটির দাম নেয় অনেক কম (প্রায়ই দশ ভাগের এক)। একটি অক্ষর বদলালে সেখান থেকে বাকি সব নতুন:

```python
def shared(a, b):
    same = 0
    for x, y in zip(a, b):
        if x != y:
            break
        same += 1
    return f"{same / len(b):.0%} from cache"

RULES = "You help customers of Rina's tea stall. " * 60

bad = lambda user, clock, question: f"Now: {clock}. User: {user}. {RULES} Question: {question}"
good = lambda user, clock, question: f"{RULES} Now: {clock}. User: {user}. Question: {question}"

for name, build in (("time first:", bad), ("time last: ", good)):
    print(name, shared(build("mitu", "10:41", "open?"), build("karim", "10:42", "price?")))
```

```text [আউটপুট]
time first: 0% from cache
time last:  99% from cache
```

একই শব্দ, শুধু ক্রম আলাদা। নিয়ম: **যা বদলায় না তা আগে** (নিয়ম, tool, উদাহরণ), যা বদলায় তা শেষে। চেনা শত্রু: শুরুতে তারিখ-ঘড়ি, এলোমেলো ক্রমের JSON, প্রতি ডাকে বদলানো tool-তালিকা।

কোনো কোনো provider-এ cache নিজে থেকেই হয়, কোনোটিতে জায়গা চিহ্নিত করতে হয়, আর অনেকের একটি ন্যূনতম মাপ আছে (প্রায় হাজার token)। চলছে কি না `usage`-এর cached ঘরে দেখুন।

### ২. উত্তরের cache

```python
import re, time

class AnswerCache:
    def __init__(self, seconds, clock=time.time):
        self.rows, self.seconds, self.clock = {}, seconds, clock

    @staticmethod
    def key(question, version, group):
        words = re.sub(r"[^\w\s]", "", question.lower()).split()
        return " ".join(words), version, group

    def get(self, *key):
        row = self.rows.get(self.key(*key))
        return row[1] if row and self.clock() - row[0] < self.seconds else None

    def put(self, answer, *key):
        self.rows[self.key(*key)] = (self.clock(), answer)

now = [0]
cache = AnswerCache(seconds=3600, clock=lambda: now[0])
cache.put("From 7 to 9.", "When do you open?", "docs-14", "public")
print("same words:   ", cache.get("when do you OPEN", "docs-14", "public"))
print("new documents:", cache.get("When do you open?", "docs-15", "public"))
print("staff:        ", cache.get("When do you open?", "docs-14", "staff"))
now[0] = 4000
print("next hour:    ", cache.get("When do you open?", "docs-14", "public"))
```

```text [আউটপুট]
same words:    From 7 to 9.
new documents: None
staff:         None
next hour:     None
```

Key-তে তিনটি জিনিস: প্রশ্ন, **document-এর version**, আর **কোন দলের মানুষ**। শেষেরটি ভুললে মালিকের উত্তর গ্রাহক পাবেন।

::: danger "অর্থ কাছাকাছি হলেই একই উত্তর"?
একে বলে semantic cache। লোভনীয়, কিন্তু "কেক ফেরত দেওয়া **যাবে**?" আর "কেক ফেরত দেওয়া **যাবে না**?" vector-এ প্রায় একই ([অধ্যায় ১৫](./embeddings))। ব্যক্তিগত, টাকা বা স্বাস্থ্যের প্রশ্নে কখনো নয়। বাকিগুলোতেও খুব কড়া সীমায়, eval-সহ।
:::

### ৩. Routing: ছোটটি আগে

```python
def monthly(questions, small_share, retry_share=0.0, small=0.0004, big=0.0090):
    """retry_share: how many of the small answers must be done again by the big model"""
    easy = questions * small_share
    return easy * small + easy * retry_share * big + (questions - easy) * big

for name, share, retry in (("all big", 0, 0), ("70% small", 0.7, 0), ("70% small, 1 in 5 fails", 0.7, 0.2), ("all small", 1, 0)):
    print(f"{name:24} ${monthly(100_000, share, retry):7,.0f}")
```

```text [আউটপুট]
all big                  $    900
70% small                $    298
70% small, 1 in 5 fails  $    424
all small                $     40
```

কে বাছবে সহজ না কঠিন? সস্তা থেকে দামি: নিয়ম (শব্দ, দৈর্ঘ্য), ছোট classifier, ছোট model। আর উত্তরের পরে সস্তা পরীক্ষা ([উদ্ধৃতি মিলল কি](./grounding)) ফেল করলে বড়টিতে।

"সব ছোট" সবচেয়ে সস্তা। মান যদি eval-এ একই থাকে, **সেটিই নিন**, router-ও লাগবে না।

### ৪. অপেক্ষা কোথায় যায়

```python
def wait(think_ms, tokens_out, per_second, search_ms=0, rewrite_ms=0, together=False):
    before = max(search_ms, rewrite_ms) if together else search_ms + rewrite_ms
    first = before + think_ms
    return f"first word {first / 1000:.1f} s, all {(first + tokens_out / per_second * 1000) / 1000:.1f} s"

print("today:            ", wait(900, 400, 60, search_ms=300, rewrite_ms=700))
print("search in between:", wait(900, 400, 60, search_ms=300, rewrite_ms=700, together=True))
print("shorter answer:   ", wait(900, 120, 60, search_ms=300, rewrite_ms=700, together=True))
print("cached rules:     ", wait(350, 120, 60, search_ms=300, rewrite_ms=700, together=True))
```

```text [আউটপুট]
today:             first word 1.9 s, all 8.6 s
search in between: first word 1.6 s, all 8.3 s
shorter answer:    first word 1.6 s, all 3.6 s
cached rules:      first word 1.1 s, all 3.0 s
```

সবচেয়ে বড় লাভটি দেখুন: **ছোট উত্তর**। প্রতিটি শব্দ একে একে লেখা হয়, তাই লেখা কমলে সময় আর টাকা দুটোই কমে (বেরোনো token সাধারণত ঢোকার ৫ গুণ দামি)।

## কোনটি আগে?

| ক্রম | কাজ | খাটুনি | ঝুঁকি |
| --- | --- | --- | --- |
| ১ | অদরকারি ডাক বন্ধ (ঘণ্টায় ঘণ্টায় report) | এক লাইন | নেই |
| ২ | Prompt-এর ক্রম, cache | অল্প | নেই |
| ৩ | ছোট উত্তর, ছোট context | অল্প | eval দেখুন |
| ৪ | হুবহু প্রশ্নের cache | মাঝারি | version, দল |
| ৫ | রাতের কাজ [batch](./scaling)-এ | মাঝারি | নেই |
| ৬ | ছোট model বা routing | মাঝারি | eval লাগবেই |

## বলুন তো, কী ভাঙল?

Cache-এর লাভ ৮০% ছিল, এক deploy-এর পরে ০%। কেউ prompt ছোঁয়নি। বদল শুধু: tool-এর তালিকা এখন `set` থেকে আসে।

::: details উত্তর দেখুন
`set`-এর ক্রম প্রতিবার আলাদা হতে পারে। Tool থাকে prompt-এর একদম শুরুতে, তাই সবকিছু নতুন হয়ে গেছে। `sorted(...)` দিন, আর cached token-এর শতকরায় একটি সতর্কতা বসান।
:::

## সাধারণ ভুল

**১. না মেপে কমানো।** আগে খাতা দেখুন, ৮০% খরচ কোন এক-দুটি কাজে।

**২. ব্যর্থতার খরচ না ধরা।** সস্তা model-এ ৫% বেশি ভুল মানে ৫% বেশি ফোন, আর একটি ফোন ৫০টি প্রশ্নের চেয়ে দামি।

**৩. প্রথম শব্দের সময় ভুলে যাওয়া।** ৬ সেকেন্ডের পুরো উত্তর streaming-এ ঠিক লাগে, streaming ছাড়া অসহ্য।

## পাঁচ লাইনে সারাংশ

1. যা বদলায় না, prompt-এর শুরুতে।
2. উত্তরের cache-এ version আর দল।
3. ছোটটি আগে, না পারলে বড়।
4. ছোট উত্তর মানে কম টাকা, কম অপেক্ষা।
5. প্রতিটি কমানোর পরে eval।

## নিজেকে যাচাই করুন

**১. দিনে ২০টি প্রশ্ন, prompt ৫০০ token। Cache নিয়ে ভাববেন?**

::: details উত্তর
না। ন্যূনতম মাপেও পৌঁছায় না, cache মিনিট কয়েকেই মুছে যায়, আর পুরো বিলই কয়েক টাকা। আপনার সময় বেশি দামি।
:::

**২. "Hedged request" কী, কখন?**

::: details উত্তর
প্রথম ডাক স্বাভাবিকের (p95) চেয়ে বেশি সময় নিলে দ্বিতীয় একটি পাঠানো, যেটি আগে আসে সেটি নেওয়া, অন্যটি বন্ধ করা। শেষের ধীর কয়েকজনের অপেক্ষা কমে, খরচ বাড়ে কয়েক শতাংশ।
:::

## হাতে-কলমে

খাতা থেকে "কোনটি আগে" বের করুন: প্রতিটি কাজের খরচ আর সম্ভাব্য বাঁচানোর অংশ দিয়ে মাসের লাভ, আর প্রতি ঘণ্টা খাটুনিতে লাভ।

::: details সমাধান
```python
IDEAS = [("night report once a day", 220, 0.96, 0.5), ("cache the rules", 110, 0.65, 3), ("small model for rewrite", 5, 0.8, 8), ("shorter answers", 110, 0.15, 1)]

for name, monthly_cost, saved, hours in sorted(IDEAS, key=lambda i: -(i[1] * i[2] / i[3])):
    print(f"${monthly_cost * saved:4.0f} a month, ${monthly_cost * saved / hours:4.0f} for each hour of work: {name}")
```

```text [আউটপুট]
$ 211 a month, $ 422 for each hour of work: night report once a day
$  72 a month, $  24 for each hour of work: cache the rules
$  16 a month, $  16 for each hour of work: shorter answers
$   4 a month, $   0 for each hour of work: small model for rewrite
```

সবচেয়ে "চতুর" কৌশলটিই (ছোট model) সবার শেষে।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- দুধ, ছোট ভাই, রাতের হিসাব: কোন কৌশল কোনটি?
- Prompt-এর শুরুতে ঘড়ি কেন নয়?
- উত্তরের cache-এর key-তে কী কী?
