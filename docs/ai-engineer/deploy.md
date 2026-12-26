# ৪৫. চালু করা: Docker, চাবি ও গোপনীয়তা

> **এই অধ্যায় শেষে পারবেন:** সহকারীকে আসল মানুষের সামনে নিতে: চাবি লুকিয়ে, এক বোতামে বন্ধ করা যায় এমনভাবে, আর গ্রাহকের তথ্যের দায়িত্ব নিয়ে।
>
> **আগে জানা দরকার:** [AI API](./api), [খরচের খাতা](./observability), [Prompt injection](./prompt-injection)

## গল্প দিয়ে শুরু

করিম রাত ২টায় code GitHub-এ তুললেন। `llm.py`-তে API key লেখা ছিল। সকাল ৬টায় বিল: ৩ লাখ টাকা। চোরের robot GitHub-এ চাবি খোঁজে, মিনিটের মধ্যে পেয়ে যায়।

ভালো app আর চালু থাকা app-এর মাঝে এই অধ্যায়।

## সহজ করে ভাবুন: দোকান খোলার আগের রাত

রান্না ভালো হওয়াই যথেষ্ট নয়। তালা কার কাছে? Gas-এর main switch কোথায়? আগুন লাগলে? গ্রাহকের ফোন নম্বরের খাতাটি কি counter-এ খোলা পড়ে আছে?

## কোডে দেখি

### ১. সেটিং আর চাবি

```python
import os
from pydantic import BaseModel, Field, SecretStr, ValidationError

class Settings(BaseModel):
    api_key: SecretStr = Field(min_length=8)
    model: str
    day_limit_dollars: float = Field(default=20, gt=0, le=500)
    bot_on: bool = True

def load(env=os.environ):
    return Settings(**{name: env[f"SHOP_{name.upper()}"] for name in Settings.model_fields if f"SHOP_{name.upper()}" in env})

settings = load({"SHOP_API_KEY": "sk-very-secret-1", "SHOP_MODEL": "big-2026-11-01"})
print(settings)
try:
    load({"SHOP_MODEL": "big-2026-11-01"})
except ValidationError as problem:
    print("will not start:", problem.errors()[0]["loc"], problem.errors()[0]["type"])
```

```text [আউটপুট]
api_key=SecretStr('**********') model='big-2026-11-01' day_limit_dollars=20 bot_on=True
will not start: ('api_key',) missing
```

তিনটি জিনিস: চাবি আসে **বাইরে থেকে**, ছাপালেও তারা (`**********`), আর কিছু বাদ পড়লে app **শুরুতেই** থামে, রাত ৩টায় নয়।

::: danger চাবি ফাঁস হলে
প্রথম কাজ provider-এর পাতায় গিয়ে চাবিটি **বাতিল** করা। Commit মুছে লাভ নেই, history-তে থাকে, আর robot আগেই নিয়ে গেছে। তাই আগে থেকেই provider-এ মাসিক খরচের সীমা দিন, আর প্রতিটি পরিবেশের (নিজের, পরীক্ষা, আসল) আলাদা চাবি রাখুন।
:::

### ২. Docker

```dockerfile
FROM python:3.14-slim
WORKDIR /app
COPY --from=ghcr.io/astral-sh/uv:0.14 /uv /bin/uv
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev
COPY app ./app
RUN useradd --create-home shop
USER shop
CMD ["/app/.venv/bin/uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--timeout-graceful-shutdown", "30"]
```

Dependency আগে, code পরে, তাই code বদলালে build দ্রুত। আর `--timeout-graceful-shutdown`: নতুন version তোলার সময় মাঝপথের উত্তরগুলো শেষ হতে ৩০ সেকেন্ড পায়। Docker নিজে নতুন হলে [Docker বই](/docker/)।

`.env` ফাইল যেন image-এ না ঢোকে, `.dockerignore`-এ লিখুন।

### ৩. বন্ধ করার বোতাম আর ধীরে খোলা

```python
import hashlib

FLAGS = {"bot_on": True, "share": 0.10, "model": "big-2026-11-01", "prompt": "v7"}      # from the database, read again every 30 seconds

def handle(user, question, spent_today, day_limit):
    if not FLAGS["bot_on"]:
        return "person", "switched off"
    if spent_today >= day_limit:
        return "person", "day limit"
    lucky = int(hashlib.sha256(user.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF
    if lucky >= FLAGS["share"]:
        return "person", "not in the first group"
    return "bot", FLAGS["prompt"]

from collections import Counter
print(Counter(handle(f"u{n}", "hi", 3, 20) for n in range(1000)))
FLAGS["bot_on"] = False
print(Counter(handle(f"u{n}", "hi", 3, 20) for n in range(1000)))
FLAGS["bot_on"] = True
print(handle("u7", "hi", 25, 20))
```

```text [আউটপুট]
Counter({('person', 'not in the first group'): 902, ('bot', 'v7'): 98})
Counter({('person', 'switched off'): 1000})
('person', 'day limit')
```

Bot ভুল বকতে শুরু করলে deploy-এর অপেক্ষা নয়, এক সারি বদল, ৩০ সেকেন্ড। খোলার ক্রম: **নিজেরা → ৫% → ২৫% → সবাই**, প্রতি ধাপে দু-তিন দিন খাতা দেখে।

### ৪. গ্রাহকের তথ্য

```python
from datetime import date, timedelta

KEEP_DAYS = {"chat": 30, "trace": 30, "bill": 365 * 5}

def to_delete(rows, today):
    return [id for id, kind, day in rows if today - day > timedelta(days=KEEP_DAYS[kind])]

rows = [(1, "chat", date(2026, 11, 1)), (2, "chat", date(2026, 12, 20)), (3, "bill", date(2024, 1, 5)), (4, "trace", date(2026, 10, 2))]
print("delete tonight:", to_delete(rows, date(2026, 12, 26)))
```

```text [আউটপুট]
delete tonight: [1, 4]
```

যে তথ্য আপনার কাছে নেই, সেটি চুরিও হয় না। চালু করার আগে লিখে ফেলুন:

| প্রশ্ন | উত্তর কোথায় পাবেন |
| --- | --- |
| Provider আমাদের লেখা দিয়ে শেখায়? | চুক্তি (ব্যবসার API-তে সাধারণত না, তবু দেখুন) |
| কতদিন রাখে, কোন দেশে? | চুক্তি আর সেটিং |
| গ্রাহক জানেন তিনি যন্ত্রের সঙ্গে কথা বলছেন? | পর্দায় স্পষ্ট লেখা, অনেক দেশে এটি আইনও |
| "আমার সব মুছে দিন", কোথায় কোথায় যেতে হবে? | নিজের তালিকা ([অধ্যায় ২৫](./index-updates)) |
| ক্ষতি হলে কে দেখবেন, কত দ্রুত? | নাম আর ফোন নম্বর |

স্বাস্থ্য, ঋণ, চাকরি, শিশু: এসব ক্ষেত্রে আলাদা কড়া আইন আছে (যেমন EU AI Act)। এখানে আইনজীবী ডাকুন, blog নয়।

## চালু করার আগের তালিকা

- [ ] চাবি code-এ নেই, provider-এ মাসিক সীমা আছে
- [ ] মানুষ প্রতি আর দিন প্রতি সীমা ([৪২](./scaling))
- [ ] Eval CI-তে, "কখনো ভাঙার নয়" দলসহ ([৩১](./eval-ci))
- [ ] Trace, খরচ, সতর্কতা ([৪০](./observability))
- [ ] Provider বন্ধ থাকলে কী হবে, নিজে একবার বন্ধ করে দেখা ([৬](./reliability))
- [ ] বন্ধ করার বোতাম, আর কে চাপবেন
- [ ] মানুষের কাছে পৌঁছানোর পথ, প্রতিটি পর্দায়
- [ ] "এটি একটি AI, ভুল হতে পারে" লেখা, আর অভিযোগের বোতাম

## বলুন তো, কোনটি আগে?

রাত ১১টা। Bot সবাইকে বলছে "আজ সব ফ্রি"। কারণ জানেন না। কী করবেন, কোন ক্রমে?

::: details উত্তর দেখুন
**১. বোতাম চেপে bot বন্ধ**, কারণ না জেনেই। **২.** Trace থেকে কতজন এটি পেয়েছেন। **৩.** রিনাকে জানানো, গ্রাহকদের কী বলা হবে ঠিক করা। **৪.** তারপর কারণ: prompt, document, না model? **৫.** সারানোর আগে উদাহরণটি eval-এ। আগুন নেভানো আগে, তদন্ত পরে।
:::

## সাধারণ ভুল

**১. শুক্রবার বিকেলে সবার জন্য।** সোমবার সকালে, ৫%-এ।

**২. Model-এর নামে `latest`।** একদিন নিজে নিজে বদলে যাবে। তারিখওয়ালা নাম, আর model কবে বন্ধ হবে তার তারিখ calendar-এ।

**৩. Prompt শুধু database-এ, history ছাড়া।** কে কবে বদলালেন জানা নেই, ফেরাও যায় না। Version রাখুন ([অধ্যায় ১৪](./prompt-versions))।

## পাঁচ লাইনে সারাংশ

1. চাবি বাইরে থেকে, সীমাসহ, ফাঁস হলে আগে বাতিল।
2. সেটিং ভুল হলে শুরুতেই থামুক।
3. অল্প মানুষে শুরু, এক বোতামে বন্ধ।
4. কম তথ্য রাখুন, নির্দিষ্ট দিনে মুছুন।
5. আগুন নেভানো আগে, তদন্ত পরে।

## নিজেকে যাচাই করুন

**১. নিজের server-এ model চালালে কি গোপনীয়তার সব সমস্যা মিটল?**

::: details উত্তর
তৃতীয় পক্ষ কমল, কিন্তু log, backup, কর্মীদের অনুমতি, মোছার নিয়ম সব আপনারই। সঙ্গে GPU, update আর নিরাপত্তার কাজও। ([LLM Inference Engineer](/llm-inference-engineer/))
:::

**২. নতুন model এলো, সস্তা আর ভালো। আজই বদলাবেন?**

::: details উত্তর
Eval চালান, prompt একটু মানিয়ে নিন, ৫%-এ দিন, খাতা দেখুন, তারপর সবার জন্য। পুরোনোটিতে ফেরার পথ দুই সপ্তাহ রাখুন।
:::

## হাতে-কলমে

Commit-এর আগে চাবি খোঁজার ছোট একটি পাহারা লিখুন। (আসল কাজে `gitleaks` আর GitHub-এর secret scanning চালু রাখুন।)

::: details সমাধান
```python
import re

KEYS = re.compile(r"""(sk-[A-Za-z0-9_-]{16,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|(?i:api_?key|password)\s*=\s*["'][^"']{8,}["'])""")

def scan(files):
    return [(name, number) for name, text in files.items() for number, line in enumerate(text.splitlines(), 1) if KEYS.search(line)]

files = {"llm.py": 'import os\nkey = os.environ["SHOP_API_KEY"]\n', "try.py": 'print(1)\napi_key = "not-a-real-key-123"\n'}
print(scan(files))
```

```text [আউটপুট]
[('try.py', 2)]
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- চাবি ফাঁস হলে প্রথম কাজ?
- খোলার চারটি ধাপ?
- চালুর আগের তালিকা থেকে পাঁচটি বলুন।
