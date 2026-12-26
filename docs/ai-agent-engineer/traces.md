# ৩৭. Trace পড়া

> **এই অধ্যায় শেষে পারবেন:** Agent-এর প্রতিটি ধাপ, সময় আর খরচ জমা রাখতে, আর একটি ভুল কাজের trace পড়ে পাঁচ মিনিটে কারণ বের করতে।
>
> **আগে জানা দরকার:** [পুরো loop](./the-loop), [Agent eval](./agent-evals)

## গল্প দিয়ে শুরু

মামা রাগ করে phone করলেন: "তোমাদের যন্ত্র আমাকে তিন মিনিট বসিয়ে রেখে বলল পারবে না!" করিম log খুললেন। আছে দুটি লাইন: "request in", "request out"। মাঝের তিন মিনিট অন্ধকার।

পরের সপ্তাহে একই ঘটনা। এবার trace আছে। করিম দেখলেন: ১৭টি ছোট ধাপ, তার ৮টি একই tool, প্রতিবার ১৮ সেকেন্ড timeout। **কারণ চোখের সামনে**, আন্দাজের দরকার নেই।

## সহজ করে ভাবুন: parcel-এর ছাপ

Parcel হাতে না পেলে আপনি tracking দেখেন: ঢাকা ছাড়ল ৯টায়, কুমিল্লায় পৌঁছাল ১১টায়, তারপর দুই দিন কুমিল্লায়। কোথায় আটকেছে, এক নজরে। প্রতিটি থামার জায়গার শুরু-শেষ সময় আছে, আর বড় যাত্রার **ভেতরে** ছোট যাত্রা।

- **Trace:** পুরো যাত্রা, একটি ID
- **Span:** এক টুকরো, শুরু ও শেষসহ
- **Parent:** কোন টুকরোর ভেতরে

## কোডে দেখি

### ১. নিজের ছোট tracer

```python [tracer.py]
import json
import time
from contextlib import contextmanager

class Tracer:
    def __init__(self, clock=time.perf_counter):
        self.clock, self.spans, self.open = clock, [], []

    @contextmanager
    def span(self, name, **facts):
        one = {"id": len(self.spans), "parent": self.open[-1] if self.open else None, "name": name, "start": self.clock(), "facts": facts}
        self.spans.append(one)
        self.open.append(one["id"])
        try:
            yield one["facts"]
        except Exception as problem:
            one["facts"]["error"] = f"{type(problem).__name__}: {problem}"
            raise
        finally:
            self.open.pop()
            one["end"] = self.clock()

    def model(self, model):
        """Wrap a model so that every call becomes a span."""
        def call(messages, **options):
            with self.span("chat", messages=len(messages)) as facts:
                reply = model(messages, **options)
                facts["tokens"] = reply.usage.total_tokens
                return reply
        return call

    def tool(self, one):
        """Wrap a tool. Arguments and results are cut, they may be long and private."""
        def call(arguments):
            with self.span(one.name, arguments=arguments[:80]) as facts:
                result = one(arguments)
                facts["result"] = result[:80]
                if result.startswith('{"error"'):
                    facts["error"] = json.loads(result)["error"]
                return result
        call.name, call.card = one.name, one.card
        return call

    def show(self):
        depth = {}
        for one in self.spans:
            depth[one["id"]] = 0 if one["parent"] is None else depth[one["parent"]] + 1
            mark = " !! " + one["facts"]["error"] if "error" in one["facts"] else ""
            tokens = f" {one['facts']['tokens']} tokens" if "tokens" in one["facts"] else ""
            print(f"{'  ' * depth[one['id']]}{one['name']:<{18 - 2 * depth[one['id']]}} {one['end'] - one['start']:6.1f} s{tokens}{mark}")
```

`run`-এর ভেতরে হাত দিইনি, শুধু model আর tool মুড়েছি।

### ২. মামার তিন মিনিট

ঘড়িটি নকল, যাতে তিন মিনিট বসে থাকতে না হয়:

```python
from agent import run
from script import script
from toolkit import tool
from tracer import Tracer

now = [0.0]

def takes(seconds, function):
    def call(*args, **kwargs):
        now[0] += seconds
        return function(*args, **kwargs)
    return call

@tool
def find_rider(order_id: int, area: str) -> dict:
    """Find the rider of an order."""
    now[0] += 18
    return {"error": "The rider service did not answer in 18 seconds."}

def visit():
    tracer = Tracer(clock=lambda: now[0])
    moves = [("find_rider", {"order_id": 1042, "area": area}) for area in ("mirpur", "Mirpur", "mirpur-10", "Mirpur 10", "dhaka", "Dhaka", "uttara", "Mirpur, Dhaka")] + ["Sorry, I cannot help."]
    with tracer.span("invoke_agent", guest="mama") as facts:
        result = run("Where is my cake?", [tracer.tool(find_rider)], model=tracer.model(takes(2, script(*moves))), max_steps=12)
        facts["stopped"] = result.stopped
    return tracer

tracer = visit()
tracer.show()
```

```text [আউটপুট]
invoke_agent        162.0 s
  chat                2.0 s 48 tokens
  find_rider         18.0 s !! The rider service did not answer in 18 seconds.
  chat                2.0 s 63 tokens
  find_rider         18.0 s !! The rider service did not answer in 18 seconds.
  chat                2.0 s 78 tokens
  find_rider         18.0 s !! The rider service did not answer in 18 seconds.
  chat                2.0 s 93 tokens
  find_rider         18.0 s !! The rider service did not answer in 18 seconds.
  chat                2.0 s 108 tokens
  find_rider         18.0 s !! The rider service did not answer in 18 seconds.
  chat                2.0 s 123 tokens
  find_rider         18.0 s !! The rider service did not answer in 18 seconds.
  chat                2.0 s 138 tokens
  find_rider         18.0 s !! The rider service did not answer in 18 seconds.
  chat                2.0 s 153 tokens
  find_rider         18.0 s !! The rider service did not answer in 18 seconds.
  chat                2.0 s 168 tokens
```

দুটি সত্য এক নজরে: সময় গেছে **tool-এ**, model-এ নয়। আর agent প্রতিবার area-র বানান বদলেছে, তাই "একই ডাক" সীমা ধরেনি। ওষুধও দুটি: timeout ছোট করা, আর error বার্তায় লেখা "সেবাটি বন্ধ, **আবার চেষ্টা নয়**"।

### ৩. এক trace থেকে হাজার trace

একটি পড়া দরকার, হাজারটি **গোনা** দরকার:

```python
from collections import defaultdict

def by_name(spans):
    table = defaultdict(lambda: {"calls": 0, "seconds": 0.0, "errors": 0})
    for one in spans:
        if one["parent"] is not None:
            row = table[one["name"]]
            row["calls"] += 1
            row["seconds"] += one["end"] - one["start"]
            row["errors"] += "error" in one["facts"]
    return dict(table)

for name, row in by_name(tracer.spans).items():
    print(name, row)
```

```text [আউটপুট]
chat {'calls': 9, 'seconds': 18.0, 'errors': 0}
find_rider {'calls': 8, 'seconds': 144.0, 'errors': 8}
```

### ৪. সবার চেনা ভাষায়: OpenTelemetry

নিজের tracer শেখার জন্য। কাজে **OpenTelemetry** নিন: একবার লিখলে নানা পর্দায় দেখা যায়। Agent-এর জন্য তাদের নামের একটি তালিকা আছে (GenAI semantic conventions): `invoke_agent`, `chat`, `execute_tool`। ডিসেম্বর ২০২৬-এ সেটি এখনো "Development" পর্যায়ে, তাই নাম এক জায়গায় রাখুন, বদলানো সহজ হবে।

```bash
pip install opentelemetry-sdk
```

```python
from opentelemetry.sdk.trace import TracerProvider
from opentelemetry.sdk.trace.export import SimpleSpanProcessor
from opentelemetry.sdk.trace.export.in_memory_span_exporter import InMemorySpanExporter

memory, provider = InMemorySpanExporter(), TracerProvider()
provider.add_span_processor(SimpleSpanProcessor(memory))         # in real life: an OTLP exporter to your dashboard
otel = provider.get_tracer("tea-shop")

with otel.start_as_current_span("invoke_agent helper", attributes={"gen_ai.operation.name": "invoke_agent", "gen_ai.agent.name": "helper"}):
    with otel.start_as_current_span("chat qwen3.5:4b", attributes={"gen_ai.operation.name": "chat", "gen_ai.request.model": "qwen3.5:4b"}) as span:
        span.set_attributes({"gen_ai.usage.input_tokens": 812, "gen_ai.usage.output_tokens": 24})
    with otel.start_as_current_span("execute_tool find_rider", attributes={"gen_ai.operation.name": "execute_tool", "gen_ai.tool.name": "find_rider"}):
        pass

spans = {span.context.span_id: span for span in memory.get_finished_spans()}
for span in spans.values():
    print(span.name, "| inside:", spans[span.parent.span_id].name if span.parent else "-")
```

```text [আউটপুট]
chat qwen3.5:4b | inside: invoke_agent helper
execute_tool find_rider | inside: invoke_agent helper
invoke_agent helper | inside: -
```

## Trace পড়ার পাঁচ প্রশ্ন

1. **কোথায় থামল,** আর `stopped` কী বলে?
2. **কোন span সবচেয়ে লম্বা?**
3. **প্রথম** ভুলটি কোনটি? (শেষেরটি প্রায়ই ফল, কারণ নয়।)
4. Model কোন তথ্য দেখে ওই সিদ্ধান্ত নিল? তথ্যটি কি আদৌ তার সামনে ছিল?
5. ঠিক কাজ হলে এই ধাপে কী হতো?

চতুর্থটি সবচেয়ে বেশি ফল দেয়। "Model বোকা" মনে হওয়ার বেশিরভাগ সময়ে তথ্যটি তার কাছে পৌঁছায়ইনি।

## কী রাখবেন, কী রাখবেন না

| রাখুন | রাখবেন না |
| --- | --- |
| Prompt, tool আর model-এর **version** | Password, token, card |
| Tool-এর নাম, সময়, error | গ্রাহকের পুরো কথা, চিরকাল |
| Token ও টাকা | সবকিছু, সবার জন্য খোলা |
| Trace ID, গ্রাহককেও দেখানো যায় | |

গ্রাহকের লেখা রাখলে মেয়াদ দিন (যেমন ৩০ দিন), আর ["সব মুছে দাও"](./forgetting)-এর তালিকায় trace-ও রাখুন।

## বলুন তো, দোষ কোথায়?

Trace-এ: `my_orders` ঠিক, ফলে `1042 cake, 1044 bun`। পরের ধাপ `cancel_order {"order_id": 1024}`।

::: details উত্তর দেখুন
Model নম্বর লিখতে অক্ষর উল্টেছে। Tool-এর নিয়ম ("এই গ্রাহকের এমন অর্ডার নেই") ঠেকিয়েছে। বারবার হলে নম্বরের বদলে ছোট নাম দিন ("A", "B"), বা tool-টি জিনিসের নাম নিক।
:::

## সাধারণ ভুল

**১. সমস্যা হলে trace চালু করা।** ভুলটি তখন চলে গেছে। শুরু থেকেই রাখুন, দরকারে নমুনা ধরে, কিন্তু **ব্যর্থগুলো সব**।

**২. Dashboard দেখা, trace না পড়া।** সংখ্যা বলে কত খারাপ, trace বলে কেন। সপ্তাহে ২০টি পড়ুন, নিজের চোখে।

**৩. Subagent-এর trace আলাদা পড়ে থাকা।** মূল trace-এর ID চিরকুটের সঙ্গে পাঠান, নয়তো জোড়া লাগবে না।

## পাঁচ লাইনে সারাংশ

1. Trace যাত্রা, span টুকরো, parent কোথায় ঢোকানো।
2. Model আর tool মুড়লেই হয়, loop ছুঁতে হয় না।
3. একটি পড়ুন, হাজারটি গুনুন।
4. প্রথম ভুল খুঁজুন, আর model কী দেখেছিল।
5. শুরু থেকেই রাখুন, গোপন জিনিস বাদে।

## নিজেকে যাচাই করুন

**১. একই কাজ, কাল ৪ ধাপ, আজ ৯ ধাপ। Trace-এ আগে কী মেলাবেন?**

::: details উত্তর
Version: prompt, model, tool-এর বর্ণনা। তারপর প্রথম যে ধাপে দুটি আলাদা হলো, সেখানে tool-এর ফল এক ছিল কি না।
:::

**২. Trace জমাতে গিয়ে agent ধীর হয়ে গেল?**

::: details উত্তর
পাঠানো পেছনে করুন: OpenTelemetry-তে `BatchSpanProcessor`। আমাদের উদাহরণের `Simple...` প্রতিটি সঙ্গে সঙ্গে পাঠায়, শুধু পরীক্ষার জন্য।
:::

## হাতে-কলমে

`slowest_path(tracer)` লিখুন: মোট সময়ের কত ভাগ কোন নামে গেছে, বড় থেকে ছোট।

::: details সমাধান
```python
def slowest_path(tracer):
    whole = tracer.spans[0]["end"] - tracer.spans[0]["start"]
    shares = {name: row["seconds"] / whole for name, row in by_name(tracer.spans).items()}
    return [f"{name} {share:.0%}" for name, share in sorted(shares.items(), key=lambda pair: -pair[1])]

print(slowest_path(tracer))
```

```text [আউটপুট]
['find_rider 89%', 'chat 11%']
```
:::

## রিভিশন

বই বন্ধ করে উত্তর দিন। ১, ৭ ও ৩০ দিন পরে আবার।

- Trace, span, parent?
- পাঁচ প্রশ্ন, কোনটি সবচেয়ে বেশি ফল দেয়?
- কোন trace-গুলো সব রাখবেন?
