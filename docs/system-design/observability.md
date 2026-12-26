# ৪৩. Observability: Log, Metric, Trace

> **এই অধ্যায় শেষে পারবেন:** একটি অভিযোগ থেকে শুরু করে তিন রকম তথ্য ধরে আসল কারণে পৌঁছাতে, আর নিজের code-এ তিনটিই বসাতে।
>
> **আগে জানা দরকার:** [Latency](./latency-throughput), [Microservices](./microservices)

## গল্প দিয়ে শুরু

ভোলা কাকার ফোন: "কাল দুপুরে আমার অর্ডারটা এক মিনিট ঘুরে তারপর হলো।" করিম server-এ ঢুকে দেখল, পাঁচটি service, প্রতিটিতে লাখ লাখ লাইন: `error`, `done`, `here 2`, `asdf`।

সমস্যা ঘটে যাওয়ার পরে তথ্য জোগাড় করা যায় না। System এমনভাবে বানাতে হয় যেন **আগে না-ভাবা প্রশ্নেরও** উত্তর দিতে পারে। সেটিই observability।

## সহজ করে ভাবুন: ডাক্তারের তিন হাতিয়ার

| | কী বলে | ডাক্তারের কাছে | প্রশ্ন |
| --- | --- | --- | --- |
| **Metric** | সংখ্যা, সময় ধরে | জ্বর, রক্তচাপ | কিছু কি গোলমাল? |
| **Trace** | এক request-এর পুরো পথ | X-ray | কোথায় গোলমাল? |
| **Log** | একটি ঘটনার বিবরণ | রোগীর কথা | কেন গোলমাল? |

ক্রমটি মনে রাখুন: metric জানায়, trace দেখায়, log বোঝায়।

## কোডে দেখি

### ১. Log: মানুষের জন্য নয়, খোঁজার জন্য

```python
import json

def log(level, event, **fields):
    line = {"level": level, "event": event, **fields}
    logs.append(line)
    return json.dumps(line)

logs = []
print(log("info", "order_created", request_id="r-81", user=7, total=50))
log("error", "sms_failed", request_id="r-81", provider="X", took_ms=30_000)
log("info", "order_created", request_id="r-82", user=9, total=20)

print([l["event"] for l in logs if l["request_id"] == "r-81"])
```

```text [আউটপুট]
{"level": "info", "event": "order_created", "request_id": "r-81", "user": 7, "total": 50}
['order_created', 'sms_failed']
```

`print("sms failed for user 7!!")` মানুষ পড়তে পারে, খুঁজতে পারে না। **Structured log** প্রশ্ন করতে দেয়: "গত ঘণ্টায় provider X-এর ব্যর্থতা কয়টি, কার কার?"

কখনো log-এ নয়: password, token, card নম্বর, পুরো ঠিকানা।

### ২. Metric: কম জায়গায় অনেক দিন

```python
import bisect

class Histogram:
    edges = [10, 25, 50, 100, 250, 500, 1000, 5000]
    def __init__(self):
        self.counts, self.total = [0] * (len(self.edges) + 1), 0
    def observe(self, ms):
        self.counts[bisect.bisect_left(self.edges, ms)] += 1
        self.total += 1
    def percentile(self, p):
        need, seen = self.total * p / 100, 0
        for edge, count in zip(self.edges, self.counts):
            seen += count
            if seen >= need:
                return f"<= {edge} ms"
        return "over 5000 ms"

h = Histogram()
for ms in [20] * 900 + [80] * 80 + [900] * 20:
    h.observe(ms)
print("p50", h.percentile(50), "| p95", h.percentile(95), "| p99", h.percentile(99))
print(len(h.counts), "numbers, whether there are a thousand requests or a billion")
```

```text [আউটপুট]
p50 <= 25 ms | p95 <= 100 ms | p99 <= 1000 ms
9 numbers, whether there are a thousand requests or a billion
```

ঠিক মান নয়, কোন ঘরে তা জানা যায়, আর তাতেই হয়। দশ server-এর histogram **যোগ** করা যায়, percentile যায় না।

কোন metric? দুটি তালিকাই যথেষ্ট:

- সেবার জন্য **RED**: Rate (কত), Errors (কত ভুল), Duration (কতক্ষণ)
- যন্ত্রের জন্য **USE**: Utilization (কত ভরা), Saturation (কত অপেক্ষায়), Errors

### ৩. Cardinality: নীরব খরচ

```python
from math import prod

def series(**labels):
    return prod(labels.values())

print("route x status x server:", series(route=30, status=5, server=20))
print("... and user_id        :", f"{series(route=30, status=5, server=20, user_id=1_000_000):,}")
```

```text [আউটপুট]
route x status x server: 3000
... and user_id        : 3,000,000,000
```

Metric-এর প্রতিটি আলাদা label-জোড়া আলাদা একটি রেখা। `user_id` বসালে তিনশো কোটি রেখা, monitoring-ই মরে যায়। যার মান অসীম, তা যায় **log বা trace-এ**, metric-এ নয়।

### ৪. Trace: এক সুতোয় পুরো পথ

প্রতিটি request-এ শুরুতেই একটি `trace_id`, আর প্রতিটি ধাপ (**span**) সেটি বয়ে বেড়ায়:

```python
from contextlib import contextmanager

class Tracer:
    def __init__(self):
        self.spans, self.stack, self.clock = [], [], 0
    @contextmanager
    def span(self, name):
        span = {"name": name, "depth": len(self.stack), "start": self.clock}
        self.spans.append(span)
        self.stack.append(span)
        try:
            yield
        finally:
            self.stack.pop()
            span["ms"] = self.clock - span["start"]
    def work(self, ms):
        self.clock += ms

t = Tracer()
with t.span("POST /orders"):
    t.work(5)
    with t.span("auth"):
        t.work(10)
    with t.span("db insert"):
        t.work(15)
    with t.span("send sms"):
        with t.span("provider X"):
            t.work(700)

for s in t.spans:
    bar = "#" * max(1, s["ms"] // 25)
    print(f"{'  ' * s['depth'] + s['name']:16} {s['ms']:4} ms {' ' * (s['start'] // 25)}{bar}")
```

```text [আউটপুট]
POST /orders      730 ms #############################
  auth             10 ms #
  db insert        15 ms #
  send sms        700 ms  ############################
    provider X    700 ms  ############################
```

এক নজরে: দোষ SMS-এর, database-এর নয়। Service থেকে service-এ id যায় `traceparent` header-এ। আজকের সবার ভাগ করা মান হলো **OpenTelemetry**, একবার বসালে পেছনে Jaeger, Grafana Tempo, Datadog যা খুশি।

### ৫. সব রাখা যায় না: sampling

```python
import zlib

def keep(trace_id, has_error, ms, percent=1):
    if has_error or ms > 1000:
        return True
    return zlib.crc32(trace_id.encode()) % 100 < percent

traces = [(f"t{n}", n % 500 == 0, 3000 if n % 1000 == 7 else 40) for n in range(10_000)]
kept = [t for t in traces if keep(*t)]
print(f"kept {len(kept)} of 10,000,", sum(t[1] or t[2] > 1000 for t in kept), "of them interesting")
```

```text [আউটপুট]
kept 109 of 10,000, 30 of them interesting
```

ভুল আর ধীরগুলোর **সবটুকু**, সাধারণগুলোর একটু। এ সিদ্ধান্ত request শেষ হলে নেওয়া যায় (tail sampling)।

## ভোলা কাকার অভিযোগ, তিন ধাপে

1. **Metric:** কাল ১টা–২টায় `POST /orders`-এর p99 ১০ গুণ, error নেই। মানে ধীর, ভাঙা নয়।
2. **Trace:** ওই সময়ের ধীর trace-গুলোয় ৯৫% সময় `send sms`।
3. **Log:** একই `trace_id`: `sms_failed provider=X took_ms=30000 retry=2`।

তিন মিনিটে কারণ, আর ওষুধও জানা: [timeout, আর SMS queue-তে](./fault-tolerance)।

## বলুন তো, কোথায় রাখবেন?

(ক) প্রতি মিনিটে কত অর্ডার। (খ) User 7-এর payment কেন বাতিল হলো। (গ) Checkout-এর ৮০০ ms কোথায় যায়। (ঘ) কোন admin কার দাম বদলালেন।

::: details উত্তর দেখুন
ক: metric। খ: log। গ: trace। ঘ: **audit log**, সাধারণ log নয়: আলাদা জায়গা, মোছা যায় না, বছরের পর বছর থাকে।
:::

## সাধারণ ভুল

**১. Loop-এর ভেতরে log।** দিনে TB, আর মাসের শেষে log-এর বিল server-এর চেয়ে বেশি। গুনে metric করুন।

**২. সবকিছু `ERROR`।** ভুল password গ্রাহকের ভুল, আপনার নয়। ERROR মানে "মানুষকে দেখতে হবে"।

**৩. Dashboard ৪০টি, কেউ দেখে না।** প্রতি সেবায় একটি, ওপরে RED তিনটি।

## পাঁচ লাইনে সারাংশ

1. Metric জানায়, trace দেখায়, log বোঝায়।
2. Log হোক গোছানো, প্রতিটিতে request id।
3. Percentile-এর জন্য histogram।
4. অসীম মান (user id) metric-এ নয়।
5. ভুল আর ধীরের সব trace রাখুন, বাকির নমুনা।

## নিজেকে যাচাই করুন

**১. ছোট app-এ কী দিয়ে শুরু?**

::: details উত্তর
Structured log + request id, আর একটি error tracker (Sentry ধরনের)। তারপর RED-এর তিনটি metric।
:::

**২. Pull না push?**

::: details উত্তর
Prometheus নিজে এসে `/metrics` পড়ে (pull), তাই কেউ মরলে সাথে সাথে বোঝে। অল্পক্ষণ বাঁচা কাজে push।
:::

**৩. Log কতদিন?**

::: details উত্তর
সাধারণত ১৪–৩০ দিন দ্রুত জায়গায়, তারপর সস্তা জায়গায়। Audit log আইন অনুযায়ী।
:::

## হাতে-কলমে

`Tracer`-এর span থেকে প্রতিটির **নিজের** সময় (সন্তানদের বাদ দিয়ে) বের করুন। সবচেয়ে দোষী কে?

::: details সমাধান
```python
def self_time(spans):
    out = {}
    for i, s in enumerate(spans):
        children = 0
        for c in spans[i + 1:]:
            if c["depth"] <= s["depth"]:
                break
            if c["depth"] == s["depth"] + 1:
                children += c["ms"]
        out[s["name"]] = s["ms"] - children
    return out

times = self_time(t.spans)
print(times)
print("culprit:", max(times, key=times.get))
```

```text [আউটপুট]
{'POST /orders': 5, 'auth': 10, 'db insert': 15, 'send sms': 0, 'provider X': 700}
culprit: provider X
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- তিন হাতিয়ার আর তাদের প্রশ্ন?
- RED আর USE কী?
- Cardinality কেন ভয়ের?
