# ৪০. Trace, log ও খরচের খাতা

> **এই অধ্যায় শেষে পারবেন:** "গতকাল বিকেলে একজন ভুল উত্তর পেয়েছেন" শুনে এক মিনিটে ঠিক সেই উত্তরের প্রতিটি ধাপ, সময় আর খরচ বের করতে।
>
> **আগে জানা দরকার:** [Agent loop](./agent-loop), [AI API](./api)

## গল্প দিয়ে শুরু

মাসের বিল এলো তিন গুণ। কে? কোন কাজে? করিমের log-এ লেখা: `200 OK`, `200 OK`, `200 OK`। সব "ঠিক" ছিল।

সাধারণ software ভাঙলে চিৎকার করে। AI app **শান্তভাবে ভুল করে**, ২০০ OK-সহ।

## সহজ করে ভাবুন: Parcel-এর গায়ের ছাপ

একটি parcel-এর একটিই নম্বর। প্রতিটি অফিসে পৌঁছালে সময়সহ ছাপ পড়ে। দেরি হলে ছাপ দেখেই বলা যায় কোথায় আটকেছিল।

- **Trace**: একটি প্রশ্নের পুরো যাত্রা, এক নম্বরে।
- **Span**: একটি ধাপ, শুরু ও শেষসহ।

## কোডে দেখি

### ১. নিজের tracer

```python
import time, uuid
from contextlib import contextmanager

class Trace:
    def __init__(self, user, version):
        self.id, self.user, self.version = uuid.uuid4().hex[:8], user, version
        self.spans, self.depth = [], 0

    @contextmanager
    def span(self, name, **facts):
        row = {"name": name, "depth": self.depth, "facts": facts, "error": None}
        self.spans.append(row)
        self.depth += 1
        start = time.perf_counter()
        try:
            yield facts                       # the step can add what it learned
        except Exception as problem:
            row["error"] = type(problem).__name__
            raise
        finally:
            self.depth -= 1
            row["ms"] = round((time.perf_counter() - start) * 1000)

    def show(self):
        for s in self.spans:
            facts = " ".join(f"{k}={v}" for k, v in s["facts"].items())
            print(f"{s['ms']:6} ms  {'  ' * s['depth']}{s['name']} {facts}{'  ERROR ' + s['error'] if s['error'] else ''}")

trace = Trace("mitu", "prompt-7")
with trace.span("question"):
    with trace.span("search", k=3) as facts:
        time.sleep(0.02)
        facts["pages"] = ["hours", "birthday"]
    try:
        with trace.span("model", which="big"):
            time.sleep(0.05)
            raise TimeoutError
    except TimeoutError:
        with trace.span("model", which="small", tokens_in=640, tokens_out=31):
            time.sleep(0.04)
trace.show()
```

```text [নমুনা আউটপুট]
   111 ms  question 
    20 ms    search k=3 pages=['hours', 'birthday']
    50 ms    model which=big  ERROR TimeoutError
    40 ms    model which=small tokens_in=640 tokens_out=31
```

এক নজরে পুরো গল্প: খোঁজা ঠিক, বড় model সময় নিয়ে ফেল, ছোটটি উত্তর দিল। গ্রাহক কেন ধীর আর সাদামাটা উত্তর পেলেন, আর আন্দাজ করতে হয় না।

আসল কাজে এটি নিজে লিখবেন না। **OpenTelemetry** হলো সবার মানা গড়ন (AI ডাকের ঘরগুলোর নামও ঠিক করা আছে, `gen_ai.` দিয়ে শুরু), আর Langfuse, Phoenix বা LangSmith-এর মতো যন্ত্রে সেগুলো দেখা যায়।

### ২. প্রতিটি ডাকে কী রাখবেন

| ঘর | কেন |
| --- | --- |
| Trace id | গ্রাহকের অভিযোগ থেকে সরাসরি এখানে |
| Prompt-এর version, model-এর পুরো নাম | "কবে থেকে খারাপ?" |
| পাওয়া পাতার id ও নম্বর | খোঁজা না লেখা, কার ভুল |
| Token: ঢোকা, cache, বেরোনো | বিল |
| সময়: প্রথম শব্দ, পুরো | গতি |
| শেষ হওয়ার কারণ (`stop`, `length`, tool) | কাটা উত্তর |
| লেখা নিজেই, **নাম-নম্বর ঢেকে** | [ভুল পড়া](./error-analysis) |

### ৩. খরচের খাতা

```python
from collections import defaultdict

PRICE = {"big": (3.00, 0.30, 15.00), "small": (0.20, 0.02, 0.80)}     # dollars for a million: in, cached, out. Put your own.

CALLS = [("answer", "mitu", "big", 4_000, 3_200, 250)] * 300 + [("answer", "karim", "big", 4_000, 0, 250)] * 100 \
      + [("rewrite", "mitu", "small", 500, 0, 30)] * 400 + [("night report", "cron", "big", 90_000, 0, 3_000)] * 24

def cost(model, tokens_in, cached, tokens_out):
    fresh, hit, out = PRICE[model]
    return ((tokens_in - cached) * fresh + cached * hit + tokens_out * out) / 1e6

def table(by):
    total = defaultdict(float)
    for job, user, model, *tokens in CALLS:
        total[{"job": job, "user": user}[by]] += cost(model, *tokens)
    for name, dollars in sorted(total.items(), key=lambda x: -x[1]):
        print(f"  {name:13} ${dollars:6.2f}  {dollars / sum(total.values()):4.0%}")

print("by job:"); table("job")
print("by user:"); table("user")
```

```text [আউটপুট]
by job:
  night report  $  7.56   67%
  answer        $  3.71   33%
  rewrite       $  0.05    0%
by user:
  cron          $  7.56   67%
  mitu          $  2.18   19%
  karim         $  1.57   14%
```

সবাই ভাবছিলেন গ্রাহকের প্রশ্নে খরচ। আসলে **রাতের report**, দিনে ২৪ বার, কারণ কেউ `daily`-র জায়গায় `hourly` লিখেছিলেন। কাজের নাম না রাখলে এটি কোনোদিন ধরা পড়ত না।

### ৪. গড় নয়, শেষের মানুষটি

```python
def percentile(values, p):
    ordered = sorted(values)
    return ordered[min(len(ordered) - 1, round(p / 100 * (len(ordered) - 1)))]

seconds = [1.0] * 90 + [2.0] * 6 + [14.0] * 4
print(f"average {sum(seconds) / len(seconds):.1f}  p50 {percentile(seconds, 50)}  p95 {percentile(seconds, 95)}  p99 {percentile(seconds, 99)}")
```

```text [আউটপুট]
average 1.6  p50 1.0  p95 2.0  p99 14.0
```

গড় বলছে "দেড় সেকেন্ড, দারুণ"। কিন্তু ১০০ জনে ৪ জন ১৪ সেকেন্ড বসে আছেন।

### ৫. কখন ঘুম ভাঙাবে

| সতর্কতা | সীমা (উদাহরণ) |
| --- | --- |
| ভুল বা timeout | ৫ মিনিটে ৫%-এর বেশি |
| p95 সময় | ১০ সেকেন্ডের বেশি |
| আজকের খরচ | গত সপ্তাহের একই দিনের দ্বিগুণ |
| "জানি না"-র হার | হঠাৎ দ্বিগুণ (index ভেঙেছে?) |
| এক গ্রাহকের token | দিনের সীমা পেরোলে |

চতুর্থটি AI app-এর নিজস্ব: কোনো error নেই, তবু কিছু একটা ভেঙেছে।

## বলুন তো, কোন ঘরটি নেই?

অভিযোগ: "মঙ্গলবার থেকে উত্তর খারাপ।" Log-এ আছে প্রশ্ন, উত্তর, সময়, token।

::: details উত্তর দেখুন
Prompt আর model-এর **version**, আর কোন পাতা পাওয়া গিয়েছিল। মঙ্গলবার কী বদলেছে, এগুলো ছাড়া বলা যায় না: prompt, model alias, না index।
:::

## সাধারণ ভুল

**১. পুরো লেখা, নাম আর card নম্বরসহ, চিরকাল log-এ।** ঢেকে রাখুন, আর ৩০ দিনে মুছুন।

**২. গ্রাহককে trace id না দেখানো।** ছোট করে "সমস্যা হলে বলুন: a3f9c2"। অভিযোগ খুঁজতে এক ঘণ্টার জায়গায় দশ সেকেন্ড।

**৩. Dashboard আছে, কেউ দেখেন না।** সপ্তাহে একদিন, দুজন, ৩০ মিনিট।

## পাঁচ লাইনে সারাংশ

1. AI app শান্তভাবে ভুল করে, তাই প্রতিটি ধাপ রাখুন।
2. Trace পুরো যাত্রা, span একটি ধাপ।
3. Version না রাখলে "কবে থেকে" জানা যায় না।
4. খরচ ভাগ করুন কাজ আর মানুষ ধরে।
5. গড় নয়, p95।

## নিজেকে যাচাই করুন

**১. সব trace রাখা দামি। কোনগুলো রাখবেন?**

::: details উত্তর
সব ভুল, সব 👎, সব ধীর আর দামিগুলো, আর বাকিদের থেকে এলোমেলো ৫-১০%। সংখ্যাগুলো (token, সময়) সবারই রাখুন, সেগুলো ছোট।
:::

**২. Trace দেখার যন্ত্রে গ্রাহকের লেখা যাচ্ছে। কী দেখবেন?**

::: details উত্তর
সেটি কোথায় রাখে, কতদিন, কারা দেখতে পান। দরকারে নিজের server-এ চালান (Langfuse, Phoenix দুটিই পারে), আর পাঠানোর **আগে** ঢাকুন।
:::

## হাতে-কলমে

খরচের হঠাৎ লাফ ধরুন: আজকেরটি আগের একই বারের গড়ের দ্বিগুণের বেশি হলে সতর্ক, আর খুব ছোট অঙ্কে চুপ।

::: details সমাধান
```python
def jumped(today, same_day_before, times=2.0, least=5.0):
    usual = sum(same_day_before) / len(same_day_before)
    return today > least and today > usual * times

print(jumped(41.0, [12.0, 14.0, 13.0]))
print(jumped(20.0, [12.0, 14.0, 13.0]))
print(jumped(0.90, [0.10, 0.20, 0.10]))
```

```text [আউটপুট]
True
False
False
```

তৃতীয়টি ৬ গুণ বেড়েছে, তবু মোটে ৯০ cent। এমন জিনিসে রাত তিনটায় ঘুম ভাঙাবেন না।
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Trace আর span?
- প্রতি ডাকে কোন ঘরগুলো রাখবেন?
- "জানি না"-র হার বাড়লে কী সন্দেহ করবেন?
