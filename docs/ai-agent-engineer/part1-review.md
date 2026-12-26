# Part 1 রিভিশন

> আট অধ্যায়ে একটি পুরো agent বানিয়েছেন, framework ছাড়া। এবার বই বন্ধ রেখে দেখুন কতটা নিজের হয়েছে।

## এক পাতায় Part 1

| অধ্যায় | এক লাইনে |
| --- | --- |
| [১. প্রথম agent](./first-agent) | Model চিরকুট লেখে, আপনার code চালায় |
| [২. কখন লাগে](./when-agent) | পথ জানা থাকলে agent নয় |
| [৩. Function থেকে tool](./toolkit) | Function-ই সত্য, পরিচয়পত্র তার ছায়া |
| [৪. পুরো loop](./the-loop) | Loop-এর test নকল model দিয়ে |
| [৫. সীমা](./limits) | ধাপ, একই ডাক, টাকা, সময়, অগ্রগতি |
| [৬. ভুল](./errors) | Error বার্তাই পরের ধাপের নির্দেশ |
| [৭. পরিকল্পনা](./planning) | তালিকা বাইরে রাখুন, মাথায় নয় |
| [৮. প্রমাণ](./self-check) | Agent-এর কথা নয়, জগৎ দেখুন |

## মিশ্র প্রশ্ন

**১. Agent উত্তর দিল, "email পাঠিয়েছি", কিন্তু `steps`-এ `send_email` নেই। কোন অধ্যায়ের কোন ওষুধ?**

::: details উত্তর
[অধ্যায় ৮](./self-check): যাচাই দেখবে email সত্যিই গেছে কি না। এর চেয়েও সস্তা: `steps`-এ নামটি আছে কি না code-এ দেখা।
:::

**২. ১২ ধাপের কাজ, প্রতি ধাপে ৯৭%। মোট কত? আর কোন বদলটি আগে করবেন?**

::: details উত্তর
০.৯৭¹², প্রায় ৬৯%। আগে ধাপ কমান: যে tool-গুলো সবসময় একসাথে ডাকা হয় সেগুলো জুড়ুন। তারপর মাঝখানে যাচাই।
:::

**৩. Tool ফেরাল `{"error": "failed"}`, agent আটবার চেষ্টা করে থামল। দুটি দোষ কোথায়?**

::: details উত্তর
বার্তাটি কিছুই শেখায় না (কী ভুল, কী সম্ভব), আর একই ডাকের সীমা নেই। দুটোই সারান, শুধু সীমা বসালে agent দ্রুত হাল ছাড়বে, কাজ তবু হবে না।
:::

**৪. Loop-এর code বদলেছেন। কোন পরীক্ষা চালাবেন, model লাগবে?**

::: details উত্তর
`script` দিয়ে unit test, model লাগে না। Prompt বা tool-এর বর্ণনা বদলালে তখন আসল model দিয়ে eval।
:::

**৫. "প্রতিদিন সকাল ৮টায় মজুত কম থাকলে SMS।" Agent?**

::: details উত্তর
না। একটি query, একটি `if`, একটি SMS।
:::

**৬. কোন ভুলগুলো model-কে দেখাবেনই না?**

::: details উত্তর
সাময়িক network ভুল, যা retry-তেই সারে। আর চাবি বা অনুমতির ভুলে run থামিয়ে মানুষকে ডাকবেন, model-কে ঘুরপথ খুঁজতে দেবেন না।
:::

## ছোট project: পাহারাদার

একটি function `safe_run(task, tools, check)` লিখুন যা একসাথে করে: যাচাইসহ চালানো, শেষ না হলে হাতে তুলে দেওয়ার লেখা, আর মোট ধাপ ও token-এর হিসাব। Model ছাড়া, `script` দিয়ে তিনটি পথ পরীক্ষা করুন: প্রথমবারেই ঠিক, দ্বিতীয়বারে ঠিক, কখনো না।

::: details সমাধান
```python
from agent import run
from script import script
from toolkit import tool

def safe_run(task, tools, check, rounds=2, **options):
    steps, tokens, message = [], 0, task
    for turn in range(1, rounds + 1):
        result = run(message, tools, **options)
        steps, tokens = steps + result.steps, tokens + result.tokens
        problem = check() if result.stopped == "done" else f"stopped: {result.stopped}"
        if problem is None:
            return {"ok": True, "turns": turn, "calls": len(steps), "answer": result.answer}
        message = result.messages + [{"role": "user", "content": f"A check failed: {problem}. Fix it."}]
    return {"ok": False, "turns": rounds, "calls": len(steps), "problem": problem, "last tries": [step[:2] for step in steps[-2:]]}

BOX = {}

@tool
def put(key: str, value: int) -> str:
    """Save a number."""
    BOX[key] = value
    return "saved"

def check():
    return None if BOX.get("cakes") == 12 else f"cakes is {BOX.get('cakes')}, expected 12"

good, bad = ("put", {"key": "cakes", "value": 12}), ("put", {"key": "cakes", "value": 2})
for moves in ([good, "Done"], [bad, "Done", good, "Fixed"], [bad, "Done", bad, "Done"]):
    BOX.clear()
    print(safe_run("Save 12 cakes.", [put], check, model=script(*moves)))
```

```text [আউটপুট]
{'ok': True, 'turns': 1, 'calls': 1, 'answer': 'Done'}
{'ok': True, 'turns': 2, 'calls': 2, 'answer': 'Fixed'}
{'ok': False, 'turns': 2, 'calls': 2, 'problem': 'cakes is 2, expected 12', 'last tries': [('put', '{"key": "cakes", "value": 2}'), ('put', '{"key": "cakes", "value": 2}')]}
```
:::

## নিজেকে জিজ্ঞেস করুন

- ২০ লাইনের loop-টি না দেখে লিখতে পারি?
- আমার কোনো একটি কাজ শুনে "agent লাগবে না" বলতে পেরেছি?
- Agent থামার পর মানুষ কী পান, জানি?

তিনটিতেই হ্যাঁ হলে [Part 2](./tool-design): tool, agent-এর হাত।
