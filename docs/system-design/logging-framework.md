# ৫৯. LLD ৭: Logging Framework

> **এই অধ্যায় শেষে পারবেন:** Level, handler আর formatter আলাদা রেখে একটি ছোট logging library লিখতে, যা ধীর জায়গায় লিখলেও app-কে আটকায় না।
>
> **আগে জানা দরকার:** [Design pattern](./lld-patterns), [Observability](./observability)

## গল্প দিয়ে শুরু

করিমের app-এ ২০০টি `print`। Production-এ সব বন্ধ করতে হবে, শুধু error চাই, আর সেগুলো একটি ফাইলেও, আর খুব খারাপ হলে রিনাকে SMS-ও।

২০০ জায়গায় হাত দেওয়ার বদলে একটি জিনিস বানানো যাক, যেখানে **কী** লিখছি, **কোথায়** যাবে আর **কেমন দেখাবে** তিনটি আলাদা।

## সহজ করে ভাবুন: ডাকঘর

আপনি চিঠি (record) বাক্সে ফেলেন। ডাকঘর (logger) গুরুত্ব দেখে। ডাকপিয়নরা (handler) যার যার পথে নিয়ে যান: একজন ফাইলে, একজন SMS-এ। খামের চেহারা (formatter) প্রত্যেকের আলাদা।

```mermaid
flowchart LR
  A[app: log.error] --> L{Logger: level?}
  L --> F1{filter} --> H1[Console, লেখা]
  L --> F2{filter} --> H2[File, JSON]
  L --> F3{শুধু CRITICAL} --> H3[SMS]
```

এখানে তিনটি pattern একসাথে: **strategy** (formatter), **observer** (handler-রা), আর নামের গাছে **chain of responsibility**।

## কোডে দেখি

### ১. মূল গড়ন

```python
import json
from dataclasses import dataclass
from enum import IntEnum

class Level(IntEnum):
    DEBUG = 10
    INFO = 20
    WARNING = 30
    ERROR = 40
    CRITICAL = 50

@dataclass(frozen=True)
class Record:
    logger: str
    level: Level
    message: str
    fields: dict
    time: int

def as_text(r):
    extra = " ".join(f"{k}={v}" for k, v in r.fields.items())
    return f"{r.time:04} {r.level.name:8} {r.logger}: {r.message} {extra}".rstrip()

def as_json(r):
    return json.dumps({"t": r.time, "level": r.level.name, "msg": r.message, **r.fields})

class Handler:
    def __init__(self, write, level=Level.DEBUG, fmt=as_text):
        self.write, self.level, self.fmt = write, level, fmt
    def handle(self, record):
        if record.level >= self.level:
            self.write(self.fmt(record))
```

`write` যেকোনো function: `print`, একটি ফাইলের `write`, একটি তালিকার `append`। তাই `FileHandler`, `SmsHandler`, `TestHandler` আলাদা class লাগল না।

### ২. Logger, আর নামের গাছ

```python
class Logger:
    def __init__(self, name="root", parent=None, level=None, clock=lambda: 0):
        self.name, self.parent, self.own_level = name, parent, level
        self.handlers, self.children, self.clock = [], {}, clock

    @property
    def level(self):
        if self.own_level is not None:
            return self.own_level
        return self.parent.level if self.parent else Level.INFO

    def child(self, name):
        if name not in self.children:
            full = name if self.parent is None else f"{self.name}.{name}"
            self.children[name] = Logger(full, self, clock=self.clock)
        return self.children[name]

    def log(self, level, message, **fields):
        if level < self.level:
            return
        record = Record(self.name, level, message, fields, self.clock())
        node = self
        while node:
            for handler in node.handlers:
                try:
                    handler.handle(record)
                except Exception as error:
                    print("logging problem:", error)
            node = node.parent

    def debug(self, m, **f): self.log(Level.DEBUG, m, **f)
    def info(self, m, **f): self.log(Level.INFO, m, **f)
    def error(self, m, **f): self.log(Level.ERROR, m, **f)
    def critical(self, m, **f): self.log(Level.CRITICAL, m, **f)

file, sms = [], []
root = Logger(clock=lambda: 7)
root.handlers += [Handler(print), Handler(file.append, Level.ERROR, as_json), Handler(sms.append, Level.CRITICAL)]

payment = root.child("shop").child("payment")
payment.debug("card number is ...")
payment.info("started", order=42)
payment.error("declined", order=42, code="NO_MONEY")
payment.critical("provider is down")
print("file:", file[0], "...", len(file), "lines")
print("sms :", sms)
```

```text [আউটপুট]
0007 INFO     shop.payment: started order=42
0007 ERROR    shop.payment: declined order=42 code=NO_MONEY
0007 CRITICAL shop.payment: provider is down
file: {"t": 7, "level": "ERROR", "msg": "declined", "order": 42, "code": "NO_MONEY"} ... 2 lines
sms : ['0007 CRITICAL shop.payment: provider is down']
```

`shop.payment`-এর নিজের কোনো handler নেই, তাই চিঠি গাছ বেয়ে root পর্যন্ত ওঠে। Level-ও তাই: নিজের না থাকলে বাবার।

### ৩. একটি অংশকে জোরে বলতে দেওয়া

```python
file.clear()
root.child("shop").child("menu").own_level = Level.DEBUG
root.child("shop").child("menu").debug("cache miss", key="tea")
payment.debug("this stays quiet")
```

রাতে শুধু যেখানে সমস্যা সেখানে `DEBUG`, বাকি সব শান্ত। Restart ছাড়াই।

### ৪. ধীর জায়গায় লেখা: async handler

SMS পাঠাতে ৫০০ ms। `log.error()` ততক্ষণ app-কে আটকে রাখবে? মাঝে একটি queue আর একজন worker:

```python
import queue, threading, time

class Background:
    def __init__(self, handler, size=1000):
        self.handler, self.queue, self.dropped = handler, queue.Queue(size), 0
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()
    def handle(self, record):
        try:
            self.queue.put_nowait(record)
        except queue.Full:
            self.dropped += 1
    def _run(self):
        while (record := self.queue.get()) is not None:
            self.handler.handle(record)
    def close(self):
        self.queue.put(None)
        self.thread.join()

slow_lines = []
def slow_write(line):
    time.sleep(0.01)
    slow_lines.append(line)

log = Logger("app")
background = Background(Handler(slow_write))
log.handlers.append(background)

start = time.perf_counter()
for n in range(20):
    log.info("tick", n=n)
app_time = time.perf_counter() - start
background.close()
print("the app did not wait:", app_time < 0.1, "| all written:", len(slow_lines))
```

```text [আউটপুট]
the app did not wait: True | all written: 20
```

Queue ভরে গেলে log **ফেলে দেওয়া হয়**, app আটকানো হয় না, আর কত ফেলা হলো তা গোনা থাকে। **Log-এর জন্য দোকান বন্ধ হতে পারে না।** Audit log-এ সিদ্ধান্ত উল্টো হবে, সেখানে হারানো চলবে না।

## Interviewer-এর পরের প্রশ্ন

- **"ফাইল বড় হয়ে গেলে?"** Rotation: ১০ MB হলে নাম বদলে নতুন ফাইল, পুরোনো ৫টি রাখা। এটিও শুধু আরেক রকম `write`।
- **"একই error সেকেন্ডে হাজারবার?"** একটি filter: একই বার্তা মিনিটে একবার, সাথে "আরও ৯৯৯ বার"।
- **"গোপন তথ্য?"** একটি filter, যা `password`, `token`, `card` নামের ঘর ঢেকে দেয়, সব handler-এর **আগে**।

Python-এর নিজের [`logging`](/python/logging) প্রায় হুবহু এই design। আসল কাজে সেটিই ব্যবহার করুন; এখন জানেন ভেতরে কী।

## বলুন তো, কে কে পাবে?

Root level INFO। Handler দুটি: console (WARNING+), ফাইল (DEBUG+)। `log.info("hi")` আর `log.debug("yo")`, কোথায় যাবে?

::: details উত্তর দেখুন
`info` শুধু ফাইলে: logger ছাড়ল, console-এর handler আটকাল। `debug` কোথাও না: logger-এর দরজাতেই শেষ, ফাইলের handler DEBUG চাইলেও। **দুটি আলাদা দরজা**, আর প্রথমটি সবচেয়ে বেশি কাজ বাঁচায়।
:::

## সাধারণ ভুল

**১. Log-এর ভুলে app মরা।** Disk ভরে গেল, আর payment বন্ধ! `handle`-কে ঘিরে `try`।

**২. `log.debug(f"{huge_object}")`।** লেখা না হলেও লেখাটি তৈরি হয়। মান আলাদা দিন, দরকার হলে তবেই সাজানো হবে।

**৩. একই handler বাবা আর সন্তান দুজনের গায়ে।** প্রতিটি লাইন দুবার। Handler সাধারণত শুধু root-এ।

## পাঁচ লাইনে সারাংশ

1. কী (record), কোথায় (handler), কেমন (formatter): আলাদা।
2. Level-এর দুই দরজা: logger, তারপর handler।
3. নামের গাছ: নিজের না থাকলে বাবার।
4. ধীর জায়গায় লেখা পেছনের worker-এ।
5. Log-এর জন্য app কখনো মরে না।

## নিজেকে যাচাই করুন

**১. Logger কি singleton?**

::: details উত্তর
নামের গাছটি একটিই থাকে, `root.child("shop")` সব সময় একই জিনিস দেয়। কিন্তু test-এ আলাদা root বানানো যায়, সেটিই ভালো।
:::

**২. Thread-safe?**

::: details উত্তর
তালিকায় `append` আর `print` মোটামুটি। ফাইলে লাইন মিশে যেতে পারে, তাই এক handler-এ একটি lock বা একজন worker।
:::

**৩. Program হঠাৎ মরলে queue-র log?**

::: details উত্তর
হারায়। তাই CRITICAL-গুলো সরাসরি লিখুন, বাকি পেছনে।
:::

## হাতে-কলমে

গোপন ঘর ঢাকার filter লিখুন, যেটি যেকোনো handler-কে মুড়ে দেয় (decorator)।

::: details সমাধান
```python
from dataclasses import replace

class Masked:
    SECRET = {"password", "token", "card"}
    def __init__(self, inner):
        self.inner = inner
    def handle(self, record):
        safe = {k: "***" if k in self.SECRET else v for k, v in record.fields.items()}
        self.inner.handle(replace(record, fields=safe))

log = Logger("app")
log.handlers.append(Masked(Handler(print)))
log.info("login", user="mitu", password="tea123")
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- ডাকঘরের গল্পে logger, handler, formatter কে কে?
- Queue ভরে গেলে log-এ কী, audit log-এ কী?
- তিনটি pattern কোথায় কোথায়?
